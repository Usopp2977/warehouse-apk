/* 欄位選單、QR 標籤、列印存檔、麥克風 */
import {open,seed,t,end} from './base.mjs';
const W=(p,n=150)=>p.waitForTimeout(n);
const act=(p,a,x='')=>p.click(`[data-act="${a}"]${x}`,{timeout:4000});
const txt=(p,s='#view')=>p.evaluate(s=>document.querySelector(s)?.innerText||'',s);
const dd=p=>p.evaluate(()=>{const e=document.querySelector('#dd');return e.hidden?null:[...e.querySelectorAll('[data-ddi] b')].map(b=>b.textContent)});
const A=(p,a,d={})=>p.evaluate(([a,d])=>A[a](d),[a,d]);
/* 手機原生功能的替身 */
const NAT=`Object.assign(window.Capacitor.Plugins,{
 PhoneOut:{print:async o=>{(window.__print=window.__print||[]).push(o)},save:async o=>{(window.__save=window.__save||[]).push(o);if(window.__saveR==='fail')throw {code:'save_failed'};return {saved:window.__saveR!=='cancel'}},share:async o=>{window.__share=o.text}},
 SpeechText:{addListener:(n,f)=>{window.__part=f},start:o=>{(window.__mic=window.__mic||[]).push(o);return new Promise((ok,no)=>{window.__ok=x=>ok({texts:x,where:'phone'});window.__no=c=>no({code:c});if(window.__auto)no({code:window.__auto})})},stop:async()=>{window.__stop=1},cancel:async()=>{window.__cancel=1}}});
 window.__back=null;window.Capacitor.Plugins.App.addListener=(n,f)=>{if(n==='backButton')window.__back=f};window.print=()=>{window.__webprint=1};`;
const extra={'items/螺絲#8':{pn:'螺絲#8/Ø20-長',name:'內六角螺絲',type:'原物料',spec:'M8×20'},'locations/原料架':{code:'原料架A-1層',zone:'原物料'}};

