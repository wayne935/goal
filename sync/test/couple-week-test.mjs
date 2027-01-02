// 我們的一週（build 39）：只用兩個人都看得到的資料、不比較、不多傳東西。假的 Supabase 跟 couple-life-test 一樣。用法：node sync/test/couple-week-test.mjs   需要 playwright。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8'), shots = process.env.SHOTS;
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i)}`); };
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', OLD = '33333333-3333-4333-8333-333333333333', P = '99999999-9999-4999-8999-999999999999', CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const id = n => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`, at = d => `${d}T12:00:00+00:00`, TODAY = '2026-12-28';
const ex = (n, author, day, title, body) => ({ id: id(n), author, party_id: P, entry_id: 'e' + n, day, mood: 4, title, body, created_at: at(day), updated_at: at(day) });
const ans = (user_id, day, qid, body) => ({ user_id, party_id: P, day, qid, body, created_at: at(day) });
const wat = (user_id, tmdb, title, day, rating, review) => ({ user_id, party_id: P, media: 'movie', tmdb, season: 0, title, year: 2020, poster: null, rating, review, day, created_at: at(day), updated_at: at(day) });
const db = { exchange: [ex(1, A, '2026-12-22', '去爬山', 'A分享的日記，' + '山上風很大。'.repeat(20)), ex(2, B, '2026-12-24', '<img src=x onerror=alert(1)>', 'B短短的'), ex(3, OLD, '2026-12-23', '前隊友', '前隊友的日記'.repeat(40)), ex(4, B, '2026-12-08', '', '三週前的日記')], replies: [],
  answers: [ans(A, '2026-12-23', 1, 'A答案'), ans(B, '2026-12-23', 1, 'B答案'), ans(B, '2026-12-25', 2, 'B偷看不到的答案'), ans(A, '2026-12-26', 3, 'A單獨的答案')],
  watch: [wat(A, 10, '都看過的片', '2026-12-25', 8, 'A的片評'), wat(B, 10, '都看過的片', '2026-12-26', 6, 'B的片評'), wat(B, 11, '只有B看過', '2026-12-26', 2, 'B沒揭曉的片評')] };
