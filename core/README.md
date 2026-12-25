# gitgit core — Rust 网页核心正本

网页的计算核心在 Rust 里，JS 只做 DOM 薄壳 + 同语义 fallback。
零依赖、裸 C ABI（无 wasm-bindgen），`site/core-worker.js` 常驻 worker
懒加载 `site/core.wasm?v=306`，消息协议见 worker 文件头。

子项 A（池常驻 SoA）：静态池车道经 `pool_load` 一次入境常驻在核内，
每 job 只发小 delta（口味条目/已看下标/seed 前缀+标量），`pool_mmr`
在核内完成 score→稳定排序→滑动窗口 MMR，不再每 job 在 JS 重编码
全部车道、alloc、拷贝入 wasm。legacy 每-job 导出与 JS fallback
语义不变；旧 `core.wasm` 无 `pool_*` 导出时 worker 对常驻 job 回
`{id,error}`、`warmup` 报 `resident:false`，调用方走 legacy/JS。

## 构建

```sh
cd core
cargo test --release
cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/gitgit_core.wasm ../site/core.wasm
```

产物（2026-12-25 实测）：现行 `site/core.wasm` 46,357 B，gzip 20,159 B；
含常驻池的新构建 62,453 B，gzip 26,032 B（+16,096/+5,873，常驻池 +
CSR topic 标记优化的代码量）。opt-level 3 + fat LTO，panic=abort。
体积主要来自 f64 的 log10/powf libm（score_batch）。
**本子项未替换 `site/core.wasm`、未部署**：集成时按上表重建覆盖，
并同步升 `app.js`/`core-worker.js` 的 `?v=` 缓存版本。

## 导出（ABI）

内存：`alloc(size)->ptr` / `dealloc(ptr,size)`（8 字节对齐，size 0 安全），
外加 wasm `memory`。所有 buffer 归调用方，alloc/dealloc 尺寸必须配对。

