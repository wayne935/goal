// 第一次使用的引導（build 33）：新的人看得到，舊使用者、新裝置登入都看不到。用法：node sync/test/intro-test.mjs   需要 playwright，用假的 Supabase。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8'), shots = process.env.SHOTS;
const UID = '11111111-1111-4111-8111-111111111111', CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i).slice(0, 500)}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms)), browser = await chromium.launch(), errs = [];
class Cloud { events = new Map(); meta = null; down = false; delay = 0; clock = Date.now();
  put(e) { this.events.set(e.id, { id: e.id, data: e, deleted: false, updated_at: new Date(++this.clock).toISOString() }); }
  async handle(r) { const q = r.request(), u = new URL(q.url()), t = u.pathname.split('/').pop(), j = (b, status = 200) => r.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: CORS });
    if (t === 'token') return j({ access_token: 'x.' + Buffer.from(JSON.stringify({ sub: UID })).toString('base64') + '.x', refresh_token: 'r', expires_in: 36000, user: { id: UID, email: 'test@example.com' } });
    if (this.delay) await sleep(this.delay); if (this.down) return j({ message: 'busy' }, 503);
    if (t === 'goal_events' && q.method() === 'GET') { const s = (u.searchParams.get('updated_at') || '').replace('gt.', ''), o = +u.searchParams.get('offset') || 0, g = (u.searchParams.get('id') || '').replace('gt.', ''); return j([...this.events.values()].filter(x => (!s || x.updated_at > s) && (!g || x.id > g)).sort((a, b) => a.id < b.id ? -1 : 1).slice(o)); }
    if (t === 'goal_events') { for (const x of q.postDataJSON()) { this.events.set(x.id, { ...x, updated_at: new Date(++this.clock).toISOString() }); } return j(null); }
    if (t === 'goal_meta' && q.method() === 'GET') return j(this.meta ? [{ data: this.meta, updated_at: new Date().toISOString() }] : []);
    if (t === 'goal_meta') { this.meta = q.postDataJSON().data; return j(null); }
    return j({ code: 'PGRST205', message: 'no table' }, 404); } }
