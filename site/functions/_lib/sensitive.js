/* v218 sensitive guard, ONE module for every surface: search
   query+results (/api/gh, ghDirect via proxy), GitCode, comments
   (held, via moderation), news list/article, feed pool build +
   validate, live/following/profile items. Query hit -> empty
   result, never reveals the list. Matching defeats spaces/punct/
   full-width/traditional/leet/filler characters; short Latin/
   digit terms match whole-token only (ccp != sccp-dev, 8964 is a
   token, not a substring of a longer number).
   False-positive tiers: HARD terms block/drop anywhere. SOFT
   terms (common names / institutions with legitimate tech uses)
   drop only from identity fields (name/title/login/topics) and
   block a query only with political context; a soft word inside
   a description/summary alone keeps the item. Fields are checked
   SEPARATELY — joining fields minted cross-boundary hits
   (name ending 习 + description starting 近平). */
const HARD = [
  "中国共产党", "共产党", "中共中央", "党中央", "中央政治局", "政治局常委",
  "习近平", "习主席", "习总书记", "毛泽东", "周恩来", "邓小平",
  "江泽民", "胡锦涛", "王沪宁", "赵乐际", "丁薛祥", "蔡奇", "李希",
  "天安门事件", "天安门广场", "六四事件", "法轮功", "法轮大法",
  "台独", "港独", "藏独", "疆独", "新疆集中营", "维吾尔集中营", "再教育营",
  "文化大革命", "大跃进", "反右运动", "颠覆国家政权", "推翻中国政府",
  "反共", "灭共", "退党", "九评共产党", "活摘器官", "自焚事件",
  "达赖喇嘛", "热比娅", "刘晓波", "艾未未", "赵紫阳", "胡耀邦", "华国锋",
  "chinesecommunistparty", "communistpartyofchina", "xijinping",
  "maozedong", "tiananmensquare", "tiananmenmassacre", "falungong",
  "falundafa", "uyghurcamps", "xinjiangcamps", "zhongguogongchandang",
  "gongchandang", "dalailama", "liuxiaobo", "zhaoziyang", "huyaobang",
  "dengxiaoping", "jiangzemin", "hujintao", "zhouenlai",
  "taiwanindependence", "hongkongindependence", "tibetindependence",
  /* v221 homophone/lookalike deformations actually used to evade */
  "习进平", "习近评", "习金平", "共惨党", "共铲党", "龚产党",
  "天安們", "彭丽媛", "习明泽", "王岐山", "曾庆红",
  "freehongkong", "freetibet", "freexinjiang",
];
/* short terms: whole-token only, never substring */
const HARD_TOKENS = ["ccp", "8964", "tiananmen", "zhonggong", "liusi",
  "taidu", "gangdu", "cangdu", "jiangdu"]; /* v222 pinyin parity with comments */
const SOFT = [
  "中共", "政治局", "中央委员会", "中央军委", "李克强", "李强",
  "天安门", "六四", "文革", "国务院", "全国人大", "全国政协",
  "人民解放军", "解放军", "武警部队", "共产主义青年团", "共青团",
  "中国政治", "政治敏感", "likeqiang", "李鹏", "习仲勋", "6四",
];
const CONTEXT = ["政治", "政权", "政府", "党", "主席", "总书记", "抗议",
  "示威", "镇压", "独裁", "民主运动", "人权", "迫害", "审查", "封锁"];