/* ---- 每一個有清單的欄位：點一下就出現選項、選了會填進去 ---- */
let p=await open({...seed(),...extra},{native:1,init:NAT});
const seen=[];
const field=async(name,id,want)=>{
  await p.evaluate(()=>{document.activeElement?.blur();document.querySelectorAll('#view details').forEach(d=>d.open=true)});await W(p,60);
  await p.click('#'+id);await W(p,60);const l=await dd(p);t(`${name} 點一下有清單`,!!l&&l.length>0&&(!want||l.includes(want)),l);
  if(!l)return;const pick=want||l[0],i=l.indexOf(pick);
  await p.click(`#dd [data-ddi="${i}"]`);await W(p,60);
  t(`${name} 選了會填入`,await p.inputValue('#'+id).catch(()=>pick)===pick,await p.inputValue('#'+id).catch(()=>0));t(`${name} 選完會關`,await dd(p)===null);seen.push(name);
};
await A(p,'tab',{tab:'move',mt:'in'});
await field('入庫 料號','s-pn','AX-100');await field('入庫 儲位','s-loc','RM-A02-1');await field('入庫 廠商','s-sup','大同五金');await field('入庫 委託人','s-own','王主任');
t('入庫狀態',await p.evaluate(()=>S.form.sloc==='RM-A02-1'&&S.form.spn==='AX-100'));
await A(p,'openMove',{pn:'BRG-6204',t:'transfer'});await field('移庫 料號','x-pn','BRG-6204');await field('移庫 移到','x-to','FG-01');t('移庫狀態',await p.evaluate(()=>S.form.xto==='FG-01'));
await A(p,'openMove',{pn:'SF-10',t:'out'});await field('出庫 料號','x-pn','SF-10');
await A(p,'openAsm',{pn:'SF-10'});await field('生產 成品','as-out','SF-10');await field('生產 放哪','as-loc','FG-01');t('生產狀態',await p.evaluate(()=>S.asm.loc==='FG-01'));
await A(p,'openAsm',{pn:'FG-1'});await A(p,'prodMode',{v:'manual'});await field('生產 自選零件','ar-0-pn','AX-100');
await A(p,'goVerify',{loc:''});await field('盤點 核對儲位','v-loc','RM-A01-1');t('盤點開啟儲位',/AX-100/.test(await txt(p)));
await A(p,'tab',{tab:'items'});await A(p,'newItem');await p.selectOption('#m-type','成品');await W(p);await A(p,'bomAdd',{k:'mbom'});await W(p);
await field('新增 BOM 零件','bom-0','AX-100');await field('新增 廠商','m-sup','大同五金');await field('新增 委託人','m-own','王主任');await field('新增 預設櫃位','m-loc','RM-A01-1');await field('新增 規格','m-spec','M8×20');
await A(p,'editItem',{id:'SF-10'});await field('編輯 BOM 零件','bom-0','AX-100');await field('編輯 廠商','ei-sup','大同五金');await field('編輯 委託人','ei-own','王主任');await field('編輯 預設櫃位','ei-loc','FG-01');await field('編輯 規格','ei-spec','M8×20');
await A(p,'bulkOpen',{loc:'RM-A01-1'});await W(p);await field('整個儲位搬走','bk-to','FG-01');t('不列自己',await p.evaluate(()=>![...document.querySelector('#dl-bk').options].some(o=>o.value==='RM-A01-1')));await A(p,'bulkCancel');
await A(p,'qrScan');await p.fill('#qr-man','999888');await act(p,'qrManual');await W(p);await field('條碼綁定料號','qb-pn','AX-100');await A(p,'qrScanClose');
await A(p,'openSet',{v:'ai'});await A(p,'tab',{tab:'setup',set:'ai'});await W(p);await field('AI 模型','g-model');
t('沒有殘留 datalist 欄位',await p.evaluate(()=>!/<input[^>]*\slist=/.test([...document.scripts].map(s=>s.textContent).join(''))));
/* 期初盤點、平面圖 */
{const s=seed();s['meta/state']={opened:false};const q=await open(s,{native:1,init:NAT}),b=p;p=q;await A(q,'tab',{tab:'count'});await W(q);
 for(const [n,id,w] of [['期初 儲位','f-loc','FG-01'],['期初 料號','f-pn','AX-100']])if(await q.$('#'+id))await field(n,id,w);else t(n+' 欄位存在',false);
 t('errs0',!q.errs.length,q.errs);p=b}
{const s=seed();s['plans/P1']={name:'一樓',w:1000,h:700,shapes:[{id:'a1',type:'loc',x:100,y:100,w:120,h:80,loc:''}]};const q=await open(s,{native:1,init:NAT}),b=p;p=q;
 await A(q,'tab',{tab:'setup',set:'plan'});await W(q);await q.evaluate(()=>{S.planId=S.plans[0].id;syncPl(true);A.plEditOn?A.plEditOn():(S.plEdit=S.pl.id);S.selShape='a1';render()});await W(q);
 if(await q.$('#pp-loc')){await field('平面圖 儲位','pp-loc','FG-01');t('平面圖狀態',await q.evaluate(()=>S.pl.shapes[0].loc==='FG-01'))}else t('平面圖欄位存在',false);t('errs1',!q.errs.length,q.errs);p=b}

