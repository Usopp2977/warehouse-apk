import {open,seed,t,end} from './base.mjs';
const txt=(p,s='#view')=>p.evaluate(s=>document.querySelector(s)?.innerText||'',s);const W=(p,n=200)=>p.waitForTimeout(n);
const act=(p,a,x='')=>p.click(`[data-act="${a}"]${x}`,{timeout:4000});
const d=seed();d['plans/P1']={name:'一樓',w:1000,h:700,bg:false,shapes:[{id:'a',type:'loc',x:50,y:50,w:200,h:100,loc:'RM-A01-1',label:'RM-A01-1'},{id:'b',type:'loc',x:350,y:50,w:200,h:100,loc:'FG-01',label:'FG-01'}]};
let p=await open(d);
// 掃碼後的零件頁
await p.evaluate(()=>A.openCheck({pn:'BRG-6204',loc:'RM-A01-1'}));await W(p);
let v=await txt(p,'#check');t('check acts',/入庫/.test(v)&&/出庫/.test(v)&&/移庫/.test(v)&&/編輯資料/.test(v),v);
await act(p,'chkMove','[data-t="transfer"]');await W(p);t('chkMove',await p.evaluate(()=>S.tab==='move'&&S.mtype==='transfer'&&S.form.xpn==='BRG-6204'&&S.form.xloc==='RM-A01-1'&&!S.chk));
await p.evaluate(()=>A.openCheck({pn:'BRG-6204',loc:'RM-A01-1'}));await W(p);await act(p,'chkMove','[data-t="in"]');await W(p);t('chk in',await p.evaluate(()=>S.mtype==='in'&&S.form.spn==='BRG-6204'&&S.form.sloc==='RM-A01-1'));
await p.evaluate(()=>A.openCheck({pn:'BRG-6204',loc:'RM-A01-1'}));await W(p);await p.click('#check [data-act="editItem"]');await W(p);t('chk edit',await p.evaluate(()=>S.tab==='items'&&S.editItem==='BRG-6204'&&!S.chk));
// 平面圖選儲位
for(const [setup,target,get] of [["A.openMove({t:'in'})",'sloc','S.form.sloc'],["A.openMove({pn:'BRG-6204',t:'transfer'})",'xto','S.form.xto'],["A.openAsm({pn:'SF-10'})",'asloc','S.asm.loc']]){
 await p.evaluate(s=>eval(s),setup);await W(p);const b=await p.$(`[data-act="mapPick"][data-t="${target}"]`);t('map btn '+target,!!b);if(!b)continue;await b.click();await W(p);
 await p.evaluate(()=>A.mapSel({id:'b',loc:'FG-01'}));await W(p);t('map pick '+target,(await p.evaluate(g=>eval(g),get))==='FG-01',await p.evaluate(g=>eval(g),get))}
// 掃碼填欄
for(const [m,g] of [['spn','S.form.spn'],['xpn','S.form.xpn'],['aout','S.asm.out']]){await p.evaluate(m=>{if(m==='spn')A.openMove({t:'in'});else if(m==='xpn')A.openMove({t:'out'});else A.openAsm({});A.qrScan({mode:m});qrDone(itemOf('BRG-6204'))},m);await W(p);t('qr '+m,(await p.evaluate(g=>eval(g),g))==='BRG-6204')}
// 打條碼會換成料號
await p.evaluate(()=>A.openMove({t:'out'}));await W(p);await p.fill('#x-pn','4710001112223');await p.press('#x-pn','Tab');await W(p);t('barcode→pn',await p.inputValue('#x-pn')==='BRG-6204',await p.inputValue('#x-pn'));
t('two locs need pick',(await p.evaluate(()=>S.form.xloc||''))==='');await act(p,'pickFrom','[data-loc="RM-A02-1"]');await p.fill('#x-qty','1');await W(p);await act(p,'submitMove');await W(p,400);t('picked loc used',await p.evaluate(()=>S.stock.find(s=>s.pn==='BRG-6204'&&s.loc==='RM-A02-1').qty===35));
// 整櫃搬走、核對
await p.evaluate(()=>A.goVerify({loc:'RM-A01-1'}));await W(p);await act(p,'bulkOpen');await W(p);await p.fill('#xo input','FG-01');await act(p,'bulkGo');await W(p,500);t('bulk',await p.evaluate(()=>S.stock.filter(s=>s.loc==='FG-01').length===2));
// 異動頁：紀錄、清除兩段確認
await p.evaluate(()=>A.tab({tab:'move',mt:'in'}));await W(p);t('moves here',/近期異動/.test(await txt(p)));await p.evaluate(()=>document.querySelectorAll('details').forEach(d=>d.open=true));await act(p,'delAllMoves');await W(p);t('clear needs 2nd tap',await p.evaluate(()=>S.moves.length>0&&S.confirm==='mall'));
t('fold stays open',await p.evaluate(()=>!!document.querySelector('[data-fold="mvclr"][open]')));
// 停用、刪除、重新啟用
await p.evaluate(()=>A.editItem({id:'FG-1'}));await W(p);await p.evaluate(()=>document.querySelectorAll('details').forEach(d=>d.open=true));await act(p,'itemOff');await W(p,1100);if(await p.evaluate(()=>!!S.editItem))await act(p,'itemOff');await W(p,400);t('off',await p.evaluate(()=>isOff(itemOf('FG-1'))));
await p.evaluate(()=>A.tab({tab:'items'}));await W(p);await act(p,'toggleOff');await W(p);t('show off',/FG-1/.test(await txt(p)));
// 窄螢幕不破版
for(const w of [320,360]){await p.setViewportSize({width:w,height:700});for(const n of ['find','move','count','items','setup']){await p.click(`#tabs [data-tab="${n}"]`);await W(p,60);const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);t(`overflow ${w} ${n}`,o<=0,o)}
 for(const e of ["A.newItem();S.form.mtypeSel='成品';S.form.mbom=[{pn:'AX-100',qty:'2'}];render()","A.openAsm({pn:'SF-10'})","A.openMove({pn:'BRG-6204',t:'transfer'})","A.goVerify({loc:'RM-A02-1'})"]){await p.evaluate(e=>eval(e),e);await W(p,60);const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);t(`overflow ${w} ${e.slice(0,20)}`,o<=0,o)}}
t('errs',!p.errs.length,p.errs);
// 沒有儲位、沒有 meta 的舊資料也開得起來
p=await open({'items/x':{pn:'X'},'stock/X__Q':{pn:'X',loc:'Q',qty:1},'moves/z':{type:'out',pn:'X',loc:'Q',qty:1,at:1},'counts/c':{pn:'X',loc:'Q',qty:1,at:1,status:'approved'}});
for(const n of ['move','count','items','setup','find']){await p.click(`#tabs [data-tab="${n}"]`);await W(p,60)}await p.fill('#f-q','X');await W(p);t('sparse old data',!p.errs.length&&/X/.test(await txt(p)),p.errs);
await end();
