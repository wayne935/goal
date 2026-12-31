// 發佈規則（見 CLAUDE.md）：版本號有沒有一起改、私人檔案有沒有混進 repo。用法：node sync/test/release-check.mjs [要比的 commit，預設 origin/main]
import { readFileSync, existsSync } from 'node:fs';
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
const base = git('merge-base', process.argv[2] || 'origin/main', 'HEAD').trim(), changed = git('diff', '--name-only', base).split('\n').filter(Boolean), old = f => git('show', `${base}:${f}`);
if (changed.includes(WEB)) ok('改了 index.html，APP_BUILD 有加', b > build(old(WEB)), `還是 ${b}`);
if (changed.some(f => f.startsWith(NATIVE))) ok('改了原生程式，NATIVE_VERSION 有加', n > native(old(JAVA)), `還是 ${n}`);
console.log(`${pass} 項通過，${fail} 項失敗`); process.exit(fail ? 1 : 0);