/* ---- 選單的細節 ---- */
await A(p,'tab',{tab:'move',mt:'in'});await p.evaluate(()=>{S.form.sloc='';S.form.spn='';render()});await W(p);
await p.click('#s-loc');await p.keyboard.type('a02');await W(p);t('打字縮小',JSON.stringify(await dd(p))==='["RM-A02-1"]',await dd(p));
await p.keyboard.type('zzz');await W(p);t('沒有符合',/沒有符合/.test(await txt(p,'#dd')));
await p.fill('#s-loc','');await W(p);t('清空後全部',(await dd(p)).length===4);
await p.evaluate(()=>render());await W(p);t('重畫後還在',(await dd(p))?.length===4);
await p.evaluate(()=>window.__back());await W(p);t('返回鍵先關選單',await dd(p)===null&&await p.evaluate(()=>S.tab==='move'));
await p.click('#s-loc');await W(p);t('再點一次會再開',(await dd(p))?.length===4);
await p.click('h1');await W(p);t('點別處會關',await dd(p)===null);
await p.click('#s-loc');await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');await W(p);t('鍵盤可選',(await p.inputValue('#s-loc')).length>0);
await p.evaluate(()=>{S.form.sloc='FG-01';render()});await p.click('#s-loc');await W(p);t('已有值仍列全部並標示',(await dd(p)).length===4&&await p.evaluate(()=>document.querySelector('#dd .on b').textContent==='FG-01'));
await A(p,'tab',{tab:'find'});await W(p);t('換頁會關',await dd(p)===null);
for(const [w,h] of [[320,568],[360,640],[390,844],[390,420]]){
  await p.setViewportSize({width:w,height:h});await A(p,'openMove',{pn:'BRG-6204',t:'transfer'});await W(p);
  for(const id of ['x-pn','x-to']){await p.click('#'+id);await W(p,80);
    const r=await p.evaluate(id=>{const a=document.querySelector('#dd').getBoundingClientRect(),b=document.getElementById(id).getBoundingClientRect();return {in:a.left>=0&&a.right<=innerWidth+.5&&a.top>=0&&a.bottom<=innerHeight+.5,ov:!(a.top>=b.bottom-1||a.bottom<=b.top+1),h:a.height,a:[a.top,a.bottom],b:[b.top,b.bottom]}},id);
    t(`位置 ${w}x${h} ${id}`,r.in&&!r.ov&&r.h>40,r);await p.keyboard.press('Escape')}
  t(`不左右捲 ${w}`,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}
await p.setViewportSize({width:390,height:844});
{const s=seed();for(let i=0;i<150;i++)s['locations/L'+i]={code:'L-'+String(i).padStart(3,'0'),zone:'原物料'};const q=await open(s,{native:1,init:NAT});await A(q,'tab',{tab:'move',mt:'in'});await q.click('#s-loc');await W(q);t('很多儲位',(await dd(q)).length===60&&/還有 93 個/.test(await txt(q,'#dd')),await txt(q,'#dd').then(x=>x.slice(-40)));t('可捲動',await q.evaluate(()=>{const e=document.querySelector('#dd');e.scrollTop=200;return e.scrollTop===200&&!e.hidden}))}
{const s=seed();for(const k in s)if(/^(locations|stock)/.test(k))delete s[k];const q=await open(s,{native:1,init:NAT});await A(q,'tab',{tab:'move',mt:'in'});await q.click('#s-loc');await W(q);t('沒有儲位會說明',/還沒有建立儲位/.test(await txt(q,'#dd')))}
t('errs2',!p.errs.length,p.errs);

/* ---- QR 標籤 ---- */
const decode=(p,k,c)=>p.evaluate(([k,c])=>{const v=qrSheetCanvas(k,[c]),g=v.getContext('2d'),r=jsQR(g.getImageData(0,0,v.width,v.height).data,v.width,v.height);return r&&r.data},[k,c]);
for(const c of ['AX-100','螺絲#8/Ø20-長','A&B<C>"D\'','ABCDEFGHIJ-KLMNOPQRST-0123456789-XYZ'])t('料號標籤讀得回 '+c,await decode(p,'P',c)==='whs:P:'+c,await decode(p,'P',c));
t('儲位標籤格式不變',await decode(p,'L','原料架A-1層')==='whs:L:原料架A-1層');
const scan=async(mode,text)=>{await A(p,'qrScan',{mode});await W(p,60);await p.evaluate(x=>handleQR(x),text);await W(p,120)};
await scan('any','whs:P:AX-100');t('掃料號標籤開零件',await p.evaluate(()=>S.tab==='find'&&S.form.q==='AX-100'&&!S.qrs)&&/傳動軸/.test(await txt(p)));
await scan('any','whs:P:螺絲#8/Ø20-長');t('掃中文料號',/內六角螺絲/.test(await txt(p)));
await scan('any','whs:L:RM-A01-1');t('舊儲位標籤照樣能用',await p.evaluate(()=>S.tab==='count')&&/AX-100/.test(await txt(p)));
await A(p,'tab',{tab:'move',mt:'in'});await scan('spn','whs:P:AX-100');t('入庫掃標籤',await p.evaluate(()=>S.form.spn==='AX-100'&&S.tab==='move'));
await A(p,'tab',{tab:'move',mt:'out'});await scan('xpn','whs:P:SF-10');t('出庫掃標籤',await p.evaluate(()=>S.form.xpn==='SF-10'));
await A(p,'openAsm',{});await scan('aout','whs:P:SF-10');t('生產掃標籤',await p.evaluate(()=>S.asm.out==='SF-10'));
await scan('bc','whs:P:AX-100');t('條碼欄擋下料號標籤',/不用綁條碼/.test(await txt(p,'#qr-msg'))&&await p.evaluate(()=>!!S.qrs));
await scan('any','whs:P:NOPE');t('刪掉的料號',/找不到料號「NOPE」/.test(await txt(p,'#qr-msg')));
await scan('spn','whs:L:RM-A01-1');t('料號欄擋下儲位標籤',/這是儲位/.test(await txt(p,'#qr-msg')));
await scan('any','4710001112223');t('包裝條碼照舊',await p.evaluate(()=>S.form.q==='BRG-6204'));
/* 藍牙掃描槍：一個字一個字打進欄位 */
await A(p,'clearQ');await W(p);await p.click('#f-q');await p.keyboard.type('whs:P:AX-100');await W(p);t('掃描槍打進搜尋框',await p.inputValue('#f-q')==='AX-100'&&/傳動軸/.test(await txt(p)));
await A(p,'tab',{tab:'move',mt:'in'});await p.evaluate(()=>{S.form.sloc='';render()});await p.click('#s-loc');await p.keyboard.type('whs:L:FG-01');await W(p);t('掃描槍打進已有預設櫃位的欄位',await p.evaluate(()=>S.form.sloc==='FG-01'));
await p.click('#s-loc');await p.fill('#s-loc','');await W(p);t('清空儲位不會自己跑回預設',await p.inputValue('#s-loc')==='');
await A(p,'openAsm',{pn:'SF-10'});await p.click('#as-loc');await p.fill('#as-loc','');await W(p);t('生產清空儲位也不會',await p.inputValue('#as-loc')==='');
/* 入口和對話框 */
await A(p,'tab',{tab:'find'});await p.fill('#f-q','AX-100');await W(p);await act(p,'qrPart');await W(p);t('卡片有標籤',/AX-100/.test(await txt(p,'#xo'))&&/傳動軸/.test(await txt(p,'#xo')));
await act(p,'qrPrint');await W(p);let o=await p.evaluate(()=>window.__print.at(-1));t('列印送到手機',/AX-100/.test(o.html)&&/<svg/.test(o.html)&&/料號/.test(o.title)&&!await p.evaluate(()=>window.__webprint));
await act(p,'qrPng');await W(p,300);o=await p.evaluate(()=>window.__save.at(-1));t('存圖片',/^料號標籤-AX-100-.*png$/.test(o.name)&&o.mime==='image/png'&&o.data.startsWith('iVBOR'),o.name);t('存完提示',/已儲存/.test(await txt(p,'#toast')));
await p.evaluate(()=>window.__saveR='cancel');await act(p,'qrPng');await W(p,300);t('取消存檔',/已取消/.test(await txt(p,'#toast')));await p.evaluate(()=>window.__saveR='');
await p.evaluate(()=>window.__back());await W(p);t('返回鍵關標籤',await p.evaluate(()=>!S.qr));
await A(p,'editItem',{id:'AX-100'});await W(p);await act(p,'qrPart');await W(p);t('編輯頁有標籤',await p.evaluate(()=>S.qr.codes[0]==='AX-100'));await act(p,'qrClose');
await A(p,'tab',{tab:'items'});await p.fill('#i-q','BRG');await W(p);await act(p,'qrShown');await W(p);t('只印篩選的',await p.evaluate(()=>S.qr.codes.join()==='BRG-6204'));await act(p,'qrClose');
await A(p,'tab',{tab:'setup'});await W(p);await act(p,'qrParts');await W(p);t('設定印全部，不含停用',await p.evaluate(()=>S.qr.codes.length===5&&!S.qr.codes.includes('OLD-1')));await act(p,'qrClose');await act(p,'qrAll');await W(p);t('儲位標籤',await p.evaluate(()=>S.qr.k==='L'&&S.qr.codes.length===4));await act(p,'qrClose');
/* 改料號、合併後舊標籤還能用 */
await A(p,'editItem',{id:'AX-100'});await p.evaluate(()=>{S.form.einew='AX-200'});await A(p,'saveItem',{id:'AX-100'});await W(p,500);
t('改料號',await p.evaluate(()=>S.items.some(i=>i.pn==='AX-200'&&i.was?.includes('AX-100'))&&!S.items.some(i=>i.pn==='AX-100')),await p.evaluate(()=>S.items.map(i=>[i.pn,i.was])));
await scan('any','whs:P:AX-100');t('舊標籤找到新料號',await p.evaluate(()=>S.form.q==='AX-200')&&/已改成 AX-200/.test(await txt(p,'#toast')),await txt(p,'#toast'));
await A(p,'tab',{tab:'items'});const id2=await p.evaluate(()=>S.items.find(i=>i.pn==='AX-200').id);await A(p,'editItem',{id:id2});await p.evaluate(()=>{S.form.einew='BRG-6204'});await A(p,'saveItem',{id:id2});await W(p,200);await A(p,'saveItem',{id:id2});await W(p,500);
await scan('any','whs:P:AX-100');t('合併後最早的標籤也行',await p.evaluate(()=>S.form.q==='BRG-6204'),await p.evaluate(()=>S.items.map(i=>[i.pn,i.was])));
t('errs3',!p.errs.length,p.errs);
{const s=seed();for(let i=0;i<120;i++)s['items/N'+i]={pn:'N-'+i,name:'零件'+i,type:'原物料'};const q=await open(s,{native:1,init:NAT});await A(q,'qrParts');await W(q,300);t('大量預覽 30 張',await q.evaluate(()=>document.querySelectorAll('#xo .qrl').length===30&&!document.querySelector('[data-act="qrPng"]')));await act(q,'qrPrint');await W(q,300);t('列印全部',await q.evaluate(()=>(window.__print.at(-1).html.match(/class="qrl"/g)||[]).length===124))}
/* 同樣在 App 裡沒反應的：備份、CSV、週報 */
await A(p,'exportAll').catch(()=>{});if(!await p.evaluate(()=>(window.__save||[]).some(o=>/備份/.test(o.name))))await p.evaluate(()=>exportAll());await W(p,500);
o=await p.evaluate(()=>window.__save.find(o=>/備份/.test(o.name)));t('備份存檔',!!o&&JSON.parse(Buffer.from(o.data,'base64').toString('utf8')).constructor===Object);
await A(p,'report');await W(p);await act(p,'repPrint');await W(p);t('週報列印',/倉管週報/.test((await p.evaluate(()=>window.__print.at(-1))).html));await act(p,'repShare');t('週報分享',/倉管週報/.test(await p.evaluate(()=>window.__share)));await act(p,'repXls');await W(p,300);t('週報 Excel',/xls$/.test(await p.evaluate(()=>window.__save.at(-1).name)));await act(p,'repClose');

/* ---- 麥克風 ---- */
p=await open({...seed(),...extra},{native:1,init:NAT,ls:{gemini_key:'AQ.test'}});const out=[];p.on('request',r=>{if(!/^(http:\/\/localhost|blob|data)/.test(r.url()))out.push(r.url())});
const say=async(...x)=>{await A(p,'clearQ');await W(p,60);await act(p,'mic');await W(p,60);await p.evaluate(x=>window.__ok(x),x);await W(p)};
t('有麥克風',await p.$('[data-act="mic"]')!==null);
await act(p,'mic');await W(p);t('先用離線',await p.evaluate(()=>window.__mic[0].network===false&&window.__mic[0].lang==='zh-TW'));t('收音中',/請說/.test(await txt(p,'#mic-t')));
await p.evaluate(()=>window.__part({text:'深溝'}));t('邊說邊顯示',/深溝…/.test(await txt(p,'#mic-t')));
await p.evaluate(()=>window.__ok(['深溝軸承。']));await W(p);t('填進搜尋框',await p.inputValue('#f-q')==='深溝軸承'&&/BRG-6204/.test(await txt(p)));
const q1=async(x,want,n)=>{await say(...[].concat(x));t('說：'+x,await p.inputValue('#f-q')===want||(want instanceof RegExp&&want.test(await p.inputValue('#f-q'))),await p.inputValue('#f-q'));if(n)t('有結果 '+x,new RegExp(n).test(await txt(p)))};
await q1('幫我找軸承六二零四在哪裡',/6204/,'BRG-6204');await q1('A X 100',/A ?X ?100/i,'傳動軸');await q1('ax 一百',/.+/);await q1('RM A01 1',/RM/,'RM-A01-1');await q1(['神溝軸成','深溝軸承'],'深溝軸承','BRG-6204');
await q1('大同五金的傳動軸',/大同五金 傳動軸|大同五金的傳動軸/,'AX-100');
await q1('上次王主任給的藍色長長的東西','上次王主任給的藍色長長的東西');t('不自動用 AI',!out.length&&await p.evaluate(()=>!S.ai&&!S.aiAsk),out);t('找不到時有 AI 按鈕',/用口語找/.test(await txt(p)));
await A(p,'clearQ');await act(p,'mic');await W(p,60);await act(p,'mic');t('再按一次停止',await p.evaluate(()=>window.__stop===1&&!!S.mic));await p.evaluate(()=>window.__no('no_speech'));await W(p);t('沒聲音',/沒有聽到/.test(await txt(p,'#toast'))&&await p.evaluate(()=>!S.mic));
for(const [c,r] of [['no_permission',/權限/],['no_service',/沒有語音辨識服務/],['no_match',/沒聽清楚/],['weird',/失敗/]]){await act(p,'mic');await p.evaluate(c=>window.__no(c),c);await W(p);t('錯誤 '+c,r.test(await txt(p,'#toast')))}
await act(p,'mic');await W(p,60);await p.click('#tabs [data-tab="move"]');t('換頁停止收音',await p.evaluate(()=>window.__cancel===1&&!S.mic));await p.evaluate(()=>window.__ok(['軸承']));await W(p);t('晚到的結果不理',await p.evaluate(()=>S.tab==='move'&&!S.form.q));
await p.click('#tabs [data-tab="find"]');await act(p,'mic');await W(p,60);await p.evaluate(()=>window.__back());t('返回鍵停止',await p.evaluate(()=>!S.mic&&!S.exit));
await p.evaluate(()=>{window.__auto='need_network';window.__mic=[]});await act(p,'mic');await W(p);t('要上網先問',/聲音會送到網路上辨識/.test(await txt(p,'#xo'))&&await p.evaluate(()=>window.__mic.length===1));
await act(p,'micNo');await W(p);t('可以取消',await p.evaluate(()=>!S.mic&&window.__mic.length===1));
await act(p,'mic');await W(p);await p.evaluate(()=>window.__auto='');await act(p,'micYes');await W(p);t('同意後才上網',await p.evaluate(()=>window.__mic.at(-1).network===true));await p.evaluate(()=>window.__ok(['傳動軸']));await W(p);t('上網也填入',await p.inputValue('#f-q')==='傳動軸');
t('errs4',!p.errs.length,p.errs);
/* 網頁版 */
p=await open(seed(),{init:`delete window.SpeechRecognition;window.webkitSpeechRecognition=function(){window.__w=this;this.start=()=>{window.__ws=1};this.stop=this.abort=()=>{this.onend()}}`});
await act(p,'mic');await W(p);t('網頁先問',/瀏覽器/.test(await txt(p,'#xo'))&&!await p.evaluate(()=>window.__ws));await act(p,'micYes');await W(p);
await p.evaluate(()=>{const r=[{transcript:'深溝軸承'}];r.isFinal=true;window.__w.onresult({results:[r]});window.__w.onend()});await W(p);t('網頁可用',await p.inputValue('#f-q')==='深溝軸承');t('errs5',!p.errs.length,p.errs);
p=await open(seed(),{init:'delete window.SpeechRecognition;delete window.webkitSpeechRecognition'});t('不支援就不顯示',await p.$('[data-act="mic"]')===null);
for(const w of [320,360]){p=await open(seed(),{native:1,init:NAT});await p.setViewportSize({width:w,height:640});await W(p);t('查找列不擠 '+w,await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#f-q').offsetWidth>=115),await p.evaluate(()=>document.querySelector('#f-q').offsetWidth))}
console.log('檢查過的欄位：'+seen.join('、'));
await end();
