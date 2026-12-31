// CLAUDE.md 裡測得到的規則，全部寫在這裡；沒過的時候，那一行就是規則本身和怎麼修。不連網路，約 10 秒。
// 用法：node sync/test/rules-test.mjs [index.html]   需要 playwright。加了新規則，要在 rules-prove.mjs 加一個「故意弄壞」的例子，確認真的擋得住。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8'), js = html.slice(html.indexOf('<script>')), lines = js.split('\n');
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '\n       → ' + JSON.stringify(i).slice(0, 700)}`); };
const none = (n, l) => ok(n, !l.length, l);
const at = (re, skip = () => false) => lines.filter(l => re.test(l) && !skip(l)).map(l => l.trim().slice(0, 140));
const UID = '11111111-1111-4111-8111-111111111111', U2 = '22222222-2222-4222-8222-222222222222', NOW = '2026-12-30T20:00:00+08:00', TK = '2026-12-30', TS = '2026-12-30T12:00:00+08:00';
const b = await chromium.launch(), errs = [];
async function open(init, arg, net = r => r.abort()) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW', serviceWorkers: 'block' });
  await ctx.clock.setFixedTime(new Date(NOW)); await ctx.route('**/*', r => r.request().url() === 'http://localhost:8765/' ? r.fulfill({ contentType: 'text/html', body: html }) : net(r));
  if (init) await ctx.addInitScript(init, arg);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto('http://localhost:8765/'); await p.waitForFunction(() => window.__goal && !booting); return p;
}
const session = uid => ({ access_token: 'x', refresh_token: 'r', expires_at: 4e9, email: 't@example.com', uid });

console.log('— 程式寫法');
const p = await open();
const code = await p.evaluate(names => { const o = {}; for (const k of names) { try { const f = eval(k); if (typeof f === 'function') o[k] = f.toString().replace(/(^|\s)\/\/\s.*$/gm, ''); } catch (e) { /* 不是最外層的函式 */ } } return o; },
  [...new Set([...js.matchAll(/^(?:async )?function (\w+)/gm), ...js.matchAll(/^(?:const|let) (\w+) =/gm), ...js.matchAll(/, (\w+) = (?:async )?(?:\([^()]*\)|\w+) =>/g)].map(m => m[1]))]);
const names = Object.keys(code), calls = new Map(), callsOf = f => { if (!calls.has(f)) calls.set(f, names.filter(n => n !== f && new RegExp(`(?<![\\w$.\\-]|data-act=")${n}(?![\\w$:=])`).test(code[f]))); return calls.get(f); };
const reach = f => { const via = { [f]: '' }, q = [f]; while (q.length) { const x = q.shift(); for (const n of callsOf(x)) if (!(n in via)) { via[n] = x; q.push(n); } } return via; };   // f 會間接用到的所有函式
const path = (via, t) => { const o = []; for (; t; t = via[t]) o.unshift(t); return o.join(' → '); };
const inFn = (re, allow) => names.filter(n => re.test(code[n]) && !allow.includes(n));
ok('（檢查本身）讀得到每一個函式', names.length > 600 && ['compute', 'coupleWeekPanel', 'codeTab'].every(n => code[n]), names.length);
{ const v = reach('compute'); none('compute() 不能看只影響畫面的設定（簡單模式、有沒有在寫題），不然切來切去分數會變', ['isSimple', 'codeTab', 'scholar'].filter(n => n in v).map(n => path(v, n))); }
none('「我們的時間軸」和每週回顧只能讀 party 物件，不能讀 state.events，私人內容才不會混進來', ['viewCoupleLife', 'coupleIndex', 'coupleCard', 'coupleWeek', 'coupleWeekPanel', 'coupleWeekNote'].flatMap(f => { const v = reach(f); return Object.keys(v).filter(n => /\bstate\.(events|unlocked)\b/.test(code[n])).map(n => path(v, n)); }));
none('mergeCloudRows()、mergeCloudMeta() 裡不能有 await，不然等待時的打卡會被蓋掉', ['mergeCloudRows', 'mergeCloudMeta'].filter(f => /^async|\bawait\b|\.then\(/.test(code[f])));
none('連網路一律用 netFetch() 或 sbRest()（連不上時的錯誤才有 e.net）', [...at(/(?<![\w.])fetch\(|XMLHttpRequest|sendBeacon|new WebSocket/, l => /^async function netFetch\(/.test(l) || l.includes('/auth/v1/logout`'))]);
none('網頁裡只能有公開的 publishable key；TMDB 的金鑰和網址只放在 Edge Function', at(/sb_secret_|service_role|TMDB_KEY\s*[:=]|api_key=|api\.themoviedb\.org/i)); ok('Supabase 用的是 publishable key', await p.evaluate(() => SB.key.startsWith('sb_publishable_')));
none('日期一律用 dayKey() / todayKey()，不要用原生 Date 的日期（一天從凌晨 4 點開始）', [...at(/new Date\(\)\.get(Date|Month|FullYear|Day)\(|toISOString\(\)\.(slice|substr|split)|toLocaleDateString|Date\.now\(\)\)\.get(Date|Month|FullYear|Day)\(/), ...at(/\bymd\(new Date\((Date\.now\(\)[^)]*)?\)\)/, l => /^const startCode/.test(l))]);
none('切分頁一律用 goTab(id)', at(/(?<![\w.\-])tab = '(?!today')/));
none('刪習慣一律用 dropHabit()，以前拿到的分數和任務才不會變', at(/state\.habits\.(splice|pop|shift)\(|state\.habits = state\.habits\.filter/, l => l === '  state.habits.splice(i, 1);' && code.dropHabit.includes(l.trim())));
none('程式不能直接改習慣的分數、上限、分類（設定頁會先呼叫 keepHabitWas()）', at(/\bh\.(xp|coins|dailyMax|cat) = /)); ok('設定頁改分數、上限、分類之前先呼叫 keepHabitWas()', /\['xp', 'coins', 'dailyMax', 'cat'\]\.includes\(f\)[^;]*keepHabitWas\(h\)/.test(js));
none('刪照片一律用 phDrop() 排隊，不能直接刪（要能復原）', inFn(/\bphErase\(/, ['phSweep'])); none('分享用的明文照片（<id>/s/）只有 phShare() 能寫', at(/phPut\(`[^`]*\/s\//, l => code.phShare.includes(l.trim())));
none('連結的 Goal 資料夾只給它自己的帳號讀寫：要先看 folderMine()', ['loadDataFile', 'writeDataFile', 'scanInbox'].filter(f => !/folderMine\(\)/.test(code[f])));
none('只有開 / 關的選項用 sw() 開關；checkbox 只留給多選（要有 value 或 data-gpick）', js.match(/<input type="checkbox"[^>]*>/g).filter(x => !/role="switch"|value="|data-gpick/.test(x) && !['<input type="checkbox" name="money">', '<input type="checkbox" name="doing" checked>'].includes(x)));   // 這兩個是以前就有的
none('下拉選單要有 class="in"', js.match(/<select[^>]*>/g).filter(x => !/class="in[ "]/.test(x)));
none('會動的東西要看 reducedMotion()', [...inFn(/\.animate\(|requestAnimationFrame\((?!playStamp)/, []).filter(n => !/reducedMotion\(\)/.test(code[n])), ...at(/behavior: ?['"]smooth|(?<!\? 'auto' : )'smooth'/)]);
none('音效用 chime()、震動用 haptic()', [...inFn(/navigator\.vibrate/, ['haptic']), ...inFn(/AudioContext/, ['chime'])]);
ok('字體載好才套用，不能擋畫面：<link> 要有 media="print" 和 onload', (html.match(/<link[^>]*fonts\.googleapis\.com\/css[^>]*>/g) || []).every(x => /media="print"/.test(x) && /onload="this\.media='all'"/.test(x)));

console.log('— 版面');
const css = await p.evaluate(() => { const out = [], walk = rs => { for (const r of rs) if (r.cssRules?.length && !r.selectorText) walk(r.cssRules); else if (r.style) out.push({ sel: r.selectorText, pos: r.style.position, top: r.style.top, bottom: r.style.bottom, css: r.cssText }); }; for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) { /* 外部字體 */ } } return out; });
const stuck = css.filter(r => ['fixed', 'sticky'].includes(r.pos) && !/pointer-events: none/.test(r.css) && r.sel !== '#splash'), zero = v => v === '0px' || v === '0', full = stuck.filter(r => r.pos === 'fixed' && zero(r.top) && zero(r.bottom));
ok('（檢查本身）找得到貼邊的東西', stuck.length >= 6 && full.length >= 3, stuck.map(r => r.sel));
none('貼到螢幕邊緣的東西要用 --st（上）、--sb（下）、--sx（左右）讓開狀態列、挖孔、手勢列', [...stuck.filter(r => (zero(r.top) && !r.css.includes('var(--st)')) || (r.bottom && !r.css.includes('var(--sb)')) || (full.includes(r) && !r.css.includes('var(--sx)'))).map(r => r.sel), ...at(/style="[^"]*position: ?(fixed|sticky)/)]);
none('全螢幕畫面要加進 dialogBox()，鍵盤才不會跑到後面', full.map(r => r.sel).filter(s => !/^#overlay$/.test(s) && !js.match(/^const dialogBox = .*$/m)[0].includes(s)));
none('全螢幕畫面要有 role="dialog"', full.map(r => r.sel).filter(s => s[0] === '#' ? !new RegExp(`id="${s.slice(1)}"[^>]*role="dialog"`).test(html) : !js.split(/createElement\(/).some(x => new RegExp(`className = '${s.slice(1)}[ ']`).test(x.slice(0, 400)) && /'role', 'dialog'/.test(x.slice(0, 400)))));

console.log('— 事件和設定');
const evil = '"><b class=pwn>x', J = { k: 'k1', iv: 'A'.repeat(16), ct: 'A'.repeat(40) };
// 每一種事件一個例子；from：誰會產生（ai = inbox、貼上也收得到，其他的 normalize() 要擋掉）
const EV = { leetcode: ['ai', { problem: { id: 1, slug: 'two-sum', title: evil, difficulty: 'easy', tags: ['array'] }, verdict: 'accepted' }], habit: ['ai', { habit: 'water' }], custom: ['ai', { title: evil, icon: '⭐', cat: 'life', xp: 5, coins: 3 }], restraint: ['ai', { boss: 'b1', amount: 50, note: evil }], relapse: ['ai', { boss: 'b1', note: evil }],
  contract_open: ['ai', { week: '2026-12-28', goal: { kind: 'habit', habit: 'water', target: 9 }, stake: 20, mult: 1.5 }], freeze_buy: ['ai', { cost: 150 }], redeem: ['web', { reward: { id: 'r1', name: evil, icon: '🎁', cost: 5 } }],
  chest_open: ['web', { day: TK }], cosmetic_buy: ['web', { cosmetic: '*', cost: 10 }], journal: ['web', { day: TK, words: 80, mood: 4, tags: ['家人'], enc: J }], couple: ['web', { id: `cp-share-${TK}`, act: 'share', day: TK }],
  watch: ['web', { day: TK, media: 'movie', title: evil, orig: evil, review: evil.repeat(3), words: 40, rating: 8 }], expense: ['web', { day: TK, amount: 120, cat: 'food', note: evil }], cheer: ['web', { from: evil }], gift_send: ['web', { to: evil, item: '*' }], gift: ['web', { from: evil, item: '*' }],
  group_focus: ['web', { room: UID, n: 2, minutes: 25, members: [evil, 'B'] }], witness_verdict: ['web', { contract: 'c1', verdict: 'ok', by: evil, note: evil }], party_reward: ['web', { party: UID, week: '2026-12-21', members: [evil] }], party_quest: ['web', { party: UID, week: '2026-12-21', quest: '*', members: [evil] }],
  focus: ['native', { kind: 'session', result: 'done', habit: 'water', minutes: 25, units: 1, reason: evil }], gate: ['native', { minutes: 10, app: evil, reason: evil }] };
const types = [...new Set([...code.validEvent.matchAll(/case '([a-z_]+)':/g)].map(m => m[1]))];
none('新增事件類型時，這支測試的 EV 也要加一個例子（下面的檢查才會跑到它）', types.filter(t => !EV[t])); ok('（檢查本身）EV 的類型 validEvent() 都認得', Object.keys(EV).every(t => types.includes(t)), Object.keys(EV).filter(t => !types.includes(t)));
const evs = await p.evaluate(([EV, TS]) => { const fix = { cosmetic_buy: { cosmetic: COSMETICS.find(c => c.price).id }, gift_send: { item: GIFTS[0].id, cost: GIFTS[0].cost }, gift: { item: GIFTS[0].id }, party_quest: { quest: PARTY_QUESTS[0].id } };
  return Object.entries(EV).map(([type, [, x]], i) => ({ id: 'e' + i, type, ts: TS, ...x, ...fix[type] })); }, [EV, TS]);
const ev1 = await p.evaluate(evs => { const o = { invalid: [], title: [], icon: [], compute: [], ai: [] }, src = compute.toString() + settleContracts + simulateBosses;
  state.bosses = [{ id: 'b1', name: '滑手機', icon: '📱', days: 7, money: false, createdAt: evs[0].ts }];
  for (const e of evs) { if (!validEvent(e)) o.invalid.push(e.type); if (e.type !== 'custom' && eventTitle({ ...e, title: undefined }) === '紀錄') o.title.push(e.type); if (e.type !== 'custom' && eventIcon({ ...e, icon: undefined }) === '⭐') o.icon.push(e.type); if (!src.includes(`'${e.type}'`)) o.compute.push(e.type);
    try { normalize({ ...e, id: undefined }, 'ai'); o.ai.push(e.type); } catch (x) { if (!/不支援/.test(x.message)) o.ai.push(e.type); } }
  return o; }, evs);
none('每一種事件的例子 validEvent() 都要收', ev1.invalid); none('新增事件類型要改 eventTitle()', ev1.title); none('新增事件類型要改 eventIcon()', ev1.icon); none('新增事件類型要改 compute()', ev1.compute);
none('只由網頁或手機原生端產生的事件，normalize()（inbox、AI、貼上）不能接受', ev1.ai.filter(t => EV[t][0] !== 'ai')); none('AI 可以記的類型，normalize() 要認得', Object.keys(EV).filter(t => EV[t][0] === 'ai' && !ev1.ai.includes(t)));
const own = await p.evaluate(TS => { const o = {}, h = { ...state.habits[0], id: 'fx', name: '寫作', log: 'focus' }; state.habits.push(h);
  const thr = f => { try { f(); return ''; } catch (e) { return e.message; } }; o.norm = thr(() => normalize({ type: 'habit', habit: 'fx' }, 'ai')); const n = state.events.length; logHabit('fx'); o.log = state.events.length - n; state.habits.pop();
  o.lock = ['session', 'curfew'].every(kind => locked({ type: 'focus', kind, result: 'aborted' })) && ['gift_send', 'witness_verdict'].every(type => locked({ type }));
  const run = list => { state.events = list; const S = compute(); return { per: list.map(e => S.per[e.id]), any: S.streak }; }, x = (id, e) => ({ id, ts: TS, day: '2026-12-30', ...e });
  o.exp = [run([x('a', { type: 'expense', amount: 0 })]), run([x('a', { type: 'expense', amount: 5, cat: 'food' })]), run([x('a', { type: 'expense', amount: 900000, cat: 'home' })])].map(r => [r.per[0].xp, r.per[0].coins].join());
  o.any = [['expense', { amount: 5, cat: 'food' }], ['watch', { media: 'movie', title: 'x', review: 'x', words: 99 }], ['couple', { act: 'share' }], ['journal', { quick: 1, words: 0, mood: 3 }]].filter(([type, e]) => run([x('a', { type, ...e })]).any).map(e => e[0]);
  o.tiny = run([x('a', { type: 'watch', media: 'movie', title: 'x', review: 'x', words: WATCH.min - 1 })]).per[0].xp; state.events = []; return o; }, TS);
ok('只能鎖機記錄的習慣，normalize() 和 logHabit() 都要擋', /鎖機/.test(own.norm) && own.log === 0, own); ok('緊急解鎖、送出的禮物、見證結果不能刪（locked()）', own.lock);
ok('記帳的獎勵跟金額無關，記「沒花錢」也一樣', new Set(own.exp).size === 1 && own.exp[0] !== '0,0', own.exp); none('記帳、影劇、情侶獎勵、只記心情的都不算「有紀錄」（不影響連續天數）', own.any); ok('影劇心得不到字數不給分', own.tiny === 0);

const localOnly = ['version', 'seedVersion', 'updatedAt', 'events', 'deleted', 'metaAt'];
const meta = await p.evaluate(([localOnly, src]) => { const o = {}, S = { dayStartHour: 5, sound: false, haptics: false, goneHabits: { water: { d: '2026-12-01', w: '2026-11-30' } }, codeDays: [{ d: '2026-12-01', on: true }], simple: true, habitWas: { water: [{ t: '2026-12-01T00:00:00.000Z', xp: 1, coins: 1, dailyMax: 2, cat: 'health', name: '水', icon: '💧' }] },
    widgetHabits: ['water'], birthday: '03-04', partyShare: 'xp', coupleMood: false, theme: COSMETICS.find(c => c.price).id, budget: 9000, guard: validGuard({ curfew: { on: true } }) };
  const X = { habits: [{ id: 'mine', name: '我的', icon: '🌱', cat: 'life', xp: 3, coins: 2, dailyMax: 4 }], rewards: [{ id: 'rm', name: '我的', icon: '🍰', cost: 7 }], bosses: [{ id: 'b9', name: 'B', icon: '👹', days: 7, money: true, createdAt: '2026-12-01T00:00:00+08:00' }], bundles: [{ id: 'u', name: 'P', icon: '🎧', habit: 'mine' }],
    problems: { p1: { id: 1, slug: 'p1', title: 'P', difficulty: 'easy', tags: [], note: '', starred: true, doing: false, removed: false, updatedAt: '2026-12-01T00:00:00Z' } }, unlocked: { [ACH[0].id]: '2026-12-01T00:00:00.000Z' }, importedLists: ['l1'], seen: { intro: 2 }, settings: S,
    jkey: { v: 1, kid: 'k1', it: JOURNAL.iter, created: '2026-12-01T00:00:00.000Z', at: '2026-12-01T00:00:00.000Z', pw: { s: 'A'.repeat(24), iv: 'A'.repeat(16), ct: 'A'.repeat(64) }, rc: { s: 'A'.repeat(24), iv: 'A'.repeat(16), ct: 'A'.repeat(64) } } };
  const fresh = () => { state = migrate(freshState()); state.metaAt = '2026-12-01T00:00:00+08:00'; }, eq = (a, b) => canon(JSON.parse(JSON.stringify(a ?? null))) === canon(JSON.parse(JSON.stringify(b ?? null)));
  fresh(); const pay = Object.keys(metaPayload()); o.unsent = Object.keys(state).filter(k => !localOnly.includes(k) && !pay.includes(k)); o.noSample = pay.filter(k => k !== 'metaAt' && !(k in X));
  o.setUsed = [...new Set([...src.matchAll(/state\.settings\??\.(\w+)/g)].map(m => m[1]))].filter(k => k !== 'code' && !new RegExp(`out\\.${k} = `).test(validSettings.toString())); o.setNoSample = [...new Set([...validSettings.toString().matchAll(/out\.(\w+) = /g)].map(m => m[1]))].filter(k => k !== 'hideLinkTip' && !(k in S));
  const remote = { ...structuredClone(X), metaAt: '2026-12-20T00:00:00+08:00' }, lost = () => pay.filter(k => k in X && k !== 'settings' && !(k === 'jkey' ? state.jkey?.kid === 'k1' : k === 'problems' ? state.problems.p1?.starred : k === 'seen' ? state.seen.intro === 2 : eq(state[k], X[k]))).concat(Object.keys(S).filter(k => !eq(state.settings[k], S[k])).map(k => 'settings.' + k));
  fresh(); mergeCloudMeta(structuredClone(remote), false); o.pull = lost(); fresh(); mergeState({ ...structuredClone(remote), seedVersion: SEED_VERSION, events: [], deleted: [] }); o.backup = lost();
  o.back = {}; for (const [n, f] of [['pull', r => mergeCloudMeta(r, false)], ['backup', r => mergeState({ ...r, seedVersion: SEED_VERSION, events: [], deleted: [] })]]) { fresh(); mergeCloudMeta(structuredClone(remote), false); f({ settings: {}, metaAt: '2026-12-25T00:00:00+08:00' }); o.back[n] = lost(); }   // 舊版 App 推上來的什麼欄位都缺
  fresh(); mergeCloudMeta({ habits: X.habits, rewards: X.rewards, settings: {}, metaAt: '2026-12-01T00:00:00Z' }, true); o.first = [...state.habits, ...state.rewards].map(x => x.id).filter(x => x !== 'mine' && x !== 'rm');
  o.partyIn = ['party', 'exchange', 'money', 'wRows'].filter(k => k in state || pay.includes(k)); return o; }, [localOnly, js]);
none('state 多了新欄位：要加進 metaPayload()（或確定只留在這台裝置，加進這裡的 localOnly）', meta.unsent); none('metaPayload() 多了新欄位：這裡的 X 也要加一個例子', meta.noSample);
none('settings 的新欄位要在 validSettings() 檢查，不然同步時會不見', meta.setUsed); none('validSettings() 多了新欄位：這裡的 S 也要加一個例子', meta.setNoSample);
none('設定欄位要加進 mergeCloudMeta()：別台改的要收得到', meta.pull); none('設定欄位要加進 mergeState()：匯入備份要收得到', meta.backup); none('舊版 App 推上來的設定缺欄位時，要保留本機的', [...meta.back.pull, ...meta.back.backup.map(x => '備份 ' + x)]);
none('新裝置登入舊帳號，START_HABITS / START_REWARDS 不能多出來：id 要跟 DEFAULT_* 一樣，或加進 mergeCloudMeta() 的 own', meta.first); none('隊伍的資料（別人的資料）不能進 state 和 goal_meta', meta.partyIn);
const quest = await p.evaluate(() => { const old = ['q_lc1', 'q_ex', 'q_water', 'q_walk', 'q_bed', 'q_paper', 'q_write', 'q_exp', 'q_bass', 'q_chess', 'q_journal', 'q_read', 'q_study', 'q_language', 'q_music', 'q_craft', 'q_spend', 'q_tidy', 'q_cook', 'q_family', 'q_veggie', 'q_calm'];
  return { now: Object.values(QUEST_POOL).flat().filter(q => !old.includes(q.id) && !q.since).map(q => q.id), gone: old.filter(id => !Object.values(QUEST_POOL).flat().some(q => q.id === id)), def: hashStr(listSig(DEFAULT_HABITS)) + ',' + hashStr(listSig(DEFAULT_REWARDS)) }; });
ok('DEFAULT_HABITS、DEFAULT_REWARDS 不能改內容（freshen() 靠它認出沒動過的舊帳號）；給新的人改 START_HABITS / START_REWARDS', quest.def === '1272454965,384051020', quest.def);
none('每日任務加新任務要給 since，不然以前的任務會換掉、寶箱失效', quest.now); none('每日任務不能直接拿掉舊的（以前的日子會變）', quest.gone);

console.log('— 隱私和帳號');
const priv = await p.evaluate(([evs, UID, U2]) => { const o = {}; state = migrate(freshState()); state.events = evs.concat({ id: 'j2', type: 'journal', ts: evs[0].ts, day: '2026-12-30', words: 60, mood: 2, tags: ['SECRET'], enc: evs.find(e => e.type === 'journal').enc }); state.settings.partyShare = 'xp';
  const rows = partyDayRows(compute(), true, true); o.keys = [...new Set(rows.flatMap(Object.keys))].filter(k => !['day', 'active', 'cats', 'xp', 'streak', 'mood'].includes(k)); o.txt = JSON.stringify(rows).match(/pwn|SECRET|120|"food"/)?.[0] || ''; o.basic = (state.settings.partyShare = 'basic', partyDayRows(compute(), true, false).some(r => r.xp != null || r.streak != null || r.mood));
  party.raw = Object.fromEntries(['exchange', 'replies', 'answers', 'wRows', 'deep', 'money', 'bal'].map(k => [k, [{ body: 'HIS-' + k }]])); saveParty(); o.saved = Object.keys(localStorage).map(k => localStorage[k]).join().match(/HIS-\w+/g) || []; party.raw = null; localStorage.clear();
  state = migrate(freshState()); state.owner = UID; state.events = [{ id: 'mineA', type: 'habit', habit: 'water', ts: evs[0].ts }]; bindAccount(U2, 'b@x.tw', 'login'); o.other = state.events.map(e => e.id); o.owner = state.owner === U2; state.events.push({ id: 'mineB', type: 'habit', habit: 'water', ts: evs[0].ts });
  bindAccount(UID, 'a@x.tw', 'login'); o.again = state.events.map(e => e.id).join(); fs.owner = U2; o.folder = folderMine(); fs.owner = ''; return o; }, [evs, UID, U2]);
none('隊友看得到的每日摘要（partyDayRows()）只能有日期、分類、XP、連續天數、心情；日記、金額、備註都不能放', [...priv.keys, priv.txt].filter(Boolean)); ok('沒有選「分享 XP」就不能傳 XP 和連續天數', !priv.basic);
none('對方的日記、回覆、答案、心得、明細只放記憶體，saveParty() 不能存', priv.saved); ok('換帳號登入：上一個人的紀錄收起來，換回來還在', !priv.other.length && priv.owner && priv.again === 'mineA', priv); ok('資料夾是別的帳號的就不能讀寫', priv.folder === false);
const sent = await p.evaluate(async ([s, U2]) => { let n = 0; const f = window.fetch; window.fetch = (...a) => { n++; return f(...a); }; cloud.session = { ...s, uid: U2 }; await syncNow(true); const r = n; cloud.session = null; window.fetch = f; return r; }, [session(U2), U2]);
ok('本機紀錄不是登入的這個帳號的，就不能同步', sent === 0, sent); await p.context().close();

console.log('— 每一頁：外面來的字、舊資料、啟動');
const boot = await open(([s, ev]) => { localStorage.setItem('goal.sb', JSON.stringify(s)); localStorage.setItem('goal.v1', JSON.stringify({ owner: s.uid, events: ev, settings: {} })); window.early = []; const f = window.fetch; window.fetch = (...a) => { if (document.querySelector('#splash:not(.out)')) early.push(String(a[0]).split('?')[0]); return f(...a); }; }, [session(UID), evs], r => /supabase/.test(r.request().url()) ? 0 : r.abort());   // 雲端一直不回應
none('啟動畫面還在的時候不能等網路：要連網路的放在 reveal() 之後，不要放進 bootLocal()', await boot.evaluate(() => early)); await boot.context().close();
{ const at0 = '2026-12-01T00:00:00+08:00', m = await open(([ev, at0]) => localStorage.setItem('goal.v1', JSON.stringify({ events: ev, settings: { dayStartHour: 4 }, seedVersion: 3, metaAt: at0 })), [evs, at0]);
  const t = await m.evaluate(async () => { logHabit('water'); addEvent({ id: 'n1', type: 'expense', ts: nowISO(), day: todayKey(), amount: 0 }); commit(); removeEvent('n1'); for (const t of TABS) goTab(t.id); render(QUIET); return state.metaAt; }); ok('只有使用者真的改設定才能動 metaAt（touchMeta()）；開機、打卡、換頁都不行，不然會蓋掉別台改的設定', t === at0, t); await m.context().close(); }
const x = await open(ev => localStorage.setItem('goal.v1', JSON.stringify({ events: ev })), evs);   // 只有 events 的舊資料，缺全部的新欄位
const TAB = await x.evaluate(() => TABS.map(t => t.id)), sees = () => x.evaluate(() => { closeCelebration(true); const o = [], v = $('#view'); if (v.innerText.includes('這一頁顯示不出來')) o.push('打不開：' + v.innerText.slice(0, 120)); if (v.innerText.trim().length < 20) o.push('空白');
  const w = document.querySelector('.pwn'); if (w) { o.push('沒有 esc()：' + (w.closest('section,article,li,.note') || w.parentElement).outerHTML.slice(0, 260)); document.querySelectorAll('.pwn').forEach(e => e.remove()); } return o; });
const bad = [], lookAt = async n => bad.push(...(await sees()).map(m => `${n}：${m}`));
for (const t of TAB) { await x.evaluate(t => goTab(t), t); await lookAt('舊資料 ' + t); } none('只有 events 的舊資料，每一頁都要打得開', bad.splice(0));
await x.evaluate(([evil, UID, U2, TS, TK]) => {   // 直接放進 state（不經過 validXxx），看 esc() 有沒有漏
  Object.assign(state.settings, { codeDays: [{ d: '2026-01-01', on: true }], hideLinkTip: true }); state.habits.push({ id: 'e"v', name: evil, icon: evil, cat: 'life', xp: 1, coins: 1, dailyMax: 3 }); state.rewards.push({ id: 'r"v', name: evil, icon: evil, cost: 1 }); state.bosses = [{ id: 'b1', name: evil, icon: evil, days: 7, money: true, createdAt: '2026-12-01T00:00:00+08:00' }]; state.bundles = [{ id: 'u1', name: evil, icon: evil, habit: 'water' }];
  state.problems = { p1: { id: 5, slug: 'p1', title: evil, difficulty: 'easy', tags: [evil], note: evil, starred: true, doing: true } }; state.importedLists = [evil]; state.events.push({ id: 'z1', type: 'expense', ts: TS, day: TK, amount: 5, cat: 'food', note: evil });
  window.pt = kind => { cloud.session = { uid: UID, access_token: 'x', expires_at: 4e9, email: evil }; const u = i => `${String(i).repeat(8)}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, w = { user_id: U2, media: 'movie', tmdb: 7, season: 0, title: evil, year: 2020, poster: null, day: TK, created_at: TS };
    applyParty({ party: { id: u(1), name: evil, invite_code: 'ABCD2345' }, members: [{ user_id: UID, display_name: evil, joined_at: '2026-12-01T00:00:00Z' }, { user_id: U2, display_name: evil, joined_at: '2026-12-01T00:00:00Z' }], v2: true, v3: true, v4: true, v5: true, v6: true, kind: { kind, since: '2025-12-30' }, deep: true,
      nudges: [{ id: u(2), from_user: U2, to_user: UID, day: TK, created_at: TS }], witness: [{ owner: U2, witness: UID, contract_id: 'c1', week: '2026-12-28', goal_text: evil, target: 3, count: 1, status: 'active' }], msgs: [{ id: u(3), from_user: U2, body: evil, created_at: TS }], rooms: [{ id: u(4), host: U2, minutes: 25, status: 'open', created_at: TS }], roomMembers: [{ room_id: u(4), user_id: U2, habit: evil, state: 'ready' }, { room_id: u(4), user_id: UID, habit: evil, state: 'ready' }],
      exchange: [{ id: u(5), author: U2, entry_id: 'x1', day: TK, mood: 5, title: evil, body: evil, created_at: TS }], replies: [{ id: u(6), entry: u(5), author: U2, body: evil, created_at: TS }], answers: [UID, U2].map(x => ({ user_id: x, day: TK, qid: 1, body: evil })), wTitles: [w], wRows: [{ ...w, rating: 8, review: evil }, { ...w, user_id: UID, rating: 8, review: evil }], wList: [{ id: u(7), added_by: U2, media: 'movie', tmdb: 9, title: evil, created_at: TS }],
      money: [{ id: u(8), author: U2, entry_id: 'm1', kind: 'spend', day: TK, payer: U2, other: UID, amount: 100, owed: 50, cat: 'food', note: evil, created_at: TS }], bal: [{ other: U2, balance: 50 }] }); party.status = 'in'; party.error = evil; partyUI.chatOpen = true; partyUI.draft = evil; partyRep.open = true; foldSet(FOLDS, true); }; }, [evil, UID, U2, TS, TK]);
const vis = { dim: [] }, folds = new Set();
for (const kind of ['', 'friends', 'couple']) { await x.evaluate(k => { if (k) pt(k); }, kind); for (const t of TAB) { await x.evaluate(t => goTab(t), t); await lookAt(`${kind || '沒有隊伍'} ${t}`);
  if (kind === 'friends') continue; const r = await x.evaluate(() => { const o = { dim: [], folds: [...document.querySelectorAll('[data-fold]')].map(e => e.dataset.fold) }, all = [...document.querySelectorAll('#view *,#hdr *,#tabs *')], dim = getComputedStyle(Object.assign(document.body.appendChild(document.createElement('i')), { className: 'dim', id: 'dimprobe' })).color; $('#dimprobe').remove();
    for (const e of all) { const s = getComputedStyle(e); if (s.color !== dim || !e.getClientRects().length || e.closest(':disabled,[aria-hidden=true]') || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue; let q = 1; for (let y = e; y; y = y.parentElement) q *= +getComputedStyle(y).opacity; if (q < 1) o.dim.push(e.outerHTML.slice(0, 120)); } return o; });
  vis.dim.push(...r.dim); r.folds.forEach(f => folds.add(f)); } }
for (const v of ['ex', 'us']) { await x.evaluate(v => { if (v === 'ex') { jf.view = 'ex'; goTab('journal'); } else { cpLifeOpen(true); goTab('life'); } }, v); await lookAt('情侶 ' + v); }
for (const [n, f] of [['搜尋', () => { srOpen(); const i = $('#srq'); i.value = 'pwn'; srRun(); }], ['寫影劇心得', () => { wwClose(); wwOpen(); }], ['記帳', () => { wwClose(); spOpen(); }], ['編輯心得', () => { wwClose(); goTab('watch'); document.querySelector('[data-act=wwedit]')?.click(); }]]) { await x.evaluate(`(${f})()`); await x.waitForTimeout(60); await lookAt(n); }
none('畫面上的文字都要經過 esc()，外面來的字不能變成 HTML', bad); none('次要文字用 --chalk-dim 就好，不要再加 opacity（對比會低於 4.5）', [...new Set(vis.dim)]); ok('系統設定「減少動態」時，CSS 動畫要停下來', await x.evaluate(() => { const e = document.body.appendChild(document.createElement('i')); e.style.cssText = 'animation:spout 3s;transition:all 3s'; const s = getComputedStyle(e), r = parseFloat(s.animationDuration) <= .001 && parseFloat(s.transitionDuration) <= .001; e.remove(); return r; }));
none('fold() 的新 key 要加進 FOLDS，「全部展開」才管得到', await x.evaluate(f => f.filter(k => !FOLDS.includes(k)), [...folds])); ok('（檢查本身）看得到收合面板', folds.size >= 3, [...folds]);
await x.evaluate(() => { wwClose(); goTab('watch'); }); ok('影劇頁要保留 TMDB 標示（使用條款要求）', /TMDB API/.test(await x.innerText('#view')) && await x.locator('.tmdbc svg').count() > 0);
{ const n = { n: 0 }; n.n = await x.evaluate(() => { let n = 0; const f = lifeIndex; lifeIndex = () => { n++; return f(); }; goTab('today'); lifeIndex = f; return n; }); ok('「今天」頁不能呼叫 lifeIndex()（會整理全部紀錄，變慢），回憶用 memIndex()', n.n === 0, n); }
none('沒有 JS 錯誤', errs); console.log(`${pass} 項通過，${fail} 項失敗`); await b.close(); process.exit(fail ? 1 : 0);
