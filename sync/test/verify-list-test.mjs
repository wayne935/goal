// 驗收清單（verify/features.md）有沒有跟上：網頁裡每一個按鈕、表單、選項都要寫在某個功能的「涵蓋」裡，漏掉就失敗。用法：node sync/test/verify-list-test.mjs   不需要瀏覽器
import { readFileSync } from 'node:fs';
const rd = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8'), html = rd('index.html'), md = rd('verify/features.md');
let fail = 0; const ok = (n, bad) => { if (bad.length) fail++; console.log(`${bad.length ? 'FAIL' : 'ok  '} ${n}${bad.length ? '：' + bad.join('、') : ''}`); };
const all = (re, s = html) => [...s.matchAll(re)].map(m => m[1]), uniq = l => [...new Set(l)].sort();
// 按鈕（data-act）、送出的表單、會改設定的選項
const NOT = ['settings'];   // 分頁名稱，不是操作
const used = uniq([...all(/(?<!\.)\bact === '([\w-]+)'/g), ...all(/\bdata-act="([\w-]+)"/g), ...all(/\bf\.id === '([\w-]+)'/g), ...all(/\bf\.classList\.contains\('([\w-]+)'\)/g), ...all(/\bt\.(?:id|name) === '([\w-]+)'/g)]).filter(x => !NOT.includes(x));
const parts = md.split(/^### /m).slice(1).map(s => ({ id: s.match(/^([a-z0-9-]+)/)?.[1], s })), listed = parts.flatMap(p => all(/`([\w-]+)`/g, (p.s.match(/^- 涵蓋：.*$/m) || [''])[0]));
ok(`看到 ${used.length} 個可以操作的東西（太少代表檢查方式失效了）`, used.length < 150 ? [String(used.length)] : []);
ok('每一個都寫在驗收清單裡；新的功能請在 verify/features.md 加一段', used.filter(x => !listed.includes(x)));
ok('清單裡沒有已經拿掉的東西', uniq(listed).filter(x => !used.includes(x)));
ok('每個功能都有代號、怎麼操作、應該看到、涵蓋', parts.filter(p => !p.id || !/^- 操作：\S/m.test(p.s) || !/^- 應該：\S/m.test(p.s) || !/^- 涵蓋：/m.test(p.s)).map(p => p.id || p.s.slice(0, 20)));
ok('代號沒有重複', uniq(parts.map(p => p.id)).length === parts.length ? [] : ['有重複']);
ok('每個分頁都有人驗', all(/\{ id: '(\w+)',\s+name: '[^']+',\s+icon/g, html.slice(html.indexOf('const TABS = ['), html.indexOf('const TABS = [') + 1200)).filter(t => !new RegExp(`分頁 ${t}\\b`).test(md)));
process.exit(fail ? 1 : 0);
