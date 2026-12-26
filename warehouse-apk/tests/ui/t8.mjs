/* 出庫原因、報廢確認、退料、每月用量、缺料試算 */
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
const yes=async p=>{await W(p,600);const h=await p.$('[data-act="askYes"]');if(h){await h.click();await W(p,500)}return !!h};
const out=async(p,pn,q,{why,memo,go=1,loc}={})=>{await A(p,'openMove',{pn,t:'out'});await W(p);if(loc)await p.click(`[data-act="pickFrom"][data-loc="${loc}"]`);await p.fill('#x-qty',String(q));if(why)await p.click(`[data-act="pickWhy"][data-v="${why}"]`);if(memo)await p.fill('#x-memo',memo);if(go){await p.click('[data-act="submitMove"]');await W(p,350)}};
let p;
await sec('原因',async()=>{
  p=await open(seed());await out(p,'AX-100',2);t('預設領料',(await mv(p))[0].why==='領料');
  await out(p,'AX-100',1,{why:'其他',go:0});await W(p);t('其他：說明變必填',/說明（必填）/.test(await txt(p)));await p.click('[data-act="submitMove"]');await W(p,300);t('沒寫說明不能送',await st(p,'AX-100','RM-A01-1')===18);
  await p.fill('#x-memo','借展示');await p.click('[data-act="submitMove"]');await W(p,300);t('寫了就能送',(await mv(p))[0].why==='其他'&&await st(p,'AX-100','RM-A01-1')===17);
  await out(p,'AX-100',3,{why:'報廢'});await W(p,200);const a=await txt(p,'#xo');t('報廢先列出料號、數量、儲位',/確定要報廢/.test(a)&&/AX-100/.test(a)&&/3 ?個/.test(a)&&/RM-A01-1/.test(a),a);t('還沒扣',await st(p,'AX-100','RM-A01-1')===17);await shot(p,'why-ask');
  await p.click('[data-act="askNo"]').catch(()=>{});await W(p,200);t('按先不要不扣',await st(p,'AX-100','RM-A01-1')===17);
  await p.click('[data-act="submitMove"]');t('再按一次又會問',await yes(p));t('確認後才扣',await st(p,'AX-100','RM-A01-1')===14&&(await mv(p))[0].why==='報廢',await st(p,'AX-100','RM-A01-1'));
  await out(p,'AX-100',1);t('下一筆回到領料',(await mv(p))[0].why==='領料',(await mv(p))[0].why);
  await out(p,'AX-100',1,{why:'退貨給廠商'});await p.evaluate(()=>db.doc('moves/old1').set({type:'out',pn:'AX-100',loc:'RM-A01-1',qty:4,at:Date.now()-1000,by:'甲'}));
  await A(p,'openAsm',{pn:'SF-10'});await W(p);await p.fill('#as-qty','2');await p.fill('#as-loc','FG-01');await p.click('[data-act="asmGo"]');await W(p,500);
  await A(p,'tab',{tab:'move'});await A(p,'mtype',{v:'in'});await W(p,200);let x=await txt(p);t('舊紀錄標未填',/出庫 未填/.test(x),x.slice(-400));t('標生產用料',/出庫 生產用料/.test(x));await shot(p,'moves');
  await p.click('[data-act="mvWhy"][data-v="報廢"]');await W(p);x=await txt(p);t('可以只看報廢',/報廢 AX-100/.test(x)&&!/出庫 未填/.test(x)&&!/入庫 AX-100/.test(x));
  await p.click('[data-act="mvWhy"][data-v=""]');await p.click('[data-act="monOpen"]');await W(p,500);x=await txt(p,'#xo');
  t('每月各原因總數',/領料 2 筆 3/.test(x)&&/生產用料 2 筆 6/.test(x)&&/報廢 1 筆 3/.test(x)&&/退貨給廠商 1 筆 1/.test(x)&&/其他 1 筆 1/.test(x)&&/未填 1 筆 4/.test(x),x);await shot(p,'month');
  await p.click('[data-act="monWhy"][data-v="報廢"]');await W(p);t('點原因看料號',/各料號 AX-100 傳動軸 3/.test(await txt(p,'#xo')),await txt(p,'#xo'));
  const csv=await p.evaluate(async()=>{let o;const f=saveFile;saveFile=(n,t)=>{o=t};A.monCsv();saveFile=f;return o});t('每月 CSV 有原因',/報廢/.test(csv)&&/原因/.test(csv));await A(p,'monGo',{d:'-1'});await W(p,400);t('上個月是空的',/沒有出庫紀錄/.test(await txt(p,'#xo')));await A(p,'monClose');
  await A(p,'report');await W(p,700);x=await p.inputValue('#rp-text');t('週報有兩種用量',/近 7 天用量（已扣退料）：領料 3、生產用料 6、報廢 3/.test(x)&&/月用量（已扣退料）：/.test(x),x);
  const xl=await p.evaluate(async()=>{let o;const f=saveBlob;saveBlob=(n,b)=>{o=b};A.repXls();saveBlob=f;return await o.text()});t('週報 Excel 有原因欄、批號欄和本月用量',/ss:Name="本月用量"/.test(xl)&&/出庫原因/.test(xl)&&/批號/.test(xl)&&/生產用料/.test(xl));
  await A(p,'repClose');await A(p,'openMove',{pn:'SF-10',t:'out',bom:1});await W(p);await p.fill('#x-qty','1');await p.click('[data-act="submitMove"]');await W(p,400);t('BOM 出庫記生產用料、不問報廢',(await mv(p))[0].why==='生產用料');t('沒有錯誤',!p.errs.length,p.errs);
});
await sec('退料',async()=>{
  const d=seed();d['items/BRG-6204'].lotOn=true;d['items/BRG-6204'].uBox=50;p=await open(d);
  await out(p,'AX-100',10);const id=(await mv(p))[0].id;await A(p,'tab',{tab:'move'});await A(p,'mtype',{v:'in'});await W(p);await p.click(`[data-act="retOpen"][data-id="${id}"]`);await W(p,300);let x=await txt(p,'#xo');
  t('退料視窗寫出最多能退',/最多還能退 10/.test(x),x);t('預設放回原儲位',await p.inputValue('#r-loc')==='RM-A01-1');await shot(p,'ret');
  await p.fill('#r-qty','11');await p.click('[data-act="retGo"]');await W(p);t('超過會擋',/最多還能退 10/.test(await txt(p,'#r-msg'))&&await st(p,'AX-100','RM-A01-1')===10);
  await p.fill('#r-qty','4');await p.fill('#r-loc','沒這個');await p.click('[data-act="retGo"]');await W(p);t('不存在的儲位會擋',/儲位不存在/.test(await txt(p,'#r-msg')));
  await p.fill('#r-loc','RM-A02-1');await p.click('[data-act="retGo"]');await W(p,400);t('退到別的儲位',await st(p,'AX-100','RM-A02-1')===4);t('視窗關了',!await p.evaluate(()=>S.ret));t('完成訊息',/退料/.test(await txt(p)),(await txt(p)).slice(0,120));
  const m=(await mv(p))[0];t('紀錄連回原本那筆',m.ret===1&&m.ref===id&&m.rwhy==='領料'&&m.type==='in');
  await A(p,'retOpen',{id});await W(p,300);t('第二次只剩 6',/最多還能退 6/.test(await txt(p,'#xo')));await p.click('[data-act="retBad"][data-v="1"]');await W(p);t('不良品不用填儲位',!await p.$('#r-loc'));await p.fill('#r-qty','2');await p.click('[data-act="retGo"]');await W(p,200);
  t('不良品多問一次',/確定要報廢/.test(await txt(p,'#xo'))&&(await mv(p))[0].id===m.id,await txt(p,'#xo'));await yes(p);const b=(await mv(p))[0];t('不良品不加庫存、記成報廢',b.bad===true&&b.qty===2&&await st(p,'AX-100','RM-A01-1')===10,JSON.stringify(b));
  await A(p,'monOpen');await W(p,500);x=await txt(p,'#xo');t('用量：領料 4、報廢 2',/領料 1 筆 4/.test(x)&&/報廢 1 筆 2/.test(x),x);await A(p,'monClose');
  await A(p,'retOpen',{id});await W(p,300);await p.fill('#r-qty','4');await p.click('[data-act="retGo"]');await W(p,400);await A(p,'tab',{tab:'move'});await A(p,'mtype',{v:'in'});await W(p);x=await txt(p);t('退完就沒有退料按鈕',!await p.$(`[data-act="retOpen"][data-id="${id}"]`)&&/已退 10/.test(x));
  await A(p,'retOpen',{id});await W(p,300);t('退完再開也退不了',!await p.evaluate(()=>S.ret)||/最多還能退 0/.test(await txt(p,'#xo')));await A(p,'retClose');
  await out(p,'AX-100',1,{why:'報廢'});await yes(p);const s1=(await mv(p))[0].id;await out(p,'AX-100',1,{why:'退貨給廠商'});const s2=(await mv(p))[0].id;await A(p,'tab',{tab:'move'});await W(p);t('報廢和退貨的不能退',!await p.$(`[data-act="retOpen"][data-id="${s1}"]`)&&!await p.$(`[data-act="retOpen"][data-id="${s2}"]`));
  /* 批號：從兩批出，各退各的 */
  await A(p,'openMove',{pn:'BRG-6204',in:'1'});await W(p);await p.fill('#s-qty','10');await p.fill('#s-loc','RM-A02-1');await p.fill('#s-lot','B7');await p.click('[data-act="store"]');await W(p,350);
  await out(p,'BRG-6204',40,{loc:'RM-A02-1'});const l=(await mv(p))[0];t('出庫跨兩批',l.lots.map(x=>x.n+x.q).join()==='舊批36,B74',JSON.stringify(l.lots));
  await A(p,'retOpen',{id:l.id});await W(p,300);t('列出可以退的批',/舊批 ?還能退 36/.test(await txt(p,'#r-lotw'))&&/B7 ?還能退 4/.test(await txt(p,'#r-lotw')),await txt(p,'#r-lotw'));await p.fill('#r-qty','5');await p.click('[data-act="retGo"]');await W(p);t('沒選批不能退',/請選要退回哪一批/.test(await txt(p,'#r-msg')));
  await p.click('[data-act="retLot"][data-v="B7"]');await W(p,450);await p.click('[data-act="retGo"]');await W(p);t('超過那一批會擋',/批號 B7 最多還能退 4/.test(await txt(p,'#r-msg')),await txt(p,'#xo'));await p.fill('#r-qty','3');await shot(p,'ret-lot');await p.click('[data-act="retGo"]');await W(p,400);t('退回原本那一批',await lots(p,'BRG-6204','RM-A02-1')==='B7:9',await lots(p,'BRG-6204','RM-A02-1'));
  await A(p,'retOpen',{id:l.id});await W(p,300);await p.click('[data-act="retLot"][data-v="舊批"]');await p.fill('#r-qty','6');await p.click('[data-act="retGo"]');await W(p,400);t('舊批退回來還是排最前面',await lots(p,'BRG-6204','RM-A02-1')==='舊批:6,B7:9',await lots(p,'BRG-6204','RM-A02-1'));
  /* 無原單 */
  await A(p,'tab',{tab:'move'});await W(p);await p.click('[data-act="retOpen"]:not([data-id])');await W(p,200);await p.fill('#r-pn','AX-100');await W(p);await p.fill('#r-qty','2');await p.fill('#r-loc','RM-A01-1');await p.click('[data-act="retGo"]');await W(p);t('無原單要寫說明',/請寫一下說明/.test(await txt(p,'#r-msg')),await txt(p,'#r-msg'));
  const q0=await st(p,'AX-100','RM-A01-1');await p.fill('#r-memo','產線阿明退的');await shot(p,'ret-free');await p.click('[data-act="retGo"]');await W(p,400);t('無原單也能退',await st(p,'AX-100','RM-A01-1')===q0+2);await A(p,'tab',{tab:'move'});await W(p);t('標無原單',/無原單/.test(await txt(p)));
  await A(p,'retOpen');await W(p,200);await p.fill('#r-pn','BRG-6204');await W(p);await p.fill('#r-loc','RM-A01-1');await p.fill('#r-qty','1');await p.fill('#r-memo','x');await p.click('[data-act="retGo"]');await W(p);t('無原單要選批號',/請填批號/.test(await txt(p,'#r-msg')));await p.click('[data-act="retLotF"][data-v="B7"]');await W(p,450);await p.click('[data-act="retGo"]');await W(p,400);t('退到選的批',(await lots(p,'BRG-6204','RM-A01-1')).includes('B7:1'),await txt(p,'#xo'));
  /* 生產、BOM 出庫的零件也能退；按返回鍵會關 */
  await A(p,'openAsm',{pn:'SF-10'});await W(p);await p.fill('#as-qty','2');await p.fill('#as-loc','FG-01');await p.click('[data-act="asmGo"]');await W(p,500);const g=(await mv(p,4)).find(x=>x.type==='out'&&x.pn==='AX-100');await A(p,'retOpen',{id:g.id});await W(p,300);await p.fill('#r-qty','1');await p.click('[data-act="retGo"]');await W(p,400);t('生產用掉的也能退',(await mv(p))[0].rwhy==='生產用料');
  await A(p,'retOpen',{id:g.id});await W(p,300);await p.evaluate(()=>backStep());await W(p);t('返回鍵會關掉退料',!await p.evaluate(()=>S.ret));
  /* 改料號以後還能退 */
  await out(p,'AX-100',3);const r=(await mv(p))[0].id;await p.evaluate(async()=>{A.editItem({id:'AX-100'});S.form.einew='AX-300';await A.saveItem({id:'AX-100'})});await W(p,600);await A(p,'retOpen',{id:r});await W(p,300);await p.fill('#r-qty','1');await p.fill('#r-loc','RM-A02-1');const n0=await st(p,'AX-300','RM-A02-1');await p.click('[data-act="retGo"]');await W(p,400);t('改料號後退到新料號',await st(p,'AX-300','RM-A02-1')===n0+1);
  t('沒有錯誤',!p.errs.length,p.errs);
});
const T=()=>{const d=seed();Object.assign(d['items/AX-100'],{uBox:24,uPack:6});d['items/SCR']={pn:'SCR',name:'螺絲',type:'原物料',supplier:'永順螺絲',uBox:100};d['items/WSH']={pn:'WSH',name:'墊片',type:'原物料'};d['items/SF-10'].bom=[{pn:'AX-100',qty:1},{pn:'SCR',qty:4}];d['items/FG-1'].bom=[{pn:'SF-10',qty:2},{pn:'SCR',qty:3},{pn:'WSH',qty:1}];d['items/FG-2']={pn:'FG-2',name:'泵浦',type:'成品',bom:[{pn:'SF-10',qty:1},{pn:'BRG-6204',qty:2}]};d['items/FG-9']={pn:'FG-9',name:'沒BOM',type:'成品'};
  d['stock/SF-10__FG-01']={pn:'SF-10',loc:'FG-01',qty:5,since:1};d['stock/SCR__RM-A01-1']={pn:'SCR',loc:'RM-A01-1',qty:30,since:1};d['stock/WSH__RM-A02-1']={pn:'WSH',loc:'RM-A02-1',qty:50,since:1};return d};