| 导出 | 语义正本 |
|---|---|
| `mmr_csr(weights f64, explore f64, owner, lang, topicOffsets, topicIds, n, window, select, exploreEvery, out)->count` | app.js v306 窗口 MMR：前 window 个候选竞争 select 槽；同作者不相邻（缺失 owner 编码为共享 id）；近 3 语言 ×0.86/次；topic overlap ×max(0.7, 1−overlap×0.08)；explore 槽 w≥head×0.55 时乘预计算 explore 因子 |
| `mmr_window(scores f32, owner, lang, topicLo, topicHi, novelty, rand, n, window, outCount, exploreEvery, out)->count` | 同上 bitmask-topic 变体；window=每槽扫描的剩余候选数，0=全扫；owner/lang 0=无 |
| `search_rank(tier i32, score f32, n, out)` / `search_rank_f64` | tier 降序、score 降序，稳定（等键保原序），归并排序 O(n log n) |
| `score_batch(base, jitter, stars, createdAge, pushedAge, mediaN, hasMedia, langPref, topicPrefAvg, authorPref, seen, novelty, exploreRand, n, chanToday, personalScale, freshScale, outW, outExplore)` | orderLocal 权重公式逐项对齐；f64 车道 NaN=缺失（JS 分支跳过）；base 由调用方按 `score\|\|rank_score\|\|50` 给 |
| `taste_learn(langMap, langLen, langId, topicMap, topicLen, topicIds, topicCount, authorMap, authorLen, authorId, weight)` | learnTaste：lang +w、topic +0.7w（≤6）、author +0.8w，clamp [−5,8]；map 是 id 索引稠密 f64 数组，字符串→id 字典与持久化归 JS 壳 |
| `taste_decay(values, n, factor)->alive` | v296 衰减：×factor，\|v\|<0.05 清零 |
| `taste_trim(values, n, cap)->evicted` | trimTasteMap：超 cap 清最小 \|v\|（同值按 id 序稳定） |
| `hash_num(units u16, len)->u32` / `hash_rand->f64` / `hash_rand_batch(offsets, units, count, out)` | app.js hashNum/hashRand 逐位一致；入参是「每码点首个 UTF-16 单元」（JS `for..of` + `charCodeAt(0)` 语义，含星平面字符） |
| `velocity_estimate(times f64, positions f64, n, nowMs, windowMs)->f64` | GestureArbiter.velocity：首末样本 px/s，末样本 >80ms 陈旧返回 0；windowMs>0 只取尾部窗口。手势路径应同步调用导出，不要走 worker 往返 |
| `spring_batch(state f32 n×5[x,v,target,k,c], n, dt)` | 半隐式 Euler 4ms 子步，dt clamp [0,0.25] |
| `spring_curve(k, c, dt, steps, out f64)` | 单位响应曲线 A(x0=1)/B(v0=1) 交错输出；worker 空闲预积分，主线程 Hermite 同步采样，逐帧不走 worker |
| `pool_load(base, stars, createdMs, pushedMs, mediaN, hasMedia, owner, lang, topicOffsets, topicIds, topicTotal, nameOffsets, nameUnits, nameTotal, seen, n)->n` | 常驻池一次入境（SoA 拷贝归核所有，失败保留旧池回 0，n=0 清空）；可空车道传 null 取默认（NaN/0/空 CSR）；口味 map 重置为空。owner 0=缺失（MMR 共享 id 阻挡相邻、同 JS `undefined===undefined`，评分跳过作者口味）；lang 0=无；topic CSR 每片为去重集合；nameUnits 为 full_name 每码点首个 UTF-16 单元；created/pushed 为 epoch ms（NaN=缺失，年龄按 job 的 nowMs 派生，池永不陈旧） |
| `pool_taste_set(langMap, langLen, topicMap, topicLen, authorMap, authorLen)->1/0` | 整表替换口味 map（稠密 f64 按 id 索引，缺失读 0 同 JS `pref[key]\|\|0`，非有限值清零） |
| `pool_taste_delta(which 0/1/2, ids, values, count)->applied` | 稀疏口味 delta（一次 learnTaste ≤8 条），map 按需零增长，越界 id 跳过不 trap |
| `pool_seen_delta(indices, count, value)->applied` / `pool_seen_clear()->1/0` | 已看 delta（按池下标，value≠0 标记 w×0.35） |
| `pool_score(jitterPrefix, jitterLen, explorePrefix, exploreLen, chanToday, personalScale, freshScale, nowMs, outW, outExplore)->n` | 常驻评分（池序权重+explore 因子）；seed delta 只是两个 hash 前缀（`{seed}:{chan}:`/`{seed}:explore:`），前缀状态每 job 折叠一次后逐名 hash；与 `score_batch` 共用 `score_one`，逐位一致 |
| `pool_mmr(同上前缀/标量, window, select, exploreEvery, out, outCap, outW)->written` | score+稳定排序+滑动窗口 MMR 一 job（window=剩余池头部扫描数，0=全扫，同 orderLocal）；写全序排列（MMR 头+分数序尾，截断到 outCap），outW 可空；scratch 缓冲常驻复用，稳态零 alloc |
| `pool_len()->n` / `pool_generation()->gen` / `pool_clear()` | 池大小/装载代次（每成功 load +1，delta/job 回显防陈旧池）/释放 |

worker 协议：`load-pool`（别名 `loadPool`）→ `pool-delta`（口味整表/
稀疏条目+seenAdd/seenRemove/seenClear）→ `pool-score`/`pool-mmr`
（seed/chan 或显式前缀+标量，generation 不符报错）→ `pool-clear`。
输出缓冲 worker 侧 grow-only scratch 复用；wasm 重载后池与 scratch
自动失效。单线程契约：worker 消息串行链保证，核内池为 UnsafeCell
（不引入 std::sync 体积），原生调用方须同守串行访问。

## 性能口径（诚实版）

- 真正的量级收益是算法：旧全池 MMR O(n²)（含 splice）→ 窗口 160/select 120
  后 O(select×window)，与池大小无关。旧 JS 全量 n=10000 实测 20.8s（本机
  并行负载下），wasm 窗口版同规模毫秒级——但那是算法换代，不是语言魔法，
  JS 窗口版同样受益。
