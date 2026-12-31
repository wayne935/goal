// 10 秒日記（build 37）：只點心情和標籤、鎖著時、之後補寫、兩台裝置。用法：node sync/test/quick-diary-test.mjs   需要 playwright，用假的 Supabase。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8'), shots = process.env.SHOTS;
const UID = '11111111-1111-4111-8111-111111111111', CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i).slice(0, 500)}`); };
const b = await chromium.launch(), errs = [], same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
class Cloud { ev = new Map(); meta = null; down = false; t = Date.now();
  async handle(r) { const q = r.request(), u = new URL(q.url()), t = u.pathname.split('/').pop(), j = (x, status = 200) => r.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(x) });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: CORS }); if (this.down) return r.abort();
    if (t === 'goal_events' && q.method() === 'GET') { const s = (u.searchParams.get('updated_at') || '').replace('gt.', ''), g = (u.searchParams.get('id') || '').replace('gt.', ''); return j([...this.ev.values()].filter(x => (!s || x.updated_at > s) && (!g || x.id > g)).sort((a, c) => a.id < c.id ? -1 : 1)); }
    if (t === 'goal_events') { for (const x of q.postDataJSON()) this.ev.set(x.id, { ...x, updated_at: new Date(++this.t).toISOString() }); return j(null); }
    if (t === 'goal_meta' && q.method() === 'GET') return j(this.meta ? [{ data: this.meta }] : []); if (t === 'goal_meta') { this.meta = q.postDataJSON().data; return j(null); }
    return j({ code: 'PGRST205' }, 404); } }
async function device(cloud) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW', serviceWorkers: 'block' });
  await c.route('**/*', r => { const h = new URL(r.request().url()).host; return h === 'goal.test' ? r.fulfill({ contentType: 'text/html', body: html }) : h.endsWith('supabase.co') ? cloud.handle(r) : r.abort(); });
  await c.addInitScript(u => { if (localStorage.getItem('t')) return; localStorage.setItem('t', 1); localStorage.setItem('goal.sb', JSON.stringify({ access_token: 'x', refresh_token: 'r', expires_at: 4e9, email: 't@example.com', uid: u }));
    localStorage.setItem('goal.v1', JSON.stringify({ events: [{ id: 'h' + Math.random().toString(36).slice(2), type: 'habit', habit: 'water', ts: new Date(Date.now() - 3 * 864e5).toISOString(), source: 'manual' }], settings: { hideLinkTip: true }, seedVersion: 3, owner: u })); }, UID);
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(8000);
  p.calm = () => p.evaluate(() => { celebrations.length = 0; $('#overlay').hidden = true; });
  p.open = async () => { await p.goto('https://goal.test/'); await p.waitForFunction(() => window.__goal && !booting && levelReady && !cloud.busy); await p.calm(); };
  p.sync = () => p.evaluate(async () => { await syncNow(); while (cloud.busy) await new Promise(r => setTimeout(r, 20)); });
  p.js = () => p.evaluate(() => state.events.filter(e => e.type === 'journal')); p.go = t => p.evaluate(t => goTab(t), t);
  p.nums = () => p.evaluate(() => { const S = compute(); return [S.xp, S.balance, S.streak, !!S.days[todayKey()]?.any]; });
  p.tap = async s => { await p.click(s); await p.waitForFunction(() => !jc.busy); await p.waitForTimeout(80); await p.calm(); };
  p.toasts = async () => (await p.locator('.toast').allInnerTexts()).join('|'); await p.open(); return p; }
const cloud = new Cloud(), a = await device(cloud);
ok('還沒設定密碼：不顯示表情，只請你去設定', await a.locator('.qms').count() === 0 && (await a.innerText('.qm')).includes('先設定日記密碼')); await a.click('[data-act=qmopen]');
for (const i of await a.locator('#jsetup input').all()) await i.fill('test1234'); await a.click('#jsetup button[type=submit]'); await a.click('[data-act=jcodeok]', { timeout: 30000 }); await a.go('today');
const n0 = await a.nums(); await a.tap('.qms [data-m="4"]'); let j = await a.js();
ok('點一下就存好', j.length === 1 && j[0].mood === 4 && j[0].quick === 1 && j[0].words === 0 && (await a.innerText('.qm')).includes('已記下'), j);
ok('內容一樣是加密的', !!j[0].enc?.ct && await a.evaluate(async () => (await jDecrypt(state.events.find(x => x.quick))).b === ''));
ok('不給分、不算有紀錄、不影響連續天數', same(await a.nums(), n0), [n0, await a.nums()]); ok('存進這台裝置了', await a.evaluate(() => JSON.parse(localStorage.getItem('goal.v1')).events.some(e => e.quick)));
await a.tap('.qms [data-m="5"]'); await a.tap('.qm [data-tag="約會"]'); await a.tap('.qm [data-tag="美食"]'); j = await a.js(); ok('改心情、加標籤都是同一筆', j.length === 1 && j[0].mood === 5 && j[0].tags.join() === '約會,美食', j); if (shots) await a.screenshot({ path: `${shots}/quick1.png` });
await a.tap('.qm [data-tag="約會"]'); ok('標籤可以取消', (await a.js())[0].tags.join() === '美食');
await a.evaluate(() => { document.querySelector('.qms [data-m="1"]').click(); document.querySelector('.qms [data-m="2"]')?.click(); }); await a.waitForTimeout(150); ok('連點不會變成兩筆，畫面跟存的一樣', (await a.js()).length === 1 && await a.locator('.qms [aria-pressed=true]').getAttribute('data-m') === String((await a.js())[0].mood));
for (const [t, w] of [['life', '時間軸'], ['journal', '日記'], ['history', '紀錄']]) { await a.go(t); const x = await a.innerText('#view'); ok(`${w}：看得到，沒有「0 字」或「解密中」`, x.includes('美食') && !/[^\d]0 字|解密中|undefined/.test(x), x.slice(0, 400)); }
await a.click('[data-act=sropen]'); await a.fill('#srq', '美食'); await a.waitForTimeout(300); ok('搜尋找得到', await a.locator('.sri').count() === 1); await a.keyboard.press('Escape');
await a.sync(); const c = await device(cloud); ok('新裝置還沒打開日記：沒有表情可以點，寫明還不能記', await c.locator('.qms').count() === 0 && (await c.innerText('.qm')).includes('還不能記心情')); if (shots) await c.locator('.lifep').screenshot({ path: `${shots}/quick2.png` });
const cn = (await c.js()).length; ok('鎖著時硬存也會說還沒存', await c.evaluate(async () => (await quickSave(todayKey(), { mood: 1 })) === false) && (await c.toasts()).includes('還沒存') && (await c.js()).length === cn);
await c.click('[data-act=qmopen]'); await c.fill('#junlock input', 'test1234'); await c.click('#junlock button'); await c.waitForSelector('.qms', { timeout: 30000 }); ok('打開之後，原地就能點，也看得到別台記的', await c.locator('.qms [aria-pressed=true]').count() === 1);
await a.go('today'); await a.click('.qm [data-act=jwrite]'); ok('再寫幾句：帶著心情和標籤', await a.locator('#jwform [name=mood]:checked').count() === 1 && await a.isChecked('#jwform [value="美食"]'));
await a.click('[data-act=jprompt]'); const q1 = await a.innerText('#jwq'); await a.click('[data-act=jprompt]'); ok('給題目，可以換', q1.length > 5 && await a.innerText('#jwq') !== q1); if (shots) await a.screenshot({ path: `${shots}/quick3.png` });
await a.fill('.jwb', '今天去吃了一間很好吃的拉麵，湯頭很濃，排隊排了四十分鐘也值得，回家路上還散步了一下，風很涼很舒服，下次還想再帶人來吃一次。'); await a.click('#jwform button[type=submit]'); await a.waitForSelector('.jwv', { state: 'detached' }); await a.calm(); j = await a.js(); const n1 = await a.nums();
ok('寫了字變成一篇正常的日記，心情那筆不見', j.length === 1 && !j[0].quick && j[0].words >= 50 && j[0].tags.join() === '美食', j); ok('照原本的規則給分、算有紀錄', n1[0] > n0[0] && n1[3], [n0, n1]);
await a.sync(); await c.go('today'); cloud.down = true;   // 寫好的那篇先上雲端，另一台才在離線時改到舊的心情
 await c.tap('.qms [data-m="3"]'); cloud.down = false; for (const d of [c, a, c, a]) await d.sync(); const ja = await a.js(), jb = await c.js();
ok('另一台離線改心情，寫好的字不會被蓋掉', ja.some(e => e.words >= 50) && jb.some(e => e.words >= 50) && ja.length === jb.length, [ja.map(e => [e.id, e.words, e.quick]), jb.map(e => [e.id, e.words, e.quick])]);
await c.evaluate(() => render()); await a.evaluate(() => { const e = state.events.find(x => x.words >= 50); e.mood = 5; state.events = state.events.filter(x => x === e || x.type !== 'journal'); addEvent({ ...e, id: 'late', quick: 1, words: 0, mood: 1, ts: new Date(Date.now() + 1000).toISOString() }); goTab('life'); });
ok('日記選的心情優先：時間軸和另一半看到的都一樣', await a.evaluate(() => dayMoods()[todayKey()] === 5) && (await a.locator('.tld .tlday').first().innerText()).includes('😄'), await a.locator('.tld .tlday').first().innerText()); await a.evaluate(() => { removeEvent('late'); document.querySelectorAll('.toast').forEach(t => t.remove()); });
ok('兩台分數一樣，今天有寫日記就不再問心情', (await a.nums())[0] === (await c.nums())[0] && await c.locator('.qm').count() === 0, [await a.nums(), await c.nums()]);
await a.evaluate(() => { for (const e of state.events.filter(x => x.type === 'journal')) removeEvent(e.id); document.querySelectorAll('.toast').forEach(t => t.remove()); }); await a.calm(); await a.go('today');
await a.click('.life[data-act=jwrite]'); await a.click('#jwform label:has([value="2"][name=mood])'); await a.click('[data-act=jclose]'); ok('寫日記畫面只選了心情就收起來：會說還沒存', (await a.toasts()).includes('還沒存') && !(await a.js()).length);
await a.click('.life[data-act=jwrite]'); await a.click('#jwform button[type=submit]'); ok('什麼都沒選不能存', await a.locator('#jwform').count() === 1); await a.click('#jwform label:has([value="2"][name=mood])'); await a.click('#jwform button[type=submit]'); await a.waitForSelector('.jwv', { state: 'detached' }); ok('只選心情按存檔也可以', (await a.js())[0]?.mood === 2 && (await a.js())[0].quick === 1);
await a.tap('[data-act=qmdel]'); ok('可以拿掉', !(await a.js()).length && (await a.innerText('.qm')).includes('如何')); await a.tap('.qms [data-m="4"]'); ok('拿掉之後可以再記', (await a.js()).length === 1);
ok('舊版 App 補了字的會當成一般日記，格式不對的會被擋掉', await a.evaluate(() => { const e = state.events.find(x => x.quick); return !!validEvent(e) && validEvent({ ...e, words: 9 })?.words === 9 && !('quick' in validEvent({ ...e, words: 9 })) && !('quick' in validEvent({ ...e, quick: 'x' })) && !validEvent({ ...e, mood: 9 }); })); await a.open(); ok('重開後第一個畫面就有心情列', await a.locator('.qms [aria-pressed=true]').count() === 1);
await a.evaluate(() => { const g = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'goal.v1') throw new Error('QuotaExceeded'); return g.call(this, k, v); }; document.querySelectorAll('.toast').forEach(t => t.remove()); }); await a.tap('.qms [data-m="1"]'); ok('這台空間滿了會提醒', (await a.toasts()).includes('空間滿了'), await a.toasts());
ok('沒有左右溢出', await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await b.close(); process.exit(fail ? 1 : 0);
