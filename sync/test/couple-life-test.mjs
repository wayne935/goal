// 情侶隊的共同時間軸（build 29）：兩個帳號 + 假的 Supabase（照 party-v4 / v5 的 RLS 規則回資料）。不連網路。用法：node sync/test/couple-life-test.mjs   需要 playwright。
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
const db = { exchange: [ex(1, A, '2026-11-28', '去爬山', 'A分享的日記'), ex(2, B, '2026-12-20', '<img src=x onerror=alert(1)>', 'B分享的日記<b>粗</b>'), ex(3, OLD, '2026-12-19', '前隊友', '前隊友的日記'), ...Array.from({ length: 70 }, (_, i) => ex(100 + i, B, new Date(Date.UTC(2026, 11, 18) - i * 864e5).toISOString().slice(0, 10), '', `第${i}篇`))],
  replies: [{ id: id(900), entry: id(169), author: A, body: '很久以前的回覆', emoji: null, created_at: at('2026-10-11') }],
  answers: [ans(A, '2026-12-10', 1, 'A答案十號'), ans(B, '2026-12-10', 1, 'B答案十號'), ans(B, '2026-12-11', 2, 'B偷看不到的答案'), ans(A, '2026-12-12', 3, 'A單獨的答案')],
  watch: [wat(A, 10, '都看過的片', '2026-12-05', 8, 'A的片評'), wat(B, 10, '都看過的片', '2026-12-06', 6, 'B的片評'), wat(B, 11, '只有B看過', '2026-12-07', 2, 'B沒揭曉的片評')] };
let leaky = false; const bodies = [], events = { [A]: [], [B]: [] };
const b64 = u => 'x.' + Buffer.from(JSON.stringify({ sub: u })).toString('base64') + '.x';
async function handle(route, me) {
  const req = route.request(), u = new URL(req.url()), t = u.pathname.split('/').pop(), q = u.searchParams, m = req.method(), json = (b, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
  if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS });
  if (m !== 'GET' && t !== 'goal_events' && t !== 'goal_meta') bodies.push({ me, t, m, q: u.search, body: req.postData() || '' });   // 傳給隊伍的所有東西
  const desc = (a, k) => [...a].sort((x, y) => x[k] < y[k] ? 1 : -1).slice(0, Number(q.get('limit')) || 1000), eq = k => (q.get(k) || '').replace(/^eq\./, '');
  if (t === 'goal_events') { if (m === 'GET') return json([]); return json(null); }
  if (t === 'goal_meta') return json(m === 'GET' ? [] : null);   // 其他隊伍的表都是空的
  if (t === 'goal_parties') return json([{ id: P, name: '我們', invite_code: 'ABCDEFGH', kind: 'couple', since: '2025-12-29' }]);
  if (t === 'goal_party_members') return json([{ user_id: A, display_name: '小威', joined_at: at('2026-01-01') }, { user_id: B, display_name: '小美<i>', joined_at: at('2026-01-02') }]);
  if (t === 'goal_party_days') return json(m === 'GET' ? [{ user_id: B, day: '2026-12-20', active: true, cats: [], mood: 5 }] : null);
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
  await p.waitForFunction(() => window.__goal && !booting && isCouple() && !party.busy && !cloud.busy, null, { timeout: 15000 }); p.clear = () => p.evaluate(() => { celebrations.length = 0; closeCelebration(true); });
  await p.clear(); p.us = async () => { await p.evaluate(() => goTab('life')); await p.locator('[name=tlview][value=us]').check({ force: true }); await p.waitForFunction(() => party.raw?.deep && !party.busy); return p.innerText('#view'); };
  p.all = async () => { while (await p.locator('[data-act=tlmore]').count()) await p.click('[data-act=tlmore]'); return p.innerText('#view'); };
  return p;
}
const T = d => `${d}T20:00:00+08:00`;
// A 的私人紀錄：記帳、沒勾「一起看的」影劇、勾過但片名對方沒有的
const a = await user(A, [{ id: 'x1', type: 'expense', ts: T('2026-12-20'), day: '2026-12-20', amount: 98765, cat: 'food', note: '機密花費' }, { id: 'w1', type: 'watch', ts: T('2026-12-20'), day: '2026-12-20', media: 'movie', title: '機密片名', rating: 9, review: '機密片評'.repeat(10), words: 40 },
  { id: 'h1', type: 'habit', habit: 'water', ts: T('2026-12-20'), source: 'manual' }]);
// 私人日記（真的加密），一篇不分享
await a.evaluate(() => goTab('journal')); for (const i of await a.locator('#jsetup input').all()) await i.fill('test1234'); await a.click('#jsetup button[type=submit]'); await a.click('[data-act=jcodeok]', { timeout: 30000 });
const write = async (t, b, share) => { await a.evaluate(() => { goTab('journal'); jOpenWriter(); }); await a.fill('.jwt', t); await a.fill('.jwb', b); if (await a.locator('#jwform [name=share]').isChecked() !== share) await a.locator('#jwform [name=share]').setChecked(share, { force: true }); await a.click('#jwform button[type=submit]'); await a.waitForSelector('#jwform', { state: 'detached' }); await a.waitForTimeout(300); await a.clear(); };
await write('機密日記標題', '機密日記內文，不要給別人看。'.repeat(3), false); await write('今天分享的', '這篇是要給你看的。'.repeat(3), true);
const b = await user(B, []), SECRET = /機密|98765|98,765/;

