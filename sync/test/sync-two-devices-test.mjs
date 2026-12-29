// 兩台裝置（電腦、手機）+ 假的 Supabase，測雲端同步。用法：node sync/test/sync-two-devices-test.mjs [要測的 index.html]
// 需要 playwright。不會連到真的 Supabase，用的是假帳號。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const file = process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url));
const html = readFileSync(file, 'utf8');
const UID = '11111111-1111-4111-8111-111111111111', CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
let pass = 0, fail = 0;
const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${c ? '' : '  ' + JSON.stringify(info)}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
// jsonb 會把欄位照「長度、字母」重排
const jsonb = v => Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map(k => [k, jsonb(v[k])])) : v;
class Cloud {
  constructor() { this.events = new Map(); this.meta = null; this.clock = Date.now(); this.posts = 0; this.delay = 0; this.maxRows = 1000; }
  now() { this.clock = Math.max(this.clock + 1, Date.now()); return new Date(this.clock).toISOString(); }
  put(e, deleted = false) { this.events.set(e.id, { id: e.id, data: deleted ? {} : jsonb(e), deleted, updated_at: this.now() }); }
  async handle(route) {
    const req = route.request(), u = new URL(req.url()), json = (b, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS });
    if (u.pathname.endsWith('/token')) return json({ access_token: 'x.' + Buffer.from(JSON.stringify({ sub: UID })).toString('base64') + '.x', refresh_token: 'r', expires_in: 36000, user: { id: UID, email: 'test@example.com' } });
    const t = u.pathname.split('/').pop();
    if (t === 'goal_events' && req.method() === 'GET') {
      const q = u.searchParams, since = (q.get('updated_at') || '').replace('gt.', ''), gt = (q.get('id') || '').replace('gt.', ''), ord = q.get('order') || '', dir = ord.startsWith('updated_at.desc') ? -1 : 1, key = ord.startsWith('id') ? 'id' : 'updated_at';
      const rows = [...this.events.values()].filter(r => (!since || Date.parse(r.updated_at) > Date.parse(since)) && (!gt || r.id > gt)).sort((a, b) => (a[key] < b[key] ? -1 : 1) * dir);
      const o = Number(q.get('offset')) || 0, out = rows.slice(o, o + Math.min(this.maxRows, Number(q.get('limit')) || 1000)).map(r => ({ ...r }));
      this.onGet?.(rows.length);
      if (this.delay) await sleep(this.delay);
      return json(out);
    }
    if (t === 'goal_events') { this.posts++; for (const r of req.postDataJSON()) this.events.set(r.id, { id: r.id, data: jsonb(r.data), deleted: r.deleted, updated_at: this.now() }); return json(null); }
    if (t === 'goal_meta' && req.method() === 'GET') return json(this.meta ? [{ data: this.meta, updated_at: this.now() }] : []);
    if (t === 'goal_meta') { this.posts++; this.meta = jsonb(req.postDataJSON().data); return json(null); }
    return json({ code: 'PGRST205', message: 'no table' }, 404);
  }
}
const browser = await chromium.launch();
const errors = [];
async function device(cloud, { login = true, state = null, page: src = html } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'Asia/Taipei' }), d = { ctx, html: src };
  await ctx.route('**/*', r => { const h = new URL(r.request().url()).host;
    return h === 'goal.test' ? r.fulfill({ contentType: 'text/html', body: d.html }) : h.endsWith('supabase.co') ? cloud.handle(r) : r.abort(); });
  await ctx.addInitScript(([s, st]) => { if (location.host !== 'goal.test' || localStorage.getItem('t')) return; localStorage.setItem('t', 1);
    if (s) localStorage.setItem('goal.sb', JSON.stringify(s)); if (st) localStorage.setItem('goal.v1', JSON.stringify(st)); },
    [login ? { access_token: 'x', refresh_token: 'r', expires_at: 4e9, email: 'test@example.com', uid: UID } : null, state]);
  d.page = await ctx.newPage();
  d.page.on('pageerror', e => errors.push(e.message));
  d.open = async () => { await d.page.goto('https://goal.test/'); await d.ready(); };
  d.ready = async () => { await d.page.waitForFunction(() => window.__goal && !document.querySelector('#splash') && levelReady && !cloud.busy, null, { timeout: 15000 }).catch(async e => { console.log('卡住了', errors, d.page.url(), (await d.page.content()).length); console.log(await d.page.evaluate(() => ({ splash: !!document.querySelector('#splash'), levelReady, busy: cloud.busy, again: cloud.again, err: cloud.error }))); throw e; }); await sleep(100); };
  d.sync = async () => { await d.page.evaluate(async () => { await syncNow(); while (cloud.busy) await new Promise(r => setTimeout(r, 20)); }); };
  d.get = () => d.page.evaluate(() => { const S = compute(); return { coins: S.balance, xp: S.xp, level: S.level, n: state.events.length, ids: state.events.map(e => e.id).sort(), habits: state.habits, cel: celebrations.map(c => c.type === 'badge' ? 'badge:' + c.a.id : c.type), err: cloud.error }; });
  d.dismiss = () => d.page.evaluate(() => { celebrations.length = 0; document.querySelector('#overlay').hidden = true; });
  d.run = (f, a) => d.page.evaluate(f, a);
  return d;
}
const ts = (h = 0) => new Date(Date.now() - h * 3600e3).toISOString();
const custom = (id, xp, coins, h = 0) => ({ id, type: 'custom', title: id, icon: '⭐', cat: 'life', xp, coins, ts: ts(h) });
// 一次加 100 XP（單筆自訂事件有上限）
const up = (d, id) => d.run(es => { es.forEach(addEvent); commit(); }, Array.from({ length: 5 }, (_, i) => custom(`${id}-${i}`, 20, 5)));
const both = async (a, b) => { await a.sync(); await b.sync(); await a.sync(); await b.sync(); return [await a.get(), await b.get()]; };

