// 從舊版直接更新到現在的版本：先真的用舊版網頁產生資料（含加密日記），同一個瀏覽器再換成新版打開，檢查舊資料和數字。
// 用法：node sync/test/upgrade-test.mjs [舊版的 commit，預設 856cd8f = build 25]   需要 playwright 和完整的 git 歷史。不連網路，雲端是假的。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../..', import.meta.url)), oldHtml = execFileSync('git', ['show', `${process.argv[2] || '856cd8f'}:index.html`], { cwd: root, maxBuffer: 1e8 }).toString(), newHtml = readFileSync(root + '/index.html', 'utf8');
const ver = h => Number(h.match(/const APP_BUILD = (\d+);/)[1]); let pass = 0, fail = 0;
const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i).slice(0, 900)}`); };
const UID = '11111111-1111-4111-8111-111111111111', R = '55555555-5555-4555-8555-555555555555', CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const NOW = '2026-12-28T20:00:00+08:00', T = (d, h = 12) => `${d}T${String(h).padStart(2, '0')}:00:00.000Z`, day = n => new Date(Date.UTC(2026, 11, 28) - n * 864e5).toISOString().slice(0, 10);
// 舊版認得的每一種事件都放一些
const events = [];
for (let n = 90; n >= 1; n--) { const d = day(n); if (n % 13 === 5) continue;
  events.push({ id: `h${n}`, type: 'habit', habit: ['water', 'exercise', 'paper', 'bass', 'chess'][n % 5], ts: T(d, 3), source: 'manual' }, { id: `hh${n}`, type: 'habit', habit: 'water', ts: T(d, 4), source: 'manual' });
  if (n % 3 === 0) events.push({ id: `l${n}`, type: 'leetcode', ts: T(d, 5), problem: { id: n, slug: 'p' + n, title: 'P' + n, difficulty: ['easy', 'medium', 'hard'][n % 3], tags: ['array', 'dp'] }, verdict: 'accepted', source: 'manual', reviewer: 'manual' });
  if (n % 7 === 0) events.push({ id: `r${n}`, type: 'restraint', boss: 'b1', amount: 50, ts: T(d, 6), source: 'manual' });
  if (n % 20 === 0) events.push({ id: `rl${n}`, type: 'relapse', boss: 'b1', ts: T(d, 7), source: 'manual' });
  if (n % 10 === 0) events.push({ id: `w${n}`, type: 'watch', ts: T(d, 8), day: d, media: n % 20 ? 'movie' : 'tv', title: '片' + n, tmdb: 1000 + n, ...(n % 20 ? {} : { season: 1 }), rating: 8, review: '很好看。'.repeat(10), words: 30, ...(n % 30 ? {} : { with: true }) }); }
events.push({ id: 'cu', type: 'custom', title: '搬家', icon: '📦', cat: 'life', xp: 20, coins: 10, ts: T(day(30)) }, { id: 'rd', type: 'redeem', reward: { id: 'r-movie', name: '看電影', icon: '🎬', cost: 100 }, ts: T(day(20)) }, { id: 'fz', type: 'freeze_buy', cost: 150, ts: T(day(40)) },
  { id: 'co', type: 'cosmetic_buy', cosmetic: 'X', cost: 0, ts: T(day(19)) }, { id: 'ch1', type: 'cheer', from: '小美', ts: T(day(9)) }, { id: 'ch2', type: 'cheer', to: '小美', ts: T(day(9)) }, { id: 'gf', type: 'gift', from: '小美', item: 'X', ts: T(day(8)) },
  { id: 'fo', type: 'focus', kind: 'session', result: 'done', habit: 'write', minutes: 25, units: 1, ts: T(day(7)) }, { id: 'fa', type: 'focus', kind: 'session', result: 'aborted', habit: 'write', minutes: 25, units: 1, reason: '急事', ts: T(day(6)) }, { id: 'cf', type: 'focus', kind: 'curfew', result: 'kept', habit: 'sleep', night: day(5), ts: T(day(4)) },
  { id: 'ga', type: 'gate', minutes: 10, app: 'YouTube', ts: T(day(5)) }, { id: 'gr', type: 'group_focus', room: R, n: 2, minutes: 25, members: ['小威', '小美'], ts: T(day(5)) }, { id: `cp-share-${day(3)}`, type: 'couple', act: 'share', day: day(3), ts: T(day(3)) },
  { id: 'ct', type: 'contract_open', week: '2026-12-14', goal: { kind: 'habit', habit: 'water', target: 3 }, stake: 50, mult: 1.5, ts: T('2026-12-14') }, { id: 'pr', type: 'party_reward', party: R, week: '2026-12-14', members: ['小美'], ts: T(day(7)) });
class Cloud { ev = new Map(); meta = null; n = 0; posts = 0;
  handle(route) { const q = route.request(), u = new URL(q.url()), t = u.pathname.split('/').pop(), g = q.method() === 'GET', json = (b, s = 200) => route.fulfill({ status: s, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS }); const at = () => new Date(Date.parse(NOW) + ++this.n).toISOString();
    if (t === 'goal_events' && g) { const s = (u.searchParams.get('updated_at') || '').slice(3), gt = (u.searchParams.get('id') || '').slice(3), o = u.searchParams.get('order'), k = o.startsWith('id') ? 'id' : 'updated_at', dir = o.startsWith('updated_at.desc') ? -1 : 1, off = Number(u.searchParams.get('offset')) || 0;
      return json([...this.ev.values()].filter(r => (!s || r.updated_at > s) && (!gt || r.id > gt)).sort((a, b) => (a[k] < b[k] ? -1 : 1) * dir).slice(off, off + (Number(u.searchParams.get('limit')) || 1000))); }
    if (t === 'goal_events') { const rows = q.postDataJSON(); this.posts += rows.length; for (const r of rows) this.ev.set(r.id, { ...r, updated_at: at() }); return json(null); }
    if (t === 'goal_meta') { if (g) return json(this.meta ? [{ data: this.meta }] : []); this.meta = q.postDataJSON().data; return json(null); }
    return json({ code: 'PGRST205', message: 'no table' }, 404); } }
const browser = await chromium.launch();
const snapshot = p => p.evaluate(() => { const S = compute(), plain = v => v instanceof Set ? [...v].sort() : v instanceof Map ? Object.fromEntries(v) : v; return JSON.parse(JSON.stringify(S, (k, v) => plain(v))); });
// 舊版有的每一個數字，新版都要一樣（新版多出來的欄位不管）
const diff = (a, b, path = '', out = []) => { if (out.length > 8) return out; if (a && typeof a === 'object' && b && typeof b === 'object') { for (const k of Object.keys(a)) diff(a[k], b[k], `${path}.${k}`, out); } else if (a !== b) out.push([path, a, b]); return out; };
for (const mode of ['沒有登入', '有登入雲端', '更新時沒有網路']) {
  console.log(`\n— ${mode}：build ${ver(oldHtml)} → build ${ver(newHtml)}`);
  const errs = [], cloud = new Cloud(), online = mode !== '沒有登入'; let page = oldHtml, net = true;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW' }); await ctx.clock.setFixedTime(new Date(NOW));
  await ctx.route('**/*', r => { const h = new URL(r.request().url()).host; return h === 'goal.test' ? r.fulfill({ contentType: 'text/html', body: page }) : h.endsWith('supabase.co') && net ? cloud.handle(r) : r.abort(); });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const ready = async () => { await p.waitForFunction(() => window.__goal && !document.querySelector('#splash') && levelReady && !cloud.busy, null, { timeout: 20000 }); await p.waitForTimeout(150); };
  const clear = () => p.evaluate(() => { celebrations.length = 0; if (!document.querySelector('#overlay').hidden) closeCelebration(true); });
  await p.goto('https://goal.test/'); await ready();
  await p.evaluate(([ev, on, uid]) => { for (const e of ev) { if (e.type === 'cosmetic_buy') { const c = COSMETICS.find(x => x.price); Object.assign(e, { cosmetic: c.id, cost: c.price }); } if (e.type === 'gift') e.item = Object.keys(GIFT_BY)[0]; }
    const bad = ev.filter(e => !validEvent(e)).map(e => e.id); if (bad.length) throw new Error('測試資料舊版不收：' + bad);
    state.events = ev; state.bosses = [{ id: 'b1', name: '睡前滑手機', icon: '📱', days: 7, money: true, createdAt: ev[0].ts }]; state.bundles = [{ id: 'u1', name: 'podcast', icon: '🎧', habit: 'exercise' }];
    state.habits.push({ id: 'mine', name: '我的習慣', icon: '🌱', cat: 'life', xp: 7, coins: 3, dailyMax: 2 }); state.rewards.push({ id: 'rmine', name: '我的獎勵', icon: '🍰', cost: 77 }); state.problems.p1 = { id: 1, slug: 'p1', title: 'P1', difficulty: 'easy', tags: ['array'], starred: true, updatedAt: ev[0].ts };
    if (on) { localStorage.setItem('goal.sb', JSON.stringify({ access_token: 'x', refresh_token: 'r', expires_at: 4e9, email: 't@example.com', uid })); state.owner = uid; } touchMeta(); save(); }, [events, online, UID]);
  await p.reload(); await ready(); await clear();
  await p.evaluate(() => { tab = 'journal'; render(); }); for (const i of await p.locator('#jsetup input').all()) await i.fill('test1234'); await p.click('#jsetup button[type=submit]'); await p.click('[data-act=jcodeok]', { timeout: 30000 });
  await p.click('[data-act=jwrite]'); await p.fill('.jwt', '舊版寫的'); await p.fill('.jwb', '用舊版加密的日記內容。'.repeat(8)); await p.click('#jwform button[type=submit]'); await p.waitForSelector('#jwform', { state: 'detached' });
  await p.evaluate(async on => { checkUnlocks(); if (on) { await syncNow(); await syncNow(); } save(); }, online); await clear();
  await p.evaluate(() => { lsSet('goal.meTab', 'watch'); lsSet('goal.tab', 'shop'); }); await p.reload(); await ready(); await clear();
  const s0 = await p.evaluate(() => JSON.parse(localStorage.getItem('goal.v1'))), S0 = await snapshot(p), c0 = cloud.ev.size, posts0 = cloud.posts;
  if (mode === '更新時沒有網路') net = false;
  page = newHtml; await p.goto('https://goal.test/'); await ready();
  const cel = await p.evaluate(() => [...celebrations.map(c => c.type), document.querySelector('#overlay').hidden ? '' : '正在播'].filter(Boolean));
  ok(`打得開，是新版（build ${ver(newHtml)}）`, await p.evaluate(() => APP_BUILD) === ver(newHtml)); ok('更新後不會重播以前的慶祝', !cel.length, cel); await clear();
  const s1 = await p.evaluate(() => JSON.parse(JSON.stringify(state))), S1 = await snapshot(p), ids = s => s.events.map(e => e.id).sort().join();
  ok(`事件一筆都沒少（${s0.events.length} 筆）`, ids(s0) === ids(s1) && new Set(s0.events.map(e => e.type)).size >= 17, [s0.events.length, s1.events.length, new Set(s0.events.map(e => e.type)).size]);
  ok('事件內容沒變', !diff(Object.fromEntries(s0.events.map(e => [e.id, e])), Object.fromEntries(s1.events.map(e => [e.id, e]))).length);
  const d = diff(S0, S1); ok(`XP、代幣、等級、連續天數、Boss、契約、寶箱、每一筆的獎勵都一樣（代幣 ${S0.balance}、等級 ${S0.level}）`, !d.length, d);
  const keep = ['habits', 'rewards', 'bosses', 'bundles', 'problems', 'unlocked', 'jkey', 'settings', 'metaAt', 'owner'], dk = diff(Object.fromEntries(keep.map(k => [k, s0[k]])), Object.fromEntries(keep.map(k => [k, s1[k]]))); ok('習慣、獎勵、Boss、題單、徽章、設定都在', !dk.length, dk);
  ok('停在原本的分頁（商店），「我的」的舊記憶不會壞掉', (await p.innerText('#view')).includes('獎勵商店'));
  const bad = []; for (const t of await p.evaluate(() => TABS.map(t => t.id))) { await p.evaluate(t => goTab(t), t); const x = await p.innerText('#view'); if (x.includes('這一頁顯示不出來') || x.length < 20) bad.push(t); } ok('每個分頁都打得開', !bad.length, bad);
  await p.evaluate(() => goTab('journal')); await p.waitForFunction(() => document.querySelector('.jent .jt')?.textContent === '舊版寫的', null, { timeout: 5000 }).catch(() => {}); ok('舊版加密的日記不用再輸入密碼就讀得到', (await p.innerText('#view')).includes('用舊版加密的日記內容'));
  await p.evaluate(() => { addEvent({ id: 'new1', type: 'expense', ts: nowISO(), day: todayKey(), amount: 120, cat: 'food' }); addEvent({ id: 'new2', type: 'habit', habit: 'exercise', ts: nowISO(), source: 'manual' }); commit(); }); await clear();
  if (mode === '更新時沒有網路') { ok('離線時記的東西存在這台裝置', await p.evaluate(() => JSON.parse(localStorage.getItem('goal.v1')).events.some(e => e.id === 'new1'))); await p.reload(); await ready(); ok('離線重新打開還在', await p.evaluate(() => state.events.some(e => e.id === 'new1')) && (await p.evaluate(() => compute().balance)) > S1.balance); net = true; }
  if (online) { await p.evaluate(async () => { await syncNow(); await syncNow(); }); ok('同步後雲端多了剛剛那兩筆，舊的沒有重推', cloud.ev.size === c0 + 2 && [...cloud.ev.values()].every(r => !r.deleted) && cloud.posts - posts0 === 2, [c0, cloud.ev.size, cloud.posts - posts0]);
    const n = cloud.posts, m = JSON.stringify(cloud.meta); await p.evaluate(() => syncNow(true)); ok('再同步一次不會一直重推', cloud.posts === n && JSON.stringify(cloud.meta) === m); }
  ok('沒有 JS 錯誤', !errs.length, errs); await ctx.close();
}
console.log(`\n${pass} 項通過，${fail} 項失敗`); await browser.close(); process.exit(fail ? 1 : 0);
