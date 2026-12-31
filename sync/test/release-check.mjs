// 發佈規則（見 CLAUDE.md）：版本號有沒有一起改、私人檔案有沒有混進 repo。用法：node sync/test/release-check.mjs [要比的 commit，預設 origin/main]
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), git = (...a) => execFileSync('git', a, { cwd: root, maxBuffer: 1e8 }).toString(), read = f => readFileSync(root + f, 'utf8');
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + i}`); };
const WEB = 'index.html', JAVA = 'android-app/android/app/src/main/java/com/wayne/goal/GoalUpdater.java', NATIVE = 'android-app/android/app/src/main/';
const build = s => Number(s.match(/const APP_BUILD = (\d+);/)?.[1]), native = s => Number(s.match(/NATIVE_VERSION\s*=\s*(\d+)/)?.[1]);
const v = JSON.parse(read('version.json')), b = build(read(WEB)), n = native(read(JAVA));
ok('version.json 的 build 跟 APP_BUILD 一樣', b > 0 && v.build === b, `${v.build} / ${b}`);
ok('minNative 沒有超過 NATIVE_VERSION', n > 0 && v.minNative <= n, `${v.minNative} / ${n}`);   // 可以比較小：還沒重新安裝的手機照常更新
ok('version.json 列的檔案都在', v.files.every(f => existsSync(root + f)), v.files.filter(f => !existsSync(root + f)).join(' '));
const priv = git('ls-files').split('\n').filter(f => /^data\/|(^|\/)\.env|\.env$|(^|\/)env\.txt$|\.(keystore|jks)$/.test(f) || (f.startsWith('inbox/') && f !== 'inbox/_example.json'));
ok('沒有私人檔案', !priv.length, priv.join(' '));
const sqlList = read('sync/test/run-sql-tests.sh').match(/^for v in (.*); do$/m)?.[1].split(' ') || [], sqlNew = readdirSync(root + 'sync/test').map(f => f.match(/^run-(party.*)-test\.sh$/)?.[1]).filter(v => v && !sqlList.includes(v));
ok('每一支 SQL 測試都在 run-sql-tests.sh 的清單裡', !sqlNew.length, sqlNew.join(' '));
const base = git('merge-base', process.argv[2] || 'origin/main', 'HEAD').trim(), changed = git('diff', '--name-only', base).split('\n').filter(Boolean), old = f => git('show', `${base}:${f}`);
if (changed.includes(WEB)) { ok('改了 index.html，APP_BUILD 有加', b > build(old(WEB)), `還是 ${b}`); ok('ROADMAP.md 的執行紀錄有寫這個 build', read('ROADMAP.md').split('## 三、執行紀錄')[1]?.match(new RegExp(`build ${b}(?!\\d)`)), `在「執行紀錄」最上面加一行：日期 + build ${b}：一句話`); }
if (changed.some(f => f.startsWith(NATIVE))) ok('改了原生程式，NATIVE_VERSION 有加', n > native(old(JAVA)), `還是 ${n}`);
console.log(`${pass} 項通過，${fail} 項失敗`); process.exit(fail ? 1 : 0);
