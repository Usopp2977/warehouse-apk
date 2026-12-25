import {open,seed,t,end} from './base.mjs';
const txt=(p,s='#view')=>p.evaluate(s=>document.querySelector(s)?.innerText||'',s);
const W=(p,n=200)=>p.waitForTimeout(n);
const act=(p,a,x='')=>p.click(`[data-act="${a}"]${x}`,{timeout:4000});
const png={name:'a.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64')};
/* ---- 手機內讀字 ---- */
let p=await open({...seed(),'items/BRG-6204-ZZ':{pn:'BRG-6204-ZZ',name:'雙蓋軸承',type:'原物料'},'items/B0L-150':{pn:'B0L-150',name:'螺栓',type:'原物料'}},{native:1});
const sent=[];p.on('request',r=>{if(!r.url().startsWith('http://localhost')&&!r.url().startsWith('blob'))sent.push(r.url())});
t('btn no key',/拍照找料號/.test(await txt(p))&&!/以圖找零件/.test(await txt(p)));
const scan=async(lines)=>{await p.evaluate(l=>{window.__lines=l},lines);if(!(await p.evaluate(()=>!!S.scan)))await act(p,'openScan','[data-mode="search"]');await p.setInputFiles('#scan-pick',png);await W(p,500)};
const hits=()=>p.evaluate(()=>(S.scan.hits||[]).map(h=>[h.pn,h.rank]));
await scan(['P/N: BRG-6204','深溝軸承 QTY 10']);
let h=await hits();t('exact',h[0]?.[0]==='BRG-6204'&&h[0][1]===0,h);t('exact only no partial',h.length===1,h);
t('still open, user picks',await p.evaluate(()=>!!S.scan&&S.form.q!=='BRG-6204'));t('photo size',await p.evaluate(()=>window.__ocr>100));

