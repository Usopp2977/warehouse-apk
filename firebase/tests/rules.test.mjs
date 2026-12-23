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
// BOM 拆解出庫的分配程式（App 裡 @@BOM-BEGIN～@@BOM-END 那段）
const bomSrc = HTML.slice(HTML.indexOf('/* @@BOM-BEGIN'), HTML.indexOf('/* @@BOM-END */'));
const bom = new Function(bomSrc + '\nreturn {bomNeed,bomAlloc,bomUnits,prodPlan};')();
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

// ---------- v47：BOM 拆解出庫、物料條碼、物料停用 ----------
const BOM = [{ pn: 'C1', qty: 2 }, { pn: 'C2', qty: 1 }, { pn: 'C1', qty: 1 }]; // C1 重複列會合併：每個成品用 3 個 C1、1 個 C2
test('B01 BOM 分配：一個儲位夠就只扣那個（放最久的優先）；不夠才分幾個儲位扣；總數不夠就列出、不扣', () => {
  const stock = [
    { pn: 'C1', loc: 'L2', qty: 10, since: 200 }, { pn: 'C1', loc: 'L1', qty: 7, since: 100 },
    { pn: 'C2', loc: 'L1', qty: 2, since: 300 }, { pn: 'C2', loc: 'L3', qty: 3, since: 100 },
  ];
  let r = bom.bomAlloc(BOM, 2, stock); // 需要 C1×6、C2×2
  assert.deepEqual(r.short, []);
  assert.deepEqual(r.take, [{ pn: 'C1', loc: 'L1', qty: 6 }, { pn: 'C2', loc: 'L3', qty: 2 }]);
  r = bom.bomAlloc(BOM, 5, stock); // C1×15（沒有單一儲位夠 → 放最久的 L1 7 + L2 8）、C2×5（L3 3 + L1 2）
  assert.deepEqual(r.short, []);
  assert.deepEqual(r.take, [{ pn: 'C1', loc: 'L1', qty: 7 }, { pn: 'C1', loc: 'L2', qty: 8 }, { pn: 'C2', loc: 'L3', qty: 3 }, { pn: 'C2', loc: 'L1', qty: 2 }]);
  r = bom.bomAlloc(BOM, 6, stock); // C1 需要 18 只有 17、C2 需要 6 只有 5：兩個都列出來
  assert.deepEqual(r.short, [{ pn: 'C1', need: 18, have: 17 }, { pn: 'C2', need: 6, have: 5 }]);
  assert.deepEqual(r.take, []);
});
test('B02 BOM 出庫實跑：所有零件在同一筆交易扣掉，帳本、異動各一筆一筆記下', async () => {
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    for (const [pn, loc, q] of [['C1', 'L1', 10], ['C2', 'L1', 4]]) await db.doc(`teams/${T}/stock/${stockKey(pn, loc)}`).set({ pn, loc, qty: q, since: 1 });
  });
  const stock = [{ pn: 'C1', loc: 'L1', qty: 10 }, { pn: 'C2', loc: 'L1', qty: 4 }];
  const { take, short } = bom.bomAlloc(BOM, 3, stock);
  assert.equal(short.length, 0);
  const units = bom.bomUnits(take, { memo: 'BOM 出庫 FG ×3' }, lib.TX_MAX);
  assert.equal(units.length, 1);
  const b = lib.packJobs('bom', units, {});
  assert.equal(b.jobs.length, 1);
  const m0 = await count('moves');
  assert.equal(await run('wh1', b.jobs[0]), 'ok');
  assert.equal(await qty('C1', 'L1'), 1);
  assert.equal(await qty('C2', 'L1'), 1);
  assert.equal(await count('moves') - m0, 2);
});
test('B03 BOM 出庫時有一個零件已被別人領走（不夠扣）→ 整筆拒絕，其他零件也不會被扣', async () => {
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    for (const [pn, loc, q] of [['C1', 'L1', 10], ['C2', 'L1', 1]]) await db.doc(`teams/${T}/stock/${stockKey(pn, loc)}`).set({ pn, loc, qty: q, since: 1 });
  });
  // App 畫面上看到 C2 還有 4 個，所以算出來夠；實際上只剩 1 個
  const { take } = bom.bomAlloc(BOM, 3, [{ pn: 'C1', loc: 'L1', qty: 10 }, { pn: 'C2', loc: 'L1', qty: 4 }]);
  const b = lib.packJobs('bom', bom.bomUnits(take, { memo: 'x' }, lib.TX_MAX), {});
  await assert.rejects(run('wh1', b.jobs[0]));
  assert.equal(await qty('C1', 'L1'), 10);
  assert.equal(await qty('C2', 'L1'), 1);
});
test('B04 零件種類很多（超過一筆交易上限）時，會依零件分批，每批不超過上限', () => {
  const take = Array.from({ length: 9 }, (_, i) => ({ pn: 'P' + (i % 3), loc: 'L' + i, qty: 1 }));
  const u = bom.bomUnits(take, { memo: 'x' }, lib.TX_MAX);
  assert.ok(u.length > 1);
  assert.ok(u.every(x => x.ops.length <= lib.TX_MAX && x.ops.length === x.moves.length));
  assert.equal(u.reduce((a, x) => a + x.ops.length, 0), 9);
  assert.ok(u.every(x => new Set(x.ops.map(o => o.pn)).size === 1)); // 同一個零件的扣帳放在一起
});
test('B05 條碼、BOM、停用欄位：倉管可以寫，唯讀不行（現有規則就允許，不用重新發布）', async () => {
  const it = u => rootOf(u).collection('items').doc('A');
  await assertSucceeds(it('wh1').update({ barcode: '4710001, ABC-9', bom: [{ pn: 'B', qty: 2 }] }));
  await assertSucceeds(it('wh1').update({ active: false, offAt: 5, offBy: 'wh1' }));
  await assertSucceeds(it('admin1').update({ active: true, offAt: 0, offBy: '' }));
  await assertFails(it('view1').update({ active: false }));
  await assertFails(it('view1').update({ barcode: 'X' }));
});
test('B06 有一個儲位就夠時，不拆成好幾個儲位扣', () => {
  const r = bom.bomAlloc([{ pn: 'C1', qty: 1 }], 15, [{ pn: 'C1', loc: 'L1', qty: 7, since: 1 }, { pn: 'C1', loc: 'L2', qty: 50, since: 2 }]);
  assert.deepEqual(r.take, [{ pn: 'C1', loc: 'L2', qty: 15 }]);
});

