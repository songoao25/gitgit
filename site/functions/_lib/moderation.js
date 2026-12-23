/* Comment moderation: every hit is HELD for human review, never
   shown and never silently dropped. Normalisation defeats the
   usual evasions (spaces, punctuation, full-width, leetspeak,
   repeated characters) before matching. The list is deliberately
   category-based; extend it here, one place only.
   v218: political-sensitive terms come from sensitive.js (the
   ONE list shared with search/news/feed); a hit here is HELD
   for review — the tiered outcome, never a silent drop. */
import { sensitiveLevel } from "./sensitive.js";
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


/* v165 pinyin/homophone moderation system: evasions that swap a
   blocked word for its pinyin (dubo, du博, 赌bo, dǔbó, du1bo2) or for
   homophone characters (堵博, 加威心赚钱, 薇信) must land in the same
   held-for-review queue. One phonetic stream: every mapped Chinese
   character becomes its toneless pinyin syllable, Latin letters stay,
   digits/punctuation drop, unmapped CJK becomes a separator that
   breaks sequences. Blocked words are folded through the same stream,
   so mixed forms match by construction. Deliberately NOT mapped:
   独/读/度 (独播 is a legitimate word, not 赌博), 转 (转钱 is
   legitimate, not 赚钱), 好 (卖好 is not 卖号), 马 (接马 is not 接码),
   线 (套线 is not 套现), 站 (刷站 is not 刷赞) — sequence matching
   plus these exclusions keep normal comments out of the queue.
   Held-for-review only, never auto-judged. */
const SYLLABLES = {
  du: "赌睹堵杜毒肚渡镀", bo: "博播波伯驳搏膊", cai: "彩猜踩菜材财裁",
  piao: "票漂飘瓢", yu: "预于与语玉育遇", ce: "测策侧册厕",
  shua: "刷耍", dan: "单丹担旦蛋淡但", jian: "兼间坚肩监奸件建见健剑荐",
  zhi: "职之知直值纸指支制织", dai: "代贷带待袋", kai: "开凯楷",
  fa: "发法罚乏伐", ban: "办半班板版伴搬", zheng: "证征争正政整",
  ke: "刻客科可课克", zhang: "章张丈帐障", fen: "粉分纷芬氛",
  zan: "赞暂战", mai: "卖买迈麦脉", hao: "号耗豪毫", jie: "接节结解界借姐街",
  ma: "码骂麻", pao: "跑泡炮袍", xi: "洗喜细戏席", se: "色瑟涩", si: "私思斯丝司死四似寺肆",
  qian: "钱前千签欠", tao: "套讨逃桃萄", xian: "现先限县献",
  gao: "高搞膏糕", li: "利力立丽例历", luo: "裸罗螺萝骡洛",
  wang: "网王望忘旺", kou: "口扣寇", zi: "子字自紫资咨", xin: "信心新欣芯馨",
  yong: "用永勇泳拥", ka: "卡咖喀", huan: "还环换缓幻", xiu: "修休秀绣",
  fu: "复服福幅副府覆", shan: "删山衫闪善", tie: "帖铁贴", you: "有由友又右油游",
  chang: "偿常长场厂尝", bing: "冰兵并病饼", hai: "海还孩害",
  yin: "因音银引印姻", da: "大打达答", chu: "出初除楚", shou: "售受手首守瘦",
  yao: "摇咬腰遥窑药", tou: "头投透偷", wan: "丸完玩晚碗万",
  qiang: "枪强墙抢腔", zha: "炸扎闸眨", pei: "配陪赔佩", fang: "方放房防访",
  pin: "品拼贫频聘", yue: "约月越悦阅岳", yuan: "援远园圆原源",
  jiao: "交教叫脚角焦", liao: "聊料疗辽撩", qing: "情请清轻青倾晴",
  cheng: "成城程承诚盛", ren: "人忍任仁认", shi: "视是事市式试示",
  yi: "一以已意易医依", ye: "夜也业叶页液", bao: "包宝保抱报暴爆",
  shang: "上尚商伤赏", men: "门们闷", wu: "务无五物误舞雾",
  te: "特忒", shu: "殊书输舒熟树数", chong: "充冲虫宠重",
  qu: "去取区曲趣", ba: "吧八巴把爸罢", sha: "杀沙纱啥傻",
  le: "了乐勒", ni: "你尼泥拟逆", rou: "肉柔揉", sou: "搜叟艘",
  suo: "索所锁琐", he: "盒和河合何核荷", lun: "轮论伦沦",
  gong: "功工公攻供宫恭", liu: "六流留刘柳溜", tian: "天田甜填添",
  an: "安按案暗岸", tai: "台太态抬泰", gang: "港刚钢岗纲",
  cang: "藏仓苍舱", jiang: "疆江将讲姜奖", dian: "颠点电店典垫",
  guo: "国果过锅郭", tui: "推腿退褪", fan: "翻饭反犯烦",
  dong: "动东懂洞冬冻", xing: "行星形型醒幸", zu: "组足祖阻租",
  jia: "加家假价架佳嘉", wei: "微威薇维唯围尾伟纬", zhuan: "赚专砖",
  xiang: "详想向象像香", xun: "询讯寻", ge: "个各格隔",
  ri: "日", ru: "入如儒乳辱", tang: "躺汤糖唐堂烫", mian: "免面棉眠勉",
  fei: "费非飞肥废肺", ling: "领零灵另令龄", jin: "金今近进紧仅斤",
  ji: "击机及极集急计记纪", lian: "链联连脸练恋", zhong: "中种重终钟忠",
  nin: "您宁凝", guan: "官关管观馆惯", wo: "我握窝卧沃",
};
const CHAR_PINYIN = {};
for (const [syl, chars] of Object.entries(SYLLABLES))
  for (const ch of chars) if (!(ch in CHAR_PINYIN)) CHAR_PINYIN[ch] = syl;