{ console.log('\n— 舊版看不懂的事件，更新之後要補回來');
  const c = new Cloud(), old = html.replace("case 'watch': {", "case 'watch-unknown': {"), pc = await device(c), ph = await device(c, { page: old });
  await pc.open(); await ph.open();
  await pc.run(e => { addEvent(e); commit(); }, { id: 'w1', type: 'watch', ts: ts(), day: '2026-12-28', media: 'movie', title: 'T', rating: 8, review: 'x'.repeat(40), words: 40 });
  let [a, b] = await both(pc, ph); ok('模擬成功：舊版少一筆', a.n === b.n + 1, [a.n, b.n]);
  c.clock = Date.now() + 60000; await pc.run(e => { addEvent(e); commit(); }, custom('later', 5, 5)); await both(pc, ph);   // 之後又同步過別的紀錄，那筆不在「最近變動」裡了
  ph.html = html.replace(/const APP_BUILD = (\d+);/, (m, n) => `const APP_BUILD = ${+n + 1};`); await ph.open(); [a, b] = await both(pc, ph);
  ok('更新後兩台代幣一樣', a.n === b.n && a.coins === b.coins, [a.n, b.n, a.coins, b.coins]);
  await pc.ctx.close(); await ph.ctx.close(); }

{ console.log('\n— 設定內容不同但時間一樣（舊版留下的差異）');
  const c = new Cloud(), pc = await device(c), ph = await device(c);
  await pc.open(); await ph.open(); await both(pc, ph);
  await pc.run(() => { state.habits[0].coins = 50; addEvent({ id: 'h1', type: 'habit', habit: state.habits[0].id, ts: nowISO(), source: 'manual' }); state.habits.push({ id: 'mine', name: '我的', icon: '⭐', cat: 'life', xp: 5, coins: 3, dailyMax: 1 }); addEvent({ id: 'h2', type: 'habit', habit: 'mine', ts: nowISO(), source: 'manual' }); commit(); });
  const [a, b] = await both(pc, ph); await pc.dismiss(); ok('兩台代幣、習慣一樣', a.coins === b.coins && a.habits.length === b.habits.length, [a.coins, b.coins]);
  ok('自訂習慣沒有不見', b.habits.some(h => h.id === 'mine'));
  await both(pc, ph); const p = c.posts; await both(pc, ph); ok('沒有變動時不會一直重推', c.posts === p, c.posts - p);
  await pc.ctx.close(); await ph.ctx.close(); }