console.log('— 對方（B）看到的');
await b.us(); if (shots) await b.screenshot({ path: `${shots}/us-b.png`, fullPage: true }); const tb = await b.all();
ok('看得到 A 分享的日記（以前的和今天的）', tb.includes('A分享的日記') && tb.includes('今天分享的'));
ok('看不到 A 的私人日記、記帳、沒分享的影劇', !SECRET.test(tb), tb.match(SECRET)); ok('整個畫面和隊伍資料裡也沒有', !SECRET.test(await b.content() + await b.evaluate(() => JSON.stringify(party.raw) + JSON.stringify(localStorage))));
ok('A 傳給隊伍的請求裡沒有私人內容', bodies.some(x => x.me === A && x.t === 'goal_exchange') && !bodies.some(x => SECRET.test(decodeURIComponent(x.q) + x.body)), bodies.filter(x => SECRET.test(x.q + x.body)));
ok('B 自己寫了、A 沒寫的片不算揭曉', !tb.includes('B沒揭曉的片評'));
console.log('— A 看到的');
await a.us(); if (shots) await a.screenshot({ path: `${shots}/us-a.png`, fullPage: true }); const ta = await a.all();
ok('自己的私人內容也不會混進「我們的」', !SECRET.test(ta), ta.match(SECRET));
ok('都回答了的問題兩個答案都有', ta.includes('A答案十號') && ta.includes('B答案十號'));
ok('只有一個人回答的不顯示', !ta.includes('B偷看不到的答案') && !ta.includes('A單獨的答案'));
ok('都寫了的片揭曉兩邊心得，排在比較晚的那天', ta.includes('A的片評') && ta.includes('B的片評') && await a.locator('.tld:has-text("B的片評") .tlday b').innerText() === '6'); ok('還沒寫的片連片名都不出現', !ta.includes('只有B看過'));
ok('超過 60 篇以前的也看得到', ta.includes('第69篇')); ok('前隊友的內容不出現', !ta.includes('前隊友'));
ok('紀念日：第一天、第 300 天', ta.includes('在一起的第一天') && ta.includes('在一起第 300 天') && !ta.includes('1 週年，') , ta.slice(0, 200)); ok('以前的今天：上個月', ta.includes('上個月的今天'));
ok('別人寫的字沒有變成 HTML', await a.locator('#view img[src="x"], .tlx .jb b, .tlx .jh i').count() === 0 && ta.includes('<b>粗</b>')); ok('對方分享的心情', await a.locator('.tld:has-text("B分享的日記") .tlday span').count() === 1);
ok('沒有左右溢出', await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await a.locator('[name=tluskind][value=qa]').check({ force: true }); ok('只看問答', await a.locator('section:has(h2:text-is("我們的時間軸")) .tld').count() === 1); await a.locator('[name=tluskind][value=all]').check({ force: true });
await a.all(); await a.locator(`[data-act=cpone][data-id="${id(169)}"]`).click(); ok('點舊的那篇：只顯示那篇和它的回覆', await a.locator('.xent').count() === 1 && (await a.innerText('.xent')).includes('很久以前的回覆'));
ok('只看一篇不會把別篇標成看過', await a.evaluate(() => cpNew().ents.length > 1)); await a.click('.xent ~ [data-act=cpex], [data-act=cpex]'); ok('看全部：回到最近 60 篇', await a.locator('.xent').count() === 60);
console.log('— 收回、離線、伺服器多給');
ok('對方的內容沒有存進這台裝置', !/B分享的日記|B答案十號|B的片評/.test(await a.evaluate(() => JSON.stringify(localStorage))));
await a.evaluate(() => { const e = state.events.filter(x => x.type === 'journal').find(x => party.shared.has(x.id)); return cpUnshare(e.id); }); await b.evaluate(() => syncParty()); await b.waitForFunction(() => !party.busy); ok('A 收回後 B 同步就看不到', !(await b.all()).includes('今天分享的'));
leaky = true; await a.us(); await a.evaluate(() => syncParty()); await a.waitForFunction(() => !party.busy && party.answers.some(x => x.body === 'B偷看不到的答案')); const tl = await a.all(); leaky = false;
ok('就算伺服器多給，還沒解鎖的也不顯示', !tl.includes('B偷看不到的答案') && !tl.includes('B沒揭曉的片評'));
await a.reload(); await a.waitForFunction(() => window.__goal && !booting && !party.busy); await a.evaluate(() => { party.kind = 'friends'; goTab('life'); }); ok('不是情侶隊時沒有這個切換', await a.locator('[name=tlview]').count() === 0);
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await browser.close(); process.exit(fail ? 1 : 0);
