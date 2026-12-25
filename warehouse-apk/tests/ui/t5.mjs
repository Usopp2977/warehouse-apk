/* 12 項修正：每項至少一個測試，在修正前的版本要失敗 */
import {open,seed,t,end} from './base.mjs';
const W=(p,n=150)=>p.waitForTimeout(n);
const A=(p,a,d={})=>p.evaluate(([a,d])=>{A[a](d)},[a,d]);
const txt=(p,s='#view')=>p.evaluate(s=>document.querySelector(s)?.innerText||'',s);
const st=(p,pn,loc)=>p.evaluate(([a,b])=>S.stock.find(s=>s.pn===a&&s.loc===b)?.qty,[pn,loc]);
const yes=async p=>{await W(p,600);if(await p.$('[data-act="askYes"]')){await p.click('[data-act="askYes"]');await W(p,500);return true}return false};
const dbl=async(p,s,gap=120)=>{const h=await p.$(s);await h.evaluate(e=>e.scrollIntoView({block:'center'}));const b=await h.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;await p.mouse.click(x,y);await W(p,gap);await p.mouse.click(x,y);await W(p,600)};
const sec=async(n,f)=>{const only=process.env.ONLY;if(only&&!n.startsWith(only))return;try{await f()}catch(e){t(n+' 沒跑完',false,e.message.split('\n')[0])}};
let p;

