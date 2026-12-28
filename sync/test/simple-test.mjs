// 簡單模式（build 38）：只收畫面，分數、契約、寶箱都不能變。用法：node sync/test/simple-test.mjs   需要 playwright，用假的 Supabase。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8'), shots = process.env.SHOTS;
const UID = '11111111-1111-4111-8111-111111111111', CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i).slice(0, 600)}`); };
const b = await chromium.launch(), errs = [], same = (x, y) => JSON.stringify(x) === JSON.stringify(y), D0 = '2027-01-04', at = (d, h = 12) => `${d}T${String(h).padStart(2, '0')}:00:00+08:00`;   // D0 是週一
class Cloud { ev = new Map(); meta = null; t = Date.parse(at(D0));
  async handle(r) { const q = r.request(), u = new URL(q.url()), t = u.pathname.split('/').pop(), j = (x, status = 200) => r.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(x) });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: CORS });
    if (t === 'token') return j({ access_token: 'x.' + Buffer.from(JSON.stringify({ sub: UID })).toString('base64') + '.x', refresh_token: 'r', expires_in: 36000, user: { id: UID, email: 't@example.com' } });
    if (t === 'goal_events' && q.method() === 'GET') { const s = (u.searchParams.get('updated_at') || '').replace('gt.', ''), g = (u.searchParams.get('id') || '').replace('gt.', ''); return j([...this.ev.values()].filter(x => (!s || x.updated_at > s) && (!g || x.id > g)).sort((a, c) => a.id < c.id ? -1 : 1)); }
    if (t === 'goal_events') { for (const x of q.postDataJSON()) this.ev.set(x.id, { ...x, updated_at: new Date(++this.t).toISOString() }); return j(null); }
    if (t === 'goal_meta' && q.method() === 'GET') return j(this.meta ? [{ data: this.meta }] : []); if (t === 'goal_meta') { this.meta = q.postDataJSON().data; return j(null); }
    return j({ code: 'PGRST205' }, 404); } }
async function device(cloud, { login = true, state = null, day = D0 } = {}) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW', serviceWorkers: 'block' }); await c.clock.install({ time: new Date(at(day)) });
  await c.route('**/*', r => { const h = new URL(r.request().url()).host; return h === 'goal.test' ? r.fulfill({ contentType: 'text/html', body: html }) : h.endsWith('supabase.co') ? cloud.handle(r) : r.abort(); });
  await c.addInitScript(([s, st]) => { if (localStorage.getItem('t')) return; localStorage.setItem('t', 1); if (s) localStorage.setItem('goal.sb', JSON.stringify(s)); if (st) localStorage.setItem('goal.v1', JSON.stringify(st)); },
    [login ? { access_token: 'x', refresh_token: 'r', expires_at: 4e9, email: 't@example.com', uid: UID } : null, state && { settings: { hideLinkTip: true }, seedVersion: 3, ...(login ? { owner: UID } : {}), ...state }]);
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(8000);
  p.calm = () => p.evaluate(() => { celebrations.length = 0; $('#overlay').hidden = true; });
  p.open = async () => { await p.goto('https://goal.test/'); await p.waitForFunction(() => window.__goal && !booting && levelReady && !cloud.busy, null, { timeout: 20000 }); await p.calm(); };
  p.sync = () => p.evaluate(async () => { await syncNow(); while (cloud.busy) await new Promise(r => setTimeout(r, 5)); });
  p.go = async d => { await c.clock.setFixedTime(new Date(at(d))); await p.evaluate(() => { checkUnlocks(); goTab('today'); }); await p.calm(); };
  p.nums = () => p.evaluate(() => { const S = compute(); return { xp: S.xp, coins: S.balance, lv: S.level, streak: S.streak, season: S.seasons, boss: S.sboss, chests: S.chests, contracts: S.contracts.map(c => [c.id, c.status, c.payout]), quests: Object.keys(S.days).filter(k => S.days[k].questDone), ev: state.events.length }; });
  p.set = async on => { await p.evaluate(() => goTab('settings')); if (await p.locator('#simple').isChecked() !== on) await p.locator('#simple').dispatchEvent('click'); const t = (await p.locator('.toast').allInnerTexts()).join('|'); await p.evaluate(() => goTab('today')); await p.calm(); return t; };
  p.txt = () => p.innerText('#view'); p.toast = async () => (await p.locator('.toast').allInnerTexts()).join('|');
  p.play = d => p.evaluate(([d, ts]) => { for (const h of state.habits) for (let i = 0; i < h.dailyMax; i++) addEvent({ id: `${d}-${h.id}-${i}`, type: 'habit', habit: h.id, ts, source: 'manual' });
    addEvent({ id: 'j' + d, type: 'journal', ts, day: d, words: 80, mood: 4, tags: [], enc: { k: 'k1', iv: 'A'.repeat(16), ct: 'B'.repeat(80) } });
    for (let i = 0; i < 5; i++) addEvent({ id: `${d}l${i}`, type: 'leetcode', ts, problem: { id: i + 1, slug: `p-${d}-${i}`, title: 'P', difficulty: 'easy', tags: [] }, verdict: 'accepted', source: 'manual', reviewer: 'manual' }); save(); checkUnlocks(); render(); }, [d, at(d, 11)]);
  await p.open(); return p; }
const contract = (id, habit, target) => ({ id, type: 'contract_open', ts: at(D0, 9), week: D0, goal: { kind: 'habit', habit, target }, stake: 50, mult: 1.5, source: 'manual' });
const old = Array.from({ length: 40 }, (_, i) => ({ id: 'o' + i, type: 'habit', habit: 'exercise', ts: new Date(Date.parse(at(D0)) - (i + 1) * 864e5).toISOString(), source: 'manual' }));
{ console.log('— 舊使用者，兩台裝置'); const cloud = new Cloud(), a = await device(cloud, { state: { events: old } }), t0 = await a.txt();
  ok('預設不變：契約、賽季、寶箱預告都在', await a.evaluate(() => !isSimple() && !('simple' in state.settings)) && /第 \d+ 季/.test(t0) && t0.includes('可以開一個寶箱') && (await a.locator('#cform').count()) === 1 && !t0.includes('簡單模式'), t0.slice(0, 800));
  const n0 = await a.nums(), tst = await a.set(true), t1 = await a.txt(); ok('打開後都收起來，有提示分數照算', tst.includes('分數照算') && !/第 \d+ 季|寶箱|契約|開局/.test(t1) && await a.locator('#cform').count() === 0, t1);
  ok('分數完全一樣', same(await a.nums(), n0)); ok('打卡、記生活、任務都還在', await a.locator('.habit').count() === 13 && t1.includes('記生活') && await a.locator('.quests').count() === 1); if (shots) await a.screenshot({ path: `${shots}/simple1.png`, fullPage: true });
  await a.sync(); const c = await device(cloud, { state: { events: old } }); await c.sync(); ok('另一台會跟著換', await c.evaluate(() => isSimple()));
  await c.click('[data-act=showall]'); ok('「今天」頁最下面可以一鍵打開全部', await c.evaluate(() => state.settings.simple === false) && /第 \d+ 季/.test(await c.txt())); await c.sync(); await a.sync(); ok('關掉也會同步', await a.evaluate(() => !isSimple()));
  await a.set(true); await a.sync(); cloud.meta = { ...cloud.meta, settings: { dayStartHour: 4 }, metaAt: new Date(Date.parse(cloud.meta.metaAt) + 5000).toISOString() }; await a.sync(); ok('舊版 App 推上來沒有這一欄：保留原本的', await a.evaluate(() => isSimple())); await a.context().close(); await c.context().close(); }
{ console.log('— 進行中的契約和寶箱'); const p = await device(new Cloud(), { login: false, state: { events: [...old, contract('ct-win', 'water', 3), contract('ct-lose', 'exercise', 14)] } }), base = await p.nums(); ok('兩份契約進行中', base.contracts.length === 2 && base.contracts.every(c => c[1] === 'active'), base.contracts);
  const t = await p.set(true), x = await p.txt(); ok('切換時就說有幾份契約', t.includes('2 份進行中的契約'), t); ok('契約留在畫面上，寫明押金會沒收，不能再開新的', await p.locator('.contract').count() === 2 && x.includes('沒達成就沒收') && await p.locator('[data-act=cform]').count() === 0); if (shots) await p.locator('.cpanel').screenshot({ path: `${shots}/simple2.png` });
  await p.play(D0); ok('任務全清：開寶箱的按鈕還在', await p.locator('.chestbtn').count() === 1, await p.txt()); ok('達成的契約看得到結果', await p.locator('.contract.done').count() === 1);
  const n1 = await p.nums(); for (let i = 0; i < 4; i++) await p.set(i % 2 === 1); await p.set(true); ok('來回切換五次：分數、契約、寶箱、賽季都一樣，沒有多出紀錄', same(await p.nums(), n1), [n1, await p.nums()]);
  await p.go('2027-01-06'); ok('兩天後還有「寶箱沒開」的提醒', (await p.txt()).includes('還有 1 個寶箱沒開')); await p.click('.note [data-act=chest]'); await p.calm(); ok('開得到', Object.keys((await p.nums()).chests).includes(D0));
  await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.go('2027-01-12'); const n2 = await p.nums(); ok('沒達成：有提示，結果也留在「今天」頁', n2.contracts.some(c => c[0] === 'ct-lose' && c[1] === 'failed') && (await p.toast()).includes('沒收') && await p.locator('.contract.failed').count() === 1, [n2.contracts, await p.toast()]);
  await p.set(false); ok('關掉簡單模式，分數還是一樣', same(await p.nums(), n2)); await p.set(true); await p.go('2027-01-19'); ok('一週後結果收起來，週一也不跳開局畫面', await p.locator('.contract').count() === 0 && await p.locator('#cform').count() === 0); await p.reload(); await p.waitForFunction(() => window.__goal && !booting); ok('重開還是簡單模式', await p.evaluate(() => isSimple()) && !/第 \d+ 季/.test(await p.txt())); 
  for (const t of await p.evaluate(() => [...document.querySelectorAll('[data-tab]')].map(x => x.dataset.tab))) { await p.evaluate(t => goTab(t), t); if ((await p.txt()).includes('這一頁顯示不出來') || await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) ok('分頁 ' + t, false); } await p.context().close(); }
{ console.log('— 新的人'); const p = await device(new Cloud(), { login: false }); ok('引導裡有開關，預設打開', await p.locator('#isimple').isChecked()); if (shots) await p.locator('.introp').screenshot({ path: `${shots}/simple3.png` }); await p.click('#introform [type=submit]'); ok('選好就是簡單模式', await p.evaluate(() => isSimple()) && !/第 \d+ 季/.test(await p.txt()));
  await p.click('[data-act=introend]'); await p.evaluate(() => { addEvent({ id: 'hc', type: 'habit', habit: 'walk', ts: new Date(Date.now() - 3 * 864e5).toISOString(), source: 'manual' }); render(); }); ok('補前三天的紀錄不會讓它跳掉', await p.evaluate(() => isSimple())); await p.context().close();
  const q = await device(new Cloud(), { login: false }); await q.locator('#isimple').dispatchEvent('click'); await q.click('#introform [type=submit]'); ok('在引導關掉就是全部顯示', await q.evaluate(() => !isSimple())); await q.context().close(); }
{ console.log('— 在新裝置先跑引導，才登入舊帳號'); const c = new Cloud(), a = await device(c, { state: { events: old, metaAt: at('2027-01-01') } }); await a.sync(); const w = await device(c, { login: false }); await w.click('#introform [type=submit]'); ok('登入前是簡單模式', await w.evaluate(() => isSimple()));
  await w.evaluate(() => goTab('settings')); await w.fill('input[type=email]', 't@example.com'); await w.fill('input[type=password]', 'password'); await w.keyboard.press('Enter'); await w.waitForFunction(() => cloud.session && !cloud.busy && levelReady && state.sync?.fullAt); await w.sync(); await a.sync();
  ok('登入舊帳號後，兩台都照原本全部顯示', await w.evaluate(() => state.events.length >= 40 && !isSimple()) && await a.evaluate(() => !isSimple()), [await w.evaluate(() => [state.events.length, state.settings.simple]), await a.evaluate(() => state.settings.simple)]); await a.set(true); ok('自己打開就算數', await a.evaluate(() => isSimple())); 
  ok('壞掉的設定會被擋掉', await a.evaluate(() => ['x', 1, null, {}, '<b>'].every(v => !('simple' in validSettings({ simple: v }))) && validSettings({ simple: false }).simple === false)); }
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await b.close(); process.exit(fail ? 1 : 0);
