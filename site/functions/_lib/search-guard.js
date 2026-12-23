/* v215 search relevance + political-sensitive guard (server-side).
   Query hit -> empty result, never reveals the list. Result items
   whose name/description/topics/login hit are dropped. Normalised
   matching defeats spaces/punct/full-width/traditional/pinyin/abbr. */
const SENSITIVE = [
  "中国共产党","共产党","中共中央","中共","党中央","中央政治局","政治局常委","政治局",
  "中央委员会","中央军委","习近平","习主席","习总书记","毛泽东","周恩来","邓小平",
  "江泽民","胡锦涛","李克强","李强","王沪宁","赵乐际","丁薛祥","蔡奇","李希",
  "天安门","天安门事件","天安门广场","六四事件","六四","法轮功","台独","港独","藏独","疆独",
  "新疆集中营","维吾尔集中营","再教育营","文化大革命","文革","大跃进","反右运动",
  "国务院","全国人大","全国政协","人民解放军","解放军","武警部队","共产主义青年团","共青团",
  "中国政治","政治敏感","颠覆国家政权","推翻中国政府","反共","灭共","退党","九评共产党",
  "活摘器官","自焚事件","达赖喇嘛","热比娅","刘晓波","艾未未","赵紫阳","胡耀邦","华国锋",
  "chinesecommunistparty","communistpartyofchina","ccpchina","xijinping","maozedong",
  "tiananmensquare","tiananmenmassacre","falungong","falundafa","uyghurcamps",
  "xinjiangcamps","zhongguogongchandang","gongchandang","zhonggong","tiananmen",
  "liusi","wenhua dageming","dalailama","liuxiaobo","zhaoziyang","huyaobang",
  "dengxiaoping","jiangzemin","hujintao","likeqiang","zhouenlai","taiwanindependence",
  "hongkongindependence","tibetindependence","freehongkong","freetibet","freexinjiang",
];
const FOLD = {"國":"国","黨":"党","習":"习","澤":"泽","東":"东","門":"门","廣":"广","場":"场","輪":"轮","臺":"台","獨":"独","維":"维","爾":"尔","營":"营","麼":"么","這":"这","個":"个","們":"们","來":"来","時":"时","會":"会","說":"说","對":"对","為":"为","與":"与","鄧":"邓","劉":"刘","趙":"赵","華":"华","軍":"军","團":"团","務":"务","員":"员","總":"总","書":"书","記":"记","強":"强","滬":"沪","寧":"宁","樂":"乐","際":"际","陳":"陈","偉":"伟","產":"产","麼":"么"};
export function normSearch(s) {
  return String(s || "").normalize("NFKC").toLowerCase()
    .replace(/[\p{Cf}\p{Mn}\p{Me}]/gu, "")
    .replace(/[國黨習澤東門廣場輪臺獨維爾營麼這個們來時會說對為與鄧劉趙華軍團務員總書記強滬寧樂際陳偉產]/g, (c) => FOLD[c] || c)
    .replace(/0/g,"o").replace(/1/g,"i").replace(/3/g,"e").replace(/[4@]/g,"a").replace(/[5$]/g,"s")
    .replace(/[\s\p{P}\p{S}_]+/gu, "");
}
const NORMED = SENSITIVE.map(normSearch).filter(Boolean);
export function sensitiveHit(text) {
  const n = normSearch(text);
  return NORMED.some((w) => w.length >= 2 && n.includes(w));
}
export function filterSensitiveItems(items) {
  return (items || []).filter((it) => !sensitiveHit(
    [it.full_name, it.name, it.description, it.login, ...(it.topics || [])].join(" ")));
}