await act(p,'useHit','[data-i="0"]');await W(p);t('picked',await p.inputValue('#f-q')==='BRG-6204');await act(p,'clearQ');await W(p);
await scan(['料號BOL-I5O','other']);h=await hits();t('lookalike flagged',h.length===1&&h[0][0]==='B0L-150'&&h[0][1]===1,h);t('flag text',/字形相近，請確認/.test(await txt(p,'#scan')));
await scan(['BRG 6204 ZZ']);h=await hits();t('spaces',h[0][0]==='BRG-6204-ZZ'&&h[0][1]===0&&h.some(x=>x[0]==='BRG-6204'),h);
await scan(['BRG-6205']);h=await hits();t('one digit off = rank2',h.length>=1&&h.every(x=>x[1]===2),h);
await scan(['4710001112223']);h=await hits();t('barcode',h[0]?.[0]==='BRG-6204',h);
await scan(['今天天氣']);t('none',(await hits()).length===0&&/沒有對得上/.test(await txt(p,'#scan')));
await act(p,'useLine','[data-i="0"]');await W(p);t('use line',await p.inputValue('#f-q')==='今天天氣');await act(p,'clearQ');await W(p);
await scan([]);t('no text',/沒有讀到字/.test(await txt(p,'#scan')));
await scan('fail');t('fail msg',/讀不出來/.test(await txt(p,'#scan')));await act(p,'closeScan');
t('nothing sent',sent.filter(u=>/google|gemini/.test(u)).length===0,sent);t('errs',!p.errs.length,p.errs);
/* ---- 返回鍵（App） ---- */
p=await open(seed(),{native:1,init:"window.Capacitor.Plugins.App.addListener=(n,f)=>{if(n==='backButton')window.__back=f}"});
const back=()=>p.evaluate(()=>window.__back());
for(const n of ['move','count','items','setup']){await p.click(`#tabs [data-tab="${n}"]`);await back();t('back '+n,await p.evaluate(()=>S.tab==='find'))}
await p.click('#tabs [data-tab="setup"]');await act(p,'openSet','[data-v="plan"]');await W(p);await back();t('plan→setup',await p.evaluate(()=>S.tab==='setup'&&!S.set));await back();
await p.click('#tabs [data-tab="items"]');await act(p,'newItem');await back();t('new→items',await p.evaluate(()=>S.tab==='items'&&!S.newItem));await back();
await p.fill('#f-q','AX');await W(p);await act(p,'editItem');await W(p);await back();t('edit→find q kept',await p.evaluate(()=>S.tab==='find'&&S.form.q==='AX'));await back();t('clear q',await p.evaluate(()=>S.form.q===''));
await p.evaluate(()=>{S.ask={act:'store',pn:'X'};render()});await back();t('ask',await p.evaluate(()=>!S.ask));
await p.evaluate(()=>{window.__r='';aiConsent().catch(e=>window.__r=e.code)});await back();t('aiAsk',await p.evaluate(()=>!S.aiAsk&&window.__r==='cancelled'));
await act(p,'openScan','[data-mode="search"]');await back();t('scan',await p.evaluate(()=>!S.scan));
await back();await W(p);t('exit ask',await p.evaluate(()=>!!S.exit));await back();t('exit cancel',await p.evaluate(()=>!S.exit));
await back();await act(p,'exitGo');t('exit',await p.evaluate(()=>window.__exit===1));t('errs',!p.errs.length,p.errs);
/* ---- Gemini（假的伺服器） ---- */
const reqs=[];let reply={status:200,json:[]};
const mock=async p=>p.route('https://generativelanguage.googleapis.com/**',r=>{reqs.push({u:r.request().url(),b:r.request().postData(),k:r.request().headers()['x-goog-api-key']});const {status,json}=reply;return r.fulfill({status,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},contentType:'application/json',body:JSON.stringify(status===200?{candidates:[{content:{parts:[{text:JSON.stringify(json)}]}}]}:json)})});
const d=seed();d['items/AX-100'].note='王主任給的，大同五金，藍色';
p=await open(d,{ls:{gemini_key:'AQ.abc',gemini_model:'gemini-2.5-flash'}});await mock(p);
t('migrated',await p.evaluate(()=>!localStorage.getItem('gemini_model')));
await p.fill('#f-q','王主任給的藍色軸在哪');await W(p);reply.json=[{pn:'AX-100',why:'藍色'}];
await p.press('#f-q','Enter');await W(p,300);
t('enter asks first',await p.evaluate(()=>!!S.aiAsk)&&reqs.length===0);
await act(p,'aiNo');await W(p,300);t('cancel sends nothing',reqs.length===0);
await act(p,'aiFind');await W(p);await act(p,'aiYes');await W(p,600);
t('sent once',reqs.length===1,reqs.length);const r0=reqs[0]||{b:'',u:''};const body=r0.b.split('王主任給的藍色軸在哪').join('');
t('model',/gemini-3\.8-flash:generateContent/.test(r0.u),r0.u);t('key in header only',r0.k==='AQ.abc'&&!r0.u.includes('AQ.'));
t('no owner/supplier',!/王主任|大同五金/.test(body),body.slice(0,700));t('no qty',!/"?(qty|庫存)"?\s*[:：]\s*\d/.test(body)&&!/\b156\b/.test(body),body.slice(0,700));
t('result',/AX-100/.test(await txt(p)));
await act(p,'aiFind');await W(p,400);t('second time no ask',reqs.length===2);
for(const [st,js,re] of [[404,{error:{status:'NOT_FOUND',message:'models/x is not found'}},/模型/],[400,{error:{status:'INVALID_ARGUMENT',message:'API key not valid. Please pass a valid API key.',details:[{reason:'API_KEY_INVALID'}]}},/key/],[401,{error:{status:'UNAUTHENTICATED',message:'x'}},/key/],[403,{error:{status:'PERMISSION_DENIED',message:'x'}},/權限/],[429,{error:{status:'RESOURCE_EXHAUSTED',message:'x'}},/上限/],[503,{error:{status:'UNAVAILABLE',message:'x'}},/忙/]]){reply={status:st,json:js};await act(p,'aiFind');await W(p,400);const a=(await txt(p))+(await txt(p,'#toast'));t('err '+st,re.test(a),a.slice(0,300))}
// web photo scan goes to Gemini, asks first and dialog is on top of the scan sheet
p=await open(seed(),{ls:{gemini_key:'AIzaX'}});await mock(p);reqs.length=0;reply={status:200,json:[{pn:'AX-100',name:'傳動軸'},{pn:'QQ-1',name:''}]};
await act(p,'openScan','[data-mode="search"]');t('web says sends',/Gemini/.test(await txt(p,'#scan')));await p.setInputFiles('#scan-pick',png);await W(p,300);
t('scan asks',await p.evaluate(()=>!!S.aiAsk)&&!reqs.length);await act(p,'aiYes').catch(e=>t('dialog on top',0,e.message.slice(0,300)));await W(p,600);
t('web scan result',reqs.length===1&&/AX-100/.test(await p.evaluate(()=>JSON.stringify(S.scan&&S.scan.cands))));
t('errs',!p.errs.length,p.errs);
/* ---- 角色 ---- */
for(const role of ['admin','warehouse','viewer']){const ro=role==='viewer';
 p=await open(seed());await p.evaluate(r=>{S.me={name:'測試',role:r};render()},role);await W(p);
 for(const n of ['find','move','count','items','setup']){await p.click(`#tabs [data-tab="${n}"]`);await W(p,40)}
 await act(p,'openSet','[data-v="members"]');await W(p);t(role+' members',(await txt(p)).length>10&&!/undefined/.test(await txt(p)),await txt(p));
 await p.evaluate(()=>A.openMove({pn:'BRG-6204',t:'out',loc:'RM-A01-1'}));await W(p);if(ro){t('viewer 沒有出庫表單',!(await p.isVisible('#x-qty'))&&/唯讀帳號/.test(await txt(p)));await p.evaluate(()=>{S.form.xqty='1';run('submitMove',{},null)})}else{await p.fill('#x-qty','1');await W(p,100);await act(p,'submitMove')}await W(p,400);
 t(role+' out',(await p.evaluate(()=>totOf('BRG-6204')))===(role==='viewer'?156:155));
 await p.evaluate(()=>{A.openMove({t:'in'})});await W(p);if(ro){t('viewer 沒有入庫表單',!(await p.isVisible('#s-pn')));await p.evaluate(()=>run('store',{},null))}else{await p.fill('#s-pn','V-1');await W(p,60);await p.fill('#s-nm','v');await p.fill('#s-qty','1');await p.fill('#s-loc','FG-01');await act(p,'store');await W(p,300);}
 if(role==='viewer')t('viewer no ask',await p.evaluate(()=>!S.ask&&!itemOf('V-1')));else{await W(p,600);await act(p,'askYes');await W(p,400);t(role+' in',await p.evaluate(()=>totOf('V-1')===1))}
 await p.evaluate(()=>A.editItem({id:'AX-100'}));await W(p);if(ro){t('viewer 沒有儲存按鈕',!(await p.isVisible('[data-act="saveItem"]')));await p.evaluate(()=>{S.form.einame='改名';run('saveItem',{id:'AX-100'},null)})}else{await p.fill('#ei-name','改名');await act(p,'saveItem');}await W(p,400);t(role+' edit',(await p.evaluate(()=>itemOf('AX-100').name==='改名'))===(role!=='viewer'));
 await p.evaluate(()=>A.editItem({id:'BRG-6204'}));await W(p);await p.evaluate(()=>document.querySelectorAll('details').forEach(d=>d.open=true));
 const del='[data-act="delItem"]';t(role+' del in edit',!!(await p.$(del)));if(ro)t('viewer 沒有刪除按鈕',!(await p.isVisible(del)));else if(await p.$(del)){await p.click(del);await W(p,600);if(await p.$('[data-act="askYes"]'))await p.click('[data-act="askYes"]');await W(p,500);t(role+' del gate',(await p.evaluate(()=>!itemOf('BRG-6204')))===(role==='admin'))}
 t(role+' errs',!p.errs.length,p.errs);
}
/* ---- 第一次使用 → 核准 ---- */
p=await open({});t('first steps',/第一次盤點，四步/.test(await txt(p)));
await p.click('#tabs [data-tab="items"]');await act(p,'newItem');await p.fill('#m-pn','N-1');await p.fill('#m-name','件');await act(p,'addItem');await W(p,300);
await p.click('#tabs [data-tab="count"]');await W(p);await p.fill('#f-loc','L-1');await p.fill('#f-pn','N-1');await p.fill('#f-qty','8');await act(p,'addCount');await W(p,300);
t('issue btn',/先處理 1 項才能核准/.test(await txt(p)),await txt(p));await act(p,'addLocQuick');await W(p,300);
await act(p,'approve');await W(p,300);if(!(await p.evaluate(()=>!!S.meta.opened))){await act(p,'approve').catch(()=>{});await W(p,500)}
t('approved',await p.evaluate(()=>!!S.meta.opened&&totOf('N-1')===8));await p.click('#tabs [data-tab="count"]');await W(p);t('verify now',/今天核對進度/.test(await txt(p)));t('errs',!p.errs.length,p.errs);
await end();