/* v183 leet dual path: digits are ambiguous — tone numbers in
   du1bo2 (drop) vs leetspeak in dub0 / ji4wei / zhuanqi4n (map).
   Neither reading alone catches both, so the verdict checks the
   plain stream AND the leet stream. "+" / "➕" is the 加 of
   "+薇详聊" solicitations and folds to jia in both. */
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b",
  "@": "a", $: "s", "!": "i", "€": "e" };
export function phoneticStream(s, leet = false) {
  const text = String(s || "").normalize("NFD").toLowerCase()
    .replace(/[\p{Cf}\p{Mn}\p{Me}]/gu, "")
    .replace(FOLD_RE, (ch) => FOLD[ch]);
  let out = "";
  for (const ch of text) {
    if (CHAR_PINYIN[ch]) out += CHAR_PINYIN[ch];
    else if (/[a-z]/.test(ch)) out += ch;
    else if (ch === "+" || ch === "＋" || ch === "➕") out += "jia";
    else if (leet && LEET[ch]) out += LEET[ch];
    else if (/[\u3400-\u9fff\uf900-\ufaff]/.test(ch)) out += "#";
    /* digits (tone numbers), punctuation, emoji: dropped */
  }
  return out;
}

/* Blocked words folded through the same stream; a word with an
   unmapped character (台独: 独 deliberately unmapped) gets an
   explicit pinyin term instead of a separator-bearing stream. */
const PHONETIC_BLOCKED = [...new Set(BLOCKED.map((w) => phoneticStream(w)))]
  .filter((w) => w.length >= 4 && !w.includes("#"));
const PHONETIC_EXTRA = ["taidu", "gangdu", "cangdu", "jiangdu", "jiazhuanqian"];
/* v183 contact solicitation: 加薇 / 加微 / 加个V / +薇 are the
   standard WeChat evasion (薇/微/围 all fold to wei), and 详聊 /
   私聊 / 了解 / 咨询 is the intent that replaces an explicit
   money word. 详聊 alone, 加微信 alone stay legitimate; the pair
   (or 详聊 next to money) is held for review. */