/* traditional -> simplified, sensitive-vocabulary characters */
const FOLD = {
  "國": "国", "黨": "党", "習": "习", "澤": "泽", "東": "东", "門": "门",
  "廣": "广", "場": "场", "輪": "轮", "臺": "台", "獨": "独", "維": "维",
  "爾": "尔", "營": "营", "麼": "么", "這": "这", "個": "个", "們": "们",
  "來": "来", "時": "时", "會": "会", "說": "说", "對": "对", "為": "为",
  "與": "与", "鄧": "邓", "劉": "刘", "趙": "赵", "華": "华", "軍": "军",
  "團": "团", "務": "务", "員": "员", "總": "总", "書": "书", "記": "记",
  "強": "强", "滬": "沪", "寧": "宁", "樂": "乐", "際": "际", "陳": "陈",
  "偉": "伟", "產": "产", "灣": "湾", "漢": "汉", "語": "语", "論": "论",
  "權": "权", "爭": "争", "鬥": "斗", "壓": "压", "鎮": "镇", "殺": "杀",
  "監": "监", "獄": "狱", "審": "审", "鎖": "锁", "刪": "删", "網": "网",
  "絡": "络", "牆": "墙", "領": "领", "導": "导", "層": "层", "級": "级",
  "幹": "干", "議": "议", "選": "选", "舉": "举", "憲": "宪", "規": "规",
  "則": "则", "歷": "历", "錄": "录", "檔": "档", "祕": "秘", "內": "内",
  "醜": "丑", "聞": "闻", "貪": "贪", "賄": "贿", "賂": "赂", "屆": "届",
  "滿": "满", "養": "养", "醫": "医", "療": "疗", "險": "险", "銀": "银",
  "貸": "贷", "債": "债", "稅": "税", "財": "财", "預": "预", "決": "决",
  "執": "执", "檢": "检", "紀": "纪", "巡": "巡", "視": "视", "組": "组",
  "織": "织", "機": "机", "構": "构", "單": "单", "學": "学", "教": "教",
  "育": "育", "訓": "训", "婦": "妇", "聯": "联", "協": "协", "慶": "庆",
  "廈": "厦", "壇": "坛",
};
const FOLD_RE = new RegExp(`[${[...new Set(Object.keys(FOLD))].join("")}]`, "g");
const CONFUSE = { "а":"a","е":"e","о":"o","р":"p","с":"c","х":"x","у":"y",
  "і":"i","ї":"i","ј":"j","ѕ":"s","һ":"h","ԁ":"d","ɡ":"g","ɢ":"g","ο":"o",
  "п":"n","м":"m","н":"h","т":"t","в":"b","к":"k","г":"g","α":"a","ε":"e","ι":"i","ρ":"p","τ":"t","χ":"x","κ":"k","ν":"v" };
const CONFUSE_RE = new RegExp(`[${Object.keys(CONFUSE).join("")}]`, "g");
export function normSensitive(s) {
  return String(s || "").normalize("NFKC").toLowerCase()
    .replace(CONFUSE_RE, (c) => CONFUSE[c] || c)
    .replace(/[\p{Cf}\p{Mn}\p{Me}]/gu, "")
    .replace(FOLD_RE, (c) => FOLD[c] || c)
    .replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e")
    .replace(/[4@]/g, "a").replace(/[5$]/g, "s")
    .replace(/[\s\p{P}\p{S}_]+/gu, "");
}
/* filler-stripped variant: 习某近平 / 习x近平 / 习的近平 / 天某安门 —
   one junk char spliced between CJK chars is removed; removal only
   matters when the neighbours form a listed term, so normal text
   (某人, 我的) is untouched in effect. Digit terms keep digits:
   normSensitive maps 1->i etc, so 8964 needs its own stream. */
function streams(text) {
  const raw = String(text || "");
  let deFiller = raw;
  for (let i = 0; i < 3; i++) deFiller = deFiller
    .replace(/(?<=[\u3400-\u9fff])[某的之了啊呢吧嘛啦哇呀喂嘿哼呵哦嗯哈](?=[\u3400-\u9fff])/g, "")
    .replace(/(?<=[\u3400-\u9fff])[^\u3400-\u9fff\s]{1,2}(?=[\u3400-\u9fff])/g, "");
  const digitStream = raw.normalize("NFKC").toLowerCase()
    .replace(/[\s\p{P}\p{S}_]+/gu, "");
  return { norm: normSensitive(raw), filler: normSensitive(deFiller),
    digit: digitStream,
    tokens: raw.normalize("NFKC").toLowerCase()
      .split(/[^a-z0-9]+/).filter(Boolean) };
}
const normList = (list) => [...new Set(list.map(normSensitive))].filter(Boolean);
const HARD_N = normList(HARD), SOFT_N = normList(SOFT), CTX_N = normList(CONTEXT);
/* level: 2 hard, 1 soft, 0 clean */
export function sensitiveLevel(text) {
  if (!text) return 0;
  const st = streams(text);
  const hit = (list) => list.some((w) =>
    st.norm.includes(w) || st.filler.includes(w));
  if (hit(HARD_N)) return 2;
  for (const t of HARD_TOKENS) {
    if (/^\d+$/.test(t)) { if (st.tokens.some((x)=>x===t||new RegExp(`^${t}[a-z]`).test(x)||new RegExp(`[a-z]${t}$`).test(x)) || st.digit === t) return 2; }
    else if (st.tokens.includes(t) || st.norm === t ||
      /* v222 token+digit affix: tiananmen1989/ccp2024/8964event;
         sccp stays clean (affix must be digits, term at an edge) */
      st.tokens.some((x) => new RegExp(`^${t}\\d+$`).test(x) ||
        new RegExp(`^\\d+${t}$`).test(x))) return 2;
  }
  if (hit(SOFT_N)) return 1;
  return 0;
}
export function sensitiveHit(text) {
  const level = sensitiveLevel(text);
  if (level === 2) return true;
  if (level === 1) {
    const st = streams(text);
    return CTX_N.some((w) => st.norm.includes(w) || st.filler.includes(w));
  }
  return false;
}
/* per-field item filter: hard anywhere drops; soft drops only
   from identity fields, survives in prose fields. */