async function device(cloud, { login = false, state = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await ctx.route('**/*', r => { const h = new URL(r.request().url()).host; return h === 'goal.test' ? r.fulfill({ contentType: 'text/html', body: html }) : h.endsWith('supabase.co') ? cloud.handle(r) : r.abort(); });
  await ctx.addInitScript(([s, st]) => { window.__shown = 0; new MutationObserver(() => { if (document.querySelector('.introp')) window.__shown++; }).observe(document, { childList: true, subtree: true });   // 只要閃過一次也算
    if (localStorage.getItem('t')) return; localStorage.setItem('t', 1); if (s) localStorage.setItem('goal.sb', JSON.stringify(s)); if (st) localStorage.setItem('goal.v1', JSON.stringify(st)); },
    [login ? { access_token: 'x', refresh_token: 'r', expires_at: 4e9, email: 'test@example.com', uid: UID } : null, state]);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  p.open = async () => { await p.goto('https://goal.test/'); await p.waitForFunction(() => window.__goal && !document.querySelector('#splash') && levelReady && !cloud.busy, null, { timeout: 20000 }); await sleep(100); };
  p.login = async () => { await p.evaluate(() => { goTab('settings'); window.__shown = 0; }); await p.fill('input[type=email]', 'test@example.com'); await p.fill('input[type=password]', 'password'); await p.keyboard.press('Enter'); await p.waitForFunction(() => cloud.session && !cloud.busy && levelReady && state.sync?.fullAt, null, { timeout: 10000 }); await sleep(150); };
  p.step = () => p.evaluate(() => introStep()); p.shown = () => p.evaluate(() => window.__shown); await p.open(); return p; }
const ago = d => new Date(Date.now() - d * 864e5).toISOString(), habit = (id, d, h = 'water') => ({ id, type: 'habit', habit: h, ts: ago(d), source: 'manual' });
const lc = (id, d) => ({ id, type: 'leetcode', ts: ago(d), problem: { id: 1, slug: 'two-sum', title: 'Two Sum', difficulty: 'easy', tags: [] }, verdict: 'accepted', source: 'manual', reviewer: 'manual' });
const nums = p => p.evaluate(() => { const S = compute(); return [S.xp, S.balance, state.habits.map(h => h.id).join(), JSON.stringify(S.days[Object.keys(S.days).sort()[0]]?.quests)]; });

{ console.log('— 全新的人（沒登入）'); const p = await device(new Cloud());
  ok('看到引導，有登入按鈕，沒有擋住下面的打卡', await p.step() === 1 && await p.locator('.introp [data-tab=settings]').count() === 1 && await p.locator('.habit').count() === 6);
  ok('引導時不出現連結資料夾和契約', await p.locator('.notes, [data-act=link]').count() === 0); if (shots) await p.screenshot({ path: `${shots}/intro1.png` });
  await p.click('.introc label:has([value=read])'); await p.click('.introc label:has([value=walk])'); await p.evaluate(() => { render(); render(QUIET); }); ok('重畫不會忘記勾選', await p.isChecked('[value=read]') && !await p.isChecked('[value=walk]'));
  for (const v of await p.locator('.introc input:checked').evaluateAll(l => l.map(x => x.value))) await p.click(`.introc label:has([value="${v}"])`); await p.click('#introform [type=submit]'); ok('一個都沒挑會提醒，不會變成空的', await p.step() === 1 && await p.evaluate(() => state.habits.length) === 6);
  for (const v of ['water', 'read', 'cook']) await p.click(`.introc label:has([value=${v}])`); await p.click('#introform [type=submit]');
  ok('只留挑的習慣', (await p.evaluate(() => state.habits.map(h => h.id).join())) === 'water,read,cook' && await p.locator('.habit').count() === 3); ok('接著帶第一筆', await p.step() === 2 && (await p.innerText('.introp')).includes('第一筆')); if (shots) await p.screenshot({ path: `${shots}/intro2.png` });
  const q = await p.innerText('.quests'); ok('沒挑 LeetCode，任務和每週目標就沒有解題', !/LeetCode|解 5 題/.test(q), q); ok('設定裡可以改回來', await p.evaluate(() => { goTab('settings'); return document.querySelector('#codeq')?.checked === false; }));
  await p.evaluate(() => goTab('today')); await p.open(); ok('關掉重開，停在同一步', await p.step() === 2); await p.click('.habit[data-id=water]'); await sleep(100); ok('記了第一筆，引導自己不見', await p.step() === 0 && await p.locator('.introp').count() === 0);
  await p.evaluate(() => { const e = state.events[0]; state.events = []; state.deleted.push(e.id); render(); }); ok('刪掉唯一一筆也不會重跑', await p.step() === 0); await p.context().close(); }
{ console.log('— 按「之後再說」'); const p = await device(new Cloud()); await p.click('[data-act=introend]'); ok('用預設的六件，不再出現，任務沒有 LeetCode', await p.step() === 0 && await p.evaluate(() => state.habits.length) === 6 && !(await p.innerText('.quests')).includes('LeetCode')); await p.open(); ok('重開也不出現', await p.shown() === 0); await p.login(); await p.evaluate(() => goTab('today')); ok('之後登入新帳號也不重跑', await p.step() === 0);
  await p.context().close(); }
{ console.log('— 新帳號，兩台裝置'); const c = new Cloud(), a = await device(c, { login: true }); ok('同步完才出現，沒有登入按鈕', await a.step() === 1 && await a.locator('.introp [data-tab=settings]').count() === 0, await a.evaluate(() => ({ s: state.sync, lr: levelReady, seen: state.seen, m: state.metaAt, u: state.unlocked, st: cloud.status, e: cloud.error, f: fs.status, sess: !!cloud.session, own: state.owner })));
  await a.click('#introform [type=submit]'); await a.evaluate(() => syncNow()); await a.waitForFunction(() => !cloud.busy); const b = await device(c, { login: true }); ok('另一台不用再挑一次，習慣跟著過來', await b.step() === 2 && await b.evaluate(() => state.habits.length) === 6, [await b.step()]);
  await b.click('[data-act=introend]'); await b.evaluate(() => syncNow()); await b.waitForFunction(() => !cloud.busy); await a.open(); ok('一台關掉，另一台也不再出現', await a.step() === 0); await a.context().close(); await b.context().close(); }
{ console.log('— 舊使用者更新'); const st = { events: [habit('h1', 40), lc('l1', 39)], habits: [{ id: 'water', name: '喝水', icon: '💧', cat: 'health', xp: 2, coins: 1, dailyMax: 8 }], seedVersion: 3 }, p = await device(new Cloud(), { state: st }); ok('從頭到尾沒出現過', await p.shown() === 0 && await p.step() === 0); ok('任務照舊有解題', (await p.innerText('.quests')).includes('解 5 題'));
  const e = await device(new Cloud(), { state: { events: [], habits: st.habits, seedVersion: 3, metaAt: ago(3) } }); ok('沒有紀錄、但改過設定的人也不會看到', await e.shown() === 0); await p.context().close(); await e.context().close(); }
{ console.log('— 舊帳號在新裝置'); const c = new Cloud(); for (let i = 0; i < 30; i++) c.put(habit('h' + i, i)); c.put(lc('l1', 20)); c.meta = { habits: [{ id: 'water', name: '喝水', icon: '💧', cat: 'health', xp: 2, coins: 1, dailyMax: 8 }, { id: 'exercise', name: '跑步', icon: '🏃', cat: 'health', xp: 15, coins: 10, dailyMax: 2 }], metaAt: ago(9), settings: { dayStartHour: 4 } };
  const old = await device(c, { login: true }), base = await nums(old); ok('已登入的新裝置：完全沒閃過', await old.shown() === 0);
  c.delay = 2500; const slow = await device(c, { login: true }); ok('雲端很慢：等的時候也沒閃過', await slow.shown() === 0 && await slow.step() === 0); await slow.waitForFunction(() => state.events.length > 0, null, { timeout: 25000 }); ok('同步完也沒有', await slow.shown() === 0); c.delay = 0;
  c.down = true; const off = await device(c, { login: true }); ok('同步失敗：不當成新的人', await off.shown() === 0 && await off.evaluate(() => state.events.length) === 0); c.down = false;
  const n = await device(c); ok('還沒登入時看得到「先登入」', (await n.innerText('.introp')).includes('已經有帳號')); await n.login(); await n.evaluate(() => goTab('today')); ok('登入後就不見，登入途中也沒閃', await n.step() === 0 && await n.shown() === 0); ok('數字和設定跟原本一樣', JSON.stringify(await nums(n)) === JSON.stringify(base), [await nums(n), base]);
  const w = await device(c); for (const v of ['read', 'walk']) await w.click(`.introc label:has([value=${v}])`); await w.click('#introform [type=submit]'); await w.login(); const x = await nums(w); ok('先跑完引導才登入：舊設定還在，經驗值、代幣、任務都沒變', x[0] === base[0] && x[1] === base[1] && x[3] === base[3] && x[2].startsWith('water,exercise'), [x, base]); ok('只多了自己挑的新習慣', x[2] === 'water,exercise,read', x[2]);
  await old.evaluate(() => syncNow()); await old.waitForFunction(() => !cloud.busy); const y = await nums(old); ok('原本那台的經驗值、代幣也沒變', y[0] === base[0] && y[1] === base[1] && y[3] === base[3], [y, base]); }
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await browser.close(); process.exit(fail ? 1 : 0);
