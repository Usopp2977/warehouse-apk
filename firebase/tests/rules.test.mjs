// 倉管 App Firestore 規則＋交易測試（Firestore Emulator 實跑）
// 執行：cd firebase && npm install && npm test
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';

const here = dirname(fileURLToPath(import.meta.url));
const RULES = readFileSync(join(here, '..', 'firestore.rules'), 'utf8');

// 直接載入 App（www/index.html）裡的交易核心程式碼，測的就是 App 實際用的那段
const HTML = readFileSync(join(here, '..', '..', 'warehouse-apk', 'www', 'index.html'), 'utf8');
const sidSrc = HTML.match(/const sid=s=>\{.*\};?\n/)[0];
const core = HTML.slice(HTML.indexOf('/* @@TXCORE-BEGIN'), HTML.indexOf('/* @@TXCORE-END */'));
const lib = new Function(sidSrc + core + '\nreturn {sid,txCore,txCloud,packJobs,newRid,TX_MAX};')();
const stockKey = (pn, loc) => lib.sid(pn) + '__' + lib.sid(loc);
const FV = firebase.firestore.FieldValue;

const T = 'T1';
let env;
const fsOf = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const rootOf = (uid, team = T) => fsOf(uid).collection('teams').doc(team);
let ridN = 0;
const job = (type, ops, moves = [], rid) => ({ rid: rid || `test-${Date.now().toString(36)}-${++ridN}`, type, memo: '', ops, moves });
const run = (uid, j) => { const fs = fsOf(uid); return lib.txCloud(fs, fs.collection('teams').doc(T), uid, uid, j, FV, stockKey); };
async function qty(pn, loc) {
  let v;
  await env.withSecurityRulesDisabled(async c => { const s = await c.firestore().doc(`teams/${T}/stock/${stockKey(pn, loc)}`).get(); v = s.exists ? s.data().qty : null; });
  return v;
}
async function count(col) {
  let n;
  await env.withSecurityRulesDisabled(async c => { n = (await c.firestore().collection(`teams/${T}/${col}`).get()).size; });
  return n;
}

before(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
  env = await initializeTestEnvironment({ projectId: 'demo-warehouse', firestore: { rules: RULES, host, port: +port } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    const m = (team, uid, role, active = true) => db.doc(`teams/${team}/members/${uid}`).set({ name: uid, role, active });
    await m(T, 'admin1', 'admin'); await m(T, 'wh1', 'warehouse'); await m(T, 'wh2', 'warehouse');
    await m(T, 'wh3', 'warehouse'); await m(T, 'wh4', 'warehouse'); await m(T, 'wh5', 'warehouse'); await m(T, 'wh6', 'warehouse');
    await m(T, 'view1', 'viewer'); await m(T, 'off1', 'warehouse', false);
    await m('T2', 'x2', 'admin');
    await db.doc(`teams/${T}/items/A`).set({ pn: 'A', name: '零件A' });
    await db.doc(`teams/T2/items/B`).set({ pn: 'B', name: '別隊' });
    // 舊版（v45）留下來的庫存文件：沒有 lastLedger
    await db.doc(`teams/${T}/stock/${stockKey('OLD', 'L1')}`).set({ pn: 'OLD', loc: 'L1', qty: 10, since: 1 });
  });
});

