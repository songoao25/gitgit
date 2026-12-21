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

export function normalizeText(s) {
  return String(s || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[0]/g, "o").replace(/[1]/g, "i").replace(/[3]/g, "e")
    .replace(/[4]/g, "a").replace(/[5]/g, "s").replace(/[7]/g, "t")
    .replace(/[\s\p{P}\p{S}_]+/gu, "")
    .replace(/(.)\1{2,}/g, "$1$1");
}

export function moderationVerdict(body) {
  const text = String(body || "");
  const norm = normalizeText(text);
  for (const word of BLOCKED) {
    if (norm.includes(normalizeText(word))) return { held: true, reason: "blocked-word" };
  }
  const links = (text.match(/https?:\/\/|www\./gi) || []).length;
  if (links > 2) return { held: true, reason: "too-many-links" };
  if (/(.)\1{9,}/.test(text)) return { held: true, reason: "spam-repeat" };
  if (/(\b\w+\b)(\s+\1){4,}/i.test(text)) return { held: true, reason: "spam-repeat" };
  return { held: false };
}
