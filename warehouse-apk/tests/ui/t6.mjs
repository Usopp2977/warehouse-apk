/* 單位換算：設定、輸入、顯示、紀錄、改換算之後不影響舊資料 */
import {open,seed,t,end} from './base.mjs';
const W=(p,n=150)=>p.waitForTimeout(n),SH=process.env.SHOT;
const A=(p,a,d={})=>p.evaluate(([a,d])=>{A[a](d)},[a,d]);
const txt=async(p,s='#view')=>(await p.evaluate(s=>document.querySelector(s)?.innerText||'',s)).replace(/\s+/g,' ');
const st=(p,pn,loc)=>p.evaluate(([a,b])=>S.stock.find(s=>s.pn===a&&s.loc===b)?.qty,[pn,loc]);
const last=p=>p.evaluate(()=>[...S.moves].sort((a,b)=>b.at-a.at)[0]);
const shot=async(p,n)=>{if(SH)await p.screenshot({path:`${SH}/u-${n}.png`,fullPage:true})};
const over=p=>p.evaluate(()=>{const w=innerWidth,o=[];document.querySelectorAll('#view *,.panel *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.right>w+1||r.left<-1)&&!e.closest('svg,.chips,.tablewrap'))o.push(e.tagName+'.'+e.className+Math.round(r.right))});return [document.documentElement.scrollWidth>w+1?'整頁變寬':'',...o].filter(Boolean).slice(0,4)});
const sec=async(n,f)=>{const only=process.env.ONLY;if(only&&!n.startsWith(only))return;try{await f()}catch(e){t(n+' 沒跑完',false,e.message.split('\n')[0])}};
const D=()=>{const d=seed();Object.assign(d['items/AX-100'],{uBox:24,uPack:6});d['items/BRG-6204'].uBox=50;d['stock/AX-100__RM-A01-1'].qty=53;return d};
let p;
await sec('設定',async()=>{
  p=await open(seed());await A(p,'editItem',{id:'AX-100'});await W(p);
  t('編輯頁看得到箱包',await p.isVisible('#ei-ubox')&&await p.isVisible('#ei-upack'));
  for(const [b,k] of [['1','1'],['2.5','x'],['-3','n'],['abc','a'],['99999999999','big']]){await p.fill('#ei-ubox',b);await p.evaluate(()=>A.saveItem({id:'AX-100'}));await W(p,200);t('不收 '+b,await p.evaluate(()=>!!S.editItem&&!itemOf('AX-100').uBox))}
  await p.fill('#ei-ubox','24');await p.fill('#ei-upack','6');await shot(p,'edit');await p.evaluate(()=>A.saveItem({id:'AX-100'}));await W(p,400);
  t('存好 24、6',await p.evaluate(()=>{const i=itemOf('AX-100');return i.uBox===24&&i.uPack===6&&i.name==='傳動軸'&&i.minQty===50}));
  t('庫存沒變',await st(p,'AX-100','RM-A01-1')===20);
  await A(p,'editItem',{id:'AX-100'});await W(p);t('再打開看到原值',await p.inputValue('#ei-ubox')==='24'&&await p.inputValue('#ei-upack')==='6');
  await p.fill('#ei-ubox','');await p.evaluate(()=>A.saveItem({id:'AX-100'}));await W(p,400);t('可以清掉',await p.evaluate(()=>!uOk(itemOf('AX-100').uBox)&&itemOf('AX-100').uPack===6));
  await p.evaluate(()=>{A.tab({tab:'items'});A.newItem({})});await W(p);await p.fill('#m-pn','NEW-U');await p.fill('#m-name','新的');await p.fill('#m-ubox','12');await shot(p,'new');
  await p.evaluate(()=>A.addItem({}));await W(p,300);if(await p.$('[data-act="askYes"]')){await W(p,500);await p.click('[data-act="askYes"]');await W(p,400)}
  t('新增時就設好',await p.evaluate(()=>{const i=itemOf('NEW-U');return i&&i.uBox===12&&!('uPack' in i)}));
  t('下一個新料號不會帶到舊的',await p.evaluate(()=>!S.form.mubox));
});
await sec('入庫',async()=>{
  p=await open(D());await A(p,'openMove',{t:'in'});await W(p);
  t('沒選料號只有個',!(await p.$('#s-qty-b'))&&/PCS/.test(await txt(p,'#s-u')));
  await p.click('#s-pn');await p.type('#s-pn','AX-100');await W(p);t('三格的名稱是 箱 包 個',(await txt(p,'#s-u'))==='箱 包 個',await txt(p,'#s-u'));t('選了才出現箱、包',!!(await p.$('#s-qty-b'))&&!!(await p.$('#s-qty-p')));
  await p.click('#s-qty-b');await p.keyboard.type('2');await p.keyboard.press('Tab');await p.keyboard.type('1');await p.keyboard.press('Tab');await p.keyboard.type('5');
  t('打字中焦點沒跑掉',await p.evaluate(()=>document.activeElement.id)==='s-qty');
  t('先顯示總數',/共 59 個/.test(await txt(p,'#s-ut'))&&/1 箱＝24 個、1 包＝6 個/.test(await txt(p,'#s-ut')),await txt(p,'#s-ut'));
  await p.fill('#s-loc','RM-A01-1');await W(p);await shot(p,'in');await p.click('[data-act="store"]');await W(p,500);
  t('入庫 59',await st(p,'AX-100','RM-A01-1')===112);let m=await last(p);t('紀錄總數和填法',m.qty===59&&m.qin==='2 箱 1 包又 5 個（1 箱＝24 個、1 包＝6 個）',m);
  t('完成畫面有填法',/填的是 2 箱 1 包又 5 個/.test(await txt(p)),await txt(p));await shot(p,'done');
  t('填完清掉',await p.evaluate(()=>!S.form.sqty&&!S.form.sqty_b&&!S.form.sqty_p));
  await A(p,'openMove',{t:'in'});await W(p);await p.fill('#s-pn','AX-100');await W(p);await p.fill('#s-loc','RM-A02-1');await p.fill('#s-qty','7');await p.click('[data-act="store"]');await W(p,500);m=await last(p);t('只填個就不記填法',m.qty===7&&!('qin' in m),m);
  await A(p,'openMove',{t:'in'});await W(p);await p.fill('#s-pn','AX-100');await W(p);await p.fill('#s-loc','RM-A02-1');await p.fill('#s-qty-b','1');await p.click('[data-act="store"]');await W(p,500);m=await last(p);t('只填箱也行',m.qty===24&&m.qin==='1 箱（1 箱＝24 個）'&&await st(p,'AX-100','RM-A02-1')===31,m);
  for(const [b,pk,e] of [['1.5','',''],['','',''],['0','0','0'],['x','',''],['9999999','','']]){await A(p,'openMove',{t:'in'});await W(p);await p.fill('#s-pn','AX-100');await W(p);await p.fill('#s-loc','RM-A02-1');await p.fill('#s-qty-b',b);await p.fill('#s-qty-p',pk);await p.fill('#s-qty',e);await p.click('[data-act="store"]').catch(()=>{});await W(p,300);t('擋下 '+[b,pk,e],await st(p,'AX-100','RM-A02-1')===31)}
  // 換料號：箱包不能留著
  await A(p,'openMove',{t:'in'});await W(p);await p.fill('#s-pn','AX-100');await W(p);await p.fill('#s-qty-b','2');await p.fill('#s-qty-p','3');await p.fill('#s-pn','BRG-6204');await W(p);
  t('換成只有箱的料號',!(await p.$('#s-qty-p'))&&/共 100 個/.test(await txt(p,'#s-ut')),await txt(p,'#s-ut'));
  await p.fill('#s-pn','FG-1');await W(p);t('單位變回 PCS',(await txt(p,'#s-u'))==='PCS',await txt(p,'#s-u'));t('換成沒設定的料號',!(await p.$('#s-qty-b'))&&(await txt(p,'#s-ut'))===''&&await p.evaluate(()=>!S.form.sqty_b&&!S.form.sqty_p));
  await p.fill('#s-qty','3');await p.fill('#s-loc','FG-01');await p.click('[data-act="store"]');await W(p,500);t('沒設定照舊用個',await st(p,'FG-1','FG-01')===3);
  // 填到一半換算被改
  await A(p,'openMove',{t:'in'});await W(p);await p.fill('#s-pn','AX-100');await W(p);await p.fill('#s-loc','RM-A02-1');await p.fill('#s-qty-b','1');await p.evaluate(()=>{itemOf('AX-100').uBox=30;render()});await W(p);
  t('總數跟著變',/共 30 個/.test(await txt(p,'#s-ut')));await p.click('[data-act="store"]');await W(p,500);t('先擋一次',await st(p,'AX-100','RM-A02-1')===31);await p.click('[data-act="store"]');await W(p,500);t('再按才入庫',await st(p,'AX-100','RM-A02-1')===61);
  t('沒有程式錯誤',!p.errs.length,p.errs);
});
await sec('出庫移庫',async()=>{
  p=await open(D());await A(p,'openMove',{pn:'AX-100',t:'out'});await W(p);
  t('現有附換算',/有 53（2 箱又 5 個）|53（2 箱又 5 個）/.test(await txt(p)),await txt(p));
  await p.fill('#x-qty-b','1');await p.fill('#x-qty','2');await W(p);t('出庫預覽用總數',/53.*27/.test(await txt(p))&&/共 26 個/.test(await txt(p,'#x-ut')),await txt(p));await shot(p,'out');
  await p.click('[data-act="submitMove"]');await W(p,500);let m=await last(p);t('出庫 26',await st(p,'AX-100','RM-A01-1')===27&&m.qty===26&&m.qin==='1 箱又 2 個（1 箱＝24 個）',m);
  await A(p,'openMove',{pn:'AX-100',t:'out'});await W(p);await p.fill('#x-qty-b','2');await W(p);{const b=await p.$('[data-act="submitMove"]');if(!(await b.isDisabled()))await b.click()}await W(p,300);t('超過庫存擋下',await st(p,'AX-100','RM-A01-1')===27);
  await A(p,'openMove',{pn:'AX-100',t:'transfer'});await W(p);t('換頁面不帶舊數字',await p.inputValue('#x-qty-b')==='');await p.fill('#x-qty-p','2');await p.fill('#x-to','RM-A02-1');await W(p);await shot(p,'transfer');await p.click('[data-act="submitMove"]');await W(p,500);
  m=await last(p);t('移庫 12',await st(p,'AX-100','RM-A01-1')===15&&await st(p,'AX-100','RM-A02-1')===12&&m.qin==='2 包（1 包＝6 個）',m);
  await A(p,'tab',{tab:'count'});await W(p);const v=await p.evaluate(()=>{const d=document.createElement('div');d.innerHTML=movesCard?movesCard():'';return d.innerText.replace(/\s+/g,' ')}).catch(e=>'');t('異動紀錄有填法',/填 2 包（1 包＝6 個）/.test(v)&&/填 1 箱又 2 個/.test(v),v);
  await A(p,'openMove',{pn:'AX-100',t:'out'});await W(p);await p.fill('#x-qty-b','0');await p.fill('#x-qty-p','1');await W(p);await p.evaluate(()=>{itemOf('AX-100').uPack=4;S.form.xloc='RM-A01-1';render()});await W(p);const q0=await st(p,'AX-100','RM-A01-1');await p.click('[data-act="submitMove"]');await W(p,500);t('出庫填到一半換算被改，先擋',await st(p,'AX-100','RM-A01-1')===q0);await p.click('[data-act="submitMove"]');await W(p,500);t('再按就出 4 個',await st(p,'AX-100','RM-A01-1')===q0-4,await st(p,'AX-100','RM-A01-1'));
  // BOM 出庫：成品有箱數
  await p.evaluate(()=>{itemOf('SF-10').uBox=5;A.openMove({pn:'SF-10',t:'out',bom:1})});await W(p,300);await p.fill('#x-qty-b','1');await W(p);t('BOM 零件用總數算',/共 5 個/.test(await txt(p,'#x-ut')),await txt(p));await shot(p,'bom');
  const b0=await p.evaluate(()=>[totOf('AX-100'),totOf('BRG-6204')]);await p.click('[data-act="submitMove"]');await W(p,600);const b1=await p.evaluate(()=>[totOf('AX-100'),totOf('BRG-6204')]);t('BOM 扣 5 和 10',b0[0]-b1[0]===5&&b0[1]-b1[1]===10,[b0,b1]);t('BOM 備註有填法',/填 1 箱/.test((await last(p)).memo),await last(p));
  t('沒有程式錯誤',!p.errs.length,p.errs);
});
await sec('盤點',async()=>{
  p=await open(D());await A(p,'openCheck',{pn:'AX-100',loc:'RM-A01-1'});await W(p,250);
  t('先帶出 2 箱 5 個',await p.inputValue('#chk-qty-b')==='2'&&await p.inputValue('#chk-qty-p')===''&&await p.inputValue('#chk-qty')==='5');
  t('一打開是相同',/共 53 個，與系統數量相同/.test(await txt(p,'.panel')),await txt(p,'.panel'));await shot(p,'chk');
  for(let i=0;i<6;i++)await A(p,'chkStep',{d:'-1'});await W(p);t('減到個不夠會拆箱',/共 47 個/.test(await txt(p,'.panel'))&&await p.inputValue('#chk-qty-b')==='1'&&await p.inputValue('#chk-qty-p')==='3',await txt(p,'.panel'));
  await p.fill('#chk-qty-b','');await p.fill('#chk-qty-p','x');await W(p);t('亂填不能存',await p.evaluate(async()=>{await A.chkFix({});return S.stock.find(s=>s.pn==='AX-100').qty})===53);
  await p.fill('#chk-qty-b','3');await p.fill('#chk-qty-p','');await p.fill('#chk-qty','');await W(p);t('差異用總數',/共 72 個，差異 \+?19/.test(await txt(p,'.panel')),await txt(p,'.panel'));
  await A(p,'chkFix');await W(p,1100);if(await p.evaluate(()=>!!S.chk))await A(p,'chkFix');await W(p,500);const m=await last(p);t('更正成 72',await st(p,'AX-100','RM-A01-1')===72&&m.qty===72&&m.qin==='3 箱（1 箱＝24 個）',m);
  await A(p,'openCheck',{pn:'BRG-6204',loc:'RM-A02-1'});await W(p,250);t('不滿一箱',await p.inputValue('#chk-qty')==='36'&&await p.inputValue('#chk-qty-b')==='');
  // 期初盤點
  const d=D();d['meta/state']={opened:false};p=await open(d);await A(p,'tab',{tab:'count'});await W(p);await p.fill('#f-loc','RM-A01-1');await p.fill('#f-pn','AX-100');await W(p);
  await p.fill('#f-qty-b','2');await p.focus('#f-qty-b');await p.keyboard.press('Enter');t('Enter 往下一格',await p.evaluate(()=>document.activeElement.id)==='f-qty-p');await p.keyboard.type('1');await shot(p,'count');await p.keyboard.press('Enter');await p.keyboard.press('Enter');await W(p,400);
  const c=await p.evaluate(()=>S.counts[0]);t('盤點記 54',c&&c.qty===54&&c.qin==='2 箱 1 包（1 箱＝24 個、1 包＝6 個）'&&c.qinN===54,c);t('清單有填法',/填 2 箱 1 包/.test(await txt(p)),await txt(p));
  t('送出後清掉',await p.evaluate(()=>!S.form.qty_b&&!S.form.qty_p));
  t('改了數量就不顯示舊填法',await p.evaluate(()=>qinOf({qty:9,qin:'x',qinN:54}))==='');
  t('沒有程式錯誤',!p.errs.length,p.errs);
});
await sec('顯示',async()=>{
  p=await open(D());await p.evaluate(()=>{S.form.q='AX-100';render()});await W(p);let v=await txt(p);t('查找 53（2 箱又 5 個）',/53 2 箱又 5 個/.test(v)&&/1 箱＝24 個、1 包＝6 個/.test(v),v);await shot(p,'find');
  await p.evaluate(()=>{S.form.q='RM-A01-1';render()});await W(p);v=await txt(p);t('儲位頁也有',/2 箱又 5 個/.test(v)&&/2 箱又 20 個/.test(v),v);await shot(p,'loc');
  await p.evaluate(()=>{S.form.q='大同五金';render()});await W(p);t('廠商頁也有',/2 箱又 5 個/.test(await txt(p)));
  t('回覆主管的文字',await p.evaluate(()=>partText('AX-100')).then(x=>/剩餘 53 PCS（2 箱又 5 個）/.test(x)),await p.evaluate(()=>partText('AX-100')));
  t('換算算式',await p.evaluate(()=>{const f=(b,k,n)=>uTxt({uBox:b,uPack:k},n);return [f(24,6,53),f(24,6,59),f(24,6,24),f(24,6,5),f(0,6,13),f(24,0,0),f(6,24,53),f(24,6,0),f()].join('|')})==='2 箱又 5 個|2 箱 1 包又 5 個|1 箱||2 包又 1 個||2 包又 5 個||');
  // 改換算：舊庫存和紀錄不變
  const b=await p.evaluate(()=>JSON.stringify([S.stock,S.moves]));await A(p,'editItem',{id:'AX-100'});await W(p);await p.fill('#ei-ubox','10');await p.evaluate(()=>A.saveItem({id:'AX-100'}));await W(p,400);t('改每箱數量不動庫存和紀錄',await p.evaluate(()=>JSON.stringify([S.stock,S.moves]))===b);
  // 改料號、停用
  await A(p,'editItem',{id:'AX-100'});await W(p);await p.evaluate(()=>{document.querySelectorAll('details').forEach(d=>d.open=true)});await p.evaluate(()=>{S.form.einew='AX-200';return A.saveItem({id:'AX-100'})});await W(p,300);if(await p.$('[data-act="askYes"]')){await W(p,500);await p.click('[data-act="askYes"]')}await W(p,600);
  t('改料號帶著換算',await p.evaluate(()=>{const i=itemOf('AX-200');return i&&i.uBox===10&&i.uPack===6&&totOf('AX-200')===53}));
  t('沒有程式錯誤',!p.errs.length,p.errs);
});
await sec('CSV',async()=>{
  p=await open(seed());
  const r=await p.evaluate(()=>{const R=rowsToItems([['料號','品名','每箱幾個','每包幾個'],['A1','甲','24','6'],['A2','乙','','0'],['A3','丙','2.5','1'],['A4','丁','1,200','']]);return R});
  t('讀每箱每包',r.list[0].uBox===24&&r.list[0].uPack===6&&!('uBox' in r.list[1])&&!('uPack' in r.list[1])&&!('uBox' in r.list[2])&&r.list[3].uBox===1200&&r.uodd===2,r);
  const r2=await p.evaluate(()=>rowsToItems([['料號','品名','箱號','包裝方式'],['A1','甲','24','6']]));t('箱號、包裝方式不會被當成換算',!('uBox' in r2.list[0])&&!('uPack' in r2.list[0]),r2);
});
await sec('貼上',async()=>{
  p=await open(D());const go=async x=>{await p.evaluate(x=>{S.form.bulk=x;return A.importItems()},x);await W(p,250);const v=await txt(p,'#xo');if(await p.$('[data-act="askYes"]')){await W(p,500);await p.click('[data-act="askYes"]');await W(p,500)}return v};
  const v=await go('料號,每箱幾個,每包幾個\nFG-1,8,\nAX-100,30,6\nBRG-6204,1,x');t('確認視窗看得懂',/1 箱幾個：（空） → 8/.test(v)&&/1 箱幾個：24 → 30/.test(v)&&/2 個每箱、每包數量不是/.test(v),v);
  t('一次貼上就能設換算',await p.evaluate(()=>itemOf('FG-1').uBox===8&&itemOf('AX-100').uBox===30&&itemOf('AX-100').uPack===6&&itemOf('AX-100').name==='傳動軸'&&itemOf('BRG-6204').uBox===50));
});
await sec('匯出',async()=>{
  p=await open(D());await p.evaluate(async()=>{window.__b=[];const o=URL.createObjectURL;URL.createObjectURL=b=>{__b.push(b);return o(b)};await stockPost('in',[{ops:[{pn:'AX-100',loc:'RM-A01-1',d:48}],moves:[{type:'in',pn:'AX-100',loc:'RM-A01-1',qty:48,qin:'2 箱（1 箱＝24 個）'}]}],{label:'x'})});
  const get=async f=>{await p.evaluate(()=>{__b.length=0});await p.evaluate(f);await W(p,500);return p.evaluate(async()=>__b[0]?await __b[0].text():'')};
  const cols=x=>x.replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(l=>l.split(',').length);
  const a=await get(()=>A.dExportItems({})),b=await get(()=>A.dExportStock({})),c=await get(()=>A.dTemplate({}));
  t('主檔 CSV 有每箱每包',/每箱幾個/.test(a)&&/24"?,"?6/.test(a)&&new Set(cols(a)).size===1,a.slice(0,400));t('庫存 CSV 有換算',/箱包換算/.test(b)&&/4 箱又 5 個/.test(b)&&new Set(cols(b)).size===1,b.slice(0,400));t('範本欄位對齊',/每包幾個/.test(c)&&new Set(cols(c)).size===1,c.slice(0,300));
  await p.evaluate(()=>{const e=document.createElement('textarea');e.id='rp-text';document.body.append(e)});const x=await get(()=>A.repXls({}));t('週報有填法和換算',/當時怎麼填/.test(x)&&/>2 箱（1 箱＝24 個）</.test(x)&&/>4 箱又 5 個</.test(x),x.slice(0,200));
  t('匯出再讀回來一樣',await p.evaluate(x=>{const R=rowsToItems(parseCsv(x.replace(/^\uFEFF/,''),','));const i=R.list.find(z=>z.pn==='AX-100');return i.uBox===24&&i.uPack===6&&!R.uodd},a));
  t('沒有程式錯誤',!p.errs.length,p.errs);
});
await sec('版面',async()=>{
  for(const [w,z] of [[320,1],[360,1],[360,1.3],[390,1]]){
    const d=D();d['stock/AX-100__RM-A01-1'].qty=1234567;d['items/AX-100'].name='很長很長很長很長很長很長很長的品名';p=await open(d);await p.setViewportSize({width:w,height:780});if(z!==1)await p.evaluate(z=>{document.documentElement.style.fontSize=16*z+'px';document.body.style.zoom=z},z);
    const g=async(n,f,x)=>{await p.evaluate(f);await W(p,200);if(x)await x();const o=await over(p);t(`${w}${z!==1?' 大字':''} ${n} 沒超出`,!o.length,o);if(w===320||z!==1)await shot(p,`${w}-${z}-${n}`)};
    await g('入庫',()=>A.openMove({t:'in',pn:'AX-100'}),async()=>{await p.fill('#s-pn','AX-100');await W(p);await p.fill('#s-qty-b','12345');await p.fill('#s-qty-p','123');await p.fill('#s-qty','999');await W(p)});
    await g('出庫',()=>A.openMove({t:'out',pn:'AX-100'}));await g('更正',()=>A.openCheck({pn:'AX-100',loc:'RM-A01-1'}));await p.evaluate(()=>{S.chk=null;S.form.q='AX-100';A.tab({tab:'find'})});await g('查找',()=>render());
    await g('儲位',()=>{S.form.q='RM-A01-1';render()});await g('物料',()=>A.tab({tab:'items'}));await g('編輯',()=>A.editItem({id:'AX-100'}));await g('盤點',()=>A.tab({tab:'count'}));await p.context().close();
  }
});
await end();
