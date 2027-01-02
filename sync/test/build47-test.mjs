// build 47 修好的問題（每週找 bug，2027-01-02）：匯入別的帳號的備份、登出時改兩個人的花費、驗收找到的 7 個畫面問題。假的 Supabase，不連網路。用法：node sync/test/build47-test.mjs   需要 playwright。SHOTS=資料夾 會存截圖
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8'), shots = process.env.SHOTS;
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i)}`); };
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', P = '99999999-9999-4999-8999-999999999999', TODAY = '2026-12-28';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, T = d => `${d}T12:00:00+08:00`, water = (n, d) => ({ id: 'h' + n, type: 'habit', habit: 'water', ts: T(d), source: 'manual' });
const sess = { access_token: 'x.' + Buffer.from(JSON.stringify({ sub: A })).toString('base64') + '.x', refresh_token: 'r', expires_at: 4e9, email: 'test@example.com', uid: A };
const browser = await chromium.launch(), errs = []; let money = {}, badPw = false, sent = [];
async function open({ events = [], login = true, owner = login, hour = 15, w = 390, state = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, hasTouch: true, isMobile: w < 721, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await ctx.clock.setFixedTime(new Date(`${TODAY}T${hour}:00:00+08:00`));
  await ctx.route('**/*', async r => { const q = r.request(), u = new URL(q.url()), t = u.pathname.split('/').pop(), m = q.method(), json = (b, status = 200) => r.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
    if (u.host === 'goal.test') return r.fulfill({ contentType: 'text/html', body: html }); if (!u.host.endsWith('supabase.co')) return r.abort();
    if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: CORS });
    if (t === 'token') return badPw ? json({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400) : json({ ...sess, expires_in: 3600, user: { id: A, email: sess.email } });
    if (t === 'goal_events' && m === 'POST') { sent.push(...[q.postDataJSON()].flat().map(x => x.id)); return json(null); }
    if (t === 'goal_parties') return json([{ id: P, name: '我們', invite_code: 'ABCDEFGH', kind: 'couple', since: null }]);
    if (t === 'goal_party_members') return json([{ user_id: A, display_name: '小威', joined_at: '2026-01-01T00:00:00Z' }, { user_id: B, display_name: '小美<i>', joined_at: '2026-01-02T00:00:00Z' }]);
    if (t === 'goal_shared_expenses' && m === 'POST') { for (const x of [q.postDataJSON()].flat()) money[x.entry_id] = x; return json(null); }
    if (t === 'goal_shared_expenses' && m === 'DELETE') { delete money[u.searchParams.get('entry_id').slice(3)]; return json(null); }
    return json(m === 'GET' || t === 'goal_shared_balance' ? [] : null); });
  await ctx.addInitScript(([s, st]) => { if (localStorage.getItem('goal.v1')) return; if (s) localStorage.setItem('goal.sb', JSON.stringify(s)); localStorage.setItem('goal.v1', JSON.stringify(st)); },
    [login ? sess : null, { ...(owner ? { owner: A } : {}), events, settings: { hideLinkTip: true }, ...state }]);
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message)); await p.goto('https://goal.test/');
  p.clear = () => p.evaluate(() => { celebrations.length = 0; closeCelebration(true); }); p.idle = () => p.waitForFunction(() => window.__goal && !booting && levelReady && !cloud.busy && !party.busy && !mn.busy && (!cloud.session || party.info), null, { timeout: 20000 });
  p.go = async t => { await p.evaluate(x => goTab(x), t); await p.clear(); }; p.toasts = () => p.evaluate(() => document.querySelector('#toasts').innerText); p.shot = n => shots ? p.screenshot({ path: `${shots}/${n}.png` }) : null;
  await p.idle(); await p.clear(); return p;
}
const shown = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel);

{ console.log('— 匯入備份'); const p = await open({ events: [water(1, TODAY)] });
  const imp = async o => { await p.go('settings'); await p.setInputFiles('#importfile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, ...o })) }); await p.waitForTimeout(300); await p.clear(); }, has = id => p.evaluate(x => state.events.some(e => e.id === x), id);
  await imp({ owner: B, events: [water('other', '2026-12-20')], metaAt: '2026-12-28T14:00:00+08:00', settings: { budget: 777 } });
  ok('別的帳號的備份不會混進來', !await has('hother') && await p.evaluate(() => state.settings.budget) !== 777 && await p.evaluate(() => state.owner) === A); ok('會說明為什麼', (await p.toasts()).includes('另一個帳號'), await p.toasts());
  await imp({ owner: A, events: [water('mine', '2026-12-20')] }); ok('自己的備份照樣合併', await has('hmine')); await imp({ events: [water('old', '2026-12-21')] }); ok('沒有寫帳號的舊備份照樣合併', await has('hold')); await p.context().close(); }

{ console.log('— 沒登入過的裝置匯入備份，再登入'); for (const [who, n] of [[B, '別的帳號'], [A, '同一個帳號']]) { sent = []; const p = await open({ login: false, owner: false }); await p.go('settings');
    await p.setInputFiles('#importfile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, owner: who, events: [water('bk', '2026-12-20')] })) }); await p.waitForFunction(() => state.events.some(e => e.id === 'hbk')); await p.clear();
    await p.evaluate(() => cloudLogin('test@example.com', 'x')); await p.idle(); await p.waitForTimeout(300); const r = await p.evaluate(o => ({ owner: state.owner, has: state.events.some(e => e.id === 'hbk'), kept: !!localStorage.getItem('goal.v1@' + o) }), who);
    if (who === B) ok(`登入${n}：備份的紀錄沒有傳上去，原本的留在這台裝置`, r.owner === A && !r.has && r.kept && !sent.includes('hbk'), [r, sent]); else ok(`登入${n}：紀錄還在，也有傳上去`, r.has && sent.includes('hbk'), [r, sent]); await p.context().close(); } }

{ console.log('— 登出時改兩個人的花費'); money = {}; const at = '2026-12-27T12:00:00+08:00', sp = { id: 'e1', type: 'expense', ts: at, day: '2026-12-27', amount: 250, cat: 'food', note: '晚餐', split: { party: P, with: B, by: 'me', total: 500, owed: 250, at } };
  const p = await open({ events: [sp] }), ev = () => p.evaluate(() => state.events.find(e => e.id === 'e1')); await p.waitForFunction(() => !moneyPending()); ok('先確定雲端有這一筆', money.e1?.owed === 250, money);
  await p.evaluate(() => cloudLogout()); await p.evaluate(() => spOpen({ id: 'e1' })); await p.fill('#spform [name=note]', '晚餐和飲料'); await p.click('.spcats [value=food]'); await p.clear();
  ok('登出時改備註，還是兩個人的', (await ev()).split?.total === 500 && (await ev()).note === '晚餐和飲料', await ev());
  await p.evaluate(() => spOpen({ id: 'e1' })); await p.fill('#spform [name=amount]', '300'); await p.click('.spcats [value=food]'); ok('登出時改金額會擋下來並說明', await p.locator('#spform').count() === 1 && (await p.toasts()).includes('兩個人'), await p.toasts()); await p.evaluate(() => { if (document.querySelector('.wwv')) wwClose(); });
  await p.evaluate(() => cloudLogin('test@example.com', 'x')); await p.idle(); await p.evaluate(() => syncParty()); await p.waitForTimeout(300); ok('再登入，另一半那邊的帳還在，備註也更新了', money.e1?.owed === 250 && money.e1?.note === '晚餐和飲料', money);
  await p.evaluate(() => spOpen({ id: 'e1' })); await p.locator('#spform [name=split]').uncheck({ force: true }); await p.click('.spcats [value=food]'); await p.waitForTimeout(300); ok('自己關掉開關才會收回', !money.e1 && !(await ev()).split); await p.context().close(); }

{ console.log('— 商店、任務、回顧的畫面'); const p = await open({ events: [water(1, TODAY)], state: { bundles: [{ id: 'b1', name: '跑步時聽的 podcast', icon: '🎧', habit: 'water' }] } });
  await p.go('shop'); ok('手機上綁定獎勵的字不會擠成直條', await p.evaluate(() => document.querySelector('.bundles .ttl').getBoundingClientRect().width) > 200, await p.evaluate(() => document.querySelector('.bundles .ttl').getBoundingClientRect().width)); await p.evaluate(() => document.querySelector('.bundles').scrollIntoView({ block: 'center' })); await p.shot('1-shop');
  await p.go('today'); const gap = await p.evaluate(() => { const l = [...document.querySelectorAll('.quests .qlist li')].map(x => x.getBoundingClientRect()); return l.slice(1).map((r, i) => Math.round(r.top - l[i].bottom)); }); ok('有隊友時「額外」那列和其他任務一樣有間隔', gap.length >= 2 && gap.every(g => g >= 8), gap); await p.evaluate(() => document.querySelector('.qextra').scrollIntoView({ block: 'center' })); await p.shot('2-quest');
  await p.evaluate(() => { guard.review = true; render(); }); const col = await p.evaluate(() => { const s = document.querySelector('[name=rvday]:checked+span'), c = getComputedStyle(s); return [c.backgroundColor, c.color]; }); ok('今日回顧選到的那一天看得見', !/rgba\(0, 0, 0, 0\)|transparent/.test(col[0]) && col[0] !== col[1], col); await p.evaluate(() => document.querySelector('#review').scrollIntoView({ block: 'start' })); await p.shot('3-review'); await p.context().close(); }

{ console.log('— 寫日記的標籤'); const p = await open({ login: false }); await p.evaluate(() => { jState = () => 'open'; return jOpenWriter(); }); const n = () => p.locator('#jwform [name=tags]:checked').count(), box = i => p.locator('#jwform [name=tags]').nth(i).check({ force: true });
  await p.waitForSelector('#jwform'); for (let i = 0; i < 5; i++) await box(i); ok('可以選 5 個', await n() === 5); await p.locator('#jwform [name=tags]').nth(5).click({ force: true }); ok('第 6 個選不起來，會說最多 5 個', await n() === 5 && (await p.toasts()).includes('最多 5 個'), [await n(), await p.toasts()]);
  await p.fill('#jwform [name=newtag]', '新的標籤'); await p.press('#jwform [name=newtag]', 'Enter'); ok('自己打的第 6 個也一樣，字還留著', await n() === 5 && await p.inputValue('#jwform [name=newtag]') === '新的標籤', await n());
  await p.fill('#jwform [name=newtag]', '新的標籤 另一個'); await p.fill('#jwform [name=body]', '今天很好'); await p.click('#jwform [type=submit]'); await p.waitForTimeout(200); ok('打了第 6 個沒按 Enter 就存檔：先停下來，不會悄悄丟掉', await p.locator('#jwform').count() === 1 && await p.inputValue('#jwform [name=newtag]') === '新的標籤 另一個'); await p.fill('#jwform [name=newtag]', '新的標籤');
  await p.locator('#jwform [name=tags]').nth(0).uncheck({ force: true }); await p.press('#jwform [name=newtag]', 'Enter'); ok('拿掉一個就能加', await n() === 5 && await p.evaluate(() => jFormData(document.querySelector('#jwform')).tags.includes('新的標籤'))); await p.context().close(); }

{ console.log('— 補記「這天沒花錢」'); const p = await open({ login: false, events: [{ id: 'e1', type: 'expense', ts: T(TODAY), day: TODAY, amount: 50, cat: 'food' }] }); await p.evaluate(() => spOpen()); const btn = '#spform [value=none]'; ok('今天記過帳：不出現', !await shown(p, btn));
  await p.fill('#spform [name=day]', '2026-12-27'); ok('改到沒記帳的日子：出現', await shown(p, btn)); await p.fill('#spform [name=day]', TODAY); ok('改回今天：收起來', !await shown(p, btn)); await p.fill('#spform [name=day]', '2026-12-27'); if (await shown(p, btn)) await p.click(btn); ok('按了就補記那一天', await p.evaluate(() => state.events.some(e => e.type === 'expense' && e.day === '2026-12-27' && e.amount === 0))); await p.context().close(); }

{ console.log('— 好幾天沒來的晚上'); const p = await open({ login: false, hour: 22, events: [water(1, '2026-12-20')] }), t = () => p.evaluate(() => document.querySelector('.notes')?.innerText || ''); ok('只有「好久不見」，沒有「今日回顧」', (await t()).includes('好久不見') && !(await t()).includes('今日回顧'), await t());
  await p.click('.habit[data-id=water]'); await p.clear(); ok('記了一件事之後，回顧照常出現', !(await t()).includes('好久不見') && (await t()).includes('今日回顧'), await t()); await p.context().close(); }

{ console.log('— 編輯習慣'); const p = await open({ login: false, events: [water(1, TODAY)] }); await p.go('settings'); const f = k => p.locator(`.hab-row [data-f=${k}]`).first(), set = async (k, v) => { await f(k).evaluate((e, x) => { for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, v); }, h = () => p.evaluate(() => ({ ...state.habits[0] })), was = await h();
  await set('name', '   '); ok('名字清空不收，欄位變回原本的', (await h()).name === was.name && await f('name').inputValue() === was.name && (await p.toasts()).includes('名稱'), await h()); await set('xp', '-5'); ok('XP 填負數不收，欄位變回原本的', (await h()).xp === was.xp && await f('xp').inputValue() === String(was.xp), await h());
  await set('name', ' 喝水水 '); await set('xp', '7'); ok('正常的照收', (await h()).name === '喝水水' && (await h()).xp === 7, await h()); await set('xp', '0'); ok('0 也可以', (await h()).xp === 0); await set('xp', '5000'); ok('超過上限：欄位顯示真正存的數字', await f('xp').inputValue() === String((await h()).xp), await f('xp').inputValue()); await p.context().close(); }

{ console.log('— 小地方'); const p = await open({ login: false, owner: false, events: [water(1, TODAY)] }); await p.go('settings'); badPw = true; await p.fill('#cloudform [name=email]', 'someone@example.com'); await p.fill('#cloudform [name=password]', 'wrong'); await p.click('#cloudform [type=submit]'); await p.waitForSelector('#cloudbox .errlist'); ok('打錯密碼，Email 還在', await p.inputValue('#cloudform [name=email]') === 'someone@example.com'); badPw = false;
  await p.evaluate(() => { const e = document.querySelector('#birthday'); e.value = '02-30'; e.dispatchEvent(new Event('change', { bubbles: true })); }); ok('生日不收 02-30', !await p.evaluate(() => state.settings.birthday)); await p.evaluate(() => { const e = document.querySelector('#birthday'); e.value = '2/29'; e.dispatchEvent(new Event('change', { bubbles: true })); }); ok('02-29 可以', await p.evaluate(() => state.settings.birthday) === '02-29');
  await p.evaluate(() => { recapOffset = 1; goTab('history'); }); await p.clear(); const t = await p.innerText('.recap'); ok('上個月沒紀錄：不會說成這個月', t.includes('上個月沒有紀錄') && !t.includes('這個月還沒有紀錄'), t); await p.context().close(); }
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await browser.close(); process.exit(fail ? 1 : 0);