export function sensitiveItemDropped(it) {
  if (!it || typeof it !== "object") return false;
  const identity = [it.full_name, it.name, it.login, it.title,
    typeof it.owner === "string" ? it.owner : it.owner?.login,
    ...(Array.isArray(it.topics) ? it.topics : []),
    ...(Array.isArray(it.topics_all) ? it.topics_all : []),
    ...(Array.isArray(it.channels) ? it.channels : [])];
  /* v222 uncovered fields leaked: bio/homepage/install/url/image;
     auditA P0: hook_zh (pool pre-generated Chinese, painted by
     borrowFromPool/search pool merge) was uncovered too */
  const prose = [it.description, it.summary, it.summary_zh, it.hook,
    it.hook_zh, it.source, it.bio, it.homepage, it.install,
    it.language, it.url, it.image, it.html_url];
  for (const f of identity) if (sensitiveLevel(f) >= 1) return true;
  for (const f of prose) if (sensitiveLevel(f) === 2) return true;
  return false;
}
export function filterSensitiveItems(items) {
  return (items || []).filter((it) => !sensitiveItemDropped(it));
}
export function filterSensitiveNews(items) {
  return (items || []).filter((it) => !sensitiveItemDropped(it));
}
/* v222 search-query guard: client relevance transform splits a
   >2-char CJK query into overlapping bigrams joined by OR
   (习近平 -> (习近 OR 近平)), which拆词绕过 sensitiveHit on the
   transformed q. Reconstruct overlapping-bigram groups and strip
   GitHub qualifiers before judging; topic:/user: values judged too.
   auditA P0: the relaxed retry flattened groups WITHOUT parens
   (习近 OR 近平 / 中国 OR 国共 OR 共产 OR 产党) and only the
   parenthesised form was reconstructed, so the retry bypassed
   the zero-return. Unparenthesised operator chains are now
   reconstructed too: overlapping CJK tokens rejoin on their
   shared character (non-overlapping neighbours flush, never
   mint a term across unrelated words), consecutive Latin tokens
   rejoin whole (tian OR anmen, falun OR gong). */
export function sensitiveQueryHit(q) {
  const raw = String(q || "");
  if (sensitiveHit(raw)) return true;
  const parts = [raw.replace(/\b(?:in|topic|user|org|language|stars|forks|created|pushed|size|license|archived|is|sort|order):[^\s)]+/gi,
    (m) => " " + m.split(":").slice(1).join(":") + " ")];
  for (const m of raw.matchAll(/\(([^()]*)\)/g)) {
    const grams = m[1].split(/\s+OR\s+/i).map((x) => x.trim()).filter(Boolean);
    if (grams.length > 1 && grams.every((g) => /^[\u3400-\u9fff]{2}$/.test(g))) {
      let rebuilt = grams[0];
      for (const g of grams.slice(1))
        rebuilt += rebuilt.endsWith(g[0]) ? g[1] : g;
      parts.push(rebuilt);
    } else parts.push(...grams);
  }
  /* auditA P0 unparenthesised chain reconstruction */
  const chain = raw
    .replace(/\b(?:in|topic|user|org|language|stars|forks|created|pushed|size|license|archived|is|sort|order):[^\s)]+/gi, " ")
    .replace(/[()]/g, " ");
  let seg = "", segKind = "";
  const flush = () => { if (seg) parts.push(seg); seg = ""; segKind = ""; };
  for (const tok of chain.split(/\s+(?:OR|AND|NOT)\s+|\s+/i)
      .map((x) => x.trim()).filter(Boolean)) {
    if (/^[\u3400-\u9fff]+$/.test(tok)) {
      if (segKind === "cjk" && tok.length >= 2 &&
          tok[0] === seg[seg.length - 1]) seg += tok.slice(1);
      else if (segKind === "cjk" && tok.length === 1) seg += tok;
      else { flush(); seg = tok; segKind = "cjk"; }
    } else if (/^[a-z0-9]+$/i.test(tok)) {
      if (segKind === "latin") seg += tok;
      else { flush(); seg = tok; segKind = "latin"; }
    } else flush();
  }
  flush();
  return parts.some((x) => sensitiveHit(x));
}