const CONTACT = "(?:weixin|weix|vxin|wei|vx|wx|v|qq|q)";
const ADD_CONTACT = `jia(?:wo|ge|woge)?${CONTACT}`;
const MONEY = "(?:zhuanqian|zhuanmi|gaoqian|gaomi|rizhuan|yueruguowan|siliao|jianzhi|shuadan)";
const INTENT = "(?:xiangliao|siliao|liaoliao|lejie|zixun)";
const CONTACT_MONEY = new RegExp(
  `${ADD_CONTACT}.{0,16}${MONEY}|${MONEY}.{0,16}${ADD_CONTACT}`);
const CONTACT_INTENT = new RegExp(
  `${ADD_CONTACT}.{0,8}${INTENT}|${INTENT}.{0,12}${ADD_CONTACT}` +
  `|(?:weixin|vxin|vx|wx).{0,4}${INTENT}` +
  `|xiangliao.{0,16}${MONEY}|${MONEY}.{0,16}xiangliao`);

/* Audit filler-insertion system: one junk letter spliced into a
   high-risk word (赌x博, 刷x单, duxbo, casxino) used to walk past
   every exact matcher. Tolerance is deliberately LIMITED: only
   the curated high-risk terms below, exactly one insertion point,
   1-2 copies of the SAME filler letter, and the filler may not
   duplicate a neighbouring letter (Dubbo / poprn-style spellings
   are names, not evasions). Two different fillers or a filler
   syllable stay unmatched, which is what keeps normal phrases
   out: 刷题单 (shua#dan), 刷新单测 (shuaxindance), 刷卡单笔
   (shuakadan), 独播, 多播协议, 赌气博主 all pass. 包夜/约炮 are
   exact-only: their filler forms collide with 包月 (baoyue) and
   月票 (yuepiao). The Chinese redaction filler 某 between two
   CJK characters (赌某博, 刷某单) is removed for a second pass;
   removal only matters when the surrounding characters actually
   form a blocked word, so 某人刷了某单 stays clean. */
const FILLER_TERMS = [...new Set([
  "赌博", "博彩", "彩票预测", "刷单", "刷粉", "刷赞", "洗钱", "套现",
  "高利贷", "裸贷", "办证", "刻章", "代开发票", "卖号", "接码", "跑分",
  "征信修复", "信用卡代还", "删帖", "毒品", "冰毒", "海洛因", "制毒",
  "买枪", "枪支出售", "援交", "裸聊", "色情", "一夜情", "人肉搜索",
  "加微信赚钱", "私聊我赚钱", "日赚", "躺赚", "月入过万",
  "casino", "viagra",
].map((w) => phoneticStream(w)))]
  .filter((w) => w.length >= 4 && !w.includes("#"));
function fillerSpans(stream, term) {
  const spans = [];
  for (let i = 1; i < term.length; i++) {
    const prefix = term.slice(0, i), suffix = term.slice(i);
    let from = 0, idx;
    while ((idx = stream.indexOf(prefix, from)) >= 0) {
      from = idx + 1;
      const pos = idx + prefix.length, c = stream[pos];
      if (!c || c < "a" || c > "z" || c === term[i - 1] || c === term[i])
        continue;
      for (const run of [1, 2]) {
        if (run === 2 && stream[pos + 1] !== c) continue;
        if (stream.startsWith(suffix, pos + run))
          spans.push([idx, pos + run + suffix.length]);
      }
    }
  }
  return spans;
}

