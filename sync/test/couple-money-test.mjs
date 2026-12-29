// 情侶一起記帳（build 41）：兩個帳號 + 假的 Supabase（照 party-v6.sql 的規則）。不連網路。用法：node sync/test/couple-money-test.mjs   需要 playwright。SHOTS=資料夾 會存截圖
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8'), shots = process.env.SHOTS;
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i)}`); };
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', P = '99999999-9999-4999-8999-999999999999', CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const TODAY = '2026-12-28', T = d => `${d}T12:00:00+08:00`;
let rows = [], seq = 0, sql = true, reject = '', kind = 'couple'; const joined = { [A]: '2026-01-01T00:00:00Z', [B]: '2026-01-02T00:00:00Z' }, bodies = [], off = new Set(), cloudEv = { [A]: {}, [B]: {} };
const since = () => Object.values(joined).sort().at(-1), other = u => u === A ? B : A;
const b64 = u => 'x.' + Buffer.from(JSON.stringify({ sub: u })).toString('base64') + '.x';
async function handle(route, me, dev) {
  if (off.has(dev)) return route.abort();
  const req = route.request(), u = new URL(req.url()), t = u.pathname.split('/').pop(), q = u.searchParams, m = req.method(), json = (b, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
  if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS });
  if (m !== 'GET' && t !== 'goal_events' && t !== 'goal_meta') bodies.push({ me, t, m, body: req.postData() || '' });
  const eq = k => (q.get(k) || '').replace(/^eq\./, '');
  if (t === 'goal_events') { const c = cloudEv[me]; if (m === 'GET') { const gt = (q.get('id') || '').slice(3), up = (q.get('updated_at') || '').slice(3); return json(Object.values(c).filter(r => (!gt || r.id > gt) && (!up || Date.parse(r.updated_at) > Date.parse(up))).sort((x, y) => q.get('order')?.startsWith('id') ? (x.id < y.id ? -1 : 1) : (x.updated_at > y.updated_at ? -1 : 1))); } for (const r of [req.postDataJSON()].flat()) c[r.id] = { ...r, updated_at: new Date(Date.UTC(2026, 11, 28, 12) + ++seq).toISOString() }; return json(null); }
  if (t === 'goal_meta') return json(m === 'GET' ? [] : null);
  if (t === 'goal_parties') return json([{ id: P, name: '我們', invite_code: 'ABCDEFGH', kind, since: null }]);
  if (t === 'goal_party_members') return json([{ user_id: A, display_name: '小威', joined_at: joined[A] }, { user_id: B, display_name: '小美<i>', joined_at: joined[B] }]);
  if (t === 'goal_shared_expenses' || t === 'goal_shared_balance') {
    if (!sql) return json({ code: t.endsWith('balance') ? 'PGRST202' : 'PGRST205', message: 'not found' }, 404);
    if (t === 'goal_shared_balance') return json([{ other: other(me), balance: rows.filter(r => r.created_at >= since()).reduce((a, r) => a + (r.payer === me ? r.owed : -r.owed), 0) }]);
    if (m === 'POST') { const list = [req.postDataJSON()].flat();
      if (reject && list.some(r => r.note === reject)) return json({ code: '23514', message: 'check' }, 400);
      for (const r of list) { if (![r.payer, r.other].includes(me) || r.payer === r.other || r.owed > r.amount || (r.kind === 'settle') !== (r.cat === null)) return json({ code: '42501', message: 'rls' }, 403);
        const o = rows.find(x => x.author === me && x.entry_id === r.entry_id); if (o) Object.assign(o, r); else rows.push({ ...r, id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(++seq).padStart(12, '0')}`, author: me, created_at: new Date(Date.UTC(2026, 11, 28, 12) + seq * 1000).toISOString() }); } return json(null); }
    if (m === 'DELETE') { rows = rows.filter(r => !(r.author === me && eq('author') === me && r.entry_id === eq('entry_id'))); return json(null); }
    return json(rows.filter(r => r.day >= q.get('day').slice(4)));
  }
  return json(m === 'GET' ? [] : null);
}
const browser = await chromium.launch(), errs = [];
async function user(me, evs = [], dev = me) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await ctx.clock.setFixedTime(new Date(`${TODAY}T20:00:00+08:00`));
  await ctx.route('**/*', r => { const h = new URL(r.request().url()).host; return h === 'goal.test' ? r.fulfill({ contentType: 'text/html', body: html }) : h.endsWith('supabase.co') ? handle(r, me, dev) : r.abort(); });
  await ctx.addInitScript(([s, st]) => { if (localStorage.getItem('goal.sb')) return; localStorage.setItem('goal.sb', JSON.stringify(s)); localStorage.setItem('goal.v1', JSON.stringify(st)); },
    [{ access_token: b64(me), refresh_token: 'r', expires_at: 4e9, email: 'test@example.com', uid: me }, { owner: me, events: evs, settings: { hideLinkTip: true } }]);
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message));
  p.ready = async () => { await p.waitForFunction(() => window.__goal && !booting && !cloud.busy && !party.busy && party.info, null, { timeout: 15000 }); await p.clear(); }; p.clear = () => p.evaluate(() => { celebrations.length = 0; closeCelebration(true); });
  p.sync = async () => { await p.evaluate(async () => { while (party.busy) await new Promise(r => setTimeout(r, 20)); await syncParty(); render(); }); await p.clear(); };
  p.panel = async () => { await p.evaluate(() => goTab('spend')); return p.innerText('#moneyp'); };
  p.ev = () => p.evaluate(() => state.events.filter(e => e.type === 'expense'));
  p.idle = async () => { await p.waitForFunction(() => !mn.busy && !moneyPending()); await p.sync(); }; p.bal = () => p.evaluate(() => party.bal);
  // o：{ by, how, mine, note, cat }；沒有 o 就是自己的花費
  p.add = async (amount, o, cat = 'food', note = '') => { await p.evaluate(() => spOpen()); await p.fill('[name=amount]', String(amount)); if (note) await p.fill('[name=note]', note);
    if (o) { await p.locator('#spform [name=split]').check({ force: true }); if (o.by) await p.locator(`[name=by][value=${o.by}]`).check({ force: true }); if (o.how) await p.locator(`[name=how][value=${o.how}]`).check({ force: true }); if (o.mine != null) await p.fill('[name=mine]', String(o.mine)); }
    p.prev = o ? await p.innerText('#spprev') : ''; await p.click(`.spcats [value=${cat}]`); await p.clear(); };
  await p.goto('https://goal.test/'); await p.ready(); return p;
}
const priv = { id: 'x1', type: 'expense', ts: T('2026-12-20'), day: '2026-12-20', amount: 98765, cat: 'food', note: '機密花費' }, SECRET = /機密|98765|98,765/;
const a = await user(A, [priv]), b = await user(B);

