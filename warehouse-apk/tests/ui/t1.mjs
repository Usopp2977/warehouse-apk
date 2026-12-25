import {open,seed,t,end} from './base.mjs';
const st=(p,pn,loc)=>p.evaluate(([a,b])=>(S.stock.find(s=>s.pn===a&&s.loc===b)||{}).qty,[pn,loc]);
const txt=(p,s='#view')=>p.evaluate(s=>document.querySelector(s)?.innerText||'',s);
const act=(p,a,x='')=>p.click(`[data-act="${a}"]${x}`);
const W=(p,n=200)=>p.waitForTimeout(n);
const tab=async(p,n)=>{await p.click(`#tabs [data-tab="${n}"]`);await W(p,80)};
const p=await open(seed());
t('tabs',(await txt(p,'#tabs')).replace(/\s+/g,' ')==='查找 異動 盤點 物料 設定',await txt(p,'#tabs'));
let v=await txt(p);
t('todo low',/低庫存/.test(v)&&/20 \/ 50/.test(v),v);t('todo stale',/久未核對/.test(v)&&/RM-A01-1/.test(v));
t('web without key hides photo',!/拍照找料號/.test(v));
t('no old labels',!/收存|主檔/.test(v));
// part card buttons
await p.fill('#f-q','AX');await W(p);v=await txt(p);
t('card 3 acts',(await p.$$('.acts .btn')).length>=3);t('no 淘汰移除 on card',!/淘汰移除/.test(v));
await act(p,'openMove','[data-pn="AX-100"][data-t="out"]');await W(p);
t('out page',await p.evaluate(()=>S.tab==='move'&&S.mtype==='out'&&S.form.xpn==='AX-100'));
t('single loc auto',(await p.evaluate(()=>S.form.xloc))==='RM-A01-1',await p.evaluate(()=>S.form.xloc));
await p.fill('#x-qty','5');await W(p,100);t('preview',/20.*15/.test(await txt(p)),await txt(p));
await act(p,'submitMove');await W(p,400);
t('out done',await st(p,'AX-100','RM-A01-1')===15);t('done card',/出庫完成/.test(await txt(p)));
await act(p,'doneClose');await W(p);
// too much
await p.fill('#x-pn','AX-100');await W(p,100);await p.fill('#x-qty','999');await W(p,100);
{const b=await p.$('[data-act="submitMove"]');if(!(await b.isDisabled()))await b.click();await W(p,300)}
t('no negative',await st(p,'AX-100','RM-A01-1')===15);
// transfer
await p.click('[data-act="mtype"][data-v="transfer"]');await W(p);
t('carry pn',await p.inputValue('#x-pn')==='AX-100');
await p.fill('#x-qty','3');await p.fill('#x-to','RM-A02-1');await W(p,100);await act(p,'submitMove');await W(p,400);
t('transfer',await st(p,'AX-100','RM-A01-1')===12&&await st(p,'AX-100','RM-A02-1')===3);
// store known + focus preserved
await tab(p,'move');await p.evaluate(()=>A.openMove({t:'in'}));await W(p,100);
await p.fill('#s-pn','AX-100');await W(p,100);t('new fields hidden',await p.evaluate(()=>$('#s-new').hidden));
await p.fill('#s-qty','4');await p.fill('#s-loc','RM-A01-1');await act(p,'store');await W(p,400);
t('in done no ask',await st(p,'AX-100','RM-A01-1')===16&&/入庫完成/.test(await txt(p)),await txt(p));
// store unknown asks
await act(p,'doneClose');await W(p);
await p.fill('#s-pn','zz-9');await W(p,100);t('new fields shown',!(await p.evaluate(()=>$('#s-new').hidden)));
await p.fill('#s-nm','新件');await p.fill('#s-qty','7');await p.fill('#s-loc','NEW-1');await act(p,'store');await W(p,300);
v=await txt(p,'#xo');t('ask',/主檔沒有這個料號，要新增嗎？/.test(v)&&/ZZ-9/.test(v),v);
t('nothing yet',await p.evaluate(()=>!S.items.some(i=>i.pn==='ZZ-9')&&!S.locs.some(l=>l.code==='NEW-1')));
await act(p,'askNo');await W(p);t('ask no',await p.evaluate(()=>!S.items.some(i=>i.pn==='ZZ-9'))&&await p.inputValue('#s-qty')==='7');
await act(p,'store');await W(p,600);await act(p,'askYes');await W(p,400);
t('ask yes',await st(p,'ZZ-9','NEW-1')===7&&await p.evaluate(()=>S.items.some(i=>i.pn==='ZZ-9'&&i.name==='新件')));
t('one-shot ok flag',await p.evaluate(()=>!S.askOK));
// off part
await act(p,'doneClose');await W(p);await p.fill('#s-pn','OLD-1');await p.fill('#s-qty','1');await p.fill('#s-loc','FG-01');await act(p,'store');await W(p,300);
t('off blocked',await st(p,'OLD-1','FG-01')===undefined);
// no part no.
await p.fill('#s-pn','');await p.fill('#s-nm','藍色小零件');await p.fill('#s-qty','2');await act(p,'store');await W(p,300);
t('noPn ask',/沒有料號/.test(await txt(p,'#xo')));await W(p,600);await act(p,'askYes');await W(p,400);t('noPn stored',await p.evaluate(()=>S.items.some(i=>i.name==='藍色小零件')));
// make with BOM
await p.evaluate(()=>A.openAsm({pn:'SF-10'}));await W(p);
await p.fill('#as-qty','2');await W(p,150);
if(await p.$('#as-loc'))await p.fill('#as-loc','FG-01');await W(p,150);
t('typing keeps focus',await p.evaluate(()=>document.activeElement.id==='as-loc'));
await act(p,'asmGo');await W(p,500);
t('made',await st(p,'SF-10','FG-01')===2,await txt(p));t('made done',/生產入庫完成/.test(await txt(p)));
t('parts deducted',await p.evaluate(()=>totOf('AX-100')===17&&totOf('BRG-6204')===152),await p.evaluate(()=>[totOf('AX-100'),totOf('BRG-6204')]));
// make unknown product, manual rows
await p.evaluate(()=>A.openAsm({}));await W(p);await p.fill('#as-out','NEWP-1');await p.press('#as-out','Tab');await W(p,200);
v=await txt(p);const rowIn=await p.$('[id^="ar-0-pn"]');t('manual rows',!!rowIn,v);
if(rowIn){await p.fill('#as-name','新產品').catch(()=>{});await p.fill('#ar-0-pn','AX-100');await p.press('#ar-0-pn','Tab');await W(p,150);
 const L=await p.$('#ar-0-loc');if(L){const tag=await L.evaluate(e=>e.tagName);if(tag==='SELECT')await p.selectOption('#ar-0-loc','RM-A01-1');else await p.fill('#ar-0-loc','RM-A01-1')}
 await p.fill('#as-loc','FG-01');await act(p,'asmGo');await W(p,300);t('make asks',/要新增嗎/.test(await txt(p,'#xo')),await txt(p,'#xo')+'|'+await txt(p,'#toast'));
 if(await p.$('[data-act="askYes"]')){await W(p,600);await act(p,'askYes');await W(p,500);t('make new',await st(p,'NEWP-1','FG-01')===1&&await p.evaluate(()=>totOf('AX-100')===16))}}
