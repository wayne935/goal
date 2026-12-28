// 「今天」頁收合面板（build 30）的瀏覽器測試，不連網路。用法：node sync/test/today-test.mjs   需要 playwright。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8'), shots = process.env.SHOTS;
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i)}`); };
const browser = await chromium.launch(), errs = [];
const L = (id, d, n) => ({ id, type: 'leetcode', ts: `${d}T12:00:00+08:00`, problem: { id: n, slug: 'p' + n, title: 'Problem ' + n, difficulty: 'medium', tags: ['array'] }, verdict: 'accepted', source: 'manual', reviewer: 'manual' });
const events = [L('l1', '2026-12-10', 1), L('l2', '2026-12-11', 2), ...['water', 'exercise', 'paper', 'bass', 'chess'].map((h, i) => ({ id: 'h' + i, type: 'habit', habit: h, ts: `2026-12-28T1${i}:00:00+08:00`, source: 'manual' }))];
async function open(w, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, hasTouch: w < 721, isMobile: w < 721, reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW', serviceWorkers: 'block' });
  await ctx.clock.setFixedTime(new Date('2026-12-28T20:00:00+08:00'));
  await ctx.route('**/*', r => r.request().url() === 'http://localhost:8765/' ? r.fulfill({ contentType: 'text/html', body: html }) : r.abort());
  await ctx.addInitScript(([s, x]) => { if (!localStorage.getItem('goal.v1')) { localStorage.setItem('goal.v1', s); for (const k in x) localStorage.setItem(k, x[k]); } }, [JSON.stringify({ events, settings: { hideLinkTip: true } }), extra]);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  p.ready = async () => { await p.waitForFunction(() => window.__goal && !booting); await p.evaluate(() => { celebrations.length = 0; closeCelebration(true); }); };
  p.opened = () => p.evaluate(() => [...document.querySelectorAll('[data-fold]')].filter(d => d.open).map(d => d.dataset.fold).sort().join());
  p.logs = () => p.locator('section:has([data-act=rvopen]) .log > li, section:has(.logmore) .log > li').count();
  await p.goto('http://localhost:8765/'); await p.ready(); return p;
}
const p = await open(390), h0 = await p.evaluate(() => document.documentElement.scrollHeight);
if (shots) await p.screenshot({ path: `${shots}/today.png`, fullPage: true });
ok('手機預設四塊都收起來、標題都在', await p.opened() === '' && await p.locator('[data-fold] > summary:visible').count() === 4);
const sub = k => p.innerText(`[data-fold=${k}] .fsub`);
ok('解題的摘要：該複習的題數', (await sub('lc')).includes('2 題該複習'), await sub('lc')); ok('賽季的摘要：階和 Boss 的血', /階・Boss 剩 \d+ 血/.test(await sub('season')), await sub('season'));
ok('徽章的摘要', /\d+ \/ \d+/.test(await sub('near'))); ok('摘要沒有被切掉', await p.evaluate(() => [...document.querySelectorAll('.fsub')].every(e => e.scrollWidth <= e.clientWidth + 1)), await p.evaluate(() => [...document.querySelectorAll('.fsub')].map(e => [e.scrollWidth, e.clientWidth])));
ok('今天的紀錄先顯示 3 筆', await p.logs() === 3, await p.logs()); await p.click('[data-act=logall]'); ok('看全部 5 筆', await p.logs() === 5, await p.logs());
await p.click('[data-act=logall]'); ok('可以收回去', await p.logs() === 3);
await p.locator('section:has([data-act=rvopen]) .log [data-act=del]').first().click(); await p.evaluate(() => render()); ok('刪掉最新一筆後下一筆補上', await p.logs() === 3 && await p.evaluate(() => state.events.length) === 6);
await p.click('[data-fold=lc] > summary'); await p.fill('#lcform [name=title]', 'Two Sum'); await p.fill('#lcform [name=pid]', '1000'); await p.click('#lcform button[type=submit]'); await p.evaluate(() => { celebrations.length = 0; closeCelebration(true); });
ok('展開後可以記錄解題', await p.evaluate(() => state.events.some(e => e.type === 'leetcode' && e.problem.title === 'Two Sum'))); ok('記錄完還是展開的', await p.opened() === 'lc', await p.opened());
await p.reload(); await p.ready(); ok('重新整理後記得哪幾塊打開', await p.opened() === 'lc', await p.opened());
await p.evaluate(() => render(QUIET)); ok('背景更新不會關掉', await p.opened() === 'lc');
await p.locator('[data-fold=heat] > summary').focus(); await p.keyboard.press('Enter'); ok('鍵盤也能展開', await p.opened() === 'heat,lc');
await p.click('[data-act=foldall]'); ok('全部展開', await p.opened() === 'heat,lc,near,season', await p.opened()); ok('原本的內容都還在', await p.evaluate(() => ['.season .strack', '.season .sboss', '.season .bar', '#lcform .tagsd', '#lcform [name=diff]', '.heat', '.stats', '.near .it'].every(q => document.querySelector(q))));
ok('全部展開也沒有左右溢出', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); const h1 = await p.evaluate(() => document.documentElement.scrollHeight); ok('收起來短很多', h1 - h0 > 900, [h0, h1]);
await p.click('[data-act=foldall]'); ok('全部收起', await p.opened() === '');
const d = await open(1280); ok('寬螢幕預設全部打開、紀錄全部顯示', await d.opened() === 'heat,lc,near,season' && await d.logs() === 5, [await d.opened(), await d.logs()]); if (shots) await d.screenshot({ path: `${shots}/today-d.png`, fullPage: true });
await d.click('[data-fold=season] > summary'); ok('寬螢幕也能收', await d.opened() === 'heat,lc,near');
for (const bad of ['[]', 'null', '{"lc":"x"}', '壞掉']) { const x = await open(390, { 'goal.fold': bad }); ok(`存的設定壞掉也能開：${bad}`, await x.opened() === '' && await x.locator('[data-fold]').count() === 4); await x.context().close(); }
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await browser.close(); process.exit(fail ? 1 : 0);