console.log('— 記一筆兩個人的');
await a.evaluate(() => spOpen()); ok('預設是自己的花費，分帳選項收著', !await a.locator('#spform [name=split]').isChecked() && !await a.locator('.spl').isVisible());
await a.locator('#spform [name=split]').check({ force: true }); await a.fill('[name=amount]', '501'); ok('有零頭算在付錢的人身上', (await a.innerText('#spprev')).includes('小美<i>欠你 NT$250') && (await a.innerText('#spprev')).includes('NT$251'), await a.innerText('#spprev'));
if (shots) { await a.waitForTimeout(300); await a.screenshot({ path: `${shots}/money-form.png` }); } await a.evaluate(() => wwClose());
const before = await a.evaluate(() => __goal.compute().expense.months['2026-12']);
await a.add(500, {}, 'food', '晚餐'); await a.idle(); let e = (await a.ev()).find(x => x.split);
ok('自己的帳只記自己那一半', e.amount === 250 && e.split.total === 500 && await a.evaluate(() => __goal.compute().expense.months['2026-12']) === before + 250, e);
ok('雲端有一筆，總金額 500、欠 250', rows.length === 1 && rows[0].amount === 500 && rows[0].owed === 250 && rows[0].payer === A && rows[0].note === '晚餐', rows);
await b.sync(); await b.evaluate(() => goTab('today')); ok('B 的「今天」頁有提示', (await b.innerText('#view')).includes('記了 1 筆兩個人的花費')); ok('名字沒有變成 HTML', await b.locator('#moneyp i:not([aria-hidden])').count() === 0);
let t = await b.panel(); ok('B 看到自己欠 250', t.includes('你欠小威') && t.includes('NT$250') && t.includes('小威付，各半') && t.includes('晚餐'), t);
await b.evaluate(() => goTab('today')); ok('看過之後提示就不見', !(await b.innerText('#view')).includes('兩個人的花費'));
t = await a.panel(); ok('A 看到對方欠 250、這個月一起花 500', t.includes('小美<i>欠你') && t.includes('這個月一起花了 NT$500'), t); if (shots) await a.screenshot({ path: `${shots}/money-a.png`, fullPage: true });
ok('私人的記帳 B 看不到，也沒有傳給隊伍', !SECRET.test(await b.content() + await b.evaluate(() => JSON.stringify(party.raw) + JSON.stringify(localStorage))) && !bodies.some(x => SECRET.test(x.body)));
ok('隊伍摘要裡沒有金額', !bodies.some(x => x.t === 'goal_party_days' && /amount|晚餐/.test(x.body)));
ok('對方的明細沒有存進這台裝置', !/晚餐/.test(await b.evaluate(() => JSON.stringify(localStorage))));

