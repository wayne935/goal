// 每日任務包不包含解題（build 35）：改設定、記第一題都不能讓以前的獎勵變少或重複發。用法：node sync/test/quest-test.mjs   需要 playwright，不連網路。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8');
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i).slice(0, 500)}`); };
const b = await chromium.launch(), errs = [], day0 = '2027-01-04';   // 週一
async function open(settings, events = []) {
  const c = await b.newContext({ timezoneId: 'Asia/Taipei', reducedMotion: 'reduce', serviceWorkers: 'block' }); await c.clock.install({ time: new Date(`${day0}T12:00:00+08:00`) });
  await c.route('**/*', r => r.request().url() === 'http://localhost:8765/' ? r.fulfill({ contentType: 'text/html', body: html }) : r.abort());
  await c.addInitScript(s => { if (!localStorage.getItem('goal.v1')) localStorage.setItem('goal.v1', s); }, JSON.stringify({ events, settings: { hideLinkTip: true, ...settings }, seedVersion: 3, seen: { intro: 2, code: 2 } }));
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto('http://localhost:8765/'); await c.clock.runFor(8000); await p.waitForFunction(() => window.__goal && !booting && levelReady); 
  // 把某一天的每日任務（扣掉解題）做完、開寶箱；再補滿那週的習慣目標
  p.play = (k, lc) => p.evaluate(([k, lc]) => { const at = `${k}T12:00:00+08:00`, h = (id, n) => { for (let i = 0; i < n; i++) addEvent({ id: `${k}-${id}-${i}`, type: 'habit', habit: id, ts: at, source: 'manual' }); };
    for (const x of state.habits) h(x.id, x.dailyMax); addEvent({ id: 'j-' + k, type: 'journal', ts: at, day: k, words: 80, mood: 4, tags: [], enc: { k: 'k1', iv: 'A'.repeat(16), ct: 'B'.repeat(80) } });
    addEvent({ id: 'e-' + k, type: 'expense', ts: at, day: k, amount: 0, note: '' });
    for (let i = 0; i < lc; i++) addEvent({ id: `${k}-lc${i}`, type: 'leetcode', ts: at, problem: { id: i + 1, slug: `p-${k}-${i}`, title: 'P', difficulty: 'easy', tags: [] }, verdict: 'accepted', source: 'manual', reviewer: 'manual' });
    if (compute().days[k].questDone) addEvent({ id: 'c-' + k, type: 'chest_open', ts: at, day: k }); save(); }, [k, lc]);
  p.go = async k => { await c.clock.setFixedTime(new Date(`${k}T12:00:00+08:00`)); };
  p.nums = () => p.evaluate(() => { const S = compute(); return { quest: Object.entries(S.days).filter(([, d]) => d.questDone).map(([k]) => k).join(), weeks: Object.entries(S.weeks).filter(([, w]) => w.done).map(([k]) => k).join(), chests: S.chests ? Object.keys(S.chests).join() : '', xp: S.xp, coins: S.balance }; });
  p.set = on => p.evaluate(on => { setCode(on); touchMeta(); save(); }, on); p.done = () => c.close(); return p; }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), days = Array.from({ length: 10 }, (_, i) => new Date(Date.parse(day0) + i * 864e5).toISOString().slice(0, 10));
{ const p = await open({ codeDays: [{ d: day0, on: false, i: 1 }] }); for (const k of days) { await p.go(k); await p.play(k, 0); } const a = await p.nums();
  ok('不寫 LeetCode：十天的任務、第一週的目標都拿得到', a.quest.split(',').length === 10 && a.weeks.startsWith(day0), a);
  await p.evaluate(() => { addEvent({ id: 'first', type: 'leetcode', ts: nowISO(), problem: { id: 1, slug: 'two-sum', title: 'Two Sum', difficulty: 'easy', tags: [] }, verdict: 'accepted', source: 'manual', reviewer: 'manual' }); });
  const lc = await p.evaluate(() => { const S = compute(), g = S.per.first; return [g.xp, g.coins]; }), b1 = await p.nums(); ok('記了第一題：任務、週目標、寶箱一個都沒少', b1.quest === a.quest && b1.weeks === a.weeks && b1.chests === a.chests, [a, b1]); ok('只多了那一題自己的分，沒有重複發', b1.xp - a.xp === lc[0] && b1.coins - a.coins === lc[1], [a, b1, lc]);
  await p.set(true); const c = await p.nums(); ok('打開「任務包含解題」：今天以前的獎勵完全不變', same(c, b1), [b1, c]);
  await p.set(false); ok('馬上反悔也不變', same(await p.nums(), b1)); await p.set(true);
  await p.go('2027-01-14'); await p.play('2027-01-14', 0); ok('明天起真的包含解題（沒解題就不算全部完成）', !(await p.nums()).quest.includes('2027-01-14')); await p.play('2027-01-14', 1); ok('解了題就完成', (await p.nums()).quest.includes('2027-01-14'));
  await p.go('2027-01-15'); const x = await p.nums(); await p.set(false); ok('再關掉：以前的都不變', same(await p.nums(), x)); await p.done(); }
{ const p = await open({}); for (const k of days) { await p.go(k); await p.play(k, 1); } const a = await p.nums(); ok('有在寫的人：照舊', a.quest.split(',').length === 10 && a.weeks === day0, a); await p.set(false); ok('這週做到一半關掉：以前和今天都不變，也不會多拿', same(await p.nums(), a), [a, await p.nums()]);
  await p.set(true); ok('再打開也一樣', same(await p.nums(), a)); await p.evaluate(() => { save(); }); await p.reload(); await p.waitForFunction(() => window.__goal); ok('重新載入後一樣', same(await p.nums(), a)); await p.done(); }
{ const old = [{ id: 'l0', type: 'leetcode', ts: '2027-01-01T12:00:00+08:00', problem: { id: 1, slug: 'two-sum', title: 'Two Sum', difficulty: 'easy', tags: [] }, verdict: 'accepted', source: 'manual', reviewer: 'manual' }];
  const p = await open({ codeDays: [{ d: day0, on: false, i: 1 }] }, old); ok('引導選的「不寫」，對以前就有解題紀錄的帳號不算數', await p.evaluate(() => codeOn(todayKey()) && codeOn(addDays(todayKey(), 30)))); await p.set(false); ok('但自己在設定關掉，明天起算數', await p.evaluate(() => codeOn(todayKey()) && !codeOn(addDays(todayKey(), 1)) && codeWeek(weekStart(todayKey())) && !codeWeek(addDays(weekStart(todayKey()), 7)))); await p.done(); }
{ const p = await open({ code: false }); ok('build 33、34 存的設定會自動換成新的', await p.evaluate(() => !codeOn('2026-12-30') && codeOn('2026-12-28')), await p.evaluate(() => state.settings)); await p.done(); }
{ const p = await open({}); const r = await p.evaluate(() => validSettings({ codeDays: [{ d: '2027-02-01', on: true }, { d: 'x', on: true }, null, { d: '2027-01-01', on: 'no' }, { d: '2027-01-02', on: false, evil: '<b>' }] }).codeDays); ok('壞掉的設定會被擋掉、照日期排', same(r, [{ d: '2027-01-02', on: false }, { d: '2027-02-01', on: true }]), r);
  await p.evaluate(() => goTab('settings')); await p.locator('#codeq').dispatchEvent('click'); ok('設定頁的開關會存', await p.evaluate(() => state.settings.codeDays.length === 1 && document.querySelector('#codeq').checked === false)); await p.done(); }
{ const p = await open({}); for (const k of days) { await p.go(k); await p.evaluate(k => {   // 每天只剛好做完當天抽到的任務：刪掉習慣後如果換成別的任務，就會變成沒做完
    for (const q of questsFor(k)) if (q.need) { const d = emptyDay(); let n = 0; while (!q.ok(d)) { d.habits[q.need] = (d.habits[q.need] || 0) + 1; addEvent({ id: `${k}-${q.need}-${n++}`, type: 'habit', habit: q.need, ts: `${k}T12:00:00+08:00`, source: 'manual' }); } }
    for (const q of questsFor(k)) if (q.id === 'q_journal') addEvent({ id: 'j-' + k, type: 'journal', ts: `${k}T12:00:00+08:00`, day: k, words: 80, enc: { k: 'k1', iv: 'A'.repeat(16), ct: 'B'.repeat(80) } });
    addEvent({ id: k + '-lc', type: 'leetcode', ts: `${k}T12:00:00+08:00`, problem: { id: 1, slug: 'p-' + k, title: 'P', difficulty: 'easy', tags: [] }, verdict: 'accepted', source: 'manual', reviewer: 'manual' }); save(); }, k); }
  const a = await p.nums(); await p.evaluate(() => { while (state.habits.length > 1) dropHabit(1); touchMeta(); save(); }); const c = await p.nums(); ok('只做當天抽到的任務，刪掉習慣後以前的任務也不變', a.quest.split(',').length === 10 && c.quest === a.quest, [a.quest, c.quest]); await p.done(); }
{ const p = await open({}); for (const k of days) { await p.go(k); await p.play(k, 5); } const a = await p.nums(), ids = await p.evaluate(() => state.habits.map(h => h.id)); ok('刪習慣之前：十天任務、兩週目標都完成', a.quest.split(',').length === 10 && a.weeks.split(',').length === 2, a);
  let bad = []; for (const id of ids.slice(1)) { await p.evaluate(id => { goTab('settings'); document.querySelector(`[data-act=delhabit][data-i="${state.habits.findIndex(h => h.id === id)}"]`).click(); }, id); const n = await p.nums(); if (n.quest !== a.quest || n.weeks !== a.weeks || n.chests !== a.chests) bad.push(id); }
  ok('一個一個刪掉習慣：以前的任務、週目標、寶箱都不變', !bad.length, bad); const c = await p.nums(); await p.reload(); await p.waitForFunction(() => window.__goal && levelReady); const c2 = await p.nums(); ok('重新載入後一樣', same([c2.quest, c2.weeks, c2.chests, c2.xp], [c.quest, c.weeks, c.chests, c.xp]));
  ok('備份、同步帶得過去', await p.evaluate(() => JSON.stringify(validSettings(JSON.parse(JSON.stringify(state.settings))).goneHabits) === JSON.stringify(state.settings.goneHabits)));
  ok('明天起任務不會再出現刪掉的習慣', await p.evaluate(() => { for (let i = 1; i < 60; i++) for (const q of questsFor(addDays(todayKey(), i))) if (q.need && !hasHabit(q.need)) return false; return weekGoals(addDays(weekStart(todayKey()), 7)).every(g => !g.need || hasHabit(g.need)); })); await p.done(); }
{ const p = await open({}); await p.evaluate(() => dropHabit(state.habits.findIndex(h => h.id === 'bass'))); ok('今天還沒完成就刪：今天和這週就不用做', await p.evaluate(() => !questsFor(todayKey()).some(q => q.need === 'bass') && !weekGoals(weekStart(todayKey())).some(g => g.need === 'bass')));
  ok('壞掉的設定會被擋掉', await p.evaluate(() => JSON.stringify(validSettings({ goneHabits: { bass: { d: '2027-01-01', w: 'x' }, evil: { d: '2027-01-01', w: '2027-01-01' }, chess: { d: '2027-01-02', w: '2026-12-28', z: 1 } } }).goneHabits)) === '{"chess":{"d":"2027-01-02","w":"2026-12-28"}}'); await p.done(); }
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await b.close(); process.exit(fail ? 1 : 0);
