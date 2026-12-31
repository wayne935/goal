// 證明檢查真的擋得住：每一條規則故意弄壞一次，對應的測試一定要出現那一條的 FAIL。不在自動檢查裡跑，加了或改了規則時才跑。
// 用法：node sync/test/rules-prove.mjs [只跑名稱包含這個字的]   全部約 2 分鐘；只跑 rules-test 的加 rules，只跑各功能測試的加 features
// 每一項：[測試, 那一行 FAIL 裡會有的字, 原本的程式, 改壞成什麼]。原本的程式在 index.html 找不到就算失敗，要跟著更新。改壞的只在暫存資料夾。
import { mkdtempSync, cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
const root = fileURLToPath(new URL('../..', import.meta.url)), html = readFileSync(root + '/index.html', 'utf8'), R = 'rules';
const fn = name => `function ${name} {\n`, M = [
  [R, 'compute() 不能看', "    d.any = true;\n    } else if (e.type === 'custom')", "    d.any = !isSimple();\n    } else if (e.type === 'custom')"],
  [R, '「我們的時間軸」', fn('coupleWeek(ix, wk)'), fn('coupleWeek(ix, wk)') + '  ix = { ...ix, x: journals() };\n'],
  [R, '不能有 await', 'function mergeCloudRows(rows, full, sy) {\n', 'async function mergeCloudRows(rows, full, sy) {\n  await 0;\n'],
  [R, '連網路一律用', 'async function syncParty() {\n', "async function syncParty() {\n  fetch(SB.url + '/x');\n"],
  [R, 'TMDB 的金鑰', "const LS_KEY = 'goal.v1';", "const LS_KEY = 'goal.v1', TT = 'https://api.themoviedb.org/3';"],
  [R, 'publishable key', "key: 'sb_publishable_", "key: 'sb_pub_"],
  [R, '日期一律用', fn('viewToday(S)'), fn('viewToday(S)') + '  const wd = new Date().getDate();\n'],
  [R, '日期一律用', fn('viewSpend(S)'), fn('viewSpend(S)') + '  const t0 = ymd(new Date());\n'],
  [R, '切分頁一律用', "act === 'mngo') { goTab('spend');", "act === 'mngo') { tab = 'spend'; render();"],
  [R, '刪習慣一律用', 'dropHabit(Number(t.dataset.i));', 'state.habits.splice(Number(t.dataset.i), 1);'],
  [R, '不能直接改習慣', fn('viewToday(S)'), fn('viewToday(S)') + '  for (const h of state.habits) if (h.xp > 99) h.xp = 99;\n'],
  [R, '之前先呼叫 keepHabitWas', "&& v !== h[f]) keepHabitWas(h);", '&& v !== h[f]) 0;'],
  [R, '刪照片一律用', "if (ev.type === 'journal') phDrop(photosOf(ev), 'd', PHOTO.undo);", "if (ev.type === 'journal') phErase(photosOf(ev));"],
  [R, '只有 phShare()', 'await phPut(`${me}/d/${name}`, rec.b,', 'await phPut(`${me}/s/${name}`, rec.b,'],
  [R, 'folderMine()', "if (fs.status !== 'linked' || !folderMine()) return;", "if (fs.status !== 'linked') return;"],
  [R, 'sw() 開關', "${sw('data-g=\"reminder.on\"', g.reminder.on)}", '<input type="checkbox" data-g="reminder.on">'],
  [R, '下拉選單', '<select class="in" id="ptag"', '<select id="ptag"'],
  [R, 'reducedMotion()', '  if (!el || !el.isConnected || reducedMotion()) return;', '  if (!el || !el.isConnected) return;'],
  [R, 'reducedMotion()', "el.scrollIntoView({ block: 'start' });", "el.scrollIntoView({ block: 'start', behavior: 'smooth' });"],
  [R, '音效用 chime()', fn('playStamp()'), fn('playStamp()') + '  navigator.vibrate?.(9);\n'],
  [R, '字體載好才套用', ' id="fontcss" media="print"', ' id="fontcss"'],
  [R, '貼到螢幕邊緣', '#toasts{position:fixed;left:50%;bottom:calc(24px + var(--sb))', '#toasts{position:fixed;left:50%;bottom:24px'],
  [R, '貼到螢幕邊緣', '.top{position:sticky;top:0;z-index:15;gap:10px;margin:0 calc(var(--gx) * -1) 14px;padding:calc(8px + var(--st))', '.top{position:sticky;top:0;z-index:15;gap:10px;margin:0 calc(var(--gx) * -1) 14px;padding:8px'],
  [R, '加進 dialogBox()', "querySelectorAll('.imgview,.wwv,.jwv')", "querySelectorAll('.imgview,.wwv')"],
  [R, '要有 role="dialog"', '<div id="overlay"', '<div id="overlay" data-x', html => html.replace(/(<div id="overlay"[^>]*?) role="dialog"/, '$1')],
  [R, '新增事件類型時，這支測試', "    case 'freeze_buy': return", "    case 'pet': return e;\n    case 'freeze_buy': return"],
  [R, '要改 eventTitle()', "  if (e.type === 'group_focus') return `和隊友", "  if (e.type === 'group_x') return `和隊友"],
  [R, '要改 eventIcon()', "  if (e.type === 'party_quest') return '🧭';\n", ''],
  [R, '要改 compute()', "} else if (e.type === 'group_focus') {", "} else if (e.type === 'group_x') {"],
  [R, 'normalize()（inbox', "  if (type === 'freeze_buy') {", "  if (type === 'expense') return { ...raw, type };\n  if (type === 'freeze_buy') {"],
  [R, '只能鎖機記錄', "    if (logMode(h) === 'focus') throw new Error(", "    if (0) throw new Error("],
  [R, '緊急解鎖、送出', " || (e.type === 'focus' && e.result === 'aborted')", ''],
  [R, '獎勵跟金額無關', 'r = { xp: EXPENSE.xp, coins: EXPENSE.coins, tag', 'r = { xp: EXPENSE.xp, coins: EXPENSE.coins + (e.amount > 1000 ? 5 : 0), tag'],
  [R, '不算「有紀錄」', 'if (!e.quick) d.any = true;', 'd.any = true;'],
  [R, '不到字數不給分', 'if (w < WATCH.min) r.tag', 'if (w < 1) r.tag'],
  [R, 'state 多了新欄位', "importedLists: [], seen: {},\n", "importedLists: [], seen: {}, pets: [],\n"],
  [R, 'settings 的新欄位', fn('viewShop(S)'), fn('viewShop(S)') + '  if (state.settings.shopSort) S = { ...S };\n'],
  [R, '別台改的要收得到', '  if (bd) state.bundles = plus(bd, state.bundles);\n', ''], [R, '匯入備份要收得到', '    bundles: validBundles(newer.bundles) || state.bundles,\n', ''],
  [R, '保留本機的', '  if (bs) state.bosses = plus(bs, state.bosses);', '  state.bosses = plus(bs || [], state.bosses);'],
  [R, 'START_HABITS', '[...DEFAULT_HABITS, ...DEFAULT_REWARDS, ...START_REWARDS].map', '[...DEFAULT_HABITS, ...DEFAULT_REWARDS].map'],
  [R, '隊伍的資料（別人的資料）', '    importedLists: [...state.importedLists].sort(),', '    money: party.money, importedLists: [...state.importedLists].sort(),'],
  [R, '要給 since', "  body: [ { id: 'q_ex', ", "  body: [ { id: 'q_run', text: '跑步', ok: d => 0 }, { id: 'q_ex', "],
  [R, 'DEFAULT_HABITS、DEFAULT_REWARDS', "{ id: 'r-drama', name: '看一集劇',     icon: '📺', cost: 60 }", "{ id: 'r-drama', name: '看一集劇',     icon: '📺', cost: 70 }"],
  [R, '每日摘要', '    return { day: k, active: on,', '    return { day: k, spent: S.expense.months[k.slice(0, 7)], active: on,'],
  [R, '「分享 XP」', "share = state.settings.partyShare === 'xp'", 'share = true'],
  [R, 'saveParty() 不能存', 'const { exchange, replies, answers, wRows, deep, money, bal, ...keep }', 'const { exchange, replies, answers, wRows, deep, bal, ...keep }'],
  [R, '換帳號登入', '  state = migrate(hydrate(raw)); state.owner = uid;', '  state.owner = uid;'],
  [R, '資料夾是別的帳號', 'const folderMine = () => !fs.owner || !state.owner || fs.owner === state.owner;', 'const folderMine = () => true;'],
  [R, '就不能同步', 'if (!cloud.session || state.owner !== myUid()) return;', 'if (!cloud.session) return;'],
  [R, '不能等網路', '  await loadSession();\n', '  await loadSession(); if (cloud.session) syncNow();\n'],
  [R, '每一頁都要打得開', fn('viewWatch(S)'), fn('viewWatch(S)') + '  state.settings.tvs.length;\n'],
  [R, '經過 esc()', '<span class="hn">${esc(h.name)}</span>', '<span class="hn">${h.name}</span>'], [R, '經過 esc()', '你：${esc(qa.q.mine.body)}', '你：${qa.q.mine.body}'], [R, '經過 esc()', '<h2>${isCouple() ? \'💞 \' : \'\'}${esc(party.info.name)}</h2>', '<h2>${party.info.name}</h2>'],
  [R, '不要再加 opacity', '.dim{color:var(--chalk-dim)}', '.dim{color:var(--chalk-dim);opacity:.7}'],
  [R, '減少動態', 'animation-duration:.01ms!important;', ''],
  [R, '加進 FOLDS', "FOLDS = ['season', 'lc', 'heat', 'near']", "FOLDS = ['season', 'lc', 'heat']"],
  [R, 'TMDB 標示', '本 App 使用 TMDB API', '本 App 使用'],
  [R, '不能呼叫 lifeIndex()', fn('viewToday(S)'), fn('viewToday(S)') + '  lifeIndex();\n'],
  // 下面這些規則由各功能自己的測試擋
  ['habit-score', '以前的經驗值', "habitAt = (id, ts) => wasOf(id)?.find(x => tms(ts) < tms(x.t)) || habitsById[id]", 'habitAt = (id, ts) => habitsById[id]'],
  ['quest', '只做當天抽到的任務', "hadHabit = (id, day) => hadFrom(id, day) || day < (state.settings.goneHabits?.[id]?.d || '')", 'hadHabit = (id, day) => hadFrom(id, day)'],
  ['quest', '今天以前的獎勵完全不變', 'const codeOn = key => codeAt(c => c.d <= key)', 'const codeOn = key => codeAt(c => true)'],
  ['quick-diary', '寫好的字不會被蓋掉', '    } else { addEvent({ id, type: \'journal\'', "    } else { const qk = quickOf(d.day); if (qk) { state.events.splice(state.events.indexOf(qk), 1); } addEvent({ id: qk?.id || id, type: 'journal'"],
  ['simple', '契約留在畫面上', "if (simple) return { wk, n, fresh: '', shown,", "if (simple) return { wk, n, fresh: '', shown: [],"],
  ['couple-week', '不分開算', "    ${o.n ? `${parts.length ?", "    ${o.n ? `${o.journal.map(j => j.x.author).join() && `<p>你寫了 ${o.journal.filter(j => j.x.author === myUid()).length} 篇，小美 ${o.journal.filter(j => j.x.author !== myUid()).length} 篇</p>`}${parts.length ?"],
  ['couple-life', '只有一個人回答的不顯示', 'if (b) at(a.day).qa = { mine: a, theirs: b }; }', 'at(a.day).qa = { mine: a, theirs: b || { body: "" } }; }'],
  ['couple-money', '不會變成「沒花錢」', "if (e.type === 'expense') return e.cat ? `${ECATS", "if (e.type === 'expense') return e.amount ? `${ECATS"],
  ['photo', '雲端的檔案是加密的', "iv = rnd(12), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: jEnc.encode(name) }, jc.key, bytes));", 'iv = rnd(12), ct = new Uint8Array(bytes);'],
  ['search', '關鍵字沒有存起來', "  const terms = srTerms($('#srq').value),", "  lsSet('goal.lastSearch', $('#srq').value); const terms = srTerms($('#srq').value),"],
  ['search', '內容沒有變成 HTML', '`<mark>${esc(text.slice(i, j))}</mark>` : esc(text.slice(i, j))', '`<mark>${text.slice(i, j)}</mark>` : text.slice(i, j)'],
  ['away', '不會同時出現', '...(welcome ? [welcome] : [nudgeNote, cbNote])', '...[welcome, nudgeNote, cbNote]'],
  ['plain', '每一頁都沒有解題', "${!code ? '' : slot(6, fold('lc',", "${slot(6, fold('lc',"],
  ['offline-keyboard', '不會被登出', 'if (e.status === 400 || e.status === 401 || e.status === 403) { saveSession(null)', 'if (e) { saveSession(null)'],
  ['offline-keyboard', '焦點還在同一格', '  if (!dialogBox()) focusBack(fk);\n', ''],
  ['sync-two-devices', '晚到的上傳', '&& !row.data.undoAt) { sy.known', '&& false) { sy.known'],
  [R, '動 metaAt', 'function save() {\n', 'function save() {\n  state.metaAt = nowISO();\n'],
  ['life', '底部 5 個分頁', "ids: ['badges', 'shop', 'history', 'settings']", "ids: ['badges', 'history', 'settings']"],
];
const pick = process.argv[2] || '', list = M.filter(m => pick === 'features' ? m[0] !== R : pick === R ? m[0] === R : m.join().includes(pick)); let bad = 0, i = 0;
const run = (test, file) => new Promise(done => { const dir = mkdtempSync(tmpdir() + '/goal-prove-'); cpSync(root + '/sync', dir + '/sync', { recursive: true }); for (const f of ['version.json', 'sw.js', 'manifest.json']) cpSync(root + '/' + f, dir + '/' + f); cpSync(root + '/icons', dir + '/icons', { recursive: true }); writeFileSync(dir + '/index.html', file);
  let out = ''; const c = spawn('node', [`${dir}/sync/test/${test}-test.mjs`], { cwd: dir, timeout: 200000, env: { ...process.env, GIT_DIR: root + '/.git' } }); c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d); c.on('close', rc => { rmSync(dir, { recursive: true, force: true }); done({ rc, out }); }); });
async function worker() { for (; i < list.length;) { const [test, want, from, to, edit] = list[i++], n = html.split(from).length - 1, broken = edit ? edit(html) : html.replace(from, () => to), t = Date.now();
  if (!n || broken === html) { bad++; console.log(`壞了  ${test}：${want} → 找不到要改壞的那段程式：${from.trim().slice(0, 90)}`); continue; }
  const { rc, out } = await run(test, broken), got = out.split('\n').filter(l => l.startsWith('FAIL')), hit = rc !== 0 && got.some(l => l.includes(want)); if (!hit) bad++;
  console.log(`${hit ? '擋住了' : '沒擋住'} ${test}：${want}  ${Math.round((Date.now() - t) / 1000)} 秒${hit ? '' : `\n   結束代碼 ${rc}，FAIL：${got.join(' / ').slice(0, 400) || out.slice(-400)}`}`); } }
await Promise.all([worker(), worker(), worker()]);
console.log(`${list.length} 項，${bad} 項有問題`); process.exit(bad ? 1 : 0);