console.log('— 其他分法');
await b.add(80, { by: 'them', how: 'own', mine: 80 }, 'move'); await b.idle(); ok('對方代墊：B 欠 330', await b.bal() === -330, await b.bal());
await b.add(1200, { how: 'treat' }, 'date'); await b.idle(); ok('我請客：不欠、自己記全額', await b.bal() === -330 && (await b.ev()).some(x => x.amount === 1200 && x.split.owed === 0)); ok('請客的說明', b.prev.includes('你請客'), b.prev);
await b.add(300, { by: 'them', how: 'treat' }, 'fun'); await b.idle(); e = (await b.ev()).find(x => x.cat === 'fun'); ok('對方請客：自己記 0 元，不會變成「沒花錢」', e.amount === 0 && await b.evaluate(id => eventTitle(state.events.find(x => x.id === id)), e.id) === '娛樂 NT$0（兩個人的）', e);
await b.evaluate(() => spOpen()); await b.fill('[name=amount]', '100'); await b.locator('#spform [name=split]').check({ force: true }); await b.locator('[name=how][value=own]').check({ force: true }); await b.fill('[name=mine]', '101'); await b.click('.spcats [value=food]'); ok('分攤超過總金額：擋下來', await b.locator('#spform').count() === 1); await b.evaluate(() => wwClose());
await b.evaluate(() => spOpen()); await b.fill('[name=amount]', '45'); await b.click('.spcats [value=drink]'); await b.clear(); ok('沒打開開關：不上傳', !rows.some(r => r.amount === 45));

console.log('— 記進我的帳');
await b.panel(); const n0 = (await b.ev()).length; await b.click('[data-act=mncopy]'); await b.clear(); e = (await b.ev()).find(x => x.src); ok('按一下記進自己分攤的 250', e && e.amount === 250 && e.cat === 'food' && !e.split && (await b.ev()).length === n0 + 1, e); ok('按過就顯示已記', (await b.innerText('#moneyp')).includes('✓ 已記進我的帳'));
ok('記過來的那筆沒有再傳回去', rows.filter(r => r.author === B).length === 3 && await b.evaluate(id => { spOpen({ id }); const n = document.querySelectorAll('#spform [name=split]').length; wwClose(); return n; }, e.id) === 0);
await a.sync(); await a.panel(); await a.locator('#moneyp [data-act=spedit]').first().click(); ok('編輯時帶出總金額和分法', await a.inputValue('[name=amount]') === '500' && await a.locator('[name=how][value=half]').isChecked() && await a.locator('#spform [name=split]').isChecked());
await a.fill('[name=amount]', '600'); await a.click('.spcats [value=food]'); await a.clear(); await a.idle(); ok('改金額：雲端同一筆更新', rows.filter(r => r.author === A).length === 1 && rows[0].amount === 600 && rows[0].owed === 300, rows[0]);
await b.sync(); await b.panel(); await b.click('[data-act=mncopy]:has-text("金額改了")'); await b.clear(); ok('B 可以把自己的更新成 300', (await b.ev()).find(x => x.src).amount === 300); if (shots) { await b.waitForTimeout(300); await b.screenshot({ path: `${shots}/money-b.png`, fullPage: true }); }
await b.evaluate(() => removeEvent(state.events.find(x => x.src).id)); await b.clear(); await b.panel(); await b.locator('[data-act=mncopy]').first().click(); await b.clear(); ok('刪掉之後可以再記一次', (await b.ev()).some(x => x.src === 300));