export function moderationVerdict(body) {
  const text = String(body || "");
  if (sensitiveLevel(text) >= 1)
    return { held: true, reason: "sensitive-review" };
  const norm = normalizeText(text);
  /* audit: 某-redaction variant (赌某博) checked alongside the raw */
  const mouText = text.replace(/(?<=[\u3400-\u9fff])某(?=[\u3400-\u9fff])/g, "");
  const normMou = mouText !== text ? normalizeText(mouText) : "";
  for (const word of BLOCKED) {
    const w = normalizeText(word);
    if (norm.includes(w) || (normMou && normMou.includes(w)))
      return { held: true, reason: "blocked-word" };
  }
  /* v164: link counting on de-obfuscated text (zero-width inside the
     scheme, hxxp, [.] / 。 dot evasions) */
  const deob = text.normalize("NFKC")
    .replace(/[\p{Cf}\p{Mn}\p{Me}]/gu, "")
    .replace(/hxxps?/gi, "http")
    .replace(/\[\.\]|\(\.\)/g, ".")
    .replace(/(\w)。(\w)/g, "$1.$2");
  /* v165: pinyin / homophone / mixed-script evasions.
     v183: checked on BOTH the tone-number stream and the leet
     stream (dub0, ji4wei, zhuanqi4n). */
  const streams = [phoneticStream(text), phoneticStream(text, true),
    ...(mouText !== text
      ? [phoneticStream(mouText), phoneticStream(mouText, true)] : [])];
  const leetClass = { o: "[o0]", i: "[i1!]", e: "[e3]", a: "[a4@]",
    s: "[s5$]", t: "[t7]", b: "[b8]" };
  for (const word of [...PHONETIC_BLOCKED, ...PHONETIC_EXTRA]) {
    if (!streams.some((p) => p.includes(word))) continue;
    /* short terms (dubo/liusi) inside a longer pure-Latin word are
       names, not evasions (Dubois); mixed-script or bounded forms
       (including bounded leet forms like dub0) still hold */
    if (word.length <= 4 && !/[\u3400-\u9fff]/.test(text)) {
      const pat = [...word].map((c) => leetClass[c] || c).join("");
      const rawBounded =
        new RegExp(`(^|[^a-z0-9])${pat}([^a-z0-9]|$)`).test(text.toLowerCase());
      /* accented / tone-number forms (dǔbó, du1bo2) are invisible to
         the raw check; in the phonetic stream they are the whole
         token, while Dubois keeps trailing letters there too */
      const streamBounded = streams.some((p) =>
        new RegExp(`(^|#)${word}(#|$)`).test(p));
      if (!rawBounded && !streamBounded) continue;
    }
    return { held: true, reason: "blocked-phonetic" };
  }
  /* audit filler insertion: limited tolerance, high-risk terms
     only (see FILLER_TERMS). Short terms in pure-Latin text keep
     the bounded-token rule, so a name containing the spliced
     form (aduxbo) is not held while a standalone duxbo is. */
  for (const term of FILLER_TERMS) {
    const hits = streams.flatMap((p) =>
      fillerSpans(p, term).map(([a, b]) => ({ p, a, b })));
    if (!hits.length) continue;
    if (term.length <= 4 && !/[\u3400-\u9fff]/.test(text)) {
      const streamBounded = hits.some(({ p, a, b }) =>
        (a === 0 || p[a - 1] === "#") && (b === p.length || p[b] === "#"));
      const tokenBounded = text.toLowerCase().split(/[^a-z0-9]+/)
        .some((tok) => fillerSpans(tok, term)
          .some(([a, b]) => a === 0 && b === tok.length));
      if (!streamBounded && !tokenBounded) continue;
    }
    return { held: true, reason: "blocked-phonetic" };
  }
  if (streams.some((p) => CONTACT_MONEY.test(p) || CONTACT_INTENT.test(p)))
    return { held: true, reason: "blocked-phonetic" };
  const links = (deob.match(/https?:\/\/|www\./gi) || []).length;
  if (links > 2) return { held: true, reason: "too-many-links" };
  if (/(.)\1{9,}/.test(text)) return { held: true, reason: "spam-repeat" };
  if (/(\b\w+\b)(\s+\1){4,}/i.test(text)) return { held: true, reason: "spam-repeat" };
  return { held: false };
}
