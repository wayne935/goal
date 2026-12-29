// 狀態列、手勢列（build 44）：每個貼到螢幕邊緣的畫面，按鈕都不能被系統列蓋住。用法：node sync/test/safe-area-test.mjs   需要 playwright，不連網路。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8'), shots = process.env.SHOTS;
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i).slice(0, 500)}`); };
const b = await chromium.launch(), errs = [];
for (const [name, w, h, ins] of [['直放', 412, 924, { top: 54, bottom: 24 }], ['直放、三顆按鍵', 360, 740, { top: 48, bottom: 48 }], ['橫放', 924, 412, { top: 28, bottom: 24, left: 54, right: 54 }]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1, reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW', serviceWorkers: 'block' });
  await c.route('**/*', r => new URL(r.request().url()).host === 'goal.test' ? r.fulfill({ contentType: 'text/html', body: html }) : r.abort());
  await c.addInitScript(() => { if (localStorage.getItem('t')) return; localStorage.setItem('t', 1); localStorage.setItem('goal.v1', JSON.stringify({ events: [{ id: 'h1', type: 'habit', habit: 'water', ts: new Date(Date.now() - 864e5).toISOString(), source: 'manual' }] })); });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(8000);
  const cdp = await c.newCDPSession(p), T = ins.top, B = ins.bottom, S = ins.left || 0;
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: T, topMax: T, bottom: B, bottomMax: B, left: S, leftMax: S, right: S, rightMax: S } });
  const calm = () => p.evaluate(() => { celebrations.length = 0; $('#overlay').hidden = true; document.querySelectorAll('.toast').forEach(t => t.remove()); });
  await p.goto('https://goal.test/'); await p.waitForFunction(() => window.__goal && !booting && levelReady); await calm();
  ok(`${name}：模擬的狀態列有生效`, await p.evaluate(() => { const d = document.createElement('div'); d.style.paddingTop = 'var(--st)'; document.body.append(d); const v = parseFloat(getComputedStyle(d).paddingTop); d.remove(); return v; }) === T);
  const shot = n => shots && p.screenshot({ path: `${shots}/${w}-${n}.png` });
  // 選到的東西都要在系統列以外
  const inside = (n, sel, top = true, bottom = true) => p.evaluate(({ sel, T, B, S, top, bottom }) => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map(e => { const r = e.getBoundingClientRect(); return { t: (e.innerText || e.name || e.className).slice(0, 12), y: r.top, y2: r.bottom, x: r.left, x2: r.right }; })
    .reduce((o, r) => { o.n++; if ((top && r.y < T) || (bottom && r.y2 > innerHeight - B + .5) || r.x < S - .5 || r.x2 > innerWidth - S + .5) o.bad.push(r); return o; }, { n: 0, bad: [] }), { sel, T, B, S, top, bottom }).then(r => ok(`${name}：${n}`, r.n > 0 && !r.bad.length, r));
  const toEnd = async s => { for (let i = 0; i < 4; i++) { await p.evaluate(s => { const e = s ? document.querySelector(s) : document.scrollingElement; e.scrollTop = 1e6; }, s); await p.waitForTimeout(60); } };   // 畫面外的東西捲到才排版，多捲幾次才會真的到底
  for (const t of await p.evaluate(() => TABS.map(t => t.id))) {
    await p.evaluate(t => goTab(t), t); await calm(); await inside(`${t} 頁首`, '.top button, .top .level', true, false);
    if (w <= 720) { await toEnd(); await inside(`${t} 捲到底頁首還在`, '.top button, .top .level', true, false); await inside(`${t} 底部分頁列`, '.tabs .tab');
      const g = await p.evaluate(() => { const l = [...document.querySelectorAll('main button, main p, main input')].filter(e => e.checkVisibility()).map(e => e.getBoundingClientRect().bottom); return document.querySelector('.tabs').getBoundingClientRect().top - Math.max(...l); }); ok(`${name}：${t} 最後一行沒有被分頁列蓋住`, g >= 0, g); } }
  await p.evaluate(() => goTab('today')); await calm(); await shot('today');
  const full = async (n, id) => { const head = '.jwv .jwh button, .jwv .jwh input:not([type=hidden])'; await inside(`${n} 上面那排`, head); await shot(id); ok(`${name}：${n} 上面那排的字沒有換行`, await p.evaluate(() => [...document.querySelectorAll('.jwh .btn')].every(e => e.offsetHeight < 50) && document.querySelector('.jwh').scrollWidth <= document.querySelector('.jwh').clientWidth)); await toEnd('.jwv'); if (w <= 720) await inside(`${n} 捲到底，上面那排還按得到`, head);
    const g = await p.evaluate(() => innerHeight - Math.max(...[...document.querySelectorAll('.jw > *')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().bottom))); ok(`${name}：${n} 最下面沒有被手勢列蓋住`, g >= B, g); await shot(id + '-end'); };
  await p.evaluate(() => spOpen()); await full('記帳', 'spend'); await p.evaluate(() => wwClose());
  await p.evaluate(() => wwOpen()); await full('記一部片', 'watch-find'); await p.evaluate(() => wwClose());
  await p.evaluate(() => wwOpen({ pick: { media: 'movie', tmdb: 1, title: '測試', orig: '', year: 2026, poster: null } })); await full('寫心得', 'watch'); await p.evaluate(() => wwClose());
  await p.evaluate(() => srOpen()); await full('搜尋', 'search'); await p.evaluate(() => wwClose());
  await p.evaluate(() => goTab('journal')); for (const i of await p.locator('#jsetup input').all()) await i.fill('test1234'); await p.click('#jsetup button[type=submit]'); await p.click('[data-act=jcodeok]', { timeout: 30000 });
  await p.evaluate(() => jOpenWriter()); await full('寫日記', 'journal');
  if (w <= 720) { await p.fill('.jwb', '很長的日記\n'.repeat(60)); await p.evaluate(() => { document.querySelector('.jwv').scrollTop = 1e6; const t = document.querySelector('.jwt'); t.focus(); t.scrollIntoView({ block: 'nearest' }); });
    ok(`${name}：往回點標題，不會躲在上面那排後面`, await p.evaluate(() => document.querySelector('.jwt').getBoundingClientRect().top >= document.querySelector('.jwh').getBoundingClientRect().bottom), await p.evaluate(() => [document.querySelector('.jwt').getBoundingClientRect().top, document.querySelector('.jwh').getBoundingClientRect().bottom])); }
  await p.evaluate(() => { document.querySelector('.jwv').remove(); document.body.classList.remove('jw-open'); });
  await p.evaluate(() => { const v = document.createElement('div'); v.className = 'imgview'; v.innerHTML = `<div class="iv"><img src="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="2400"><rect width="1080" height="2400" fill="teal"/></svg>')}"><p>x</p><div class="btns"><button class="btn">關閉</button></div></div>`; document.body.append(v); });
  await p.waitForTimeout(100); await toEnd('.imgview'); await inside('很長的分享圖，關閉按鈕按得到', '.imgview button'); await p.evaluate(() => { const v = document.querySelector('.imgview'); v.classList.add('phv'); v.scrollTop = 0; }); await inside('看照片', '.imgview img, .imgview button'); await p.evaluate(() => document.querySelector('.imgview').remove());
  for (const [n, c1] of [['升級', { type: 'level', level: 5, from: 4, to: 5 }], ['自動記錄', { type: 'health', items: Array.from({ length: 7 }, (_, i) => ({ icon: '💧', name: '喝水' + i, day: '2026-12-29', note: '達標', xp: 5, coins: 2 })) }]]) {
    await p.evaluate(c => { celebrations.length = 0; celebrations.push(c); showNextCelebration(); }, c1); await p.waitForTimeout(400); await inside(`${n}動畫的按鈕`, '#overlay button, #overlay .stage'); await shot('cel-' + c1.type); await calm(); }
  await p.evaluate(() => toast('測試')).catch(() => {}); if (await p.locator('.toast').count()) await inside('提示訊息', '.toast');
  ok(`${name}：沒有左右溢出`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await c.close();
}
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await b.close(); process.exit(fail ? 1 : 0);