// ---------- 生產入庫：多層 BOM ----------
// 成品 FG = 半成品 SF×2 + 零件 P3×1；半成品 SF = 零件 P1×3 + P2×1
const BOMS = { FG: [{ pn: 'SF', qty: 2 }, { pn: 'P3', qty: 1 }], SF: [{ pn: 'P1', qty: 3 }, { pn: 'P2', qty: 1 }] };
const bf = pn => BOMS[pn] || [];
const ST = [{ pn: 'SF', loc: 'L1', qty: 3, since: 1 }, { pn: 'P1', loc: 'L1', qty: 100, since: 1 }, { pn: 'P2', loc: 'L2', qty: 50, since: 1 }, { pn: 'P3', loc: 'L1', qty: 10, since: 1 }];
test('P01 做成品：預設先扣已做好的半成品，不夠的用零件現做', () => {
  const r = bom.prodPlan(BOMS.FG, 2, bf, ST, {}); // 需要 SF×4：現有 3 → 扣 3，現做 1（P1×3、P2×1）
  assert.equal(r.err, ''); assert.deepEqual(r.short, []);
  assert.deepEqual(r.take, [{ pn: 'SF', loc: 'L1', qty: 3 }, { pn: 'P1', loc: 'L1', qty: 3 }, { pn: 'P2', loc: 'L2', qty: 1 }, { pn: 'P3', loc: 'L1', qty: 2 }]);
  assert.deepEqual(r.made, [{ pn: 'SF', qty: 1 }]);
  assert.deepEqual(r.choices, ['SF']);
});
test('P02 做成品：選「全部用零件現做」不動半成品；選「只扣已做好的」不夠就列出', () => {
  let r = bom.prodPlan(BOMS.FG, 2, bf, ST, { SF: 'make' });
  assert.deepEqual(r.take, [{ pn: 'P1', loc: 'L1', qty: 12 }, { pn: 'P2', loc: 'L2', qty: 4 }, { pn: 'P3', loc: 'L1', qty: 2 }]);
  r = bom.prodPlan(BOMS.FG, 2, bf, ST, { SF: 'stock' });
  assert.deepEqual(r.short, [{ pn: 'SF', need: 4, have: 3 }]);
});
test('P03 做半成品：照它的 BOM 扣零件；BOM 繞圈 → 報錯不扣', () => {
  const r = bom.prodPlan(BOMS.SF, 5, bf, ST, {});
  assert.deepEqual(r.take, [{ pn: 'P1', loc: 'L1', qty: 15 }, { pn: 'P2', loc: 'L2', qty: 5 }]);
  const loop = { X: [{ pn: 'Y', qty: 1 }], Y: [{ pn: 'X', qty: 1 }] };
  const e = bom.prodPlan(loop.X, 1, pn => loop[pn] || [], [], { Y: 'make' });
  assert.match(e.err, /繞圈/); assert.deepEqual(e.take, []);
});
test('P04 生產實跑：扣半成品、零件，加成品，在同一筆交易', async () => {
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    for (const s of ST) await db.doc(`teams/${T}/stock/${stockKey(s.pn, s.loc)}`).set({ ...s });
  });
  const r = bom.prodPlan(BOMS.FG, 2, bf, ST, {});
  const parts = bom.bomUnits(r.take, { memo: '生產 → FG ×2' }, lib.TX_MAX);
  const u = { ops: [...parts[0].ops, { pn: 'FG', loc: 'L3', d: 2 }], moves: [...parts[0].moves, { type: 'in', pn: 'FG', loc: 'L3', qty: 2 }] };
  assert.ok(u.ops.length <= lib.TX_MAX);
  const b = lib.packJobs('produce', [u], {});
  assert.equal(b.jobs.length, 1);
  assert.equal(await run('wh1', b.jobs[0]), 'ok');
  assert.equal(await qty('SF', 'L1'), 0);
  assert.equal(await qty('P1', 'L1'), 97);
  assert.equal(await qty('P2', 'L2'), 49);
  assert.equal(await qty('P3', 'L1'), 8);
  assert.equal(await qty('FG', 'L3'), 2);
});