await sec('1 連點',async()=>{
  p=await open(seed());await A(p,'tab',{tab:'setup',set:'locs'});await W(p);
  const s='[data-act="delLoc"][data-id="FG-01"]';await dbl(p,s);t('1 快速點兩下不會刪儲位',await p.evaluate(()=>S.locs.some(l=>l.code==='FG-01')));
  await W(p,900);await p.click(s);await W(p,400);t('1 停一秒再點就會刪',await p.evaluate(()=>!S.locs.some(l=>l.code==='FG-01')&&S.trash.length===1));
await A(p,'delLoc',{id:'RM-A01-1'});await W(p,1100);await A(p,'delLoc',{id:'RM-A01-1'});await W(p);t('1 有庫存的儲位不給刪',await p.evaluate(()=>S.locs.some(l=>l.code==='RM-A01-1')));
});
await sec('2 回收區',async()=>{
  p=await open(seed());await p.evaluate(async()=>{S.confirm='iAX-100';await A.delItem({id:'AX-100'})});await yes(p);await W(p,300);
  t('2 料號進回收區',await p.evaluate(()=>!itemOf('AX-100')&&S.trash.length===1&&totOf('AX-100')===0));
  await p.evaluate(async()=>{await db.doc('items/AX-100').set({pn:'AX-100',name:'新名字',type:'原物料'});await stockPost('in',[{ops:[{pn:'AX-100',loc:'RM-A01-1',d:5}],moves:[]}]);await db.doc('stock/tmp').set({pn:'x',loc:'x',qty:0})});await W(p,300);
  await p.evaluate(()=>{A.trashRestore({id:S.trash[0].id})});const asked=await yes(p);
  t('2 主檔又有同料號時先問',asked);t('2 不蓋掉新名字，庫存用加的',await p.evaluate(()=>itemOf('AX-100').name==='新名字'&&totOf('AX-100')===25),await p.evaluate(()=>[itemOf('AX-100').name,totOf('AX-100')]));
  await p.evaluate(async()=>{S.confirm='iBRG-6204';await A.delItem({id:'BRG-6204'})});await yes(p);await p.evaluate(async()=>{await db.doc('locations/RM-A02-1').delete()});await W(p,300);
  await p.evaluate(()=>{const id=S.trash[0].id;A.trashRestore({id})});await yes(p);t('2 儲位不在了會補建',await p.evaluate(()=>S.locs.some(l=>l.code==='RM-A02-1')&&totOf('BRG-6204')===156));
  /* 以前版本放進去的 */
  await p.evaluate(()=>db.doc('trash/old').set({kind:'item',label:'OLDP 舊',at:Date.now(),by:'甲',docs:[{p:'items/OLDP',d:{pn:'OLDP',name:'舊',type:'原物料'}},{p:'stock/OLDP__FG-01',d:{pn:'OLDP',loc:'FG-01',qty:6,since:5}}]}));await W(p,300);await A(p,'trashRestore',{id:'old'});await W(p,400);t('2 以前刪的照樣能還原',await p.evaluate(()=>!!itemOf('OLDP')&&totOf('OLDP')===6));
});
await sec('3 改料號',async()=>{
  const d=seed();d['items/AX-100'].barcode='999';d['counts/c1']={pn:'AX-100',loc:'RM-A01-1',qty:19,status:'pending',at:1,by:'甲'};p=await open(d);
  await p.evaluate(()=>{const real=db.cloud;db.cloud=true;Object.defineProperty(navigator,'onLine',{get:()=>false,configurable:true});A.editItem({id:'AX-100'});S.form.einew='AX-9';A.saveItem({id:'AX-100'});db.cloud=real});await W(p,400);
  t('3 沒網路就不改料號，也不留空料號',await p.evaluate(()=>!itemOf('AX-9')&&!!itemOf('AX-100')&&totOf('AX-100')===20),await p.evaluate(()=>S.items.map(i=>i.pn)));
  await p.evaluate(()=>{delete navigator.onLine;A.editItem({id:'AX-100'});S.form.einew='AX-9';A.saveItem({id:'AX-100'})});await W(p,600);
  t('3 有網路改料號：庫存、BOM、盤點、舊標籤都跟著',await p.evaluate(()=>totOf('AX-9')===20&&!itemOf('AX-100')&&itemOf('SF-10').bom[0].pn==='AX-9'&&S.counts[0].pn==='AX-9'&&itemOf('AX-9').was.includes('AX-100')&&itemOf('AX-9').minQty===50));
});
await sec('4 補送',async()=>{
  p=await open(seed());const r=await p.evaluate(async()=>{
    if(typeof pqCheck!=='function')return null;const snap=(e,d)=>({exists:e,data:()=>d});const cloud={items:{'AX-NEW':{pn:'AX-NEW',was:['AX-OLD']}},locations:{'FG-01':{code:'FG-01'}},requests:{}};
    const col=n=>({doc:i=>({get:async()=>snap(!!cloud[n]?.[i],cloud[n]?.[i])}),where:(f,o,v)=>({get:async()=>({docs:Object.values(cloud[n]||{}).filter(x=>o==='=='?x[f]===v:(x[f]||[]).includes(v)).map(x=>snap(true,x))})})});
    db.root={collection:col};db.fs={waitForPendingWrites:async()=>{}};const mk=pn=>({label:pn+' 入庫',known:[pn],jobs:[{rid:'r1',ops:[{pn,loc:'FG-01',d:3}],moves:[{pn,qty:3}]}]});
    const a=mk('AX-OLD');await pqCheck(a);let e='';try{await pqCheck(mk('GONE'))}catch(x){e=x.message}return [a.jobs[0].ops[0].pn,a.jobs[0].moves[0].pn,e]});
  t('4 補送前發現料號改名，改記到新料號',!!r&&r[0]==='AX-NEW'&&r[1]==='AX-NEW',r);t('4 料號被刪掉就停下來說明',!!r&&/GONE/.test(r[2]),r);
});
await sec('5 貼上',async()=>{
  p=await open(seed());await p.evaluate(()=>{A.tab({tab:'items'});S.form.bulk='料號\t品名\nSF-10\t新軸組\nNEW-9\t新件';A.importItems()});await W(p,300);
  t('5 先預覽再寫入',await p.evaluate(()=>!!S.ask&&!itemOf('NEW-9')));await yes(p);
  t('5 沒貼的欄位不動、標題列不當料號',await p.evaluate(()=>itemOf('SF-10').type==='半成品'&&itemOf('SF-10').bom.length===2&&itemOf('SF-10').name==='新軸組'&&!!itemOf('NEW-9')&&!itemOf('料號')),await p.evaluate(()=>S.items.map(i=>[i.pn,i.name,i.type])));
});
await sec('6 自己選零件',async()=>{
  p=await open(seed());await p.evaluate(()=>{A.openAsm({});S.asm.out='SF-10';asmFillOut(S.asm)});t('6 已有 BOM 時不預先勾「記成 BOM」',await p.evaluate(()=>!S.asm.save));
  await p.evaluate(()=>{S.asm.out='FG-1';asmFillOut(S.asm)});t('6 還沒有 BOM 時照舊預先勾',await p.evaluate(()=>S.asm.save===true));
});
await sec('7 平面圖',async()=>{
  p=await open(seed());await A(p,'tab',{tab:'setup',set:'plan'});await W(p);await p.click('[data-act="newPlan"]');await W(p,400);t('7 新增平面圖不當掉',await p.evaluate(()=>S.tab==='setup'&&S.set==='plan'&&S.plans.length===1&&!!$('#plan-svg'))&&!p.errs.length,p.errs);
});
await sec('8 櫃位圖',async()=>{
  const d=seed();d['plans/p1']={name:'一樓',w:1000,h:700,bg:false,shapes:[{id:'s1',type:'loc',loc:'A櫃',x:1,y:1,w:200,h:200,cab:'c1'}]};d['plans/c1']={name:'A櫃',w:1000,h:700,bg:false,isCab:true,parent:'p1',parentShape:'s1',shapes:[{id:'k',type:'loc',loc:'A櫃-1',x:1,y:1,w:9,h:9}]};
  p=await open(d);const go=()=>p.evaluate(()=>{A.tab({tab:'setup'});S.set='plan';S.planId=S.plEdit='p1';S.selShape='s1';render()});
  for(const act of ['ppDel','cabRm']){await go();await W(p);await p.evaluate(a=>{A[a]({})},act);await W(p,1100);await p.evaluate(a=>{A[a]({})},act);await W(p,500);
    t('8 '+act+' 後櫃位圖在回收區',await p.evaluate(()=>S.trash.length===1&&S.trash[0].kind==='cab'&&S.plans.length===1));
    await p.evaluate(()=>{if(S.trash[0])A.trashRestore({id:S.trash[0].id})});await W(p,500);t('8 '+act+' 還原後掛回原本那格',await p.evaluate(()=>{const a=S.plans.find(x=>x.id==='p1'),s=a.shapes.find(x=>x.loc==='A櫃');return !!s&&s.cab==='c1'&&S.plans.some(x=>x.id==='c1'&&x.shapes.length===1)&&!S.trash.length}))}
});
await sec('9 提醒',async()=>{
  const d=seed();d['items/AX-100'].barcode='999';p=await open(d);
  await A(p,'delItem',{id:'AX-100'});await W(p);t('9 刪 BOM 用到的料號會提醒',/BOM 在用/.test(await txt(p,'#xo'))&&/SF-10/.test(await txt(p,'#xo')));await p.evaluate(()=>{S.ask=null;S.confirm=null;render()});
  await p.evaluate(()=>{A.editItem({id:'AX-100'});S.form.einew='SF-10';A.saveItem({id:'AX-100'})});await W(p,300);await p.evaluate(()=>{A.saveItem({id:'AX-100'})});await W(p,400);t('9 零件不能併進用到它的成品',await p.evaluate(()=>!!itemOf('AX-100')&&!bomOf(itemOf('SF-10')).some(b=>b.pn==='SF-10')));
  await p.evaluate(()=>{A.editItem({id:'AX-100'});S.form.einew='OLD-1';A.saveItem({id:'AX-100'})});await W(p,300);t('9 併到停用的料號會提醒',/停用/.test(await txt(p,'#xo')));await p.evaluate(()=>{S.ask=null;render()});
  await p.evaluate(()=>{A.editItem({id:'AX-100'});S.form.einew='BRG-6204';A.saveItem({id:'AX-100'})});if(!await yes(p)){await p.evaluate(()=>{A.saveItem({id:'AX-100'})});await W(p,500)}
  t('9 合併後兩邊的條碼都在',await p.evaluate(()=>/4710001112223/.test(itemOf('BRG-6204').barcode)&&/999/.test(itemOf('BRG-6204').barcode)&&totOf('BRG-6204')===176),await p.evaluate(()=>itemOf('BRG-6204').barcode));
});
await sec('10 小問題',async()=>{
  p=await open(seed());await A(p,'openMove',{pn:'AX-100',t:'in'});await W(p);await p.fill('#s-qty','3');await p.fill('#s-loc','ZZ-1');await p.click('[data-act="store"]');await W(p,300);
  t('10 沒建過的儲位先問',/儲位 ZZ-1 還沒建立/.test(await txt(p,'#xo')));await yes(p);t('10 按新增後一起建好',await st(p,'AX-100','ZZ-1')===3&&await p.evaluate(()=>S.locs.some(l=>l.code==='ZZ-1')));
  await A(p,'openMove',{pn:'AX-100',t:'in'});await W(p);await p.fill('#s-qty','99999999');await p.fill('#s-loc','ZZ-1');await p.click('[data-act="store"]');await W(p,300);t('10 數量多打擋下',await st(p,'AX-100','ZZ-1')===3);
  const big5=Buffer.concat([Buffer.from('b8c6b8b9','hex'),Buffer.from(';'),Buffer.from('ab7ea657','hex'),Buffer.from('\r\nC-1;'),Buffer.from('b662a9d3','hex'),Buffer.from('\r\n')]);
  await A(p,'tab',{tab:'setup',set:'backup'});await W(p);await p.setInputFiles('#d-csv',{name:'a.csv',mimeType:'text/csv',buffer:big5});await W(p,500);t('10 舊版 Excel 的 CSV（Big5、分號）讀得對',/軸承/.test(await txt(p)),(await txt(p)).slice(0,300));
  await p.evaluate(()=>{S.me={name:'丙',role:'viewer'};A.tab({tab:'items'})});await W(p);t('10 唯讀看不到新增、編輯',await p.evaluate(()=>![...document.querySelectorAll('[data-act="newItem"],[data-act="editItem"]')].some(e=>e.offsetParent)&&/唯讀帳號/.test($('#view').innerText)));
  for(const [w,k] of [[360,1.6],[320,1.3]]){p=await open(seed());await p.setViewportSize({width:w,height:740});const over=await p.evaluate(k=>{document.querySelectorAll('header,header *').forEach(e=>{e.dataset.fs=parseFloat(getComputedStyle(e).fontSize)});document.querySelectorAll('header,header *').forEach(e=>e.style.fontSize=e.dataset.fs*k+'px');return $('#who').getBoundingClientRect().right-innerWidth},k);t(`10 字放大 ${k} 倍、寬 ${w}：操作人沒被切到`,over<=0,over)}
});
await sec('11 重複送出',async()=>{
  const slow=p=>p.evaluate(()=>{const f=txLocal;txLocal=async j=>{await new Promise(r=>setTimeout(r,400));return f(j)}});
  p=await open(seed());await slow(p);await A(p,'openMove',{pn:'BRG-6204',t:'out',loc:'RM-A01-1'});await W(p);await p.fill('#x-qty','5');await dbl(p,'[data-act="submitMove"]');await W(p,900);t('11 出庫連點只扣一次',await st(p,'BRG-6204','RM-A01-1')===115,await st(p,'BRG-6204','RM-A01-1'));
  p=await open(seed());await slow(p);await A(p,'openMove',{pn:'BRG-6204',t:'in'});await W(p);await p.fill('#s-qty','5');await p.fill('#s-loc','FG-01');const b=await p.$('[data-act="store"]');await b.evaluate(e=>{e.scrollIntoView({block:'center'});e.click()});await W(p,280);t('11 送出時顯示處理中',/處理中/.test(await p.evaluate(()=>$('[data-act="store"]')?.textContent||'')));await p.evaluate(()=>$('[data-act="store"]')?.click());await W(p,1500);t('11 入庫連點只加一次',await st(p,'BRG-6204','FG-01')===5);
});
await sec('12 QR',async()=>{
  p=await open(seed());t('12 短代碼的 QR 至少 25 格',await p.evaluate(()=>mkQr('whs:P:A').getModuleCount()>=25&&mkQr('whs:P:AX-100').getModuleCount()>=25&&mkQr('whs:P:'+'A'.repeat(60)).getModuleCount()>25));
});
await sec('同類 備份',async()=>{
  p=await open(seed());const f=JSON.stringify(await p.evaluate(async()=>{let r;const s=saveFile;saveFile=(n,x)=>{r=x};await exportAll();saveFile=s;return JSON.parse(r)}));
  await p.evaluate(()=>db.doc('stock/AX-100__RM-A01-1').update({qty:77}));await W(p,200);await A(p,'tab',{tab:'setup',set:'backup'});await W(p);await p.setInputFiles('#d-imp',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(f)});await W(p,400);await p.click('[data-act="dApply"][data-mode="merge"]');await W(p,400);
  t('同類 匯入舊備份先問，不直接蓋掉現在庫存',/20/.test(await txt(p,'#xo'))&&await st(p,'AX-100','RM-A01-1')===77,await txt(p,'#xo'));await yes(p);await W(p,900);t('同類 按「用備份蓋掉」才改回',await st(p,'AX-100','RM-A01-1')===20);
});
await end();
