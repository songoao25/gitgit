// 二维码生成器（QR Code Model 2，字节模式，纠错等级 M）。
//
// 为什么自己写而不是引一个库：这是画进**分享卡**里的物料，零运行时依赖是
// 全站的硬约束（package.json 的 dependencies 只有字体与 React）；而二维码
// 规格是死的、实现是一次性的，两百行纯函数换来不背一个 200KB 的依赖树。
// 它是纯函数：输入字符串，输出模块矩阵（true = 深色），画布怎么画由调用方定，
// 所以它可以脱离浏览器单测（tests/qrcode.test.mjs 直接 import 这个 TS）。
//
// 规格依据 ISO/IEC 18004：版本 1–10 覆盖到 M 级 216 字节（站点任何页面的
// 绝对链接都远小于这个数），纠错 M 是「易扫」与「容量」的常规折衷。

const ECC_LEVEL_M = 0; // 格式信息里的两位指示：M = 00
const MAX_VERSION = 10;

// GF(256)，本原多项式 0x11D。exp/log 两张表把乘除法变成查表。
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();
const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

// 每个版本的总码字数（17 + 4v 一行放不下，查表更直白）。
const TOTAL_CODEWORDS = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
// 纠错等级 M 的分块表：[数据块数, 该块数据码字数, 该块纠错码字数]，
// 多个条目表示长短块混排（v8 起才有）。
const M_BLOCKS = [
  [],
  [[1, 16, 10]],
  [[1, 28, 16]],
  [[1, 44, 26]],
  [[2, 32, 18]],
  [[2, 43, 24]],
  [[4, 27, 16]],
  [[4, 31, 18]],
  [[2, 38, 22], [2, 39, 22]],
  [[3, 36, 22], [2, 37, 22]],
  [[4, 43, 26], [1, 44, 26]],
];
// 自检：分块表的「数据 + 纠错」必须恰好等于该版本的总码字数，写错一行就抛错，
// 不给「能出图但扫不出来」的静默坏码留门。
for (let v = 1; v < M_BLOCKS.length; v += 1) {
  const total = M_BLOCKS[v].reduce((sum, [count, dataPer, eccPer]) => sum + count * (dataPer + eccPer), 0);
  if (total !== TOTAL_CODEWORDS[v]) throw new Error(`qrcode: v${v} 分块表总数 ${total} ≠ ${TOTAL_CODEWORDS[v]}`);
}
// 校正图形的中心坐标（ISO 表的完整写法：含 6 —— 与定位图形重合的那三个角
// 上组合会被跳过，所以必须把 6 列进表里才能表达「角上不画」）。
const ALIGNMENT = [0, [6], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

/** 字节模式的容量上限（数据码字，含模式与长度头）。v10 起长度指示变 16 位，表里已折算。 */
function dataCodewords(version) {
  const blocks = M_BLOCKS[version];
  return blocks.reduce((sum, [count, dataPer]) => sum + count * dataPer, 0);
}

/** Reed–Solomon 纠错码字：对一段数据多项式做除法，返回 degree 个余数系数。 */
function rsEcc(data, degree) {
  // 生成多项式 g(x) = ∏ (x - α^i)，i = 0..degree-1。
  const generator = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(generator.length + 1).fill(0);
    for (let j = 0; j < generator.length; j += 1) {
      next[j] ^= gfMul(generator[j], GF_EXP[i]);
      next[j + 1] ^= generator[j];
    }
    generator.length = next.length;
    for (let j = 0; j < next.length; j += 1) generator[j] = next[j];
  }
  // 余数按降幂存（result[0] 是最高次系数，与进来这位对齐）；每步减去
  // factor·g 时用去掉首项（monic x^degree）后的系数，也就是生成多项式
  // 的降幂读法 generator[degree-1] … generator[0]。
  const result = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ result[0];
    result.shift();
    result.push(0);
    if (factor !== 0) {
      for (let i = 0; i < degree; i += 1) result[i] ^= gfMul(generator[degree - 1 - i], factor);
    }
  }
  return result;
}

/** 输入一段文本（UTF-8），选出能装下的最小版本。装不下就抛错——调用方给的是站点链接，不该走到这。 */
function pickVersion(bytes) {
  for (let version = 1; version <= MAX_VERSION; version += 1) {
    const headerBits = 4 + (version <= 9 ? 8 : 16);
    const needed = Math.ceil((headerBits + bytes.length * 8) / 8);
    if (needed <= dataCodewords(version)) return version;
  }
  throw new Error(`qrcode: 内容过长（${bytes.length} 字节，版本 ${MAX_VERSION} 装不下）`);
}

/**
 * 生成二维码模块矩阵。返回 size×size 的布尔方阵，true = 深色模块。
 * 这一层只管「编码正确」，不管「画得好看」——绘制归 share-card.ts。
 */
