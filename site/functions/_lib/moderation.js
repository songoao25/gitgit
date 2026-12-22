/* Comment moderation: every hit is HELD for human review, never
   shown and never silently dropped. Normalisation defeats the
   usual evasions (spaces, punctuation, full-width, leetspeak,
   repeated characters) before matching. The list is deliberately
   category-based; extend it here, one place only. */
const BLOCKED = [
  /* gambling / fraud / illicit services */
  "赌博", "博彩", "彩票预测", "刷单", "兼职刷", "代开发票", "办证", "刻章",
  "刷粉", "刷赞", "买粉", "卖号", "接码", "跑分", "洗钱", "套现", "高利贷",
  "裸贷", "网贷口子", "信用卡代还", "征信修复", "删帖", "有偿删",
  /* drugs / weapons */
  "冰毒", "海洛因", "大麻出售", "摇头丸", "枪支出售", "买枪", "炸药配方",
  "制毒", "毒品",
  /* porn / sexual services */
  "约炮", "援交", "裸聊", "色情", "成人视频", "一夜情", "包夜", "上门服务特殊",
  "onlyfans代充",
  /* harassment / hate */
  "去死吧", "杀了你", "人肉搜索", "开盒", "网暴",
  /* political sensitive (held for review, not auto-judged) */
  "法轮功", "六四", "天安门事件", "台独", "港独", "藏独", "疆独", "颠覆国家",
  "推翻政府", "暴动", "游行示威组织",
  /* scams / spam patterns */
  "加微信赚钱", "日赚", "月入过万", "躺赚", "免费领取现金", "点击链接领取",
  "中奖了", "恭喜您中奖", "官方客服微信", "私聊我赚钱", "带你赚钱",
  "casino", "betting site", "free money", "crypto giveaway", "double your",
  "viagra", "porn", "xxx video",
];

/* v164 moderation normalisation system: invisible/format characters
   (zero-width, soft hyphen, variation selectors, tag chars), combining
   marks, Cyrillic/Greek homoglyphs and traditional-Chinese forms of the
   blocked vocabulary must not split a blocked word past the matcher.
   Held-for-review only, so folding is safe to be aggressive. */
const FOLD = {
  /* traditional -> simplified (blocked-vocabulary characters) */
  "賭": "赌", "預": "预", "測": "测", "單": "单", "職": "职", "發": "发",
  "辦": "办", "證": "证", "贊": "赞", "買": "买", "賣": "卖", "號": "号",
  "碼": "码", "錢": "钱", "現": "现", "貸": "贷", "網": "网", "還": "还",
  "刪": "删", "償": "偿", "搖": "摇", "頭": "头", "槍": "枪", "藥": "药",
  "約": "约", "頻": "频", "門": "门", "務": "务", "殺": "杀", "開": "开",
  "輪": "轮", "臺": "台", "獨": "独", "顛": "颠", "國": "国", "動": "动",
  "遊": "游", "組": "组", "織": "织", "賺": "赚", "過": "过", "萬": "万",
  "費": "费", "領": "领", "點": "点", "擊": "击", "連": "连", "結": "结",
  "獎": "奖", "帶": "带", "這": "这", "個": "个", "們": "们", "來": "来",
  "時": "时", "會": "会", "說": "说", "對": "对", "為": "为", "與": "与",
  /* Cyrillic / Greek homoglyphs -> Latin */
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y",
  "і": "i", "ј": "j", "к": "k", "м": "m", "н": "h", "т": "t", "в": "b",
  "ѕ": "s", "ԁ": "d", "ɡ": "g", "ο": "o", "α": "a", "ε": "e", "ι": "i",
  "κ": "k", "ν": "v", "ρ": "p", "τ": "t", "υ": "u", "χ": "x", "ω": "w",
};
const FOLD_RE = new RegExp(`[${Object.keys(FOLD).join("")}]`, "g");

export function normalizeText(s) {
  return String(s || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{Cf}\p{Mn}\p{Me}\u034f\ufe00-\ufe0f\udb40-\udb4f]/gu, "")
    .replace(FOLD_RE, (ch) => FOLD[ch])
    .replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e")
    .replace(/[4@]/g, "a").replace(/[5$]/g, "s").replace(/7/g, "t")
    .replace(/!/g, "i").replace(/€/g, "e")
    .replace(/[\s\p{P}\p{S}_]+/gu, "")
    .replace(/(.)\1{2,}/g, "$1$1");
}

export function moderationVerdict(body) {
  const text = String(body || "");
  const norm = normalizeText(text);
  for (const word of BLOCKED) {
    if (norm.includes(normalizeText(word))) return { held: true, reason: "blocked-word" };
  }
  /* v164: link counting on de-obfuscated text (zero-width inside the
     scheme, hxxp, [.] / 。 dot evasions) */
  const deob = text.normalize("NFKC")
    .replace(/[\p{Cf}\p{Mn}\p{Me}]/gu, "")
    .replace(/hxxps?/gi, "http")
    .replace(/\[\.\]|\(\.\)/g, ".")
    .replace(/(\w)。(\w)/g, "$1.$2");
  const links = (deob.match(/https?:\/\/|www\./gi) || []).length;
  if (links > 2) return { held: true, reason: "too-many-links" };
  if (/(.)\1{9,}/.test(text)) return { held: true, reason: "spam-repeat" };
  if (/(\b\w+\b)(\s+\1){4,}/i.test(text)) return { held: true, reason: "spam-repeat" };
  return { held: false };
}