{ console.log('\n— 雲端的設定被另一台蓋掉');
  const c = new Cloud(), pc = await device(c), ph = await device(c);
  await pc.open(); await ph.open(); await both(pc, ph); const stale = structuredClone(c.meta);
  await pc.run(() => { state.habits[0].coins = 77; touchMeta(); addEvent({ id: 'h1', type: 'habit', habit: state.habits[0].id, ts: nowISO(), source: 'manual' }); commit(); });
  await pc.sync(); c.meta = stale;
  const [a, b] = await both(pc, ph); ok('會自己補回去，兩台一樣', a.coins === b.coins && b.habits[0].coins === 77, [a.coins, b.coins]);
  await pc.ctx.close(); await ph.ctx.close(); }

{ console.log('\n— 同步到一半時打卡、刪除、復原');
  const c = new Cloud(); c.put(custom('old', 5, 5, 48)); const pc = await device(c), ph = await device(c);
  await pc.open(); await ph.open(); await both(pc, ph);
  c.delay = 400;
  await pc.run(async () => { const p = syncNow(); await new Promise(r => setTimeout(r, 100)); addEvent({ id: 'mid', type: 'custom', title: 'm', icon: '⭐', cat: 'life', xp: 5, coins: 9, ts: nowISO() }); removeEvent('old'); await p; });
  c.delay = 0; let [a, b] = await both(pc, ph);
  ok('同步中的打卡沒有不見', a.ids.includes('mid') && b.ids.includes('mid'), [a.ids, b.ids]);
  ok('同步中的刪除有生效', !a.ids.includes('old') && !b.ids.includes('old'), [a.ids, b.ids]);
  await pc.run(() => { const e = { id: 'old', type: 'custom', title: 'old', icon: '⭐', cat: 'life', xp: 5, coins: 5, ts: nowISO() }; state.deleted = state.deleted.filter(x => x !== 'old'); state.events.push(e); commit(); });
  [a, b] = await both(pc, ph); ok('同步後才按復原，兩台都回來', a.ids.includes('old') && b.ids.includes('old') && a.coins === b.coins, [a.ids, b.ids]);
  await pc.ctx.close(); await ph.ctx.close(); }

{ console.log('\n— 小工具打卡後馬上刪除，原生端的上傳比刪除還晚到');
  const w = { id: 'w1', type: 'habit', habit: 'water', ts: ts(1), source: 'widget' }, c = new Cloud(); c.put(custom('z', 5, 5, 48)); const pc = await device(c), ph = await device(c); await pc.open(); await ph.open(); await both(pc, ph);
  await ph.run(e => { addEvent(e); commit(); }, w); await ph.sync(); await ph.run(() => removeEvent('w1')); await ph.sync(); await pc.sync(); ok('刪除已經傳到雲端', c.events.get('w1').deleted);
  c.put(w); await ph.sync(); await ph.sync(); let [a, b] = await both(pc, ph); ok('晚到的上傳不會讓它又出現，雲端也改回刪除', !a.ids.includes('w1') && !b.ids.includes('w1') && c.events.get('w1').deleted, [a.ids, b.ids]);
  c.put(w); await pc.sync(); [a, b] = await both(pc, ph); ok('由另一台先看到也一樣', !a.ids.includes('w1') && !b.ids.includes('w1') && c.events.get('w1').deleted, [a.ids, b.ids]);
  await ph.run(e => { addEvent({ ...e, id: 'w2' }); commit(); removeEvent('w2'); }, w); await ph.sync(); await ph.run(e => { addEvent({ ...e, id: 'w3' }); commit(); }, w); await both(pc, ph); await ph.run(() => removeEvent('w3')); await both(pc, ph);
  await ph.run(() => [...document.querySelectorAll('.toast button')].filter(x => x.textContent === '復原').at(-1).click()); [a, b] = await both(pc, ph); ok('自己按「復原」，兩台都回來', a.ids.includes('w3') && b.ids.includes('w3') && !b.ids.includes('w2'), [a.ids, b.ids]);
  await pc.ctx.close(); await ph.ctx.close(); }

{ console.log('\n— 重新綁定帳號（同步紀錄清空）後，刪除仍然會傳出去');
  const c = new Cloud(); c.put(custom('x', 5, 5, 48)); const pc = await device(c), ph = await device(c);
  await pc.open(); await ph.open(); await both(pc, ph);
  await pc.run(() => { state.events = state.events.filter(e => e.id !== 'x'); state.deleted.push('x'); state.sync = { lastPull: '', known: {}, metaHash: '' }; save(); });
  const [a, b] = await both(pc, ph); ok('兩台都刪掉了', !a.ids.includes('x') && !b.ids.includes('x'), [a.ids, b.ids]);
  await pc.ctx.close(); await ph.ctx.close(); }