- 同算法对照（窗口 MMR，compute-only，本机多子代理抢 CPU、绝对值失真）：
  wasm 约为 JS 的 1.4–3.3×。加上 worker 卸载主线程、零 GC 抖动，
  稳定性收益大于裸速度。**不宣称 100× 裸速度。**
- score_batch 的 f64 log10/powf 在 wasm 是 libm 调用，未必快于 V8 的
  Math.*；它的价值是语义正本 + 离主线程，不是裸速度。
- 常驻池 encode 税消除（`scripts/bench-rust-core.mjs` 常驻段，
  2026-12-25 本机全量跑，load 11.91/4cpu 争抢下 min-of-reps，
  倍率看数量级）：legacy 每 job = JS 编码 score 13 车道（逐名 hash+
  口味查表）+alloc/拷贝+score_batch+读回+JS 排序+编码 bitmask
  MMR 7 车道+alloc/拷贝+mmr_window；resident 每 job = delta
  （口味 1 条+已看 1 条+seed 前缀）+pool_mmr+全序读回。

  | n | legacy/job | resident/job | 倍率 | 省/job | loadPool 一次 | 回本 | 入境字节/job |
  |---|---|---|---|---|---|---|---|
  | 420 | 1.747ms | 1.007ms | 1.7× | 0.740ms | 0.465ms | ~0.6 job | 50,400B → 88B（573×） |
  | 2000 | 5.187ms | 1.387ms | 3.7× | 3.799ms | 2.434ms | ~0.6 job | 240,000B → 88B（2727×） |
  | 10000 | 26.006ms | 4.043ms | 6.4× | 21.963ms | 19.797ms | ~0.9 job | 1,200,000B → 88B（13636×） |

  pool_score 单独 0.039/0.183/1.168ms。诚实边界：resident job 剩余
  成本是真计算（评分 hash/powf、排序、CSR MMR）+全序读回，420 档
  只快 1.7×；池越大 encode 税占比越高、收益越大。loadPool 含静态
  编码+拷贝+口味 map 入境，池不变时摊销、池大改才重 load。不含
  Worker postMessage/transfer（delta 本身只有 88B 入境）。
- 等价性：mmr_csr 与 JS v306 在 n=50/420/2000 逐位一致；score_batch
  max diff 5.7e-14；hash 含中文/emoji 逐位一致；search 稳定性、
  spring、taste、velocity 均有单测 + node 对照。常驻段硬校验
  420/2000/10000：pool_score 与 score_batch 权重/explore 逐位
  0 差（recommend+today 两通道）；pool_mmr 全窗口头与 JS 全量贪心、
  滑动窗口头与 JS 滑动镜像逐位一致；全序为排列；seen delta 恰
  ×0.35。bench 全段 41/41 硬校验过（新 wasm），旧 wasm 常驻段报
  待集成、其余 20/20 过。语义注记：topic 口味均值按去重集合算
  （JS 对含重复 topic 的原数组取均值，feed topic 正常唯一时一致）；
  lang/owner 小写化与字符串→id 字典归 JS 壳，load 时编码一次。

## 边界

- 本子项只改 `core/src/lib.rs` + `site/core-worker.js` +
  `core/README.md` + `scripts/bench-rust-core.mjs`；未改 app.js/
  styles.css、未替换 core.wasm、未部署推送。app.js 接入待集成侧：
  池就绪时发 `load-pool`（静态车道编码一次）、口味/已看变化发
  `pool-delta`、排序发 `pool-mmr`（回全序池下标），失败/旧 wasm
  时走现行 legacy job 与 JS fallback（同语义）。
- worker 协议双兼容：app.js 现行 `warmup/mmr(weights+CSR)/rank` 与
  原始 `mmr(scores+bitmask)/search/spring` 都支持，回复同时带
  `order` 与 `indices`；失败回 `{id,error}`，JS fallback 兜底。
  常驻 job 在旧 wasm 上同样回 `{id,error}`，不影响 legacy 车道。
