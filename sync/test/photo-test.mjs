// 日記照片（build 43）：兩個帳號、A 有兩台裝置、假的 Supabase 和 Storage（照 party-v7.sql 的規則）。不連網路。用法：node sync/test/photo-test.mjs   需要 playwright。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../index.html', import.meta.url)), 'utf8'), shots = process.env.SHOTS;
let pass = 0, fail = 0; const ok = (n, c, i = '') => { c ? pass++ : fail++; console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${c ? '' : '  ' + JSON.stringify(i)}`); };
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', P = '99999999-9999-4999-8999-999999999999';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, prefer, x-upsert, cache-control', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE' };
const db = { ev: { [A]: new Map(), [B]: new Map() }, meta: {}, ex: [], files: new Map() }, log = []; let ready = false, lose = 0, clock = 0;
const stamp = () => new Date(Date.UTC(2026, 11, 29, 0, 0, 0, ++clock)).toISOString();
const b64 = u => 'x.' + Buffer.from(JSON.stringify({ sub: u })).toString('base64') + '.x';
const mayRead = (me, path) => { const [u, w, f] = path.split('/'); return u === me || (w === 's' && db.ex.some(x => x.author === u && (x.photos || []).includes(f.split('.')[0]))); };
async function handle(route, me) {
  const req = route.request(), u = new URL(req.url()), m = req.method(), q = u.searchParams, json = (b, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(b) });
  if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS });
  if (u.pathname.startsWith('/storage/')) {
    const path = u.pathname.replace('/storage/v1/object/goal-photos', '').slice(1); log.push({ me, m, path });
    if (m === 'POST') {
      const body = req.postDataBuffer(), type = req.headers()['content-type'];
      if (!ready || !new RegExp(`^${me}/[ds]/p[0-9a-f]{24}\\.[sl]$`).test(path) || !['application/octet-stream', 'image/jpeg'].includes(type) || body.length > 2097152) return json({ statusCode: '403', error: 'Unauthorized' }, 400);
      if (db.files.has(path)) return json({ statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }, 400);
      db.files.set(path, { body, type }); if (lose) { lose--; return route.abort(); } return json({ Key: path });
    }
    if (m === 'DELETE') { for (const p of req.postDataJSON().prefixes) if (p.startsWith(me + '/')) db.files.delete(p); return json([]); }
    const f = db.files.get(path); return f && mayRead(me, path) ? route.fulfill({ status: 200, headers: CORS, contentType: f.type, body: f.body }) : json({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 400);
  }
  const t = u.pathname.split('/').pop(), eq = k => (q.get(k) || '').replace(/^eq\./, ''); if (m !== 'GET') log.push({ me, m, t, body: req.postData() || '' });
  if (t === 'goal_photos_ready') return ready ? json(true) : json({ code: 'PGRST202', message: 'no function' }, 404);
  if (t === 'goal_events') {
    if (m === 'POST') { for (const r of req.postDataJSON()) db.ev[me].set(r.id, { ...r, updated_at: stamp() }); return json(null); }
    let r = [...db.ev[me].values()]; const gt = (q.get('id') || '').replace(/^gt\./, ''), ut = (q.get('updated_at') || '').replace(/^gt\./, '');
    if ((q.get('order') || '').startsWith('updated_at.desc')) return json(r.sort((a, b) => a.updated_at < b.updated_at ? 1 : -1).slice(0, 1));
    if (gt) r = r.filter(x => x.id > gt); if (ut) r = r.filter(x => x.updated_at > ut); return json(r.sort((a, b) => a.id < b.id ? -1 : 1));
  }
  if (t === 'goal_meta') { if (m === 'POST') { db.meta[me] = { data: req.postDataJSON().data, updated_at: stamp() }; return json(null); } return json(db.meta[me] ? [db.meta[me]] : []); }
  if (t === 'goal_parties') return json([{ id: P, name: '我們', invite_code: 'ABCDEFGH', kind: 'couple', since: '2025-12-29' }]);
  if (t === 'goal_party_members') return json([{ user_id: A, display_name: '小威', joined_at: '2026-01-01T00:00:00Z' }, { user_id: B, display_name: '小美', joined_at: '2026-01-02T00:00:00Z' }]);
  if (t === 'goal_exchange') {
    if (m === 'POST') { const r = req.postDataJSON(), old = db.ex.find(x => x.author === me && x.entry_id === r.entry_id); if (r.photos && !ready) return json({ code: '42703' }, 400);
      old ? Object.assign(old, r, { updated_at: stamp() }) : db.ex.push({ photos: [], ...r, id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(++clock).padStart(12, '0')}`, author: me, created_at: stamp(), updated_at: stamp() }); return json(null); }
    if (m === 'DELETE') { db.ex = db.ex.filter(x => !(x.author === me && x.entry_id === eq('entry_id'))); return json(null); }
    if ((q.get('select') || '').includes('photos') && !ready) return json({ code: '42703' }, 400);
    return json(db.ex.filter(x => !q.get('author') || x.author === eq('author')));
  }
  return json(m === 'GET' ? [] : null);
}
const browser = await chromium.launch(), errs = [];
async function device(me) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await ctx.route('**/*', r => { const h = new URL(r.request().url()).host; return h === 'goal.test' ? r.fulfill({ contentType: 'text/html', body: html }) : h.endsWith('supabase.co') && !ctx.cut ? handle(r, me) : r.abort(); });
  await ctx.addInitScript(([s, st]) => { if (localStorage.getItem('goal.sb')) return; localStorage.setItem('goal.sb', JSON.stringify(s)); localStorage.setItem('goal.v1', JSON.stringify(st)); },
    [{ access_token: b64(me), refresh_token: 'r', expires_at: 4e9, email: 'test@example.com', uid: me }, { owner: me, events: [], settings: { hideLinkTip: true, simple: false }, seen: { intro: 1 } }]);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (/Content Security/.test(m.text()) && /img|blob/.test(m.text())) errs.push(m.text()); }); p.offline = async v => { ctx.cut = v; await ctx.setOffline(v); };   /* 攔截的請求不受 setOffline 影響，要自己擋 */
  p.idle = () => p.waitForFunction(() => window.__goal && !booting && !party.busy && !cloud.busy, null, { timeout: 15000 });
  p.clear = () => p.evaluate(() => { celebrations.length = 0; closeCelebration(true); });
  p.sync = async () => { await p.idle(); await p.evaluate(async () => { await syncNow(true); }); await p.idle(); await p.evaluate(async () => { await syncParty(); await phSync(); }); await p.idle(); await p.clear(); };
  await p.goto('https://goal.test/'); await p.waitForFunction(() => window.__goal && !booting && isCouple()); await p.idle(); await p.clear(); return p;
}
// 一張帶有 GPS 資訊（EXIF 假字串）的 3000×2000 照片
const maker = await browser.newPage();
const pic = async (color, w = 3000, h = 2000) => { const s = await maker.evaluate(([c, w, h]) => { const v = document.createElement('canvas'); v.width = w; v.height = h; const x = v.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(w / 4, h / 4, w / 9, h / 9); return v.toDataURL('image/jpeg', .9).split(',')[1]; }, [color, w, h]);
  const j = Buffer.from(s, 'base64'), t = Buffer.from('Exif\0\0GPS-SECRET-25.0330N'), seg = Buffer.alloc(4); seg.writeUInt16BE(0xffe1, 0); seg.writeUInt16BE(t.length + 2, 2); return { name: 'IMG.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([j.subarray(0, 2), seg, t, j.subarray(2)]) }; };
const red = await pic('#c33'), blue = await pic('#33c', 800, 1200), green = await pic('#3c3'), gold = await pic('#cc3');
const isJpeg = b => b[0] === 0xff && b[1] === 0xd8, files = w => [...db.files.keys()].filter(k => k.includes(`/${w}/`));
const pids = p => p.evaluate(() => state.events.filter(e => e.type === 'journal').at(-1)?.photos || []);
const open = async (p, id) => { await p.evaluate(id => { goTab('journal'); return jOpenWriter(id); }, id); await p.waitForSelector('#jwform'); };
const loaded = (p, sel, n) => p.waitForFunction(([s, n]) => { const a = [...document.querySelectorAll(s)]; return a.length === n && a.every(i => i.complete && i.naturalWidth > 0); }, [sel, n], { timeout: 8000 }).then(() => true, () => false);
const save = async p => { await p.click('#jwform [type=submit]'); await p.waitForSelector('#jwform', { state: 'detached' }); await p.clear(); };

console.log('— 還沒執行 SQL');
const a = await device(A);
await a.evaluate(() => goTab('journal')); for (const i of await a.locator('#jsetup input').all()) await i.fill('test1234'); await a.click('#jsetup button[type=submit]'); await a.click('[data-act=jcodeok]', { timeout: 30000 });
await open(a); ok('沒有加照片的按鈕', await a.locator('#phfile').count() === 0); await a.fill('.jwb', '沒有照片的日記，照樣可以寫也可以分享。'); await a.locator('#jwform [name=share]').setChecked(true, { force: true }); await save(a); await a.idle();
await a.waitForFunction(() => party.shared.size === 1); ok('分享照常，沒有送照片欄位', db.ex.length === 1 && !log.some(x => x.t === 'goal_exchange' && x.body.includes('photos')) && !log.some(x => x.path));

console.log('— 加照片');
ready = true; await a.reload(); await a.idle(); await a.clear(); ok('執行 SQL 後功能打開', await a.evaluate(() => photosOn()));
await open(a); await a.setInputFiles('#phfile', [red, blue, green, gold]); await a.waitForFunction(() => jw.photos.length === 3 && !ph.busy); ok('最多 3 張，滿了就不能再加', await a.locator('#phfile').count() === 0 && await loaded(a, '#jwph img', 3));
ok('✕ 在照片右上角', await a.evaluate(() => [...document.querySelectorAll('.phw')].every(w => { const x = w.querySelector('.phx').getBoundingClientRect(), b = w.getBoundingClientRect(); return x.right <= b.right && x.bottom < b.top + 40; }))); ok('沒有左右溢出', await a.evaluate(() => document.querySelector('.jw').scrollWidth <= innerWidth)); if (shots) await a.screenshot({ path: `${shots}/photo-write.png` });
await a.locator('[data-act=phdel]').last().click(); ok('拿掉一張', await a.evaluate(() => jw.photos.length) === 2);
await a.click('[data-act=jclose]'); await open(a); ok('收起來再打開，草稿的照片還在', await a.evaluate(() => jw.photos.length) === 2 && await loaded(a, '#jwph img', 2));
await a.fill('.jwb', '今天去海邊，風很大。'.repeat(4)); await save(a); await a.sync(); const [p1, p2] = await pids(a);
ok('事件只存照片編號', await a.evaluate(() => { const e = state.events.at(-1); return Object.keys(e).sort().join() === 'day,enc,id,photos,ts,type,words' && JSON.stringify(e.photos).length < 70; }));
ok('大圖小圖都傳上去了，拿掉的沒有傳', files('d').length === 4 && files('s').length === 0, files('d'));
ok('雲端的檔案是加密的', files('d').every(k => { const f = db.files.get(k); return f.type === 'application/octet-stream' && !isJpeg(f.body) && !f.body.includes('JFIF') && !f.body.includes('GPS'); }));
ok('傳完後手機只留小圖', await a.evaluate(async () => (await phIdb('readonly', s => s.getAllKeys())).filter(k => k.endsWith('.l')).length) <= 1);
ok('手機上存的也是加密的', await a.evaluate(async () => (await phIdb('readonly', s => s.getAll())).every(r => new Uint8Array(r.b)[0] !== 0xff)));
const dim = await a.evaluate(async p => { const o = {}; for (const z of ['s', 'l']) { const u = await phMine(p, z), b = await createImageBitmap(new Blob([u])); o[z] = [b.width, b.height, new TextDecoder('latin1').decode(u).includes('GPS')]; } return o; }, p1);
ok('縮成長邊 1600 / 360，拍攝地點拿掉了', dim.l[0] === 1600 && dim.l[1] === 1067 && dim.s[0] === 360 && !dim.l[2] && !dim.s[2], dim);
ok('日記分頁看得到縮圖', await loaded(a, '.jent .phb img', 2)); await a.locator('.jent .phb').first().click(); await a.waitForFunction(() => { const i = document.querySelector('.phv img'); return i && i.naturalWidth === 1600; }); ok('點開看大圖', true);
if (shots) await a.screenshot({ path: `${shots}/photo-view.png` });
await a.keyboard.press('ArrowRight'); await a.waitForFunction(() => document.querySelector('.phv img').naturalHeight === 1200); ok('下一張', (await a.innerText('.phv p')).includes('第 2 張')); await a.keyboard.press('Escape'); ok('Esc 關掉', await a.locator('.phv').count() === 0);
await a.evaluate(() => goTab('life')); ok('時間軸有縮圖', await loaded(a, '.tld .phb img', 2)); if (shots) await a.screenshot({ path: `${shots}/photo-life.png` });

console.log('— 另一台裝置');
const a2 = await device(A); await a2.sync(); await a2.evaluate(() => goTab('life')); ok('還沒輸入日記密碼：看不到照片', await a2.locator('.phb').count() === 0);
await a2.evaluate(() => goTab('journal')); await a2.fill('#junlock input', 'test1234'); await a2.click('#junlock button[type=submit]'); ok('輸入密碼後從雲端下載、解開', await loaded(a2, '.jent .phb img', 2));
await a2.offline(true); await a2.evaluate(() => { phForget(); render(); }); ok('離線看得到小圖', await loaded(a2, '.jent .phb img', 2));
await a2.locator('.jent .phb').first().click(); await a2.waitForFunction(() => /先看小圖/.test(document.querySelector('.phv p').textContent)); ok('離線點開：先看小圖並說明', true); await a2.click('.phv [data-close]');
console.log('— 離線寫');
await open(a2); await a2.setInputFiles('#phfile', [gold]); await a2.waitForFunction(() => jw.photos.length === 1 && !ph.busy); await save(a2); const [p3] = await pids(a2);
ok('只放照片、沒寫字也能存成日記', await a2.evaluate(() => { const e = state.events.at(-1); return e.photos.length === 1 && e.words === 0 && !e.quick; })); ok('離線時先留在手機', files('d').length === 4 && await a2.evaluate(() => phWaiting()) === 1);
/* 打開時就會自己補傳，lose 要先設好，不然會留到後面分享那一步才掉 */ await a2.offline(false); lose = 1; await a2.goto('https://goal.test/'); await a2.idle(); await a2.sync(); await a2.sync(); ok('連上後補傳；回應掉了也不會卡住', lose === 0 && files('d').length === 6 && await a2.evaluate(() => phWaiting()) === 0, files('d'));
await a.sync(); await a.evaluate(() => { ph.miss.clear(); goTab('journal'); });   // 如果它剛好在照片傳上去之前先同步到日記，會過一陣子才再試：這裡不等
ok('原來那台看得到', await loaded(a, '.jent .phb img', 3));

console.log('— 分享給另一半');
const eid = await a.evaluate(p => state.events.find(e => e.photos?.includes(p)).id, p1), b = await device(B);
await b.evaluate(() => { goTab('journal'); jf.view = 'ex'; render(); }); ok('還沒分享：對方看不到照片', await b.locator('.phb').count() === 0);
await a.evaluate(id => cpShare(id), eid); await a.idle(); ok('分享的那份是 JPEG，只有這篇的', files('s').length === 4 && files('s').every(k => isJpeg(db.files.get(k).body) && !db.files.get(k).body.includes('GPS') && (k.includes(p1) || k.includes(p2))), files('s'));
await b.sync(); await b.evaluate(() => { goTab('journal'); jf.view = 'ex'; render(); }); ok('對方在交換日記看得到', await loaded(b, '.xent .phb img', 2)); if (shots) await b.screenshot({ path: `${shots}/photo-partner.png` });
await b.locator('.xent .phb').first().click(); await b.waitForFunction(() => document.querySelector('.phv img').naturalWidth === 1600); ok('對方點開看大圖', true); await b.click('.phv [data-close]');
await b.evaluate(() => { goTab('life'); cpLifeOpen(true); render(); }); ok('「我們的時間軸」也有', await loaded(b, '.tlx .phb img', 2));
ok('對方讀不到加密的原檔、沒分享的照片', await b.evaluate(async ([A, p1, p3]) => { const no = f => f.then(() => false, e => e.gone); return await no(phLoad(`${A}/d/${p1}.s`)) && await no(phLoad(`${A}/s/${p3}.s`)); }, [A, p1, p3]));
ok('對方的照片沒有存進裝置', await b.evaluate(async () => (await phIdb('readonly', s => s.getAllKeys())).length === 0 && !JSON.stringify(localStorage).includes('blob:')));
ok('每日摘要沒有照片', !log.some(x => x.t === 'goal_party_days' && /photo|p[0-9a-f]{24}/.test(x.body)));
await open(a, eid); await a.locator('[data-act=phdel]').first().click(); await save(a); await a.idle(); await a.waitForTimeout(300); await a.sync();
ok('編輯時拿掉一張：雲端兩份都刪掉', !files('s').some(k => k.includes(p1)) && !files('d').some(k => k.includes(p1)) && files('s').length === 2, [...db.files.keys()]);
await b.sync(); await b.evaluate(() => { goTab('journal'); jf.view = 'ex'; render(); }); ok('對方那邊剩一張', await loaded(b, '.xent .phb img', 1));
await a.evaluate(id => cpUnshare(id), eid); await a.evaluate(() => phSync()); ok('收回：分享的那份刪掉，自己的還在', files('s').length === 0 && files('d').some(k => k.includes(p2)), [...db.files.keys()]);
await b.sync(); ok('對方看不到了', await b.locator('.xent .phb').count() === 0);
await a.evaluate(id => cpShare(id), eid); await a.idle(); ok('收回後可以再分享', files('s').length === 2);

console.log('— 刪除和復原');
await a.evaluate(id => removeEvent(id), eid); await a.waitForTimeout(300); await a.idle(); await a.evaluate(() => phSync()); ok('刪掉日記：分享的馬上刪，原檔先留著', files('s').length === 0 && files('d').some(k => k.includes(p2)), [...db.files.keys()]);
await a.locator('.toast button:has-text("復原")').last().click(); await a.evaluate(() => { const k = PH_DEL(); localStorage.setItem(k, JSON.stringify(phDelList().map(x => ({ ...x, at: 1 })))); return phSync(); });
ok('復原後照片不會被刪', files('d').some(k => k.includes(p2)) && await a.evaluate(() => phDelList().length) === 0); await a.evaluate(() => { phForget(); goTab('journal'); render(); }); ok('復原後看得到', await loaded(a, '.jent .phb img', 2));
await a.evaluate(id => { removeEvent(id); localStorage.setItem(PH_DEL(), JSON.stringify(phDelList().map(x => ({ ...x, at: 1 })))); return phSync(); }, eid); ok('過了時間才真的刪，連手機上的', !files('d').some(k => k.includes(p2)) && await a.evaluate(async p => (await phIdb('readonly', s => s.getAllKeys())).every(k => !k.includes(p)), p2));
await a.sync(); await a2.sync(); ok('另一台同步後也沒有了，別篇的還在', await a2.evaluate(() => state.events.filter(e => e.photos).length) === 1 && files('d').length === 2);

console.log('— 安全和舊資料');
ok('壞的照片編號拿掉、日記留著', await a.evaluate(() => { const e = state.events.find(x => x.photos), t = v => { const r = validEvent({ ...e, photos: v }); return r && !('photos' in r); }; return t(['../../x']) && t(['<img>']) && t([e.photos[0], e.photos[0]]) && t('x') && t(Array(4).fill(0).map((_, i) => 'p' + String(i).repeat(24))) && !!validEvent(e).photos; }));
ok('檔案搬到別張照片打不開', await a.evaluate(async () => { const s = await phSeal('p' + '1'.repeat(24) + '.s', new Uint8Array([1, 2])); return phOpen('p' + '2'.repeat(24) + '.s', s).then(() => false, () => true); }));
ok('不是照片的檔案：說明原因、日記不受影響', await (async () => { await open(a); await a.setInputFiles('#phfile', { name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') }); await a.waitForFunction(() => /照片打不開/.test(document.body.textContent) && !ph.busy); return await a.evaluate(() => jw.photos.length) === 0; })()); await a.click('[data-act=jclose]');
const dl = a.waitForEvent('download'); await a.evaluate(() => { goTab('journal'); }); await a.locator('.jforgot summary').click(); await a.click('[data-act=phzip]'); const zip = readFileSync(await (await dl).path());
ok('下載全部：ZIP 裡是可以看的 JPEG', zip.readUInt32LE(0) === 0x04034b50 && /^\d{4}-\d\d-\d\d_1\.jpg$/.test(zip.subarray(30, 30 + zip.readUInt16LE(26)).toString()) && isJpeg(zip.subarray(30 + zip.readUInt16LE(26))) && zip.readUInt16LE(zip.length - 12) === 1);
if (process.env.ZIP) (await import('node:fs')).writeFileSync(process.env.ZIP, zip);
await a.evaluate(() => jLock()); ok('日記鎖起來：照片馬上看不到', await a.locator('.phb').count() === 0 && await a.evaluate(() => ph.urls.size) === 0); await a.evaluate(() => goTab('life')); ok('時間軸也看不到', await a.locator('.phb').count() === 0);
ok('沒有 JS 錯誤', !errs.length, errs); console.log(`${pass} 項通過，${fail} 項失敗`); await browser.close(); process.exit(fail ? 1 : 0);