export function qrMatrix(text) {
  const bytes = new TextEncoder().encode(text);
  const version = pickVersion(bytes);
  const size = 17 + version * 4;

  /* ---- 1. 数据码字：模式头 + 长度 + 内容 + 终止符 + 补齐 ---- */
  const dataCapacity = dataCodewords(version);
  const bits = [];
  const pushBits = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  pushBits(0b0100, 4); // 字节模式
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const byte of bytes) pushBits(byte, 8);
  // 终止符最多 4 个 0；然后补到整字节；最后用 0xEC / 0x11 交替填满容量。
  const terminator = Math.min(4, dataCapacity * 8 - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);
  const dataCodewordList = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    dataCodewordList.push(byte);
  }
  for (let pad = 0xec; dataCodewordList.length < dataCapacity; pad ^= 0xec ^ 0x11) {
    dataCodewordList.push(pad);
  }

  /* ---- 2. 分块算纠错并交织 ---- */
  const blocks = M_BLOCKS[version];
  const dataBlocks = [];
  const eccBlocks = [];
  let offset = 0;
  for (const [count, dataPer, eccPer] of blocks) {
    for (let i = 0; i < count; i += 1) {
      const chunk = dataCodewordList.slice(offset, offset + dataPer);
      offset += dataPer;
      dataBlocks.push(chunk);
      eccBlocks.push(rsEcc(chunk, eccPer));
    }
  }
  const interleave = (lists) => {
    const out = [];
    const longest = Math.max(...lists.map((list) => list.length));
    for (let i = 0; i < longest; i += 1) {
      for (const list of lists) if (i < list.length) out.push(list[i]);
    }
    return out;
  };
  const codewords = [...interleave(dataBlocks), ...interleave(eccBlocks)];

  /* ---- 3. 底版：定位 / 校正 / 时序图形，并标记功能模块 ---- */
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const isFunction = Array.from({ length: size }, () => new Array(size).fill(false));
  const setFunction = (x, y, dark) => {
    modules[y][x] = dark;
    isFunction[y][x] = true;
  };
  const drawFinder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        if (cx + dx < 0 || cx + dx >= size || cy + dy < 0 || cy + dy >= size) continue;
        setFunction(cx + dx, cy + dy, dist !== 2 && dist !== 4);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);
  // 时序线：定位图形之间那条明暗交替的直线。
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    if (!isFunction[6][i]) setFunction(i, 6, dark);
    if (!isFunction[i][6]) setFunction(6, i, dark);
  }
  // 校正图形：全组合，跳过与定位图形重叠的三个角（左上、右上、左下）。
  const centers = ALIGNMENT[version];
  const last = centers.length - 1;
  for (let i = 0; i < centers.length; i += 1) {
    for (let j = 0; j < centers.length; j += 1) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      const cy = centers[i];
      const cx = centers[j];
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) setFunction(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }
  // 暗模块：格式信息旁那颗恒黑的点，解码器的方向标。
  setFunction(8, size - 8, true);

  /* ---- 3b. 格式位/版本位**预留**：先把这两块画进底版并标记为功能模块，
     数据填入时才会跳过它们。不预留的话锯齿线会把数据写进格式位——那种码
     jsQR 一概解不出来（第一版实测如此）。这里先用掩码 0 的占位值，掩码
     选定后再覆写终值；占位值本身不影响解码，只影响占位。 */
  const drawFormatInfo = (into, mask) => {
    const value = (ECC_LEVEL_M << 3) | mask;
    let remainder = value;
    for (let i = 0; i < 10; i += 1) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
    const bits = ((value << 10) | remainder) ^ 0x5412;
    const bit = (i) => ((bits >>> i) & 1) === 1;
    // 第一份：左上角周围（先竖后横）。
    for (let i = 0; i <= 5; i += 1) into[i][8] = bit(i);
    into[7][8] = bit(6);
    into[8][8] = bit(7);
    into[8][7] = bit(8);
    for (let i = 9; i < 15; i += 1) into[8][14 - i] = bit(i);
    // 第二份：右上列 + 左下行，与第一份等价。
    for (let i = 0; i < 8; i += 1) into[8][size - 1 - i] = bit(i);
    for (let i = 8; i < 15; i += 1) into[size - 15 + i][8] = bit(i);
  };
  drawFormatInfo(modules, 0); // 占位值；功能标记在下面补
  // 把 30 个格式位格子标记为功能模块——drawFormatInfo 只写了值没做标记，
  // 不标记的话锯齿线照样会把这些格子当数据区覆盖掉。
  const markFormat = () => {
    for (let i = 0; i <= 5; i += 1) isFunction[i][8] = true;
    isFunction[7][8] = true;
    isFunction[8][8] = true;
    isFunction[8][7] = true;
    for (let i = 9; i < 15; i += 1) isFunction[8][14 - i] = true;
    for (let i = 0; i < 8; i += 1) isFunction[8][size - 1 - i] = true;
    for (let i = 8; i < 15; i += 1) isFunction[size - 15 + i][8] = true;
  };
  markFormat();

  // 版本位（v≥7）同样要先预留：那两块 3×6 也落在数据区里。
  if (version >= 7) {
    for (let i = 0; i < 18; i += 1) {
      const x = size - 11 + (i % 3);
      const y = Math.floor(i / 3);
      isFunction[y][x] = true;
      isFunction[x][y] = true;
    }
  }

  /* ---- 4. 数据按锯齿线填入（只填非功能模块） ---- */
  const totalBits = codewords.length * 8;
  const bitOf = (index) => (codewords[index >> 3] >>> (7 - (index & 7)) & 1) === 1;
  let bitIndex = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y][x] && bitIndex < totalBits) {
          modules[y][x] = bitOf(bitIndex);
          bitIndex += 1;
        }
      }
    }
  }

  /* ---- 5. 掩码：八个都试，按 ISO 的四条惩罚规则选最好的一条 ---- */
  const MASKS = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];
  const penaltyOf = (matrix) => {
    const size2 = matrix.length;
    let score = 0;
    // 规则 1：同色连续行/列，长度 ≥5 扣 3 + (长度 - 5)。
    for (let i = 0; i < size2; i += 1) {
      let rowRun = 1;
      let colRun = 1;
      for (let j = 1; j < size2; j += 1) {
        if (matrix[i][j] === matrix[i][j - 1]) rowRun += 1;
        else { if (rowRun >= 5) score += 3 + rowRun - 5; rowRun = 1; }
        if (matrix[j][i] === matrix[j - 1][i]) colRun += 1;
        else { if (colRun >= 5) score += 3 + colRun - 5; colRun = 1; }
      }
      if (rowRun >= 5) score += 3 + rowRun - 5;
      if (colRun >= 5) score += 3 + colRun - 5;
    }
    // 规则 2：2×2 同色块，每处扣 3。
    for (let r = 0; r < size2 - 1; r += 1) {
      for (let c = 0; c < size2 - 1; c += 1) {
        if (matrix[r][c] === matrix[r][c + 1] && matrix[r][c] === matrix[r + 1][c] && matrix[r][c] === matrix[r + 1][c + 1]) score += 3;
      }
    }
    // 规则 3：定位图形样式的行/列（1011101 + 4 个白），出现一次扣 40。
    const pattern = [true, false, true, true, true, false, true, false, false, false, false];
    for (let i = 0; i < size2; i += 1) {
      for (let j = 0; j <= size2 - 11; j += 1) {
        let rowHit = true;
        let colHit = true;
        for (let k = 0; k < 11; k += 1) {
          if (matrix[i][j + k] !== pattern[k]) rowHit = false;
          if (matrix[j + k][i] !== pattern[k]) colHit = false;
        }
        if (rowHit) score += 40;
        if (colHit) score += 40;
      }
    }
    // 规则 4：深色占比离 50% 越远扣得越多。
    let dark = 0;
    for (const row of matrix) for (const cell of row) if (cell) dark += 1;
    const percent = (dark * 100) / (size2 * size2);
    score += Math.floor(Math.abs(percent - 50) / 5) * 10;
    return score;
  };

  let best = null;
  let bestScore = Infinity;
  let bestMask = 0;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = modules.map((row, r) => row.map((cell, c) => (isFunction[r][c] ? cell : cell !== MASKS[mask](r, c))));
    const score = penaltyOf(candidate);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
      bestMask = mask;
    }
  }
  const matrix = best;

  /* ---- 6. 格式信息终值：掩码选定后覆写进**返回的那份矩阵**。
     格式位是功能模块，掩码不碰它们，所以直接写终值即可。 */
  drawFormatInfo(matrix, bestMask);

  /* ---- 7. 版本信息（v≥7 才有），BCH(18,6) 两份 ---- */
  if (version >= 7) {
    let versionRem = version;
    for (let i = 0; i < 12; i += 1) versionRem = (versionRem << 1) ^ ((versionRem >>> 11) * 0x1f25);
    const versionBits = (version << 12) | versionRem;
    for (let i = 0; i < 18; i += 1) {
      const dark = ((versionBits >>> i) & 1) === 1;
      const x = size - 11 + (i % 3);
      const y = Math.floor(i / 3);
      matrix[y][x] = dark;
      matrix[x][y] = dark;
    }
  }

  return matrix;
}