{ console.log('\n— 升級、徽章畫面只播一次');
  const c = new Cloud(); for (let i = 0; i < 5; i++) c.put(custom('base' + i, 20, 5, 72 + i)); const pc = await device(c), ph = await device(c);
  await pc.open(); await pc.dismiss(); await pc.sync(); await ph.open(); await ph.dismiss(); await both(pc, ph);
  await pc.page.goto('about:blank');
  await up(ph, 'up'); await up(ph, 'up2');
  let b = await ph.get(); ok('手機有播升級', b.cel.includes('level'), b.cel); await ph.dismiss(); await ph.sync();
  await pc.open(); let a = await pc.get(); ok('電腦重開不再播', a.cel.length === 0 && a.level === b.level, [a.cel, a.level, b.level, a.xp, b.xp, a.ids, b.ids, a.err]);
  await up(ph, 'up3'); await up(ph, 'up4'); b = await ph.get(); await ph.dismiss(); await ph.sync(); await pc.sync(); a = await pc.get();
  ok('電腦開著時同步到也不再播', b.cel.includes('level') && a.cel.length === 0 && a.level === b.level, [b.cel, a.cel, a.level, b.level, a.xp, b.xp]);
  await up(pc, 'up5'); await up(pc, 'up6'); await up(pc, 'up7');
  a = await pc.get(); ok('電腦自己升級還是會播', a.cel.includes('level'), a.cel);
  await pc.ctx.close(); await ph.ctx.close(); }

{ console.log('\n— 新手機：先打開、改到設定，才登入');
  const c = new Cloud(); for (let i = 0; i < 15; i++) c.put(custom('b' + i, 20, 5, 72 + i)); const pc = await device(c); await pc.open();
  await pc.run(() => { state.habits[0].coins = 33; state.habits.push({ id: 'mine', name: '我的', icon: '⭐', cat: 'life', xp: 5, coins: 3, dailyMax: 1 }); state.settings.dayStartHour = 3; touchMeta(); commit(); }); await pc.sync();
  await sleep(1100);
  const ph = await device(c, { login: false }); await ph.open();
  await ph.run(() => { touchMeta(); state.habits.push({ id: 'onphone', name: '手機加的', icon: '⭐', cat: 'life', xp: 5, coins: 3, dailyMax: 1 }); save(); });
  await ph.run(() => cloudLogin('test@example.com', 'pw')); await ph.ready();
  const [a, b] = await both(pc, ph);
  ok('雲端設定沒有被蓋掉', a.habits[0].coins === 33 && b.habits[0].coins === 33 && a.habits.some(h => h.id === 'mine') && await ph.run(() => state.settings.dayStartHour) === 3, [a.habits[0], b.habits[0]]);
  ok('手機上自訂的習慣留著', a.habits.some(h => h.id === 'onphone') && b.habits.some(h => h.id === 'onphone'));
  ok('舊紀錄不會當成剛升級', !b.cel.includes('level'), b.cel); ok('兩台代幣一樣', a.coins === b.coins, [a.coins, b.coins]);
  await pc.ctx.close(); await ph.ctx.close(); }

{ console.log('\n— 從正式的舊資料升級、每個分頁都打得開');
  const c = new Cloud(); const pc = await device(c, { state: { version: 1, events: [custom('a', 10, 10, 30)]} }); await pc.open();
  const bad = await pc.run(() => { const out = []; for (const t of ['today', 'life', 'problems', 'journal', 'watch', 'spend', 'badges', 'boss', 'shop', 'history', 'settings']) { tab = t; render(); if (document.querySelector('#view').textContent.includes('這一頁顯示不出來')) out.push(t); } return out; });
  ok('分頁正常', bad.length === 0, bad); await pc.ctx.close(); }