// ---------------- Phase 2：登入與角色 ----------------
test('T01 未登入不能讀', async () => { await assertFails(rootOf(null).collection('items').doc('A').get()); });
test('T02 不在名單的帳號不能讀資料，但可以讀自己的成員文件（才能顯示 UID）', async () => {
  await assertFails(rootOf('stranger').collection('items').doc('A').get());
  const s = await assertSucceeds(rootOf('stranger').collection('members').doc('stranger').get());
  assert.equal(s.exists, false);
});
test('T03 停用帳號不能讀寫', async () => {
  await assertFails(rootOf('off1').collection('items').doc('A').get());
  await assertFails(rootOf('off1').collection('items').doc('Z').set({ pn: 'Z' }));
});
test('T04 唯讀可以讀、不能寫', async () => {
  await assertSucceeds(rootOf('view1').collection('items').doc('A').get());
  await assertFails(rootOf('view1').collection('items').doc('Z').set({ pn: 'Z' }));
  await assertFails(rootOf('view1').collection('moves').doc('m1').set({ type: 'in', pn: 'A', loc: 'L', qty: 1 }));
});
test('T05 倉管可寫主檔，不能刪儲位；管理員可以', async () => {
  await assertSucceeds(rootOf('wh1').collection('locations').doc('L9').set({ code: 'L9' }));
  await assertFails(rootOf('wh1').collection('locations').doc('L9').delete());
  await assertSucceeds(rootOf('admin1').collection('locations').doc('L9').delete());
});
test('T06 成員管理只有管理員；管理員不能把自己降級', async () => {
  await assertFails(rootOf('wh1').collection('members').doc('new1').set({ name: 'n', role: 'admin', active: true }));
  await assertSucceeds(rootOf('admin1').collection('members').doc('new1').set({ name: 'n', role: 'warehouse', active: true }));
  await assertFails(rootOf('admin1').collection('members').doc('new1').set({ name: 'n', role: 'boss', active: true }));
  await assertFails(rootOf('admin1').collection('members').doc('admin1').update({ role: 'viewer' }));
  await assertFails(rootOf('admin1').collection('members').doc('admin1').update({ active: false }));
  await assertFails(rootOf('wh1').collection('members').doc('wh1').update({ role: 'admin' }));
});
test('T07 不同共用代碼的資料互相隔離', async () => {
  await assertFails(rootOf('wh1', 'T2').collection('items').doc('B').get());
  await assertFails(rootOf('x2').collection('items').doc('A').get());
});
test('T08 未列出的集合一律拒絕', async () => {
  await assertFails(rootOf('admin1').collection('secret').doc('x').set({ a: 1 }));
  await assertFails(rootOf('admin1').collection('secret').doc('x').get());
});

