import chromium from '@sparticuz/chromium';import {chromium as pw} from 'playwright-core';import http from 'http';import fs from 'fs';
const F=process.env.APP||new URL('../../www/index.html',import.meta.url);
export const srv=http.createServer((q,r)=>{if(q.url.startsWith('/index')||q.url==='/'){r.setHeader('content-type','text/html');r.end(fs.readFileSync(F))}else{r.statusCode=404;r.end()}});
await new Promise(r=>srv.listen(0,r));export const URL0=`http://localhost:${srv.address().port}/index.html`;
export const br=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
const D=86400000,now=Date.now();
export const seed=()=>({
 'items/AX-100':{pn:'AX-100',name:'傳動軸',type:'原物料',supplier:'大同五金',owner:'王主任',note:'藍色',minQty:50,defLoc:'RM-A01-1'},
 'items/BRG-6204':{pn:'BRG-6204',name:'深溝軸承',type:'原物料',barcode:'4710001112223'},
 'items/SF-10':{pn:'SF-10',name:'軸組',type:'半成品',bom:[{pn:'AX-100',qty:1},{pn:'BRG-6204',qty:2}]},
 'items/FG-1':{pn:'FG-1',name:'馬達',type:'成品'},
 'items/OLD-1':{pn:'OLD-1',name:'舊件',type:'原物料',active:false},
 'locations/RM-A01-1':{code:'RM-A01-1',zone:'原物料'},'locations/RM-A02-1':{code:'RM-A02-1',zone:'原物料'},'locations/FG-01':{code:'FG-01',zone:'成品'},
 'stock/AX-100__RM-A01-1':{pn:'AX-100',loc:'RM-A01-1',qty:20,since:now-40*D,verifiedAt:now-100*D},
 'stock/BRG-6204__RM-A01-1':{pn:'BRG-6204',loc:'RM-A01-1',qty:120,since:now-30*D},
 'stock/BRG-6204__RM-A02-1':{pn:'BRG-6204',loc:'RM-A02-1',qty:36,since:now-3*D,verifiedAt:now},
 'moves/m1':{type:'in',pn:'AX-100',to:'RM-A01-1',qty:20,at:now-3600e3,by:'Asabulu'},
 'meta/state':{opened:true,openedAt:now-60*D}});
export async function open(data,{native,ls={},init}={}){
  const cx=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:1.5});const pg=await cx.newPage();
  pg.errs=[];pg.on('pageerror',e=>pg.errs.push(e.message));
  await pg.addInitScript(([ls,native])=>{if(!localStorage.getItem('__s'))for(const k in ls)localStorage.setItem(k,ls[k]);localStorage.setItem('__s','1');localStorage.setItem('tourSeen','1');
    if(native)window.Capacitor={isNativePlatform:()=>true,Plugins:{App:{addListener(){},exitApp(){window.__exit=1}},TextOcr:{read:async o=>{window.__ocr=o.data.length;if(window.__lines==='fail')throw {code:'ocr_failed'};return {lines:window.__lines||[]}}}}}},[ls,!!native]);
  if(init)await pg.addInitScript(init);
  await pg.route('**/*',r=>r.request().url().startsWith('http://localhost')||r.request().url().startsWith('blob')?r.continue():r.abort());
  if(data){
    await pg.goto(URL0);await pg.waitForTimeout(400);
    await pg.evaluate(async d=>{await new Promise((ok,no)=>{const q=indexedDB.open('whs');q.onerror=no;q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>{const t=q.result.transaction('kv','readwrite');t.objectStore('kv').put(JSON.stringify(d),'store');t.oncomplete=()=>{q.result.close();ok()}}})},data);
  }
  await pg.goto(URL0);await pg.waitForTimeout(500);return pg;
}
let ok=0,bad=0;export const t=(n,c,x)=>{if(c)ok++;else{bad++;console.log('FAIL',n,x??'')}};
export const end=async()=>{console.log('pass',ok,'fail',bad);await br.close();srv.close();process.exit(bad?1:0)};