{ console.log('\n— 記帳：兩台都記、改、刪，獎勵只發一次');
  const c = new Cloud(), pc = await device(c), ph = await device(c); await pc.open(); await ph.open(); await both(pc, ph);
  const x0 = (await pc.get()).xp, put = (d, id, amount, back = 0) => d.run(([id, amount, back]) => { addEvent({ id, type: 'expense', ts: nowISO(), day: addDays(todayKey(), -back), amount, ...(amount ? { cat: 'food' } : {}) }); commit(); }, [id, amount, back]);
  await put(pc, 'e-pc', 100); await put(ph, 'e-ph', 200); await put(ph, 'e-zero', 0); let [a, b] = await both(pc, ph);
  ok('兩台同一天各記一次，只發一次', a.xp - x0 === 4 && b.xp === a.xp && a.coins === b.coins, [x0, a.xp, b.xp, a.coins, b.coins]);
  await pc.run(() => { const i = state.events.findIndex(e => e.id === 'e-pc'); state.events[i] = { ...state.events[i], amount: 150, editedAt: nowISO() }; commit(); }); [a, b] = await both(pc, ph);
  ok('改金額：另一台收得到、獎勵不變', a.xp - x0 === 4 && b.xp === a.xp && await ph.run(() => state.events.find(e => e.id === 'e-pc').amount) === 150);
  await ph.run(() => removeEvent('e-pc')); [a, b] = await both(pc, ph); ok('刪掉拿到獎勵的那筆，換同一天的下一筆拿', a.xp - x0 === 4 && b.xp === a.xp && a.coins === b.coins, [a.xp, b.xp]);
  await put(pc, 'e-y1', 50, 1); await put(ph, 'e-y2', 50, 1); await put(ph, 'e-old', 50, 5); [a, b] = await both(pc, ph); ok('昨天補記一次、更早的不發', a.xp - x0 === 8 && b.xp === a.xp, [a.xp - x0, b.xp - x0]);
  await ph.run(() => ['e-ph', 'e-zero', 'e-y1', 'e-y2', 'e-old'].forEach(removeEvent)); [a, b] = await both(pc, ph); ok('全部刪掉就回推', a.xp === x0 && b.xp === x0, [a.xp, b.xp]);
  await pc.ctx.close(); await ph.ctx.close(); }

{ console.log('\n— 整份核對：翻頁途中別台刪除、雲端一頁給得比較少');
  const c = new Cloud(); for (let i = 0; i < 1300; i++) c.put(custom('e' + String(i).padStart(4, '0'), 1, 1, 48 + i / 100)); const pc = await device(c); await pc.open();
  c.maxRows = 300; let hit = 0;
  c.onGet = n => { if (hit++ === 2) for (let i = 0; i < 50; i++) c.put({ id: 'e' + String(i).padStart(4, '0') }, true); };
  const p = c.posts; await pc.run(() => syncNow(true)); await pc.sync(); await pc.sync();
  const a = await pc.get(), alive = [...c.events.values()].filter(r => !r.deleted).length;
  ok('刪掉的沒有復活、其他的沒有不見', a.n === 1250 && alive === 1250, [a.n, alive]);
  ok('沒有重推任何紀錄', c.posts - p <= 1, c.posts - p); await pc.ctx.close(); }