// ---------------- Phase 3：庫存交易 ----------------
test('S01 入庫 100、出庫 30 → 剩 70，帳本與異動各 2 筆', async () => {
  assert.equal(await run('wh1', job('in', [{ pn: 'A', loc: 'L1', d: 100 }], [{ type: 'in', pn: 'A', loc: 'L1', qty: 100 }])), 'ok');
  assert.equal(await run('wh2', job('out', [{ pn: 'A', loc: 'L1', d: -30 }], [{ type: 'out', pn: 'A', loc: 'L1', qty: 30 }])), 'ok');
  assert.equal(await qty('A', 'L1'), 70);
  assert.equal(await count('stockLedger'), 2);
  assert.equal(await count('moves'), 2);
});
test('S02 只有 10 個卻要出 15 → 拒絕，數量不變', async () => {
  await run('wh1', job('in', [{ pn: 'A', loc: 'L1', d: 10 }]));
  await assert.rejects(run('wh1', job('out', [{ pn: 'A', loc: 'L1', d: -15 }])), e => e.code === 'wh/neg');
  assert.equal(await qty('A', 'L1'), 10);
});
test('S03 繞過 App 直接改庫存（沒有帳本）→ 規則拒絕', async () => {
  const r = rootOf('wh1');
  await assertFails(r.collection('stock').doc(stockKey('A', 'L1')).set({ pn: 'A', loc: 'L1', qty: 999 }));
  await assertFails(r.collection('stock').doc(stockKey('OLD', 'L1')).update({ qty: 999 }));
});
test('S04 偽造帳本：數量為負、或「改前數量」對不上 → 規則拒絕', async () => {
  const fs = fsOf('wh1'), r = fs.collection('teams').doc(T), k = stockKey('OLD', 'L1');
  const fake = (beforeQ, afterQ, rid) => {
    const b = fs.batch(), lid = rid + '_0';
    b.set(r.collection('requests').doc(rid), { by: 'wh1', ts: FV.serverTimestamp(), n: 1, type: 'adjust' });
    b.set(r.collection('stockLedger').doc(lid), { rid, sid: k, pn: 'OLD', loc: 'L1', before: beforeQ, after: afterQ, delta: afterQ - beforeQ, type: 'adjust', memo: '', by: 'wh1', name: 'wh1', at: 1, ts: FV.serverTimestamp() });
    b.set(r.collection('stock').doc(k), { pn: 'OLD', loc: 'L1', qty: afterQ, since: 1, lastLedger: lid, lastReq: rid });
    return b.commit();
  };
  await assertFails(fake(10, -5, 'fake-neg-0001'));
  await assertFails(fake(0, 999, 'fake-bef-0001'));   // 實際是 10，帳本卻寫 0
  await assertSucceeds(fake(10, 7, 'real-ok-00001'));  // 對得起來的就可以（這也證明規則不是一律擋）
  assert.equal(await qty('OLD', 'L1'), 7);
});
test('S05 帳本、請求編號不能改、不能刪；單獨新增帳本（沒有改庫存）也不行', async () => {
  await run('wh1', job('in', [{ pn: 'A', loc: 'L1', d: 5 }], [], 'keep-me-0001'));
  const r = rootOf('admin1');
  await assertFails(r.collection('stockLedger').doc('keep-me-0001_0').update({ after: 500 }));
  await assertFails(r.collection('stockLedger').doc('keep-me-0001_0').delete());
  await assertFails(r.collection('requests').doc('keep-me-0001').delete());
  await assertFails(r.collection('stockLedger').doc('lone-0000001_0').set({ rid: 'lone-0000001', sid: stockKey('A', 'L1'), pn: 'A', loc: 'L1', before: 5, after: 6, delta: 1, type: 'in', memo: '', by: 'admin1', name: 'a', at: 1, ts: FV.serverTimestamp() }));
});
test('S06 同一個請求編號送兩次 → 第二次不重複入帳', async () => {
  const j = job('in', [{ pn: 'A', loc: 'L1', d: 8 }], [{ type: 'in', pn: 'A', loc: 'L1', qty: 8 }], 'same-req-0001');
  assert.equal(await run('wh1', j), 'ok');
  assert.equal(await run('wh1', { ...j }), 'dup');
  assert.equal(await qty('A', 'L1'), 8);
  assert.equal(await count('moves'), 1);
});
test('S07 兩支手機同時出庫：10 個，各出 6 → 只有一支成功，剩 4，不會變負數', async () => {
  await run('admin1', job('in', [{ pn: 'A', loc: 'L1', d: 10 }]));
  const rs = await Promise.allSettled([run('wh1', job('out', [{ pn: 'A', loc: 'L1', d: -6 }])), run('wh2', job('out', [{ pn: 'A', loc: 'L1', d: -6 }]))]);
  assert.equal(rs.filter(x => x.status === 'fulfilled').length, 1);
  assert.equal(rs.find(x => x.status === 'rejected').reason.code, 'wh/neg');
  assert.equal(await qty('A', 'L1'), 4);
});
test('S08 六支手機同時各出 2（共 10 個）：前 5 支成功，最後一支被擋，剩 0', async () => {
  await run('admin1', job('in', [{ pn: 'A', loc: 'L1', d: 10 }]));
  const who = ['wh1', 'wh2', 'wh3', 'wh4', 'wh5', 'wh6'];
  const rs = await Promise.allSettled(who.map(u => run(u, job('out', [{ pn: 'A', loc: 'L1', d: -2 }]))));
  assert.equal(rs.filter(x => x.status === 'fulfilled').length, 5);
  assert.equal(await qty('A', 'L1'), 0);
  assert.equal(await count('stockLedger'), 6); // 1 入 + 5 出
});
test('S09 盤點調整到 0 成功；別人先改過（數量對不上）→ 提示衝突', async () => {
  await assert.rejects(run('wh1', job('adjust', [{ pn: 'OLD', loc: 'L1', set: 3, exp: 9 }])), e => e.code === 'wh/conflict');
  assert.equal(await run('wh1', job('adjust', [{ pn: 'OLD', loc: 'L1', set: 0, exp: 10 }], [{ type: 'adjust', pn: 'OLD', loc: 'L1', fromOp: 0, qty: 0 }])), 'ok');
  assert.equal(await qty('OLD', 'L1'), 0);
});
test('S10 唯讀、停用、未登入的帳號做庫存交易 → 規則拒絕', async () => {
  for (const u of ['view1', 'off1', 'stranger']) await assertFails(run(u, job('in', [{ pn: 'A', loc: 'L1', d: 1 }])));
  await assertFails(run(null, job('in', [{ pn: 'A', loc: 'L1', d: 1 }])));
  assert.equal(await qty('A', 'L1'), null);
});
test('S11 只改核對時間不用帳本；順便改數量 → 拒絕', async () => {
  const r = rootOf('wh1').collection('stock').doc(stockKey('OLD', 'L1'));
  await assertSucceeds(r.update({ verifiedAt: 5, verifiedBy: 'wh1' }));
  await assertFails(r.update({ verifiedAt: 6, verifiedBy: 'wh1', qty: 50 }));
});
test('S12 移庫：一出一入在同一筆交易；舊版庫存文件也能正常改', async () => {
  assert.equal(await run('wh1', job('transfer', [{ pn: 'OLD', loc: 'L1', d: -4 }, { pn: 'OLD', loc: 'L2', d: 4 }], [{ type: 'transfer', pn: 'OLD', loc: 'L1', to: 'L2', qty: 4 }])), 'ok');
  assert.equal(await qty('OLD', 'L1'), 6);
  assert.equal(await qty('OLD', 'L2'), 4);
});
test(`S13 一筆交易改 ${lib.TX_MAX} 個料號×儲位（App 的上限）規則可通過；packJobs 會自動切批`, async () => {
  const ops = Array.from({ length: lib.TX_MAX }, (_, i) => ({ pn: 'P' + i, loc: 'L1', d: 3 }));
  const moves = ops.map(o => ({ type: 'in', pn: o.pn, loc: o.loc, qty: 3 }));
  assert.equal(await run('wh1', job('in', ops, moves)), 'ok');
  const b = lib.packJobs('transfer', Array.from({ length: 7 }, (_, i) => ({ ops: [{ pn: 'P' + i, loc: 'A', d: -1 }, { pn: 'P' + i, loc: 'B', d: 1 }], moves: [{ type: 'transfer', pn: 'P' + i, loc: 'A', to: 'B', qty: 1 }] })), {});
  assert.equal(b.jobs.length, 3); // 每批最多 6 個變動 = 3 組移庫
  assert.ok(b.jobs.every(j => j.ops.length <= lib.TX_MAX));
  assert.ok(new Set(b.jobs.map(j => j.rid)).size === 3);
});
test('S14 刪除庫存文件只有管理員可以；異動紀錄刪除也只有管理員', async () => {
  await assertFails(rootOf('wh1').collection('stock').doc(stockKey('OLD', 'L1')).delete());
  await assertSucceeds(rootOf('admin1').collection('stock').doc(stockKey('OLD', 'L1')).delete());
  await assertSucceeds(rootOf('wh1').collection('moves').doc('m1').set({ type: 'in', pn: 'A', loc: 'L', qty: 1, at: 1 }));
  await assertFails(rootOf('wh1').collection('moves').doc('m1').delete());
  await assertSucceeds(rootOf('admin1').collection('moves').doc('m1').delete());
});
