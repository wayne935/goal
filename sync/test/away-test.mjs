// 好幾天沒來的人（build 45）：歡迎回來、前幾天的戳一下、提醒打開手機通知、從通知打開。假的 Supabase 和假的 Android 橋接。用法：node sync/test/away-test.mjs   需要 playwright。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8'), shots = process.env.SHOTS;
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i)}`); };
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', P = '99999999-9999-4999-8999-999999999999', TODAY = '2026-12-28';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, id = n => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`;
const at = (d, h = 12) => `${d}T${String(h).padStart(2, '0')}:00:00.123456+00:00`, T = d => `${d}T12:00:00+08:00`, water = (n, d) => ({ id: 'h' + n, type: 'habit', habit: 'water', ts: T(d), source: 'manual' });
const nudge = (n, day) => ({ id: id(n), party_id: P, from_user: B, to_user: A, day, created_at: at(day) });
const browser = await chromium.launch(), errs = [];
async function open({ events = [], cloudEvents = [], db = {}, login = true, native = null, settings = {}, delay = 0, w = 390, intro = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, hasTouch: true, isMobile: w < 721, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await ctx.clock.setFixedTime(new Date(`${TODAY}T15:00:00+08:00`));
  await ctx.route('**/*', async r => { const q = r.request(), u = new URL(q.url()), t = u.pathname.split('/').pop(), json = (b, status = 200) => r.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
    if (u.host === 'goal.test') return r.fulfill({ contentType: 'text/html', body: html }); if (!u.host.endsWith('supabase.co')) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: CORS });
    if (delay) await new Promise(x => setTimeout(x, delay));
    if (t === 'goal_events') return json(q.method() === 'GET' && !u.searchParams.get('id')?.startsWith('gt.') ? cloudEvents.map(e => ({ id: e.id, data: e, deleted: false, updated_at: e.ts })) : q.method() === 'GET' ? [] : null);
    if (t === 'goal_parties') return json([{ id: P, name: '我們', invite_code: 'ABCDEFGH', kind: 'couple', since: '2026-01-15' }]);
    if (t === 'goal_party_members') return json([{ user_id: A, display_name: '小威', joined_at: at('2026-01-01') }, { user_id: B, display_name: '小美<i>', joined_at: at('2026-01-02') }]);
    return json(q.method() === 'GET' ? db[t] || [] : null); });
  await ctx.addInitScript(([s, st, nv]) => {
    if (!localStorage.getItem('goal.v1')) { if (s) localStorage.setItem('goal.sb', JSON.stringify(s)); localStorage.setItem('goal.v1', JSON.stringify(st)); }
    if (nv) { window.__nat = []; window.__st = { guard: false, notify: false, exact: true, health: {}, mode: 'none', gateLeft: 0, gateUntil: 0, ...nv.status }; let launch = nv.launch;
      window.Capacitor = { isNativePlatform: () => true, nativePromise: async (_, m, o) => { window.__nat.push([m, o]);
        if (m === 'guardStatus') return { ...window.__st }; if (m === 'getSession') return s ? { session: s } : {}; if (m === 'drainQueue') return { events: [] }; if (m === 'listApps') return { apps: [] }; if (m === 'checkUpdate') return { status: 'none' };
        if (m === 'requestNotify' && nv.grant) window.__st.notify = true; if (m === 'consumeLaunch') { const o2 = launch; launch = null; return o2 ? { open: o2 } : {}; } if (m === 'inboxSeen' && !nv.status?.inbox) throw new Error('not implemented'); return {}; } }; }
  }, [login ? { access_token: 'x.' + Buffer.from(JSON.stringify({ sub: A })).toString('base64') + '.x', refresh_token: 'r', expires_at: 4e9, email: 'test@example.com', uid: A } : null, { ...(login ? { owner: A } : {}), events, settings: { hideLinkTip: true, ...settings } }, native]);
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message)); await p.goto('https://goal.test/');
  p.notes = () => p.evaluate(() => document.querySelector('.notes')?.innerText || ''); p.nat = m => p.evaluate(x => window.__nat.filter(c => c[0] === x).map(c => c[1]), m);
  p.ready = async () => { await p.waitForFunction(l => window.__goal && !booting && levelReady && (!l || (party.info && !party.busy && !cloud.busy)), login, { timeout: 20000 }); await p.evaluate(() => { celebrations.length = 0; closeCelebration(true); render(); }); }; if (!delay) await p.ready(); return p;
}
const old = [water(1, '2026-12-20'), water(2, '2026-12-21'), water(3, '2026-12-22')];
{ console.log('— 六天沒來'); const db = { goal_nudges: [nudge(1, '2026-12-22'), nudge(2, '2026-12-25'), nudge(3, '2026-12-27')], goal_cheers: [{ ...nudge(4, '2026-12-26'), kind: 'hug' }], goal_party_messages: [{ id: id(5), from_user: B, body: '想你', created_at: at('2026-12-26') }, { id: id(6), from_user: A, body: '我', created_at: at('2026-12-26') }] };
  const p = await open({ events: old, db }), t = await p.notes(); if (shots) await p.screenshot({ path: `${shots}/away1.png` });
  ok('歡迎回來，說幾天、東西都還在、回歸加成', t.includes('好久不見') && t.includes('6 天前') && t.includes('都還在') && t.includes('XP ×1.5'), t);
  ok('不在的時候：前幾天的戳、加油、留言；有紀錄那天的戳和自己的留言不算', t.includes('小美<i> 戳了你 2 下') && t.includes('幫你加油 1 次') && t.includes('1 則新留言'), t);
  ok('不會同時出現開局、斷了、戳一下的提示', !/開局|斷了/.test(t) && (t.match(/戳了你/g) || []).length === 1, t); ok('名字有跳脫', await p.locator('.notes i').count() === 0);
  await p.click('.notes [data-act=jwrite]'); await p.waitForTimeout(200); ok('「寫寫近況」有反應', await p.evaluate(() => !!document.querySelector('.jwv:not([hidden])') || tab === 'journal')); await p.reload(); await p.ready(); await p.evaluate(() => goTab('today'));
  await p.click('.habit[data-id=water]'); await p.waitForTimeout(100); ok('記一件事就消失', !(await p.notes()).includes('好久不見') && !(await p.notes()).includes('戳了你')); await p.context().close(); }
{ console.log('— 一兩天沒來'); const p = await open({ events: [water(1, '2026-12-26')], db: { goal_nudges: [nudge(1, '2026-12-27')] } }), t = await p.notes(); ok('不出現好久不見，但看得到昨天的戳', !t.includes('好久不見') && t.includes('小美<i> 前幾天戳了你一下'), t); await p.context().close();
  const q = await open({ events: [water(1, '2026-12-27')], db: { goal_nudges: [nudge(1, TODAY)] } }); ok('今天的戳照舊', (await q.notes()).includes('戳了你一下：今天還沒有紀錄喔'), await q.notes()); await q.context().close();
  const r = await open({ events: [water(1, TODAY)], db: { goal_nudges: [nudge(1, '2026-12-27')] } }); ok('今天有紀錄就不提', !(await r.notes()).includes('戳了你')); await r.context().close();
  const n = await open({ events: [] }); ok('全新的人不會看到好久不見', !(await n.notes()).includes('好久不見')); await n.context().close(); }
{ console.log('— 沒登入、別台有紀錄'); const p = await open({ events: old, login: false }); ok('沒登入也會歡迎回來', (await p.notes()).includes('好久不見') && !(await p.notes()).includes('你不在的時候')); await p.context().close();
  const q = await open({ events: old, cloudEvents: [water(9, '2026-12-27')], delay: 400 }); await q.waitForFunction(() => window.__goal && !booting); ok('還沒同步完不先說好久不見', await q.evaluate(() => !levelReady && !document.body.innerText.includes('好久不見'))); await q.ready(); ok('別台昨天有紀錄，就不是好久不見', !(await q.notes()).includes('好久不見'), await q.notes()); await q.context().close(); }
{ console.log('— 手機通知沒打開'); const ev = [water(1, TODAY)]; let p = await open({ events: ev, native: { grant: true } }); ok('「今天」頁提醒打開，寫出時間', (await p.notes()).includes('手機通知還沒打開') && (await p.notes()).includes('21:30'), await p.notes()); if (shots) await p.screenshot({ path: `${shots}/away2.png` });
  await p.click('.notes [data-act=gnotify]'); await p.waitForFunction(() => !document.querySelector('.notes [data-act=gnotify]'), null, { timeout: 6000 }); ok('允許後提示自己消失', (await p.nat('requestNotify')).length === 1); ok('舊版 App 不會收到不認識的呼叫', (await p.nat('inboxSeen')).length === 0); await p.context().close();
  p = await open({ events: ev, native: {} }); await p.click('.notes [data-act=gnotify]'); await p.click('.notes [data-act=gnotify]'); ok('第二次按帶去手機設定', (await p.nat('requestNotify')).length === 1 && (await p.nat('openAppSettings')).length === 1);
  await p.click('.notes [data-act=gnotifyskip]'); ok('可以按掉', !(await p.notes()).includes('手機通知')); await p.reload(); await p.ready(); ok('重開不再出現', !(await p.notes()).includes('手機通知'));
  await p.evaluate(() => { localStorage.setItem('goal.notifySkip', '2026-11-20'); render(); }); ok('一個月後再提醒一次', (await p.notes()).includes('手機通知')); await p.context().close();
  p = await open({ events: ev, native: { status: { notify: true } } }); ok('已經打開的人不會看到', !(await p.notes()).includes('手機通知')); await p.context().close();
  p = await open({ events: ev, native: {}, settings: { guard: { reminder: { on: false } } } }); ok('自己關掉提醒的人不會看到', !(await p.notes()).includes('手機通知')); await p.context().close();
  p = await open({ events: ev }); ok('網頁版不會看到', !(await p.notes()).includes('手機通知')); await p.context().close(); }
{ console.log('— 新版 App（有人找你時通知）'); const X = { id: id(20), author: B, entry_id: 'e1', day: '2026-12-27', mood: 4, title: 't', body: '分享的日記', created_at: at('2026-12-27', 20), updated_at: at('2026-12-27', 20) };
  const p = await open({ events: [water(1, TODAY)], native: { status: { inbox: true, notify: true }, launch: 'exchange' }, db: { goal_nudges: [nudge(1, '2026-12-25')], goal_exchange: [X], goal_party_messages: [{ id: id(6), from_user: A, body: '我', created_at: at('2026-12-28') }] } });
  await p.reload(); await p.ready();   // 第一次還沒有隊伍快取，通知一定是之後才會有
  ok('從日記通知打開，直接到交換日記', await p.evaluate(() => tab === 'journal' && jf.view === 'ex')); const s = await p.nat('inboxSeen'); ok('告訴手機看到哪裡了（只算別人傳的）', s.length === 1 && s[0].at === X.created_at, s);
  await p.waitForTimeout(700); ok('設定有送到手機', (await p.nat('guardConfig')).at(-1)?.config.social.on === true); await p.evaluate(() => goTab('settings')); ok('設定頁有開關', await p.locator('[data-g="social.on"]').count() === 1);
  await p.evaluate(() => { const e = document.querySelector('[data-g="social.on"]'); e.checked = false; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(700); ok('關掉也會送到手機', (await p.nat('guardConfig')).at(-1)?.config.social.on === false && await p.evaluate(() => state.settings.guard.social.on) === false); await p.context().close();
  const q = await open({ events: [water(1, TODAY)], native: { status: { inbox: true, notify: true }, launch: 'party' } }); ok('從隊伍通知打開，到「今天」頁的隊伍', await q.evaluate(() => tab === 'today' && !!document.querySelector('.partyp'))); await q.context().close(); }
for (const w of [360, 1280]) { const p = await open({ events: old, w, native: {}, db: { goal_nudges: [nudge(2, '2026-12-25')] } }); ok(`${w}px 沒有左右溢出`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.context().close(); }
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await browser.close(); process.exit(fail ? 1 : 0);