await sec('試算',async()=>{
  p=await open(T());await A(p,'openMove',{t:'make'});await A(p,'mtype',{v:'make'});await W(p,200);await p.click('[data-act="trOpen"]');await W(p,200);
  await p.fill('#tr-0-pn','FG-1');await p.fill('#tr-0-n','10');await W(p,400);t('只做這一種最多幾個',/最多能做 [\d,]+ 個/.test(await txt(p,'#tr-0-m')),await txt(p,'#tr-0-m'));const mx=(await txt(p,'#tr-0-m')).match(/最多能做 ([\d,]+)/)[1];
  /* 5 個現成半成品＋零件：做 n 個要 SF=2n，現做 max(0,2n-5)，螺絲 4*(2n-5)+3n<=30 → n=4 */t('最多 4 個',mx==='4',mx);
  await p.click('[data-act="trAdd"]');await W(p,200);await p.fill('#tr-1-pn','FG-2');await p.fill('#tr-1-n','8');await W(p,400);
  /* SF 需 28 現有 5 現做 23；SCR 23*4+30=122 有 30 缺 92；AX 23 有 20 缺 3；BRG 16；WSH 10 */
  const x=await txt(p,'#tr-out');t('共用零件加總、半成品先用現有的',/SCR 螺絲 要 122（1 箱又 22 個）・有 30/.test(x)&&/AX-100 傳動軸 要 23/.test(x)&&/SF-10 軸組 要 28・有 5/.test(x)&&/不夠的 23 個/.test(x),x);
  t('缺的排前面',x.indexOf('AX-100')<x.indexOf('BRG-6204')&&x.indexOf('SCR')<x.indexOf('BRG-6204')&&x.indexOf('SCR')<x.indexOf('WSH'));t('缺 2 種零件',/缺 2 種零件/.test(x));
  t('叫貨照廠商分、換成整箱整包進位',/大同五金.*AX-100 傳動軸 缺 3 個，叫 1 包（6 個）/.test(x)&&/永順螺絲.*SCR 螺絲 缺 92 個，叫 1 箱（100 個）/.test(x),x);await shot(p,'trial');
  const c=await p.evaluate(async()=>{let o;const f=copyText;copyText=async s=>{o=s;return true};await A.trCopy({i:'0'});copyText=f;return o});t('複製的文字',/叫貨清單　大同五金/.test(c||''),c);t('傳到 LINE',/line/.test(await p.getAttribute('#tr-out a','href')));
  t('沒扣庫存',await st(p,'SCR','RM-A01-1')===30&&(await mv(p,9)).length===1);
  await p.click('[data-act="trAdd"]');await W(p,200);t('前面填的還在',await p.inputValue('#tr-0-pn')==='FG-1'&&await p.inputValue('#tr-1-n')==='8');await p.fill('#tr-2-pn','FG-9');await p.fill('#tr-2-n','1');await W(p,400);t('沒 BOM 會提醒先建',/還沒設定 BOM/.test(await txt(p,'#tr-2-m'))&&!!await p.$('#tr-2-m [data-act="editItem"]'));
  await p.click('[data-act="trDel"][data-i="2"]');await W(p);await p.click('[data-act="trDel"][data-i="1"]');await W(p,200);await p.fill('#tr-0-n','2');await W(p,400);t('夠的時候可以直接做',/料都夠/.test(await txt(p,'#tr-out'))&&(await p.$$('[data-act="trGo"]')).length>=1,await txt(p,'#tr-out'));await shot(p,'trial-ok');
  await p.click('[data-act="trGo"][data-t="make"]');await W(p,300);t('帶到生產',await p.inputValue('#as-qty')==='2'&&/FG-1/.test(await p.inputValue('#as-out').catch(()=>'')));await p.fill('#as-loc','FG-01');await p.click('[data-act="asmGo"]');await W(p,600);t('照算的扣：半成品用 4',await st(p,'SF-10','FG-01')===1&&await st(p,'SCR','RM-A01-1')===24&&await st(p,'FG-1','FG-01')===2,await st(p,'SF-10','FG-01'));
  await A(p,'tab',{tab:'find'});await p.fill('#f-q','FG-2');await W(p,400);await p.click('[data-act="trOpen"][data-pn="FG-2"]');await W(p,300);t('從查找的卡片進來',await p.inputValue('#tr-0-pn')==='FG-2');await p.evaluate(()=>backStep());await W(p);t('返回鍵離開試算',!await p.evaluate(()=>S.trOn));
  t('沒有錯誤',!p.errs.length,p.errs);
});
await sec('算法',async()=>{
  p=await open(seed());const r=await p.evaluate(()=>{
    /* 隨機 BOM，和最笨的做法比：一個一個做，看能不能做完 */
    let bad=[];const R=n=>Math.floor(Math.random()*n);
    for(let k=0;k<400;k++){const B={A:[['s1',1+R(3)],['s2',R(3)],['x',R(3)]],s1:[['s2',R(3)],['x',1+R(3)]],s2:[['x',R(3)],['y',1+R(3)]]},H={s1:R(8),s2:R(8),x:R(60),y:R(60)};
      const bom=p=>(B[p]||[]).filter(b=>b[1]).map(([pn,qty])=>({pn,qty})),have=p=>H[p]||0;
      const sim=n=>{const h={...H};const need=(p,q)=>{const u=Math.min(h[p]||0,q);h[p]=(h[p]||0)-u;q-=u;if(!q)return true;const b=bom(p);if(!b.length)return false;return b.every(c=>need(c.pn,q*c.qty))};return bom('A').every(c=>need(c.pn,n*c.qty))};
      let m=0;while(m<200&&sim(m+1))m++;const g=trMax('A',bom,have,1e6);if(g!==m)bad.push([g,m])}
    const o=[trOrder(3,24,6),trOrder(23,24,6),trOrder(25,24,6),trOrder(5,0,0),trOrder(24,24,0),trOrder(7,0,6)].map(x=>x.n).join();
    const loop=trCalc([{pn:'p',n:1}],p=>({p:[{pn:'q',qty:1}],q:[{pn:'p',qty:1}]})[p]||[],()=>0);return {bad:bad.slice(0,5),nb:bad.length,o,loop:!!loop};
  });t('最多能做幾個：400 組和逐個試做一樣',!r.nb,JSON.stringify(r));t('整箱整包進位',r.o==='6,24,30,5,24,12',r.o);t('BOM 繞圈不會當掉',r.loop);
});
await sec('唯讀',async()=>{
  p=await open(seed());await p.evaluate(()=>{S.me={role:'viewer',uid:'v'};S.tab='move';render()});await W(p,200);t('唯讀看得到用量',await p.isVisible('[data-act="monOpen"]').catch(()=>false));t('唯讀沒有退料按鈕',!await p.isVisible('[data-act="retOpen"]').catch(()=>false));
});
await sec('窄螢幕',async()=>{
  p=await open(T());await out(p,'BRG-6204',3);const id=(await mv(p))[0].id;
  for(const [w,z] of [[320,1],[360,1],[390,1.3]]){await p.setViewportSize({width:w,height:800});await p.evaluate(z=>document.documentElement.style.fontSize=(z*100)+'%',z);
    const go=async(n,f)=>{await f();await W(p,350);const o=await over(p);t(`${w} ${n} 沒有超出`,!o.length,o.join(' '));await shot(p,`t8-${w}-${n}`)};
    await go('紀錄',async()=>{await A(p,'tab',{tab:'move'});await A(p,'mtype',{v:'in'})});await go('退料',()=>A(p,'retOpen',{id}));await A(p,'retClose');await go('無原單',()=>A(p,'retOpen'));await A(p,'retClose');await go('用量',()=>A(p,'monOpen'));await go('用量明細',()=>A(p,'monWhy',{v:'領料'}));await A(p,'monClose');
    await go('試算',async()=>{await A(p,'trOpen',{pn:'FG-1'});await W(p);await p.fill('#tr-0-n','1000')});await A(p,'trBack')}
  t('沒有錯誤',!p.errs.length,p.errs);
});
await end();