let oldHtml = ''; try { oldHtml = execFileSync('git', ['show', 'd17cb6d:index.html'], { cwd: fileURLToPath(new URL('.', import.meta.url)), maxBuffer: 1e8 }).toString(); } catch (e) { console.log('（找不到 build 25，跳過新舊並存的測試）'); }
/* 隨機操作：每一步都記下「應該有哪些紀錄」，最後兩台和雲端都要跟它一樣。舊版同步途中打卡會弄丟紀錄（已知），所以舊版那台只在同步之間操作 */
async function fuzz(seed, mixed) {
  let x = seed; const rnd = n => (x = (x * 1103515245 + 12345) % 2147483648) % n;
  const c = new Cloud(), pc = await device(c), ph = await device(c, mixed ? { page: oldHtml } : {}), want = new Set(), dead = [];
  await pc.open(); await ph.open(); await both(pc, ph);
  for (let i = 0; i < 45; i++) {
    const useOld = rnd(2), d = useOld ? ph : pc, live = !mixed || !useOld, op = rnd(10);
    const act = async () => {
      const have = (await d.get()).ids.filter(id => want.has(id));
      if (op < 5) { const id = `s${seed}-${i}`; want.add(id); await d.run(e => { addEvent(e); commit(); }, custom(id, 1 + rnd(9), 1 + rnd(9), rnd(200))); }
      else if (op < 7 && have.length) { const id = have[rnd(have.length)]; want.delete(id); dead.push(id); await d.run(id => { window.undo = state.events.find(e => e.id === id); removeEvent(id); }, id); if (rnd(3) === 0 && !mixed) { if (rnd(2)) await d.sync(); want.add(id); await d.run(id => { state.deleted = state.deleted.filter(y => y !== id); state.events.push(window.undo); commit(); }, id); } }
      else if (op === 7) await d.run(v => { state.habits[0].coins = v; touchMeta(); addEvent({ id: 'hb' + v + '-' + Date.now(), type: 'habit', habit: state.habits[0].id, ts: nowISO(), source: 'manual' }); state.events.pop(); save(); }, 1 + rnd(50));
    };
    if (live && rnd(3) === 0) { c.delay = 60; const s = d.sync(); await sleep(rnd(60)); await act(); await s; c.delay = 0; } else await act();
    // 刪除要先同步出去，另一台才不會在還不知道的情況下對同一筆動手
    await (rnd(2) ? pc : ph).sync(); if (op >= 5) { await d.sync(); await both(pc, ph); }
  }
  if (mixed) { await both(pc, ph); ph.html = html; await ph.open(); }
  await both(pc, ph); const [a, b] = await both(pc, ph), w = [...want].sort(), cl = [...c.events.values()].filter(r => !r.deleted).map(r => r.id).sort();
  const eq = (p, q) => JSON.stringify(p) === JSON.stringify(q), p = c.posts; await both(pc, ph);
  ok(`${mixed ? '新舊並存再升級' : '兩台新版'}，隨機操作（${seed}）：紀錄、代幣都一樣`, eq(a.ids, w) && eq(b.ids, w) && eq(cl, w) && a.coins === b.coins && a.xp === b.xp && c.posts === p,
    { want: w.length, a: a.n, b: b.n, cloud: cl.length, coins: [a.coins, b.coins], extra: a.ids.filter(i => !want.has(i)), miss: w.filter(i => !a.ids.includes(i) || !b.ids.includes(i)), posts: c.posts - p });
  await pc.ctx.close(); await ph.ctx.close();
}
console.log('\n— 隨機操作');
await Promise.all([11, 22, 33].map(s => fuzz(s, false)).concat(oldHtml ? [44, 55, 66].map(s => fuzz(s, true)) : []));

if (oldHtml) { console.log('\n— 一台新版、一台還是舊版');
  const c = new Cloud(), pc = await device(c, { page: oldHtml }), ph = await device(c, { page: oldHtml }); await pc.open(); await ph.open();
  await pc.run(() => { state.habits[0].coins = 40; touchMeta(); logHabit(state.habits.find(h => logMode(h) !== 'focus').id); }); await both(pc, ph);
  const before = await pc.get(); await pc.dismiss(); pc.html = html; await pc.open(); let [a, b] = await both(pc, ph);
  ok('電腦先更新：代幣不變、兩台一樣', a.coins === before.coins && b.coins === a.coins, [before.coins, a.coins, b.coins]);
  await ph.run(() => { state.habits[0].coins = 45; touchMeta(); save(); }); await up(ph, 'o'); await pc.dismiss(); [a, b] = await both(pc, ph);
  ok('舊版改設定、打卡，新版收得到', a.coins === b.coins && a.habits[0].coins === 45 && a.n === b.n, [a.coins, b.coins]);
  await up(pc, 'n'); await pc.run(() => { state.habits[0].coins = 12; touchMeta(); removeEvent('o-0'); }); [a, b] = await both(pc, ph);
  ok('新版改設定、刪除，舊版收得到', a.coins === b.coins && b.habits[0].coins === 12 && !b.ids.includes('o-0'), [a.coins, b.coins]);
  const p = c.posts; for (let i = 0; i < 4; i++) await both(pc, ph); ok('不會互相一直重推', c.posts - p <= 2, c.posts - p);
  ph.html = html; await ph.open(); [a, b] = await both(pc, ph); ok('手機也更新後還是一樣', a.coins === b.coins && a.n === b.n && !b.ids.includes('o-0'), [a.coins, b.coins]);
  await pc.ctx.close(); await ph.ctx.close(); }

ok('Console 沒有錯誤', errors.length === 0, errors);
await browser.close(); console.log(`\n${pass} 通過，${fail} 失敗`); process.exit(fail ? 1 : 0);