let members = [A, B], kind = 'couple', days = [[A, '2026-12-22', 4], [B, '2026-12-22', 5], [A, '2026-12-24', 1], [B, '2026-12-24', 5], [B, '2026-12-25', 1]], since = '2026-01-15';
let leaky = false; const bodies = [], events = { [A]: [], [B]: [] };
const b64 = u => 'x.' + Buffer.from(JSON.stringify({ sub: u })).toString('base64') + '.x';
async function handle(route, me) {
  const req = route.request(), u = new URL(req.url()), t = u.pathname.split('/').pop(), q = u.searchParams, m = req.method(), json = (b, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
  if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS });
  if (m !== 'GET' && t !== 'goal_events' && t !== 'goal_meta') bodies.push({ me, t, m, q: u.search, body: req.postData() || '' });   // 傳給隊伍的所有東西
  const desc = (a, k) => [...a].sort((x, y) => x[k] < y[k] ? 1 : -1).slice(0, Number(q.get('limit')) || 1000), eq = k => (q.get(k) || '').replace(/^eq\./, '');
  if (t === 'goal_events') { if (m === 'GET') return json([]); return json(null); }
  if (t === 'goal_meta') return json(m === 'GET' ? [] : null);   // 其他隊伍的表都是空的
  if (t === 'goal_parties') return json([{ id: P, name: '我們', invite_code: 'ABCDEFGH', kind, since }]);
  if (t === 'goal_party_members') return json([{ user_id: A, display_name: '小威', joined_at: at('2026-01-01') }, { user_id: B, display_name: '小美<i>', joined_at: at('2026-01-02') }].filter(x => members.includes(x.user_id)));
  if (t === 'goal_party_days') return json(m === 'GET' ? days.map(([user_id, day, mood]) => ({ user_id, day, active: true, cats: [], mood })) : null);
  if (t === 'goal_exchange') {
    if (m === 'POST') { const r = req.postDataJSON(); db.exchange.push({ ...r, id: id(500 + db.exchange.length), author: me, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }); return json(null); }
    if (m === 'DELETE') { db.exchange = db.exchange.filter(x => !(x.author === eq('author') && x.author === me && x.entry_id === eq('entry_id'))); return json(null); }
    return json(desc(db.exchange.filter(x => !q.get('author') || x.author === eq('author')), 'created_at'));
  }
  if (t === 'goal_exchange_replies') return json(db.replies.filter(r => q.get('entry').includes(r.entry)));
  if (t === 'goal_daily_answers') return json(desc(db.answers.filter(a => a.day >= q.get('day').slice(4) && (leaky || a.user_id === me || db.answers.some(z => z.user_id === me && z.day === a.day))), 'day'));
  if (t === 'goal_watch_titles') return json(db.watch.map(({ rating, review, ...w }) => w));
  if (t === 'goal_watch_together') return json(desc(db.watch.filter(w => leaky || w.user_id === me || db.watch.some(z => z.user_id === me && z.tmdb === w.tmdb)), 'created_at'));
  return json(m === 'GET' ? [] : null);   // 其他隊伍的表都是空的
}
const browser = await chromium.launch(), errs = [];
async function user(me, evs) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await ctx.clock.setFixedTime(new Date(`${TODAY}T20:00:00+08:00`));
  await ctx.route('**/*', r => { const h = new URL(r.request().url()).host; return h === 'goal.test' ? r.fulfill({ contentType: 'text/html', body: html }) : h.endsWith('supabase.co') ? handle(r, me) : r.abort(); });
  await ctx.addInitScript(([s, st]) => { if (localStorage.getItem('goal.sb')) return; localStorage.setItem('goal.sb', JSON.stringify(s)); localStorage.setItem('goal.v1', JSON.stringify(st)); },
    [{ access_token: b64(me), refresh_token: 'r', expires_at: 4e9, email: 'test@example.com', uid: me }, { owner: me, events: evs, settings: { hideLinkTip: true } }]);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto('https://goal.test/');
  await p.waitForFunction(() => window.__goal && !booting && party.info && !party.busy && !cloud.busy, null, { timeout: 15000 }); p.clear = () => p.evaluate(() => { celebrations.length = 0; closeCelebration(true); });
  await p.clear(); p.us = async () => { await p.evaluate(() => goTab('life')); await p.locator('[name=tlview][value=us]').check({ force: true }); await p.waitForFunction(() => party.raw?.deep && !party.busy); return p.innerText('#view'); };
  p.all = async () => { while (await p.locator('[data-act=tlmore]').count()) await p.click('[data-act=tlmore]'); return p.innerText('#view'); };
  return p;
}
const T = d => `${d}T20:00:00+08:00`;
const a = await user(A, [{ id: 'x1', type: 'expense', ts: T('2026-12-22'), day: '2026-12-22', amount: 98765, cat: 'food', note: '機密花費' }, { id: 'w1', type: 'watch', ts: T('2026-12-22'), day: '2026-12-22', media: 'movie', title: '機密片名', rating: 9, review: '機密片評'.repeat(10), words: 40 }]);
const box = p => p.innerText('.cwp'), SECRET = /機密|98765|98,765/;   // 今天 2026-12-28 是週一，上一週 = 12/21 – 12/27
console.log('— 週一打開'); const n0 = bodies.length;
ok('「今天」頁提醒可以看上週的', (await a.innerText('.notes')).includes('上週的回憶整理好了')); await a.click('[data-act=cwopen]'); await a.waitForFunction(() => party.raw?.deep && !party.busy); const t = await box(a);
if (shots) await a.locator('.cwp').screenshot({ path: `${shots}/week1.png` });
ok('打開就是上一週，數字兩個人合計', t.includes('我們的上一週') && t.includes('12/21 – 12/27') && /分享了 2 篇日記、一起回答了 1 個問題、一起看了 1 部片/.test(t), t);
ok('日記、問答、片名、兩個人都開心的那天', t.includes('去爬山') && t.includes('A答案') && t.includes('B答案') && t.includes('都看過的片') && t.includes('你們兩個都很開心') && t.includes('一起聊聊'), t);
ok('不提誰心情不好、誰沒寫，也不分開算', !/😣|😕|沒寫|沒有寫|還沒|比較|\d+ 比 \d+|(你(?!們)|小威|小美)[^。：\n]{0,8}\d+ ?[篇個部次則]/.test(t), t); ok('只有一個人回答、一個人看過的不出現', !/偷看不到|單獨|只有B|沒揭曉/.test(t)); ok('前隊友和私人紀錄不出現', !t.includes('前隊友') && !SECRET.test(t));
ok('別人寫的字沒有變成 HTML', await a.locator('.cwp img, .cwp i').count() === 0); ok('沒有左右溢出', await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
ok('看回顧沒有多傳任何東西給隊伍（goal_watch_titles、goal_shared_balance 是讀取）', bodies.length === n0 || bodies.slice(n0).every(x => ['goal_party_days', 'goal_watch_titles', 'goal_shared_balance'].includes(x.t)), bodies.slice(n0).map(x => [x.t, x.m])); ok('傳出去的都沒有私人內容', !bodies.some(x => SECRET.test(decodeURIComponent(x.q) + x.body)));
ok('對方的內容沒有存進這台裝置', !/B短短的|B答案|B的片評/.test(await a.evaluate(() => JSON.stringify(localStorage))));
await a.click('[data-act=cwnext]'); ok('這週還沒有內容：好好說明，不催人', /這週的回憶還在路上/.test(await box(a)) && await a.locator('[data-act=cwnext]').isDisabled()); await a.click('[data-act=cwprev]'); await a.click('[data-act=cwprev]'); ok('安靜的一週', (await box(a)).includes('比較安靜，也很好')); await a.click('[data-act=cwprev]'); ok('更早的也翻得到', (await box(a)).includes('三週前的日記'));
for (let i = 0; i < 80 && !await a.locator('[data-act=cwprev]').isDisabled(); i++) await a.click('[data-act=cwprev]'); ok('翻到第一週就停', await a.locator('[data-act=cwprev]').isDisabled() && (await box(a)).includes('在一起的第一天'), await box(a));
await a.evaluate(() => goTab('today')); ok('看過之後不再提醒', !(await a.innerText('#view')).includes('上週的回憶')); await a.click('[data-act=cplife]'); ok('這週是空的時候，直接打開先顯示上一週', (await box(a)).includes('我們的上一週'));
await a.click('.cwp [data-act=cpone]'); ok('「再看一次」打開那篇日記', await a.locator('.xent').count() === 1 && (await a.innerText('.xent')).includes('A分享的日記'));
console.log('— 對方看到的'); const b = await user(B, []); await b.click('[data-act=cwopen]'); await b.waitForFunction(() => party.raw?.deep && !party.busy); const tb = await box(b); ok('同一週、同樣的數字、同一個話題', tb.match(/你們分享了.*。/)?.[0] === t.match(/你們分享了.*。/)?.[0] && tb.match(/一起聊聊.*/)?.[0] === t.match(/一起聊聊.*/)?.[0], [t, tb]);
await b.evaluate(() => { lsSet(CW_SEEN, ''); goTab('today'); }); await b.click('[data-act=cwhide]'); ok('按 × 也不再提醒', await b.locator('[data-act=cwopen]').count() === 0);
leaky = true; await b.evaluate(() => { cpLifeOpen(true); goTab('life'); return syncParty(); }); await b.waitForFunction(() => !party.busy); ok('就算伺服器多給，還沒解鎖的也不顯示', !/A單獨的答案/.test(await box(b))); leaky = false;
console.log('— 沒資料、沒隊友、沒有隊伍'); const keep = { ...db }; Object.assign(db, { exchange: [], answers: [], watch: [] }); days = []; since = null; const c = await user(A, []); ok('兩個人都沒資料：不提醒', await c.locator('[data-act=cwopen]').count() === 0); await c.click('[data-act=cplife]'); await c.waitForFunction(() => party.raw?.deep && !party.busy); ok('打得開，有說明，不會壞掉', (await box(c)).includes('回憶還在路上') && !/NaN|undefined/.test(await c.innerText('#view'))); if (shots) await c.locator('.cwp').screenshot({ path: `${shots}/week2.png` });
await c.click('[data-act=cwprev]'); ok('往前翻也正常', (await box(c)).includes('比較安靜')); members = [A]; const d = await user(A, []); ok('另一半還沒加入：不提醒', await d.locator('[data-act=cwopen]').count() === 0); await d.click('[data-act=cplife]'); ok('時間軸照舊說等另一半加入', (await d.innerText('#view')).includes('等另一半加入隊伍') && await d.locator('.cwp').count() === 0);
members = [A, B]; Object.assign(db, keep); kind = 'friends'; const f = await user(A, []); ok('朋友隊沒有', await f.locator('[data-act=cwopen]').count() === 0); await f.evaluate(() => goTab('life')); ok('朋友隊的時間軸照舊', await f.locator('.cwp, [name=tlview]').count() === 0);
const g = await user(A, []); await g.evaluate(() => { party.info = null; party.members = []; render(); goTab('life'); }); ok('沒有隊伍也正常', await g.locator('.cwp').count() === 0 && !(await g.innerText('#view')).includes('顯示不出來'));
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await browser.close(); process.exit(fail ? 1 : 0);