console.log('— 離線、收回、復原');
off.add(A); await a.add(90, {}, 'daily', '離線記的'); t = await a.panel(); ok('離線照樣能記，說明還沒傳', t.includes('有 1 筆還沒傳給') && !rows.some(r => r.note === '離線記的'), t);
await a.reload(); await a.waitForFunction(() => window.__goal && !booting && !cloud.busy); t = await a.panel(); ok('離線重開：不顯示餘額，也沒有掉資料', t.includes('連上網路後') && (await a.ev()).some(x => x.note === '離線記的'), t);
await a.add(70, {}, 'daily', '離線二'); off.delete(A); await a.sync(); ok('連上之後兩筆自動補傳', ['離線記的', '離線二'].every(n => rows.some(r => r.note === n)) && await a.evaluate(() => moneyPending()) === 0);
await a.evaluate(() => removeEvent(state.events.find(x => x.note === '離線二').id)); await a.waitForFunction(() => !mn.busy); await a.waitForTimeout(200); ok('刪掉自己那筆，雲端也收回', !rows.some(r => r.note === '離線二'));
await a.locator('#toasts button:has-text("復原")').last().click(); await a.sync(); ok('按復原會再傳一次', rows.some(r => r.note === '離線二'));
await a.evaluate(() => { const x = state.events.find(y => y.note === '離線二'); spOpen({ id: x.id }); }); await a.locator('#spform [name=split]').uncheck({ force: true }); await a.click('.spcats [value=daily]'); await a.clear(); await a.waitForFunction(() => !mn.busy); await a.waitForTimeout(200); ok('關掉開關：雲端收回，自己的帳變成全額', !rows.some(r => r.note === '離線二') && (await a.ev()).find(x => x.note === '離線二').amount === 70, (await a.ev()).at(-1));
reject = '壞的'; await a.add(11, {}, 'other', '壞的'); await a.add(12, {}, 'other', '好的'); await a.sync(); ok('雲端不收其中一筆時，其他的照傳', rows.some(r => r.note === '好的') && !rows.some(r => r.note === '壞的') && await a.evaluate(() => moneyPending()) === 1);
ok('還有沒傳的不能結清', await a.evaluate(async () => { mn.ask = party.bal; await moneySettle(); return !document.querySelector('#toasts').innerText.includes('🤝'); }) && !rows.some(r => r.kind === 'settle')); reject = ''; await a.sync(); await a.idle();

console.log('— 同一個人的第二台裝置');
await a.evaluate(() => syncNow()); await a.waitForFunction(() => !cloud.busy && !party.busy); const mineN = rows.filter(r => r.author === A).length, snap = JSON.stringify(rows);
const a2 = await user(A, [], 'A2'); await a2.sync(); ok('新裝置登入：不會重複、也不會刪掉', rows.filter(r => r.author === A).length === mineN && JSON.stringify(rows) === snap, [mineN, rows.length]); ok('餘額一樣', await a2.bal() === await a.bal());
await a2.evaluate(() => removeEvent(state.events.find(x => x.note === '好的').id)); await a2.evaluate(() => syncNow()); await a2.waitForFunction(() => !cloud.busy && !party.busy && !mn.busy); await a.evaluate(() => syncNow()); await a.waitForFunction(() => !cloud.busy && !party.busy); await a.sync(); ok('另一台刪掉的，這台不會再傳回去', !rows.some(r => r.note === '好的'));

