// 沒有網路、網路很慢、伺服器出錯、空間滿了、只用鍵盤（build 31）。自己開一個本機伺服器，真的跑 service worker；雲端是假的。用法：node sync/test/offline-keyboard-test.mjs   需要 playwright。
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), root = fileURLToPath(new URL('../../', import.meta.url));
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i).slice(0, 400)}`); };
let mode = 'ok', mark = '';   // 伺服器的狀態：ok / 500 / hang
const TYPE = { html: 'text/html', js: 'text/javascript', json: 'application/json', png: 'image/png' };
const srv = createServer((q, r) => { let f = q.url.split('?')[0]; if (f === '/') f = '/index.html'; const page = f.endsWith('.html');
  if (page && mode === '500') { r.writeHead(500, { 'content-type': 'text/html' }); return r.end('<h1>壞了</h1>'); } if (page && mode === 'hang') return;
  try { const b = readFileSync(root + f.slice(1)); r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'text/plain' }); r.end(page ? b.toString().replace('</title>', `${mark}</title>`) : b); } catch (e) { r.writeHead(404); r.end(); } });
await new Promise(r => srv.listen(0, r)); const URL0 = `http://localhost:${srv.address().port}/`, UID = '11111111-1111-4111-8111-111111111111', CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const browser = await chromium.launch(), errs = [];
const make = async (o = {}) => { const ctx = await browser.newContext({ viewport: { width: 1000, height: 844 }, reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW', ...o }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); return [ctx, p]; };
const ready = p => p.waitForFunction(() => window.__goal && !document.querySelector('#splash') && !booting, null, { timeout: 20000 }), clear = p => p.evaluate(() => { celebrations.length = 0; closeCelebration(true); });

console.log('— 打開網頁');
{ const [ctx, p] = await make(); await p.goto(URL0); await ready(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(async () => !!(await caches.match('./index.html')) && !!navigator.serviceWorker.controller); await p.reload(); await ready(p);
  await p.evaluate(() => { state.settings.hideLinkTip = true; logHabit('water'); }); mark = ' 新'; mode = '500';
  await p.reload(); await ready(p); ok('伺服器出錯時用上次存的打開', await p.evaluate(() => state.events.length) === 1); ok('錯誤頁沒有被存起來', !(await p.evaluate(async () => Promise.all((await (await caches.open((await caches.keys())[0])).matchAll()).map(async r => (r.headers.get('content-type') || '').includes('html') ? (await r.text()).slice(0, 20) : '')))).some(t => t.includes('壞了')));
  mode = 'hang'; const t = Date.now(); await p.reload(); await ready(p); ok('網路很慢時最多等 5 秒就打開', Date.now() - t < 9000, Date.now() - t);
  mode = 'ok'; srv.closeAllConnections(); await p.waitForTimeout(300); await p.reload(); await ready(p); ok('網路正常時拿到的是新版', (await p.title()).includes('新'), await p.title());
  await ctx.setOffline(true); srv.closeAllConnections(); mode = 'hang'; await p.reload(); await ready(p); ok('完全離線也打得開，紀錄都在', await p.evaluate(() => state.events.length) === 1);
  await clear(p); await p.evaluate(() => logHabit('water')); ok('離線打卡有存', await p.evaluate(() => JSON.parse(localStorage.getItem('goal.v1')).events.length) === 2);
  await p.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; save(); save(); }); ok('空間滿了會提醒，而且只提醒一次', await p.locator('.toast:has-text("空間滿了")').count() === 1); mode = 'ok'; await ctx.close(); }

console.log('— 雲端連不上');
{ const [ctx, p] = await make({ serviceWorkers: 'block' }); let auth = 'net', authN = 0;
  await ctx.route('**/*.supabase.co/**', r => { const u = r.request().url(); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: CORS }); const j = (s, b) => r.fulfill({ status: s, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
    if (u.includes('/token')) { authN++; return auth === 'net' ? r.abort() : auth === '503' ? j(503, { msg: 'busy' }) : auth === '400' ? j(400, { msg: 'Invalid Refresh Token' }) : j(200, { access_token: 'new', refresh_token: 'r2', expires_in: 3600, user: { id: UID, email: 't@example.com' } }); } return r.abort(); });
  await ctx.addInitScript(([s, u]) => { if (!localStorage.getItem('goal.sb')) { localStorage.setItem('goal.sb', s); localStorage.setItem('goal.v1', JSON.stringify({ owner: u, events: [], settings: { hideLinkTip: true } })); } }, [JSON.stringify({ access_token: 'old', refresh_token: 'r', expires_at: 1000, email: 't@example.com', uid: UID }), UID]);
  await p.goto(URL0); await ready(p); const sync = () => p.evaluate(async () => { await syncNow(); return [!!cloud.session, cloud.status, cloud.error]; });
  let s = await sync(); ok('換登入憑證時網路斷掉：不會被登出', s[0] && s[1] === 'offline' && !s[2], s); auth = '503'; s = await sync(); ok('伺服器忙線：不會被登出', s[0], s);
  await p.evaluate(() => goTab('settings')); auth = 'net'; await sync(); ok('設定頁說明連不上，沒有英文錯誤', (await p.innerText('#cloudbox')).includes('連不上雲端') && !/fetch|Error/i.test(await p.innerText('#cloudbox')), await p.innerText('#cloudbox'));
  ok('隊伍、影劇的錯誤訊息是中文', await p.evaluate(async () => { try { await partyApi.mine(); } catch (e) { return partyErr(e); } }) === '現在連不上網路，等一下再試');
  await p.evaluate(() => localStorage.setItem('goal.sb', JSON.stringify({ ...cloud.session, access_token: 'fromOtherTab', expires_at: 4e9 }))); const n = authN; ok('別的視窗換過憑證就直接用', await p.evaluate(() => sbToken()) === 'fromOtherTab' && authN === n);
  await p.evaluate(() => { cloud.session = { ...cloud.session, expires_at: 1000 }; localStorage.setItem('goal.sb', JSON.stringify(cloud.session)); }); auth = 'ok'; ok('網路回來就換到新的憑證', await p.evaluate(() => sbToken()) === 'new'); await p.evaluate(() => { cloud.session.expires_at = 1000; saveSession(cloud.session); });
  auth = '400'; s = await sync(); ok('憑證真的失效才登出', !s[0], s); await ctx.close(); }

console.log('— 只用鍵盤');
{ const [ctx, p] = await make({ serviceWorkers: 'block' }); await p.goto(URL0); await ready(p); await p.evaluate(() => { state.settings.hideLinkTip = true; unlockedAll = 0; }).catch(() => {}); const at = () => p.evaluate(() => { const a = document.activeElement; return a.dataset.id || a.dataset.act || a.dataset.tab || a.dataset.fold || a.name || a.tagName; });
  await p.evaluate(() => { for (const a of ACH) state.unlocked[a.id] = nowISO(); render(); });
  await p.locator('[data-act=habit][data-id=water]').focus(); await p.keyboard.press('Enter'); await clear(p); await p.waitForTimeout(100); await p.keyboard.press('Enter'); ok('連按兩次 Enter 打卡，焦點還在同一格', await at() === 'water' && await p.evaluate(() => state.events.length) === 2, [await at(), await p.evaluate(() => state.events.length)]);
  await p.locator('[data-act=spopen]').focus(); await p.keyboard.press('Enter'); await p.waitForSelector('.jwv'); const inside = () => p.evaluate(() => !!document.activeElement.closest('.jwv')); let all = true; for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); all &&= await inside(); } for (let i = 0; i < 5; i++) { await p.keyboard.press('Shift+Tab'); all &&= await inside(); } ok('記帳打開時 Tab 不會跑到後面', all);
  await p.keyboard.press('Escape'); await p.waitForSelector('.jwv', { state: 'detached' }); await p.waitForTimeout(50); ok('按 Esc 關掉，焦點回到記帳', await at() === 'spopen', await at());
  await p.locator('.tab-sub[data-tab=life]').focus(); await p.keyboard.press('Enter'); ok('換分頁後焦點還在分頁列', await at() === 'life'); await p.locator('[name=tlkind][value=all]').focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); ok('方向鍵可以連續切換篩選', await p.evaluate(() => tl.kind) === 'watch', await p.evaluate(() => tl.kind));
  await p.evaluate(() => { state.settings.codeDays = [{ d: '2020-01-01', on: true }]; goTab('problems'); }); await p.fill('#pq', '兩'); ok('搜尋時打字不會被打斷', await p.evaluate(() => document.activeElement.id) === 'pq'); 
  await p.evaluate(() => { goTab('today'); lastPress = null; document.activeElement.blur(); celebrations.push({ type: 'level', from: 1, to: 2, need: 10 }); showNextCelebration(); }); await p.waitForTimeout(300); await p.keyboard.press('Tab'); ok('慶祝畫面裡 Tab 找得到按鈕', await p.evaluate(() => !!document.activeElement.closest('#overlay'))); await p.keyboard.press('Escape'); await p.waitForTimeout(400); ok('按 Esc 關掉慶祝', await p.evaluate(() => document.querySelector('#overlay').hidden)); await ctx.close(); }
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await browser.close(); srv.closeAllConnections(); srv.close(); process.exit(fail ? 1 : 0);
