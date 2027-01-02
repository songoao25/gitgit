/* GitGit Site.Link — presentation only. Native href/target and accessible name are never rewritten. */
(() => {
 const NS='http://www.w3.org/2000/svg';
 // Exact Core.Icon path bodies, verified against core-icons.json by test_link_semantics.py.
 const paths={
  internal:['m9 18 6-6-6-6'],
  external:['m9 18 6-6-6-6'],
  mail:['m9 18 6-6-6-6'],
  externalExplicit:['M7 7h10v10','M7 17 17 7'],
  download:['M12 3v12m-4-4 4 4 4-4M4 17v3h16v-3']
 };
 function kind(anchor,base){
  const href=anchor.getAttribute('href');
  if(!href||href.trim()==='#')return null;
  let url;try{url=new URL(href,base)}catch{return null}
  if(anchor.hasAttribute('download')&&['http:','https:','file:'].includes(url.protocol))return 'download';
  if(url.protocol==='mailto:'||url.protocol==='tel:')return 'mail';
  if(!['http:','https:','file:'].includes(url.protocol))return null;
  return url.origin===new URL(base).origin?'internal':'external';
 }
 function mark(doc,k,appearance){
  const svg=doc.createElementNS(NS,'svg');
  for(const [a,v] of Object.entries({class:'gg-link-direction',viewBox:'0 0 24 24',width:'12',height:'12',fill:'none',stroke:'currentColor','stroke-width':'1.65','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false','data-gg-link-mark':k,'data-gg-link-appearance':appearance}))svg.setAttribute(a,v);
  paths[appearance].forEach(d=>{const p=doc.createElementNS(NS,'path');p.setAttribute('d',d);svg.append(p)});
  return svg;
 }
 function attach(anchor){
  const k=kind(anchor,anchor.ownerDocument.baseURI),existing=anchor.querySelector(':scope>[data-gg-link-mark]');
  if(!k){existing?.remove();anchor.classList.remove('gg-link');anchor.removeAttribute('data-gg-link-kind');return}
  const appearance=k==='external'&&anchor.getAttribute('data-gg-link-external-indicator')==='true'?'externalExplicit':k==='download'?'download':'internal';
  if(existing?.getAttribute('data-gg-link-mark')!==k||existing?.getAttribute('data-gg-link-appearance')!==appearance){existing?.remove();anchor.append(mark(anchor.ownerDocument,k,appearance))}
  anchor.classList.add('gg-link');anchor.setAttribute('data-gg-link-kind',k);
 }
 function candidates(doc,scope){
  const selectors=['.md-body a[href]:not(.md-fn-ref a)','.repo-origin[href]','#settings a[href]','#search a[href]'];
  const excluded='.gg-action,.gg-choice,.word,.gg-task-row,.gg-byline,.btn,.pill,.support-action,.platform-action,.platform-alt,.brand-index-link,.task-destination,.logo,.header-brand,.resource-action,[role=button],[role=tab],[aria-current=page]';
  return [...doc.querySelectorAll(selectors.join(','))].filter(a=>{
   if(a.matches(excluded)||a.closest('nav:not(.footer-bottom),[data-gg-link-exempt],#support,#purchase,.payment-card'))return false;
   if(!a.textContent.trim()||a.querySelector('img,picture,canvas,svg:not([data-gg-link-mark])'))return false;
   return true;
  });
 }
 function install(doc){
  const scope=doc.body?.getAttribute('data-gg-link-policy');if(scope!=='product')return;
  const apply=()=>candidates(doc,scope).forEach(a=>{attach(a);if(scope==='product'&&a.matches('.repo-origin')&&a.classList.contains('gg-link'))a.querySelectorAll('.repo-origin-arrow[aria-hidden=true]').forEach(e=>e.remove())});apply();
  // Owned route content may be localized or rendered after startup; never mutate href, target, behavior or labels.
  let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;apply()})}).observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['href','data-gg-link-external-indicator']});
 }
 if(typeof module!=='undefined')module.exports={kind,paths};else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>install(document),{once:true});else install(document);
})();
