/* 批號：開關、入庫、出庫、移庫、盤點、生產、查找、標籤、備份、回收區、改料號 */
import {open,seed,t,end} from './base.mjs';
const W=(p,n=150)=>p.waitForTimeout(n),SH=process.env.SHOT;
const A=(p,a,d={})=>p.evaluate(([a,d])=>run(a,d,null),[a,d]);
const txt=async(p,s='#view')=>(await p.evaluate(s=>document.querySelector(s)?.innerText||'',s)).replace(/\s+/g,' ');
const lots=(p,pn,loc)=>p.evaluate(([a,b])=>lotsAt(a,b).map(x=>x.n+':'+x.q).join(','),[pn,loc]);
const st=(p,pn,loc)=>p.evaluate(([a,b])=>S.stock.find(s=>s.pn===a&&s.loc===b)?.qty||0,[pn,loc]);
const mv=(p,n=1)=>p.evaluate(n=>[...S.moves].sort((a,b)=>b.at-a.at).slice(0,n),n);
const shot=async(p,n)=>{if(SH)await p.screenshot({path:`${SH}/${n}.png`,fullPage:true})};
const over=p=>p.evaluate(()=>{const w=innerWidth,o=[];document.querySelectorAll('#view *,.panel *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.right>w+1||r.left<-1)&&!e.closest('svg,.tablewrap'))o.push(e.tagName+'.'+e.className+Math.round(r.right))});return [document.documentElement.scrollWidth>w+1?'整頁變寬':'',...o].filter(Boolean).slice(0,4)});
const sec=async(n,f)=>{const only=process.env.ONLY;if(only&&!n.startsWith(only))return;try{await f()}catch(e){t(n+' 沒跑完',false,e.message.split('\n')[0])}};
const D=()=>{const d=seed();d['items/AX-100'].lotOn=true;d['items/BRG-6204'].lotOn=true;d['items/SF-10'].lotOn=true;return d};
const DAY=await (async()=>{const d=new Date(),q=n=>String(n).padStart(2,'0');return q(d.getFullYear()%100)+q(d.getMonth()+1)+q(d.getDate())})();
const inn=async(p,pn,q,lot,loc='RM-A01-1')=>{await A(p,'openMove',{pn,in:'1'});await W(p);await p.fill('#s-qty',String(q));await p.fill('#s-loc',loc);if(lot)await p.fill('#s-lot',lot);await p.click('[data-act="store"]');await W(p,350)};
let p;
await sec('開關',async()=>{
  p=await open(seed());await A(p,'editItem',{id:'AX-100'});await W(p);
  t('編輯頁有批號開關',/要記批號/.test(await txt(p)));
  await p.click('[data-act="lotSw"][data-v="1"]');await W(p);await p.click('[data-act="saveItem"]');await W(p,300);
  t('存成要記批號',await p.evaluate(()=>S.items.find(i=>i.pn==='AX-100').lotOn===true));
  t('現有庫存標成舊批',await lots(p,'AX-100','RM-A01-1')==='舊批:20',await lots(p,'AX-100','RM-A01-1'));
  await A(p,'tab',{tab:'find'});await p.fill('#f-q','AX-100');await W(p,400);t('查找看得到舊批',/批號：舊批 20/.test(await txt(p)),await txt(p));
  await A(p,'editItem',{id:'BRG-6204'});await W(p);t('別的料號沒被打開',await p.evaluate(()=>!S.form.eilot));
  await A(p,'itemBack');await A(p,'editItem',{id:'AX-100'});await W(p);t('再編輯還是打開的',await p.evaluate(()=>S.form.eilot==='1'));
  await p.click('[data-act="lotSw"][data-v=""]');await p.click('[data-act="saveItem"]');await W(p,300);t('可以關掉',await p.evaluate(()=>!S.items.find(i=>i.pn==='AX-100').lotOn));
  await A(p,'tab',{tab:'items'});await A(p,'newItem');await W(p);await p.fill('#m-pn','NEW-1');await p.fill('#m-name','新');await p.click('[data-act="lotSw"][data-v="1"]');await W(p);
  t('按開關不會清掉已填的字',await p.inputValue('#m-pn')==='NEW-1');await p.click('[data-act="addItem"]');await W(p,300);
  t('新料號可以直接開批號',await p.evaluate(()=>S.items.find(i=>i.pn==='NEW-1')?.lotOn===true));
  await A(p,'openMove',{pn:'BRG-6204',in:'1'});await W(p);t('沒開批號的入庫沒有批號欄',!await p.$('#s-lot'));t('沒有錯誤',!p.errs.length,p.errs);
});
await sec('進出',async()=>{
  p=await open(D());
  await inn(p,'AX-100',10,'');t('沒填自動編號',await lots(p,'AX-100','RM-A01-1')===`舊批:20,${DAY}-01:10`,await lots(p,'AX-100','RM-A01-1'));
  t('完成訊息寫出批號',(await txt(p)).includes(`批號：${DAY}-01`),(await txt(p)).slice(0,200));
  await inn(p,'AX-100',5,'');await inn(p,'AX-100',7,' ab-7 ');t('第二次編 02，自己填的轉大寫',await lots(p,'AX-100','RM-A01-1')===`舊批:20,${DAY}-01:10,${DAY}-02:5,AB-7:7`,await lots(p,'AX-100','RM-A01-1'));
  t('紀錄有批號',(await mv(p))[0].lots[0].n==='AB-7'&&(await mv(p))[0].lotk.includes('AX-100|AB-7'));
  await A(p,'openMove',{pn:'AX-100',t:'out'});await W(p);await p.fill('#x-qty','25');await W(p);
  t('預設先扣最早的',(await txt(p,'#x-lots')).includes(`舊批 × 20、${DAY}-01 × 5`),await txt(p,'#x-lots'));await shot(p,'lot-out');
  await p.click('[data-act="submitMove"]');await W(p,300);
  t('出庫扣對批',await lots(p,'AX-100','RM-A01-1')===`${DAY}-01:5,${DAY}-02:5,AB-7:7`&&await st(p,'AX-100','RM-A01-1')===17,await lots(p,'AX-100','RM-A01-1'));
  t('紀錄記下兩批',JSON.stringify((await mv(p))[0].lots.map(x=>x.q))==='[20,5]');
  await A(p,'openMove',{pn:'AX-100',t:'out'});await W(p);await p.fill('#x-qty','8');await p.click('[data-act="xlotM"][data-v="AB-7"]');await W(p);
  t('指定的批不夠會說',/只有 7/.test(await txt(p,'#x-lots')));await p.click('[data-act="submitMove"]');await W(p,250);t('不夠就不扣',await st(p,'AX-100','RM-A01-1')===17);
  await p.fill('#x-qty','3');await W(p);await p.click('[data-act="submitMove"]');await W(p,300);t('只扣指定那批',await lots(p,'AX-100','RM-A01-1')===`${DAY}-01:5,${DAY}-02:5,AB-7:4`,await lots(p,'AX-100','RM-A01-1'));
  await A(p,'openMove',{pn:'AX-100',t:'out'});await W(p);await p.fill('#x-qty','6');await p.click('[data-act="xlotM"][data-v="*"]');await W(p);
  await p.fill('#x-lot-0','2');await p.fill('#x-lot-2','3');await W(p);t('分批加起來不對會提醒',/加起來是 5/.test(await txt(p,'#x-lots')),await txt(p,'#x-lots'));
  await p.fill('#x-lot-2','4');await W(p);await shot(p,'lot-split');t('打字時沒有重畫輸入框',await p.evaluate(()=>document.activeElement.id==='x-lot-2'));await p.click('[data-act="submitMove"]');await W(p,300);
  t('一次扣好幾批',await lots(p,'AX-100','RM-A01-1')===`${DAY}-01:3,${DAY}-02:5`,await lots(p,'AX-100','RM-A01-1'));
  await A(p,'openMove',{pn:'AX-100',t:'transfer'});await W(p);await p.fill('#x-qty','4');await p.fill('#x-to','RM-A02-1');await p.click('[data-act="submitMove"]');await W(p,300);
  t('移庫批號跟著走',await lots(p,'AX-100','RM-A02-1')===`${DAY}-01:3,${DAY}-02:1`&&await lots(p,'AX-100','RM-A01-1')===`${DAY}-02:4`,await lots(p,'AX-100','RM-A02-1'));
  await A(p,'openMove',{pn:'AX-100',t:'out'});await W(p);await p.click('[data-act="pickFrom"][data-loc="RM-A02-1"]');await W(p);await p.fill('#x-qty','1');await p.click(`[data-act="xlotM"][data-v="${DAY}-02"]`);await W(p);
  await p.click('[data-act="pickFrom"][data-loc="RM-A01-1"]');await W(p);t('換儲位會回到自動',await p.evaluate(()=>S.form.xlm===''));t('沒有錯誤',!p.errs.length,p.errs);
});
await sec('盤點',async()=>{
  p=await open(D());await inn(p,'AX-100',10,'B1');await inn(p,'AX-100',10,'B2');
  const cnt=async n=>{await A(p,'openCheck',{pn:'AX-100',loc:'RM-A01-1'});await W(p);await p.evaluate(n=>{S.chk.val=String(n);},n);await p.fill('#chk-n',String(n)).catch(()=>{});await A(p,'chkFix');await W(p,1200);if(await st(p,'AX-100','RM-A01-1')!==n){await A(p,'chkFix');await W(p,300)}};
  await cnt(35);t('盤少了從最早的批扣',await lots(p,'AX-100','RM-A01-1')==='舊批:15,B1:10,B2:10',await lots(p,'AX-100','RM-A01-1'));
  await cnt(38);t('盤多了加到最新的批',await lots(p,'AX-100','RM-A01-1')==='舊批:15,B1:10,B2:13',await lots(p,'AX-100','RM-A01-1'));t('沒有錯誤',!p.errs.length,p.errs);
});
await sec('生產',async()=>{
  p=await open(D());await inn(p,'AX-100',10,'A9');
  await A(p,'openAsm',{pn:'SF-10'});await W(p);await p.fill('#as-qty','22');await W(p,200);t('生產頁有成品批號欄',!!await p.$('#as-lot'));await p.fill('#as-loc','FG-01');await p.fill('#as-lot','sf-a');await p.click('[data-act="asmGo"]');await W(p,500);
  t('零件從最早的批扣',await lots(p,'AX-100','RM-A01-1')==='A9:8',await lots(p,'AX-100','RM-A01-1'));t('成品有自己的批號',await lots(p,'SF-10','FG-01')==='SF-A:22',await lots(p,'SF-10','FG-01'));
  const m=(await mv(p,6)).filter(x=>x.grp);t('紀錄標生產用料並記成品',m.filter(x=>x.type==='out').every(x=>x.why==='生產用料'&&x.mk.pn==='SF-10')&&m.length>=3,m.length);
  await A(p,'tab',{tab:'find'});await p.fill('#f-q','a9');await W(p,400);t('搜批號看到剩幾個、在哪',/批號 A9/.test(await txt(p))&&/RM-A01-1 8/.test(await txt(p)),(await txt(p)).slice(0,300));await shot(p,'lot-find');
  await p.click('[data-act="lotHist"][data-n="A9"][data-pn="AX-100"]');await W(p,400);let x=await txt(p,'#xo');t('看到做進哪個成品',/做進：SF-10 × 22/.test(x)&&/SF-A/.test(x),x);await shot(p,'lot-hist');
  await p.click('#xo [data-act="lotHist"][data-n="SF-A"]');await W(p,400);x=await txt(p,'#xo');t('成品批號看到用了哪幾批',/用了：/.test(x)&&/舊批 × 20/.test(x)&&/A9 × 2/.test(x),x);
  await A(p,'lotvClose');await W(p);t('關掉回到上一批',/批號 A9/.test(await txt(p,'#xo')));await A(p,'lotvClose');await W(p);t('再關就關掉',!await p.evaluate(()=>S.lotv));
  /* 用完的批也查得到 */
  await A(p,'openMove',{pn:'AX-100',t:'out'});await W(p);await p.fill('#x-qty','8');await p.click('[data-act="submitMove"]');await W(p,300);await A(p,'tab',{tab:'find'});await p.fill('#f-q','A9');await W(p,400);
  await p.click('[data-act="lotHist"]');await W(p,400);x=await txt(p,'#xo');t('用完的批查得到何時出去',/現在還有 0/.test(x)&&/出庫・領料/.test(x),x);await A(p,'lotvClose');
  await A(p,'openAsm',{pn:'SF-10'});await W(p);await p.fill('#as-qty','1');await W(p,200);t('零件不夠照樣擋',/不夠|只有/.test(await txt(p)));t('沒有錯誤',!p.errs.length,p.errs);
});
await sec('BOM 出庫',async()=>{
  p=await open(D());await inn(p,'BRG-6204',10,'N1','RM-A02-1');await A(p,'openMove',{pn:'SF-10',t:'out',bom:1});await W(p);await p.fill('#x-qty','3');await W(p);
  t('BOM 出庫不顯示原因按鈕',await p.evaluate(()=>document.querySelector('#x-whyw').hidden));await p.click('[data-act="submitMove"]');await W(p,400);
  const m=(await mv(p,4)).filter(x=>x.grp);t('自動記生產用料和批號',m.length>=2&&m.every(x=>x.why==='生產用料'&&x.lots[0].n==='舊批'),JSON.stringify(m.map(x=>x.lots)));t('沒有錯誤',!p.errs.length,p.errs);
});
await sec('標籤',async()=>{
  p=await open(D());await inn(p,'AX-100',1,'Z-1');await A(p,'qrPart',{pn:'AX-100'});await W(p,300);t('標籤可以選批號',/要不要印批號/.test(await txt(p,'#xo')));t('一開始不印',!/批號 Z-1/.test(await p.evaluate(()=>document.querySelector('.qrl').innerText)));
  await p.click('#xo [data-act="qrLot"][data-v="Z-1"]');await W(p,200);t('印上批號',/批號 Z-1/.test(await p.evaluate(()=>document.querySelector('.qrl').innerText)));await shot(p,'lot-qr');t('掃碼內容還是料號',await p.evaluate(()=>lblTxt('P','AX-100')==='whs:P:AX-100'||/AX-100$/.test(lblTxt('P','AX-100'))));t('沒有錯誤',!p.errs.length,p.errs);
});
await sec('備份',async()=>{
  p=await open(D());await inn(p,'AX-100',10,'K1');await inn(p,'AX-100',4,'');await A(p,'openMove',{pn:'AX-100',t:'out'});await W(p);await p.fill('#x-qty','5');await p.click('[data-act="submitMove"]');await W(p,300);
  const id=(await mv(p))[0].id;await A(p,'retOpen',{id});await W(p,200);await p.fill('#r-qty','2');await A(p,'retGo');await W(p,300);
  const want=await lots(p,'AX-100','RM-A01-1'),J=await p.evaluate(async()=>{let o;const f=saveFile;saveFile=(n,t)=>{o=t};await exportAll();saveFile=f;return o});
  const j=JSON.parse(J);t('備份裡有批號',j.data.stock.find(x=>x.d.pn==='AX-100').d.lots.length===3);t('備份裡有退料累計',j.metaX.some(x=>x.id==='ret_'+id&&x.d.total===2));
  const q=await open({'meta/state':{opened:true}});await q.evaluate(async t=>{PENDING={kind:'json',j:JSON.parse(t)};S.dataPending={kind:'json'};await A.dApply({mode:'merge'})},J);await W(q,900);
  t('匯入後批號一樣',await lots(q,'AX-100','RM-A01-1')===want,await lots(q,'AX-100','RM-A01-1')+' / '+want);
  await inn(q,'AX-100',1,'');t('匯入後編號接著編',(await lots(q,'AX-100','RM-A01-1')).includes(`${DAY}-02:1`),await lots(q,'AX-100','RM-A01-1'));
  await A(q,'retOpen',{id});await W(q,200);t('匯入後記得已經退過 2',/還能退 3/.test(await txt(q,'#xo')),await txt(q,'#xo'));t('沒有錯誤',!p.errs.length&&!q.errs.length,[...p.errs,...q.errs]);
  /* 舊備份沒有批號 */
  delete j.metaX;j.data.stock.forEach(x=>delete x.d.lots);const r=await open({'meta/state':{opened:true}});await r.evaluate(async t=>{PENDING={kind:'json',j:JSON.parse(t)};S.dataPending={kind:'json'};await A.dApply({mode:'merge'})},JSON.stringify(j));await W(r,900);t('沒有批號的舊備份也能匯入',await st(r,'AX-100','RM-A01-1')===31&&await lots(r,'AX-100','RM-A01-1')==='未標批號:31',await lots(r,'AX-100','RM-A01-1'));
});
await sec('改料號',async()=>{
  p=await open(D());await inn(p,'AX-100',10,'C1');await p.evaluate(async()=>{A.editItem({id:'AX-100'});S.form.einew='AX-200';await A.saveItem({id:'AX-100'})});await W(p,500);
  t('改料號批號跟著',await lots(p,'AX-200','RM-A01-1')==='舊批:20,C1:10',await lots(p,'AX-200','RM-A01-1'));
  await A(p,'lotHist',{pn:'AX-200',n:'C1'});await W(p,400);t('改料號後查得到以前的紀錄',/入庫/.test(await txt(p,'#xo')),await txt(p,'#xo'));await A(p,'lotvClose');
  await p.evaluate(async()=>{A.editItem({id:'AX-200'});S.okd={['rn:BRG-6204']:1};S.form.einew='BRG-6204';await A.saveItem({id:'AX-200'})});await W(p,600);
  t('合併後批號加在一起',await st(p,'BRG-6204','RM-A01-1')===150&&(await lots(p,'BRG-6204','RM-A01-1')).includes('C1:10'),await lots(p,'BRG-6204','RM-A01-1'));t('沒有錯誤',!p.errs.length,p.errs);
});
await sec('回收區',async()=>{
  p=await open(D());await inn(p,'AX-100',10,'C1');await p.evaluate(async()=>{S.confirm='iAX-100';await A.delItem({id:'AX-100'})});await W(p,700);if(await p.$('[data-act="askYes"]')){await p.click('[data-act="askYes"]');await W(p,500)}t('已淘汰',await st(p,'AX-100','RM-A01-1')===0);
  const id=await p.evaluate(()=>S.trash[0]?.id);await A(p,'trashRestore',{id});await W(p,700);if(!await st(p,'AX-100','RM-A01-1')){await A(p,'trashRestore',{id});await W(p,700)}
  t('還原後批號一樣',await lots(p,'AX-100','RM-A01-1')==='舊批:20,C1:10',await lots(p,'AX-100','RM-A01-1'));t('沒有錯誤',!p.errs.length,p.errs);
});
await sec('搬儲位',async()=>{
  p=await open(D());await inn(p,'AX-100',10,'C1');await p.evaluate(async()=>{S.bulk={from:'RM-A01-1'};S.form.bto='RM-A02-1';await A.bulkGo()});await W(p,500);t('整個儲位搬走批號跟著',await lots(p,'AX-100','RM-A02-1')==='舊批:20,C1:10',await lots(p,'AX-100','RM-A02-1'));
});
await sec('窄螢幕',async()=>{
  p=await open(D());await inn(p,'AX-100',10,'VERY-LONG-LOT-2026-ABCDEFGHI1');await inn(p,'AX-100',10,'');
  for(const [w,z] of [[320,1],[360,1],[390,1.3]]){await p.setViewportSize({width:w,height:800});await p.evaluate(z=>document.documentElement.style.fontSize=(z*100)+'%',z);
    const go=async(n,f)=>{await f();await W(p,250);const o=await over(p);t(`${w} ${n} 沒有超出`,!o.length,o.join(' '));await shot(p,`lot-${w}-${n}`)};
    await go('入庫',()=>A(p,'openMove',{pn:'AX-100',in:'1'}));await go('出庫',async()=>{await A(p,'openMove',{pn:'AX-100',t:'out'});await W(p);await p.fill('#x-qty','3');await p.click('[data-act="xlotM"][data-v="*"]')});
    await go('查找',async()=>{await A(p,'tab',{tab:'find'});await p.fill('#f-q','LOT');await W(p,300)});await go('批號紀錄',()=>A(p,'lotHist',{pn:'AX-100',n:'VERY-LONG-LOT-2026-ABCDEFGHI1'}));await A(p,'lotvClose');
    await go('編輯',()=>A(p,'editItem',{id:'AX-100'}));await go('標籤',()=>A(p,'qrPart',{pn:'AX-100'}));await A(p,'qrClose')}
  t('沒有錯誤',!p.errs.length,p.errs);
});
await end();
