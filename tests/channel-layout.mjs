import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync('site/app.js','utf8');
const fn=name=>{const a=src.indexOf('function '+name+'(');assert.ok(a>=0);return src.slice(a,src.indexOf('\n}',a)+2)};
let edit, focused=false, selected=false;
const input={focus(){focused=true},select(){selected=true}};
const box={querySelectorAll:()=>[],querySelector:()=>({addEventListener:(_,f)=>edit=f})};
const ctx={T:{searchEmpty:'Empty'}, LANG:'zh',ICONS:{search:''},esc:String,blockedAuthors:new Set(),wireWorkTiles(){},$:s=>s==='#searchResults'?box:s==='#searchInput'?input:null};
vm.runInNewContext(['tabStep','channelWindow','paintSearchResults','emptyState'].map(fn).join('\n'),ctx);
let count=0;
for(const widths of [[60,45,75,90,44],[82,100,151,44,80],[155,90,205,72,111]]) {
 for(let w=44;w<=800;w++)for(let i=0;i<widths.length;i++)for(const gap of [0,4,8]){
 const [a,b]=ctx.channelWindow(w,widths,i,gap,44);
 const n=b-a;
 assert.ok(n===0?w<widths[i]+44+gap:a<=i&&i<b);
 assert.ok(widths.slice(a,b).reduce((a,b)=>a+b,0)+Math.max(0,n-1)*gap+(n<widths.length?44+(n?gap:0):0)<=w);
 count++;
 }}
for(const [x,y,result] of [[0,0,0],[31,1,0],[-50,4,1],[50,-5,-1],[60,55,0],[35,90,0]])assert.equal(ctx.tabStep(x,y),result);
for(const [q,tab] of [['python','users'],['python','repos'],['x','repos']]){
 edit=null;focused=selected=false;ctx.paintSearchResults({users:[],items:[]},tab,q);
 assert.match(box.innerHTML,/修改搜索词/);edit();assert.ok(focused&&selected);
}
console.log(count,'width cases, 6 direction cases, 3 edit actions PASS');
