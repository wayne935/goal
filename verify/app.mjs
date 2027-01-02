// 驗收用的遙控器：開真的 index.html，像使用者一樣點、打字、截圖，並記下每個功能的結果。怎麼用見 .claude/skills/verify-goal/SKILL.md；不帶參數會列出指令。
// 故意不提供「直接執行網頁程式」的指令：驗收只能透過畫面。
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, ''), ME = fileURLToPath(import.meta.url), RUN = (process.env.GOAL_VERIFY || 'main').replace(/[^a-z0-9]/g, ''), INFO = join(tmpdir(), `goal-verify-${RUN}.json`), LOG = join(tmpdir(), `goal-verify-${RUN}.log`);
const HELP = `node verify/app.mjs <指令>
  start [--out 資料夾] [--only 功能id,功能id]   開始驗收（--only = 這次要驗的功能，不寫就是全部）
  open <裝置> [--data new|used|coder|old] [--login a～f] [--phone] [--desktop]   裝置名字自己取；沒寫 --data 就是全新的人；old = 很早就有帳號、從沒寫過題
  see <裝置> [關鍵字] [--here]  畫面上的字，和可以按的東西（有編號）；--here = 只看目前螢幕範圍裡可以按的
  close <裝置>                  關掉這台裝置（開著的會繼續同步）
  tap <裝置> <#編號|文字>       hold <裝置> <目標> <秒>     key <裝置> <Escape|Tab|Enter…>     back <裝置>
  type <裝置> <目標> <文字>     pick <裝置> <目標> <選項>   file <裝置> <目標> <檔案> [檔案…]
  shot <裝置> <名稱> [--full]   截圖        scroll <裝置> <top|bottom|目標>     reload <裝置>     wait <裝置> <秒>
  offline|online <裝置>         clock <裝置> <+1d|+3h|0>   調這台裝置的時間並重新開啟（假雲端的時間不會跟著變）
  phone <裝置> <focus-done | widget 習慣id | notify on|off | guard on|off>   假的手機原生端發生的事（要用 --phone 開）
  verdict <功能id> <pass|fail|blocked> <實際看到什麼> [截圖名稱…]
  report                        產生報告；有功能沒驗、沒過或沒截圖就以代碼 1 結束
  stop
要同時跑好幾個驗收：每個都先設不同的環境變數 GOAL_VERIFY=名稱`;
const features = () => [...readFileSync(join(ROOT, 'verify/features.md'), 'utf8').matchAll(/^### ([a-z0-9-]+)[ 　]+(.+)$/gm)].map(m => ({ id: m[1], name: m[2] }));
const opt = (a, k) => { const i = a.indexOf('--' + k); return i < 0 ? null : a.splice(i, 2)[1] || ''; }, flag = (a, k) => { const i = a.indexOf('--' + k); if (i < 0) return false; a.splice(i, 1); return true; };

/* ---------- 指令端 ---------- */
const [cmd, ...args] = process.argv.slice(2);
const call = async (c, a) => { const { port, key } = JSON.parse(readFileSync(INFO, 'utf8')); const r = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST', headers: { 'x-key': key }, body: JSON.stringify({ c, a }) }); return r.json(); };
if (cmd === '--serve') await serve(...args);
else if (!cmd || cmd === 'help') console.log(HELP);
else if (cmd === 'start') {
  if (existsSync(INFO)) { const on = await call('ping', []).catch(() => null); if (on) { console.error('已經有一個驗收在進行，先 stop'); process.exit(1); } rmSync(INFO); }
  const only = opt(args, 'only'), ids = features().map(f => f.id), bad = (only || '').split(',').filter(x => x && !ids.includes(x)); if (bad.length) { console.error(`功能清單沒有：${bad.join('、')}`); process.exit(1); }
  const out = resolve(opt(args, 'out') || join(tmpdir(), 'goal-verify', `${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}-${RUN}`)); mkdirSync(out, { recursive: true });
  const fd = openSync(LOG, 'w'); spawn(process.execPath, [ME, '--serve', out, only || ''], { detached: true, stdio: ['ignore', fd, fd] }).unref(); closeSync(fd);
  for (let i = 0; i < 150 && !existsSync(INFO); i++) await new Promise(r => setTimeout(r, 200));
  if (!existsSync(INFO)) { console.error('開不起來：\n' + readFileSync(LOG, 'utf8')); process.exit(1); }
  console.log((await call('ping', [])).text);
} else {
  if (!existsSync(INFO)) { console.error('還沒開始，先執行 start'); process.exit(1); }
  const r = await call(cmd, args).catch(e => ({ ok: false, text: `驗收程式沒有回應：${e.message}\n${existsSync(LOG) ? readFileSync(LOG, 'utf8').slice(-800) : ''}` }));
  console.log(r.text); if (cmd === 'stop') rmSync(INFO, { force: true }); process.exit(r.ok ? 0 : 1);
}

/* ---------- 在背景跑的瀏覽器 ---------- */
async function serve(out, only) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  let cloud = null, cloudErr = ''; try { cloud = await (await import('./cloud.mjs')).startCloud(ROOT, RUN); } catch (e) { cloudErr = e.message.trim().split('\n')[0]; }
  const TYPE = { html: 'text/html', js: 'text/javascript', json: 'application/json', png: 'image/png' };
  // 跟 serve.py 一樣只給網頁檔案
  const site = http.createServer((q, s) => { const p = new URL(q.url, 'http://x').pathname.replace(/^\/$/, '/index.html'); if (!/^\/(index\.html|manifest\.json|sw\.js|version\.json|icons\/[\w-]+\.png)$/.test(p) || !existsSync(ROOT + p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPE[p.split('.').pop()], 'cache-control': 'no-cache' }); s.end(readFileSync(ROOT + p)); });
  await new Promise(r => site.listen(0, '127.0.0.1', r)); const URL0 = `http://localhost:${site.address().port}/`;
  const browser = await chromium.launch(), devs = new Map(), shots = new Map(), verdicts = new Map(), closed = [], log = [], t0 = Date.now();
  const git = c => { try { return execSync(`git ${c}`, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
  const version = () => `${git('rev-parse --short HEAD')}${git('status --porcelain -- index.html') ? '（index.html 有還沒 commit 的修改）' : ''}，build ${/const APP_BUILD = (\d+)/.exec(readFileSync(ROOT + '/index.html', 'utf8'))?.[1]}`;
  const list = features().filter(f => !only || only.split(',').includes(f.id)), mtime = statSync(ROOT + '/index.html').mtimeMs;
  const D = n => { const d = devs.get(n); if (!d) throw new Error(`沒有「${n}」這台裝置，先 open`); return d; };

  // 以下兩個函式在網頁裡跑，只讀畫面：最上層的對話框（有的話）裡面的字和可以按的東西
  const look = q => {
    const seen = e => e.checkVisibility({ visibilityProperty: true, opacityProperty: false }) && e.getClientRects().length, ov = document.querySelector('#overlay'), box = ov && !ov.hidden ? ov : [...document.querySelectorAll('.imgview,.wwv,.jwv')].pop() || null, root = box || document.body;
    const short = s => (s || '').replace(/\s+/g, ' ').trim().slice(0, 60), items = [], els = [];
    for (const e of [...root.querySelectorAll('button,a[href],input,select,textarea,summary,[data-act]'), ...(box ? document.querySelectorAll('#toasts button') : [])]) {
      if (e.type === 'hidden' || (e.tagName === 'BUTTON' && e.tabIndex < 0 && e.closest('[aria-hidden=true]') || e.getAttribute('aria-hidden') === 'true')) continue;
      const wrap = e.closest('label'), hit = seen(e) && e.getBoundingClientRect().width > 3 && getComputedStyle(e).opacity !== '0' ? e : wrap && seen(wrap) ? wrap : null; if (!hit) continue;
      const kind = e.tagName === 'SELECT' ? '選單' : e.tagName === 'TEXTAREA' ? '輸入' : e.tagName === 'INPUT' ? ({ checkbox: '勾選', radio: '單選', file: '檔案' }[e.type] || '輸入') : e.tagName === 'SUMMARY' ? '展開' : e.tagName === 'A' ? '連結' : '按鈕';
      let n = e.getAttribute('aria-label') || (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) ? short([...(e.labels || [])].map(l => [...l.childNodes].filter(c => c !== e && !(c.contains && c.contains(e) && c.tagName !== 'SPAN')).map(c => c.innerText ?? c.textContent).join(' ')).join(' ')) || e.placeholder || e.title || e.name || e.id : short(e.innerText) || e.title);
      if (e.type === 'radio' && !n) n = e.value;
      const st = [e.disabled && '不能按', e.checked && '已選', e.getAttribute('aria-current') && '目前', e.getAttribute('aria-pressed') === 'true' && '已選', e.tagName === 'SELECT' ? `現在「${short(e.selectedOptions[0]?.textContent)}」` : kind === '輸入' && e.value ? `內容「${e.type === 'password' ? '•••' : short(e.value)}」` : ''].filter(Boolean).join('、');
      els.push(hit === e ? e : hit); const r = hit.getBoundingClientRect(); items.push({ n: short(n), kind, st, here: r.bottom > 0 && r.top < innerHeight, act: e.type === 'file' ? 'file' : '' }); (window.__v ||= {}).raw = [...(items.length === 1 ? [] : window.__v.raw), e];
    }
    // 同名的（刪除這筆紀錄…）附上那一列的字，才分得出來
    const cnt = {}; for (const x of items) cnt[x.n] = (cnt[x.n] || 0) + 1; items.forEach((x, i) => { if (cnt[x.n] > 1) { const row = els[i].closest('li,.hab-row,article,.day'); x.row = row && (short([...row.querySelectorAll('input')].map(v => v.value).join(' ')) && row.matches('.hab-row') ? row.querySelector('[data-f=name]').value : short(row.innerText)).slice(0, 24); } });
    window.__v = { ...window.__v, els }; return { text: root.innerText.replace(/\n{2,}/g, '\n'), items, dialog: box ? box.getAttribute('aria-label') || short(box.innerText).slice(0, 20) || '有' : '' };
  };
  const news = async d => {   // 上一個指令之後跳出的提示和錯誤
    const t = await d.page.evaluate(() => { const l = window.__toasts || []; window.__toasts = []; const o = document.querySelector('#overlay'); return { l, o: o && !o.hidden ? o.innerText.replace(/\s+/g, ' ').slice(0, 120) : '', bad: /這一頁顯示不出來/.test(document.querySelector('#view')?.innerText || '') }; }).catch(() => ({ l: [] })), e = d.errs.splice(0); d.allErrs.push(...e, ...(t.bad ? ['畫面出現「這一頁顯示不出來」'] : []));
    return [...t.l.map(x => `提示：${x}`), t.o && `慶祝畫面開著：${t.o}`, ...e.map(x => `❗ JS 錯誤：${x}`), t.bad && '❗ 這一頁顯示不出來'].filter(Boolean).join('\n');
  };
  async function find(d, target, kinds) {
    if (/^#\d+$/.test(target)) { const h = await d.page.evaluateHandle(i => window.__v?.els[i], Number(target.slice(1)) - 1); const e = h.asElement(); if (!e || !await e.evaluate(x => x.isConnected)) throw new Error('畫面已經變了，先 see 一次再用新的編號'); return { el: e, raw: (await d.page.evaluateHandle(i => window.__v.raw[i], Number(target.slice(1)) - 1)).asElement() }; }
    const { items } = await d.page.evaluate(look), l = items.map((x, i) => ({ ...x, i })).filter(x => !kinds || kinds.includes(x.kind)), hit = [l.filter(x => x.n === target), l.filter(x => x.n.replace(/^[^\p{L}\p{N}]+/u, '') === target), l.filter(x => x.n.includes(target))].find(x => x.length) || [];
    if (hit.length !== 1) throw new Error(hit.length ? `有 ${hit.length} 個「${target}」，請用編號：\n${hit.slice(0, 12).map(x => `#${x.i + 1} ${x.kind} ${x.n}`).join('\n')}` : `畫面上沒有「${target}」`);
    return { label: `「${hit[0].kind} ${hit[0].n}」${l.filter(x => x.n.includes(target)).length > 1 ? '（還有別的名字也有這幾個字，按錯的話用編號）' : ''}`, el: (await d.page.evaluateHandle(i => window.__v.els[i], hit[0].i)).asElement(), raw: (await d.page.evaluateHandle(i => window.__v.raw[i], hit[0].i)).asElement() };
  }
  const ready = d => d.page.waitForFunction(() => { const s = document.querySelector('#splash'); return document.querySelector('#view')?.childElementCount && (!s || s.hidden || !s.checkVisibility({ opacityProperty: true })); }, null, { timeout: 20000 }).then(() => d.page.waitForTimeout(700));
  const inited = `(() => { const off = Number(sessionStorage.getItem('v.off') || __OFF__), R = Date; if (off) { window.Date = class extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + off); } static now() { return R.now() + off; } }; }
    window.__toasts = []; const see = () => { const b = document.querySelector('#toasts'); if (!b) return setTimeout(see, 50); new MutationObserver(m => m.forEach(x => x.addedNodes.forEach(n => window.__toasts.push((n.innerText || n.textContent).replace(/\\s+/g, ' ').trim())))).observe(b, { childList: true }); }; see(); })()`;
  // 假的手機原生端：只模擬網頁會呼叫的介面，不是 Android 本身
  const phone = () => { const K = 'verify.phone', get = () => ({ guard: true, notify: true, session: null, queue: [], ...JSON.parse(localStorage.getItem(K) || '{}') }), put = p => localStorage.setItem(K, JSON.stringify(p));
    const end = (p, result, more = {}) => { const s = p.session; p.session = null; p.queue.push({ id: s.id, type: 'focus', kind: 'session', result, habit: s.habit, name: s.name, icon: s.icon, start: new Date(s.start).toISOString(), ts: new Date().toISOString(), minutes: s.minutes, units: s.units, source: 'focus', ...more }); };
    let cur = null; const F = {
      guardStatus: () => { const p = get(); if (p.session && Date.now() >= p.session.end) { end(p, 'done'); put(p); } cur = p.session && { ...p.session, canCancel: Date.now() - p.session.start < 12e4 }; return { guard: p.guard, notify: p.notify, inbox: true, mode: p.session ? 'focus' : '', session: cur, health: { available: true, steps: true, exercise: true, sleep: true } }; },
      focusStart: o => { const p = get(); if (!p.guard) throw new Error('guard_off'); const t = Date.now(); p.session = { ...o, id: 'fs-' + t.toString(36), start: t, end: t + o.minutes * 6e4 }; put(p); return {}; },
      focusCancel: () => { const p = get(); if (!p.session || Date.now() - p.session.start >= 12e4) return { ok: false }; end(p, 'cancelled'); put(p); return { ok: true }; },
      focusAbort: o => { const p = get(); end(p, 'aborted', { reason: o.reason }); put(p); return {}; },
      drainQueue: () => ({ events: get().queue }), ackQueue: o => { const p = get(); p.queue = p.queue.filter(e => !o.ids.includes(e.id)); put(p); return {}; },
      requestNotify: () => { const p = get(); p.notify = true; put(p); return {}; }, getSession: () => ({ session: JSON.parse(localStorage.getItem('goal.sb') || 'null') }), refreshSession: () => ({ session: JSON.parse(localStorage.getItem('goal.sb')) }),
      listApps: () => ({ defaultSms: 'com.google.android.apps.messaging', apps: [['com.google.android.apps.messaging', '訊息'], ['com.google.android.apps.maps', '地圖'], ['com.google.android.calendar', '日曆'], ['com.instagram.android', 'Instagram'], ['com.google.android.youtube', 'YouTube']].map(([pkg, label]) => ({ pkg, label })) }),
      healthRead: () => { const n = Date.now(), day = new Date(n + 288e5).toISOString().slice(0, 10); return { steps: [{ day, count: 9000 }], exercise: [{ id: 'ex1', start: n - 45 * 6e4, end: n - 6e5, title: '跑步' }], sleep: [] }; }, checkUpdate: () => ({ status: 'none' }), inboxSeen: () => ({}), consumeLaunch: () => ({}) };
    window.Capacitor = { isNativePlatform: () => true, nativePromise: async (_, m, o) => F[m] ? F[m](o || {}) : {} };
    window.__phone = (what, v) => { const p = get(); if (what === 'focus-done') { if (!p.session) return '沒有進行中的專注'; p.session.end = Date.now(); put(p); if (cur) cur.end = Date.now(); return ''; } if (what === 'widget') { p.queue.push({ id: 'wg-' + Date.now().toString(36), type: 'habit', habit: v, ts: new Date().toISOString(), source: 'widget' }); } else if (what === 'notify' || what === 'guard') p[what] = v === 'on'; else return '看不懂'; put(p); document.dispatchEvent(new Event('visibilitychange')); return ''; };
  };
  // 有一個月紀錄的人。只放事件，分數由 App 自己算
  const history = kind => { const ev = [], at = (n, h) => new Date(new Date(Date.now() - n * 864e5).setHours(h, 0, 0, 0)), day = d => new Date(d.getTime() + 288e5).toISOString().slice(0, 10), add = (n, h, e) => { const t = at(n, h); ev.push({ id: `sd-${n}-${h}-${ev.length}`, ts: t.toISOString(), source: 'manual', ...e, ...(e.type === 'watch' || e.type === 'expense' ? { day: day(t) } : {}) }); };
    for (let n = 30; n >= 1; n--) { if (n % 9 === 5) continue; add(n, 9, { type: 'habit', habit: 'water' }); if (n % 2) add(n, 18, { type: 'habit', habit: 'exercise', note: '跑步 5km' }); if (n % 3 === 0) add(n, 19, { type: 'habit', habit: 'tidy' }); add(n, 20, { type: 'expense', amount: 80 + n * 7, cat: ['food', 'drink', 'move'][n % 3], note: n % 5 ? undefined : '和同事吃飯' }); }
    for (const e of ev) if (e.note === undefined) delete e.note;
    add(12, 22, { type: 'watch', media: 'movie', tmdb: 129, title: '神隱少女', year: 2001, poster: '/spirited0129.jpg', rating: 9, review: '小時候看不懂，長大再看覺得每個角色都有自己的難處。', words: 24 }); add(8, 12, { type: 'custom', title: '幫朋友搬家', icon: '📦', cat: 'life', xp: 20, coins: 10 });
    if (kind === 'coder') for (const [n, id, title, difficulty, tag] of [[25, 1, 'Two Sum', 'easy', 'array'], [18, 3, 'Longest Substring Without Repeating Characters', 'medium', 'sliding-window'], [4, 15, '3Sum', 'medium', 'two-pointers']]) add(n, 21, { type: 'leetcode', problem: { id, slug: title.toLowerCase().replace(/ /g, '-'), title, difficulty, tags: [tag] }, verdict: 'accepted', reviewer: 'manual', notes: '' });
    return ev; };

  const C = {
    ping: () => `開始驗收 ${version()}\n要驗 ${list.length} 個功能，輸出在 ${out}\n${cloud ? '假雲端已開（帳號 a@example.com～f@example.com，密碼 goal1234）' : `沒有假雲端：${cloudErr}`}`,
    async open([n, ...a]) {
      const data = opt(a, 'data') || 'new', login = opt(a, 'login'), isPhone = flag(a, 'phone'), wide = flag(a, 'desktop'); if (!/^[\w-]+$/.test(n || '')) throw new Error('裝置名字用英文、數字'); if (devs.has(n)) throw new Error(`「${n}」已經開了`); if (!['new', 'used', 'coder', 'old'].includes(data) || a.length) throw new Error('看不懂的選項：' + (a.join(' ') || data)); if (login && !cloud) throw new Error(cloudErr);
      const ctx = await browser.newContext({ viewport: wide ? { width: 1280, height: 860 } : { width: 412, height: 915 }, isMobile: !wide, hasTouch: !wide, deviceScaleFactor: 2, timezoneId: 'Asia/Taipei', locale: 'zh-TW', acceptDownloads: true, serviceWorkers: isPhone ? 'block' : 'allow' });
      const d = { ctx, errs: [], allErrs: [], off: 0, wide, isPhone, offline: false, dl: [] };
      await ctx.route(u => !u.href.startsWith(URL0), r => { const h = new URL(r.request().url()).host; if (d.offline) return r.abort('internetdisconnected'); if (h.endsWith('.supabase.co')) return cloud ? cloud.handle(r) : r.abort(); if (h === 'image.tmdb.org') return r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="185" height="278"><rect width="185" height="278" fill="#386"/><text x="92" y="145" fill="#fff" text-anchor="middle" font-size="22">海報</text></svg>' }); return r.abort(); });
      await ctx.addInitScript(inited.replace('__OFF__', '0')); if (isPhone) await ctx.addInitScript(phone); await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL0.slice(0, -1) }).catch(() => {});
      const page = async () => { const p = d.page = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => d.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) d.errs.push(m.text().slice(0, 300)); }); p.on('download', async f => { const to = join(out, `${n}-${f.suggestedFilename()}`); await f.saveAs(to); d.dl.push(to); }); return p; };
      let p = await page(); await p.goto(URL0); await ready(d);
      if (data !== 'new') {
        const ev = await p.evaluate(`(${history})('${data}')`), st = data === 'coder' ? { version: 1, settings: { hideLinkTip: true }, problems: { 'group-anagrams': { id: 49, slug: 'group-anagrams', title: 'Group Anagrams', difficulty: 'medium', tags: ['hash-table'], starred: true, doing: false, note: '', addedAt: ev[0].ts, updatedAt: ev[0].ts } } } : data === 'old' ? { version: 1, settings: {} } : await p.evaluate(() => JSON.parse(JSON.stringify(window.__goal.state)));
        await p.close(); p = await page(); await p.goto(URL0 + 'manifest.json'); await p.evaluate(s => { localStorage.clear(); localStorage.setItem('goal.v1', JSON.stringify(s)); }, { ...st, events: ev }); await p.goto(URL0); await ready(d);
        // 舊紀錄第一次打開會補播徽章：先收下，才不會擋住要驗的東西
        const all = p.getByRole('button', { name: '全部收下' }); if (await all.waitFor({ timeout: 2500 }).then(() => 1, () => 0)) { await all.click(); await p.waitForTimeout(500); } await p.evaluate(() => { window.__toasts = []; });
      }
      if (login) { await p.evaluate(() => goTab('settings')); await p.fill('#cloudform [name=email]', `${login}@example.com`); await p.fill('#cloudform [name=password]', 'goal1234'); await p.click('#cloudform [type=submit]'); await p.waitForFunction(() => /已同步/.test(document.querySelector('#cloudbox')?.innerText || ''), null, { timeout: 20000 }); await p.evaluate(() => goTab('today')); await p.waitForTimeout(800); }
      devs.set(n, d);
      return `打開了「${n}」（${wide ? '電腦 1280 寬' : isPhone ? '手機 App，假的原生端' : '手機瀏覽器'}，${{ new: '全新的人', used: '有一個月紀錄的一般人', coder: '有在寫 LeetCode 的人', old: '很早就有帳號、從沒寫過題的人' }[data]}${login ? `，登入 ${login}@example.com` : ''}）`;
    },
    async see([n, ...a]) { const here = flag(a, 'here'), q = a[0], d = D(n), r = await d.page.evaluate(look), its = r.items.map((x, i) => `#${i + 1} ${x.kind} ${x.n || '（沒有名字）'}${x.st ? `［${x.st}］` : ''}${x.row ? `〈${x.row}〉` : ''}`); if (here) return `${r.dialog ? `【最上層的視窗：${r.dialog}】\n` : ''}${its.filter((l, i) => r.items[i].here && (!q || l.includes(q))).join('\n')}`; return `${r.dialog ? `【最上層的視窗：${r.dialog}】\n` : ''}${q ? r.text.split('\n').filter(l => l.includes(q)).join('\n') || `（畫面上的字沒有「${q}」）` : r.text}\n---- 可以按的\n${its.filter(l => !q || l.includes(q)).join('\n')}`; },
    async close([n]) { await D(n).ctx.close(); closed.push(...D(n).allErrs.map(e => `${n}：${e}`)); devs.delete(n); return '關掉了'; },
    async tap([n, t]) { const d = D(n), { el, label } = await find(d, t); const o = await el.evaluate(e => e.getAttribute('aria-disabled') === 'true') ? { force: true } : {}; d.wide ? await el.click(o) : await el.tap(o); await d.page.waitForTimeout(450); return `按了${label || ''}`; },
    async hold([n, t, s]) { const d = D(n), { el } = await find(d, t); await el.scrollIntoViewIfNeeded(); const b = await el.boundingBox(); await d.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await d.page.mouse.down(); await d.page.waitForTimeout(Number(s || 1) * 1000); await d.page.mouse.up(); await d.page.waitForTimeout(400); return `按住了 ${s || 1} 秒`; },
    async type([n, t, v]) { const d = D(n), { raw } = await find(d, t, ['輸入']); const date = await raw.evaluate(e => /^(date|month|time)$/.test(e.type)); if (date) { await raw.fill(v || ''); await d.page.waitForTimeout(300); return '選好了'; } else { await raw.fill(''); await raw.focus(); await d.page.keyboard.insertText(v || ''); } await raw.evaluate(e => e.dispatchEvent(new Event('change', { bubbles: true }))).catch(() => {}); await d.page.waitForTimeout(300); return '打好了'; },
    async pick([n, t, v]) { const d = D(n), { raw } = await find(d, t, ['選單']); await raw.selectOption({ label: v }).catch(async () => { const l = await raw.evaluate(e => [...e.options].map(o => o.textContent.trim())), m = l.filter(x => x.includes(v)); if (m.length !== 1) throw new Error(`選項有：${l.join('｜')}`); await raw.selectOption({ index: l.indexOf(m[0]) }); }); await d.page.waitForTimeout(300); return '選好了'; },
    async file([n, t, ...f]) { const d = D(n), { raw } = await find(d, t, ['檔案']); await raw.setInputFiles(f.map(x => resolve(x))); await d.page.waitForTimeout(1200); return '選了檔案'; },
    async key([n, k]) { const d = D(n); await d.page.keyboard.press(k); await d.page.waitForTimeout(300); return `按了 ${k}，焦點在「${await d.page.evaluate(() => (document.activeElement?.getAttribute('aria-label') || document.activeElement?.innerText || document.activeElement?.tagName || '').slice(0, 40))}」`; },
    async back([n]) { const d = D(n); await d.page.goBack({ timeout: 3000 }).catch(() => {}); await d.page.waitForTimeout(500); return `按了返回，現在在 ${d.page.url().replace(URL0, '/')}`; },
    async scroll([n, t]) { const d = D(n); if (t === 'top' || t === 'bottom') await d.page.evaluate(b => { const e = [...document.querySelectorAll('.imgview,.wwv,.jwv')].pop() || document.scrollingElement; e.scrollTop = b ? 1e6 : 0; }, t === 'bottom'); else await (await find(d, t)).el.scrollIntoViewIfNeeded(); await d.page.waitForTimeout(300); return '捲好了'; },
    async wait([n, s]) { await D(n).page.waitForTimeout(Math.min(60, Number(s) || 1) * 1000); return '等好了'; },
    async reload([n]) { const d = D(n); await d.page.goto(URL0); await ready(d); return '重新打開了'; },
    async offline([n]) { const d = D(n); d.offline = true; await d.ctx.setOffline(true); return '斷網了'; },
    async online([n]) { const d = D(n); d.offline = false; await d.ctx.setOffline(false); await d.page.waitForTimeout(1500); return '連上網路了'; },
    async clock([n, v]) { const d = D(n), m = /^([+-]\d+)([dhm])$/.exec(v || ''); if (v !== '0' && !m) throw new Error('寫法：+1d、+3h、-30m、0'); d.off = v === '0' ? 0 : d.off + Number(m[1]) * { d: 864e5, h: 36e5, m: 6e4 }[m[2]]; await d.page.evaluate(o => sessionStorage.setItem('v.off', o), String(d.off)); await C.reload([n]); return `這台裝置現在是 ${new Date(Date.now() + d.off).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })}`; },
    async phone([n, w, v]) { const d = D(n); if (!d.isPhone) throw new Error('要用 open … --phone 開的裝置'); const r = await d.page.evaluate(([w, v]) => window.__phone(w, v), [w, v]); if (r) throw new Error(r); await d.page.waitForTimeout(3200); return '好了'; },
    async shot([n, name, ...a]) { const d = D(n); if (!/^[\w-]+$/.test(name || '')) throw new Error('截圖名稱用英文、數字、-'); if (shots.has(name)) throw new Error('這個名稱用過了，換一個（舊的截圖不會被蓋掉）'); await d.page.screenshot({ path: join(out, name + '.png'), fullPage: a.includes('--full') }); shots.set(name, Date.now()); return `存到 ${join(out, name + '.png')}，記得打開來看`; },
    verdict([id, v, note, ...s]) {
      if (!list.some(f => f.id === id)) throw new Error(`這次要驗的功能沒有「${id}」`); if (!['pass', 'fail', 'blocked'].includes(v)) throw new Error('結果只能是 pass、fail、blocked'); if ((note || '').trim().length < 8) throw new Error('寫清楚實際看到什麼（至少 8 個字）');
      const miss = s.filter(x => !shots.has(x)); if (miss.length) throw new Error(`沒有這張截圖：${miss.join('、')}`); if (v !== 'blocked' && !s.length) throw new Error('要附至少一張截圖才算'); const dup = [...verdicts].find(([k, x]) => k !== id && x.shots.length === s.length && s.length && s.every(y => x.shots.includes(y))); if (dup) throw new Error(`這組截圖已經拿去證明「${dup[0]}」了，請為這個功能另外截圖`);
      verdicts.set(id, { v, note, shots: s }); return `記下了，還有 ${list.length - verdicts.size} 個沒驗`;
    },
    report() {
      const errs = [...closed, ...[...devs].flatMap(([n, d]) => [...d.allErrs, ...d.errs].map(e => `${n}：${e}`))], moved = statSync(ROOT + '/index.html').mtimeMs !== mtime, cnt = k => list.filter(f => (verdicts.get(f.id)?.v || 'none') === k).length, good = cnt('pass') === list.length && !errs.length && !moved, IC = { pass: '✅ 正常', fail: '❌ 有問題', blocked: '⏸️ 沒辦法驗', none: '⬜ 還沒驗' };
      const md = `# Goal 驗收報告\n\n${version()}，${new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })}\n\n**${good ? '全部通過' : '還不能算完成'}**：正常 ${cnt('pass')}、有問題 ${cnt('fail')}、沒辦法驗 ${cnt('blocked')}、還沒驗 ${cnt('none')}，共 ${list.length} 個功能。${moved ? '\n\n⚠️ 驗收途中 index.html 被改過，結果不算數，要重驗。' : ''}${errs.length ? `\n\n## 過程中的 JS 錯誤\n${[...new Set(errs)].map(e => `- ${e}`).join('\n')}` : ''}\n\n${list.map(f => { const x = verdicts.get(f.id); return `## ${IC[x?.v || 'none']}　${f.name}（${f.id}）\n${x ? x.note : ''}\n${(x?.shots || []).map(s => `\n![${s}](${s}.png)`).join('')}`; }).join('\n\n')}\n\n## 操作紀錄\n\n${log.map(l => '    ' + l).join('\n')}\n`;
      writeFileSync(join(out, 'report.md'), md); return { ok: good, text: `${good ? '全部通過' : '還不能算完成'}：正常 ${cnt('pass')}、有問題 ${cnt('fail')}、沒辦法驗 ${cnt('blocked')}、還沒驗 ${cnt('none')}${errs.length ? `、JS 錯誤 ${errs.length} 個` : ''}${moved ? '、途中 index.html 被改過' : ''}\n${join(out, 'report.md')}` };
    },
    stop: () => { setTimeout(quit, 200); return '關掉了'; },
  };
  const quit = async () => { await browser.close().catch(() => {}); await cloud?.stop(); rmSync(INFO, { force: true }); process.exit(0); };
  let line = Promise.resolve(), idle; const key = Math.random().toString(36).slice(2), rest = () => { clearTimeout(idle); idle = setTimeout(quit, 60 * 6e4); };   // 一小時沒人用就自己關
  const api = http.createServer((q, s) => { let b = ''; q.on('data', x => { b += x; }); q.on('end', () => { if (q.headers['x-key'] !== key) { s.writeHead(403); return s.end(); } rest(); line = line.then(async () => {
    const { c, a } = JSON.parse(b); let r;
    try { if (!Object.hasOwn(C, c)) throw new Error(`沒有「${c}」這個指令\n${HELP}`); const x = await C[c]([...a]); r = typeof x === 'object' ? x : { ok: true, text: x }; } catch (e) { r = { ok: false, text: `✗ ${e.message.replace(/\x1b\[\d+m/g, '').split('\n').slice(0, 14).join('\n')}` }; }
    const d = devs.get(a[0]); if (d && !['verdict', 'shot'].includes(c)) { const m = await news(d); if (m) r.text += '\n' + m; if (d.dl.length) r.text += `\n下載了 ${d.dl.splice(0).join('、')}`; }
    if (!['ping', 'see', 'report', 'stop', 'wait'].includes(c)) log.push(`${String(Math.floor((Date.now() - t0) / 6e4)).padStart(2, '0')}:${String(Math.floor((Date.now() - t0) / 1e3) % 60).padStart(2, '0')} ${c} ${a.join(' ').replace(/\s+/g, ' ')}${r.ok ? '' : `  → ${r.text.split('\n')[0]}`}`);
    s.end(JSON.stringify(r)); }).catch(e => { s.end(JSON.stringify({ ok: false, text: String(e) })); }); }); });
  api.listen(0, '127.0.0.1', () => { writeFileSync(INFO, JSON.stringify({ port: api.address().port, key, pid: process.pid }), { mode: 0o600 }); rest(); });
}