// BOM 出庫
await p.evaluate(()=>A.openMove({pn:'SF-10',t:'out',bom:1}));await W(p);await p.fill('#x-qty','1');await W(p,150);await act(p,'submitMove');await W(p,500);
t('bom out',await p.evaluate(()=>totOf('AX-100')===15&&totOf('SF-10')===2)&&/BOM 出庫完成/.test(await txt(p)),await txt(p));
// items: new with BOM
await tab(p,'items');v=await txt(p);t('off hidden',!/OLD-1/.test(v.split('顯示')[0]));t('set bom btn',/設定 BOM/.test(v));
await act(p,'newItem');await W(p);await p.fill('#m-pn','FG-9');await p.fill('#m-name','泵浦');await p.selectOption('#m-type','成品');await W(p,150);
await act(p,'bomAdd');await W(p,150);await p.fill('#bom-0','ax-100');await p.fill('#bomq-0','3');
t('bom hint',/傳動軸/.test(await txt(p,'[data-bomn="0"]')));
await act(p,'bomAdd');await W(p,150);await p.fill('#bom-1','NOPE');await act(p,'addItem');await W(p,300);
t('bad bom blocked',await p.evaluate(()=>!S.items.some(i=>i.pn==='FG-9')));
await p.fill('#bom-1','BRG-6204');await act(p,'addItem');await W(p,400);
t('new w bom',await p.evaluate(()=>JSON.stringify(itemOf('FG-9')?.bom))==='[{"pn":"AX-100","qty":3},{"pn":"BRG-6204","qty":1}]',await p.evaluate(()=>JSON.stringify(itemOf('FG-9'))));
t('back to list',await p.evaluate(()=>S.tab==='items'&&!S.newItem));
// raw type ignores BOM editor
await act(p,'newItem');await W(p);await p.selectOption('#m-type','原物料');await W(p);t('raw no bom',!(await p.$('#bom-ed')));
await p.fill('#m-pn','AX-100');await act(p,'addItem');await W(p,300);t('dup blocked',await p.evaluate(()=>S.newItem&&S.items.filter(i=>i.pn==='AX-100').length===1));
// set BOM from card, returns to find
await tab(p,'find');await p.fill('#f-q','FG-1');await W(p);await act(p,'editItem','[data-b="1"]');await W(p,200);
t('focus bom',await p.evaluate(()=>document.activeElement.id==='bom-0'));
await p.fill('#bom-0','SF-10');await act(p,'saveItem');await W(p,500);
t('bom saved',await p.evaluate(()=>itemOf('FG-1').bom[0].pn==='SF-10'));t('returned',await p.evaluate(()=>S.tab==='find'&&S.form.q==='FG-1'));
t('btn gone',!(await p.$('[data-act="editItem"][data-b="1"]')));
// edit other fields + rename keeps BOM & stock
await p.evaluate(()=>A.editItem({id:itemOf('SF-10').id}));await W(p);await p.evaluate(()=>document.querySelectorAll('details').forEach(d=>d.open=true));
await p.fill('#ei-min','9');await p.fill('#ei-own','陳課長');await p.fill('#ei-new','SF-11').catch(e=>t('ei-new',0));await act(p,'saveItem');await W(p,300);
await W(p,600);t('rename',await p.evaluate(()=>!!itemOf('SF-11')&&!itemOf('SF-10')&&itemOf('SF-11').minQty===9&&itemOf('SF-11').owner==='陳課長'&&itemOf('SF-11').bom.length===2&&totOf('SF-11')===2),await p.evaluate(()=>JSON.stringify([S.items.map(i=>i.pn),itemOf('SF-11')])));
t('bom ref renamed',await p.evaluate(()=>itemOf('FG-1').bom[0].pn)==='SF-11');
// cycle blocked
await p.evaluate(()=>A.editItem({id:itemOf('SF-11').id,b:'1'}));await W(p);await p.fill('#bom-0','FG-1');await act(p,'saveItem');await W(p,300);t('cycle blocked',await p.evaluate(()=>itemOf('SF-11').bom[0].pn==='AX-100'));
await p.evaluate(()=>A.itemBack());
// count
await tab(p,'count');await p.click('.chip[data-loc="RM-A01-1"]');await W(p);await act(p,'locOk').catch(()=>{});await W(p,300);
v=await txt(p);t('count page',/今天核對進度/.test(v),v);
// settings
await tab(p,'setup');for(const k of ['locs','plan','backup','trash','members','sync','pq','days','ai','reset']){await p.click(`[data-act="openSet"][data-v="${k}"]`);await W(p,80);t('set '+k,await p.evaluate(()=>document.querySelector('.pagehead')&&!/undefined/.test($('#view').innerText)));await act(p,'setBack');await W(p,50)}
t('no js errors',!p.errs.length,p.errs);
// text sweep
const all=await p.evaluate(()=>GUIDE.map(g=>g.t+g.b.join()+(g.note||'')).join());t('guide clean',!/收存|Claude|核對」分頁/.test(all));
for(let i=0;i<await p.evaluate(()=>GUIDE.length);i++){const ok=await p.evaluate(i=>{const c=GUIDE[i];if(!c.tab)return true;A.guideTry({i});return S.tab===c.tab&&(!c.set||S.set===c.set)&&(!c.mt||S.mtype===c.mt)},i);t('guide '+i,ok)}
t('no js errors 2',!p.errs.length,p.errs);
await end();