console.log('— 結清');
await a.sync(); await b.sync(); const owe = await a.bal(); ok('兩邊的餘額相反', owe > 0 && await b.bal() === -owe, owe);
await b.panel(); await b.click('[data-act=mnask]'); ok('結清前先確認', (await b.innerText('#moneyp')).includes('不會真的轉帳') && !rows.some(r => r.kind === 'settle')); await a.panel(); await a.click('[data-act=mnask]');
await b.click('[data-act=mnsettle]'); await b.waitForFunction(() => party.bal === 0); await b.clear(); ok('結清後互不相欠', (await b.panel()).includes('現在互不相欠') && rows.filter(r => r.kind === 'settle').length === 1);
await a.click('[data-act=mnsettle]'); await a.waitForFunction(() => party.bal === 0); await a.waitForTimeout(200); ok('兩個人同時按：不會結清兩次', rows.filter(r => r.kind === 'settle').length === 1); t = await a.panel(); ok('明細裡有結清那一筆', t.includes('🤝') && t.includes('小美<i>還給你'), t);
await b.locator('#moneyp li:has-text("結清") [data-act=mndel]').click(); await b.waitForFunction(o => party.bal === -o, owe); await b.locator('#toasts button:has-text("復原")').last().click(); await b.waitForFunction(() => party.bal === 0); ok('刪掉結清、再復原', true); ok('A 不能刪 B 的', await a.locator('#moneyp li:has-text("結清") [data-act=mndel]').count() === 0);
ok('結清不算花費、不給獎勵', !(await b.ev()).some(x => x.kind === 'settle'));

console.log('— 退出再加入、壞資料、還沒執行 SQL');
const n1 = rows.length; rows.push({ ...rows[0], id: 'aaaaaaaa-aaaa-4aaa-8aaa-999999999999', entry_id: 'evil', author: B, note: '<img src=x onerror=alert(1)>', cat: 'constructor', created_at: '2026-12-28T13:00:00.000Z' }, { ...rows[0], id: 'bad', entry_id: 'z' }, { ...rows[0], id: 'aaaaaaaa-aaaa-4aaa-8aaa-999999999998', owed: 1e9, note: '壞金額' });
await a.sync(); t = await a.panel(); ok('對方傳來的怪資料：照字面顯示或丟掉', t.includes('其他・<img src=x') && !t.includes('壞金額') && await a.locator('#moneyp img').count() === 0, t); rows.length = n1;
joined[B] = '2026-12-28T14:00:00Z'; rows = rows.filter(r => r.author !== B); await a.sync(); t = await a.panel(); ok('對方退出又加入：以前的不列也不算', t.includes('現在互不相欠') && !t.includes('晚餐'), t); ok('以前的不會又傳一次', rows.every(r => r.created_at < since())); joined[B] = '2026-01-02T00:00:00Z';
kind = 'friends'; await a.sync(); await a.evaluate(() => goTab('spend')); ok('改成朋友隊：不顯示', await a.locator('#moneyp').count() === 0); kind = 'couple';
sql = false; await a.sync(); await a.evaluate(() => goTab('spend')); ok('還沒執行 SQL：整塊不顯示', await a.locator('#moneyp').count() === 0 && await a.evaluate(() => party.status === 'in' && !party.error)); await a.evaluate(() => spOpen()); ok('記帳畫面也沒有開關', await a.locator('#spform [name=split]').count() === 0); await a.evaluate(() => wwClose());
await a.evaluate(() => spOpen({ id: state.events.find(x => x.split).id })); await a.click('.spcats [value=food]'); await a.clear(); ok('沒有錯誤畫面', !(await a.innerText('#view')).includes('顯示不出來')); sql = true;
for (const id of ['today', 'life', 'spend', 'log']) { await b.evaluate(i => goTab(i), id); if ((await b.innerText('#view')).includes('顯示不出來')) ok(`分頁 ${id}`, false); } ok('沒有左右溢出', await b.evaluate(() => { goTab('spend'); return document.documentElement.scrollWidth <= innerWidth; }));
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await browser.close(); process.exit(fail ? 1 : 0);
