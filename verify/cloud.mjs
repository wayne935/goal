// 假的 Supabase：把網頁的請求翻成 SQL，在本機 PostgreSQL 用 sync/*.sql 的真正權限跑。帳號 a～f：a@example.com，密碼 goal1234。只給 app.mjs 用。
// 不支援的 PostgREST 語法會直接回 501，不會假裝成功。需要 root 和 PostgreSQL 16（雲端 session 都有）。
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
const PG = '/usr/lib/postgresql/16/bin', DIR = '/tmp/goal-verify-pg', PORT = '54330', CONN = ['-h', DIR, '-p', PORT, '-U', 'postgres', '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose'];
const SQL = ['supabase-setup', 'party-setup', 'party-v2', 'party-v3', 'party-v4', 'party-v5', 'party-v6', 'party-v7'];
const lit = v => `'${String(v).replace(/'/g, "''")}'`, name = s => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`看不懂的欄位：${s}`); return s; };
const asPg = cmd => execFileSync('su', ['postgres', '-s', '/bin/sh', '-c', cmd], { stdio: 'ignore' });
const psql = (db, sql) => new Promise((ok, no) => { const p = execFile('psql', [...CONN, '-d', db], { maxBuffer: 1e8 }, (e, out, err) => { if (!e) return ok(out.trim()); const m = /ERROR:\s+(\w{5}): (.*)/.exec(err); no(Object.assign(new Error(m ? m[2] : err), { code: m ? m[1] : 'XX000' })); }); p.stdin.end(sql); });
// 好幾個驗收同時開關時，一次只讓一個動資料庫伺服器
async function alone(fn) { const L = `${DIR}.lock`; for (let i = 0; ; i++) { try { mkdirSync(L); break; } catch { if (i > 150) rmSync(L, { recursive: true, force: true }); await new Promise(r => setTimeout(r, 200)); } } try { return await fn(); } finally { rmSync(L, { recursive: true, force: true }); } }
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const uidOf = c => `00000000-0000-0000-0000-00000000000${c}`, b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const FILMS = [{ id: 129, media_type: 'movie', title: '神隱少女', original_title: '千と千尋の神隠し', release_date: '2001-07-20', poster_path: '/spirited0129.jpg', overview: '千尋誤闖神明的湯屋。' }, { id: 603, media_type: 'movie', title: '駭客任務', original_title: 'The Matrix', release_date: '1999-03-30', poster_path: '/matrix0603.jpg', overview: '' },
  { id: 1396, media_type: 'tv', name: '絕命毒師', original_name: 'Breaking Bad', first_air_date: '2008-01-20', poster_path: '/bad001396.jpg', overview: '化學老師。', seasons: [{ season_number: 1, episode_count: 7 }, { season_number: 2, episode_count: 13 }] }, { id: 7, media_type: 'person', name: '不該出現的人' }];

export async function startCloud(root, run) {
  const DB = `goal_verify_${run}`;
  if (process.getuid?.() !== 0 || !existsSync(`${PG}/initdb`)) throw new Error('這台電腦沒有 PostgreSQL 16 或不是 root，登入、同步、隊伍不能驗收（記成 blocked）');
  await alone(async () => {
    if (!existsSync(`${DIR}/data`)) { mkdirSync(DIR, { recursive: true }); execFileSync('chown', ['postgres', DIR]); asPg(`${PG}/initdb -D ${DIR}/data -U postgres -A trust`); }
    try { asPg(`${PG}/pg_ctl -D ${DIR}/data status`); } catch { asPg(`${PG}/pg_ctl -w -D ${DIR}/data -o '-k ${DIR} -p ${PORT} -c listen_addresses=' -l ${DIR}/log start`); }
    await psql('postgres', `drop database if exists ${DB} with (force);`); await psql('postgres', `create database ${DB};`);
    for (const r of ['anon', 'authenticated']) await psql('postgres', `do $$ begin create role ${r} nologin; exception when duplicate_object then null; end $$;`);
  });
  const rd = f => readFileSync(`${root}/sync/${f}.sql`, 'utf8');
  await psql(DB, rd('test/mock-supabase').replace(/^create role.*$/m, '')); await psql(DB, rd('test/mock-storage')); for (const f of SQL) await psql(DB, rd(f));
  const pass = {}, files = new Map();
  const as = (uid, sql) => psql(DB, `set role ${uid ? 'authenticated' : 'anon'}; set request.jwt.claim.sub = ${lit(uid || '')}; ${sql}`);
  const token = c => ({ access_token: `x.${b64({ sub: uidOf(c), email: `${c}@example.com` })}.x`, refresh_token: `r-${c}`, expires_at: 4e9, user: { id: uidOf(c), email: `${c}@example.com` } });
  const cond = (k, v) => { const m = /^(eq|gt|gte|lt|lte|in)\.(.*)$/s.exec(v); if (!m) throw new Error(`看不懂的條件：${k}=${v}`); return m[1] === 'in' ? `${name(k)} in (${m[2].slice(1, -1).split(',').filter(Boolean).map(lit).join(',') || 'null'})` : `${name(k)} ${{ eq: '=', gt: '>', gte: '>=', lt: '<', lte: '<=' }[m[1]]} ${lit(m[2])}`; };
  async function rest(uid, method, t, q, body, prefer) {
    if (t.startsWith('rpc/')) {
      const fn = name(t.slice(4)), args = Object.entries(body || {}).map(([k, v]) => `${name(k)} => ${v == null ? 'null' : lit(v)}`).join(', ');
      const [set, isVoid] = (await psql(DB, `select proretset, prorettype = 'void'::regtype from pg_proc where proname = ${lit(fn)} limit 1;`)).split('|');
      if (!set) throw Object.assign(new Error('function not found'), { code: 'PGRST202' });
      if (isVoid === 't') { await as(uid, `select public.${fn}(${args});`); return null; }
      return JSON.parse(await as(uid, set === 't' ? `select coalesce(json_agg(x), '[]') from public.${fn}(${args}) x;` : `select coalesce(to_json(public.${fn}(${args})), 'null');`));
    }
    const tb = `public.${name(t)}`, ctl = ['select', 'order', 'limit', 'on_conflict'], where = [...q].filter(([k]) => !ctl.includes(k)).map(([k, v]) => cond(k, v)).join(' and '), w = where ? ` where ${where}` : '';
    if (method === 'GET') {
      const order = (q.get('order') || '').split(',').filter(Boolean).map(o => { const [c, d = 'asc'] = o.split('.'); return `${name(c)} ${d === 'desc' ? 'desc' : 'asc'}`; }).join(', ');
      return JSON.parse(await as(uid, `select coalesce(json_agg(x), '[]') from (select ${(q.get('select') || '').split(',').map(name).join(', ')} from ${tb}${w}${order ? ` order by ${order}` : ''}${q.get('limit') ? ` limit ${Number(q.get('limit'))}` : ''}) x;`));
    }
    if (!where && method !== 'POST') throw new Error('沒有條件的修改或刪除');
    if (method === 'DELETE') { await as(uid, `delete from ${tb}${w};`); return null; }
    const rows = [body].flat(), keys = [...new Set(rows.flatMap(Object.keys))].map(name); if (!rows.length) return null;
    if (method === 'PATCH') { await as(uid, `update ${tb} set ${keys.map(k => `${k} = (select ${k} from json_populate_record(null::${tb}, ${lit(JSON.stringify(body))}::json))`).join(', ')}${w};`); return null; }
    const up = /merge-duplicates/.test(prefer || '') ? ` on conflict (${(q.get('on_conflict') || '').split(',').map(name).join(', ')}) do update set ${keys.map(k => `${k} = excluded.${k}`).join(', ')}` : '';
    await as(uid, `insert into ${tb} (${keys.join(', ')}) select ${keys.join(', ')} from json_populate_recordset(null::${tb}, ${lit(JSON.stringify(rows))}::json)${up};`); return null;
  }
  const statusOf = c => c === '42501' ? 403 : c === '23505' ? 409 : /^PGRST/.test(c) ? 404 : c === 'XX000' || !c ? 501 : 400;
  return { stop: () => alone(async () => { try { await psql('postgres', `drop database if exists ${DB} with (force);`); if (await psql('postgres', `select count(*) from pg_database where datname like 'goal_verify_%';`) === '0') asPg(`${PG}/pg_ctl -D ${DIR}/data -m fast stop`); } catch { /* 已經停了 */ } }),
    async handle(route) {
      const r = route.request(), u = new URL(r.url()), method = r.method(), json = (b, status = 200) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: b === null ? '' : JSON.stringify(b) });
      if (method === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS });
      let uid = ''; try { uid = JSON.parse(Buffer.from((r.headers().authorization || '').split('.')[1], 'base64url')).sub; } catch { /* 沒登入 */ }
      const body = () => { try { return r.postDataJSON(); } catch { return null; } }, p = u.pathname;
      try {
        if (p === '/auth/v1/token') { const b = body(), c = (b.refresh_token || '').slice(2) || (/^([a-f])@example\.com$/.exec(b.email) || [])[1]; return c && (b.refresh_token || b.password === (pass[c] || 'goal1234')) ? json(token(c)) : json({ error_description: 'Invalid login credentials' }, 400); }
        if (p === '/auth/v1/user' && method === 'PUT') { pass[uid.slice(-1)] = body().password; return json({ id: uid }); }
        if (p === '/auth/v1/logout') return json(null, 204);
        if (p.startsWith('/rest/v1/')) return json(await rest(uid, method, p.slice(9), u.searchParams, body(), r.headers().prefer));
        if (p === '/functions/v1/tmdb') { if (!uid) return json({ error: 'login' }, 401); const x = u.searchParams.get('path'), k = (u.searchParams.get('query') || '').toLowerCase(), id = Number(x.split('/').pop());
          if (x === '/search/multi') return json({ results: FILMS.filter(f => [f.title, f.name, f.original_title, f.original_name].some(s => s && s.toLowerCase().includes(k))) }); const f = FILMS.find(f => f.id === id); return f ? json(f) : json({}, 404); }
        if (p.startsWith('/storage/v1/object/goal-photos')) { const f = decodeURIComponent(p.slice(31));
          if (method === 'POST') { await as(uid, `insert into storage.objects (bucket_id, name) values ('goal-photos', ${lit(f)});`); files.set(f, { body: r.postDataBuffer(), type: r.headers()['content-type'] }); return json({ Key: f }); }
          if (method === 'DELETE') { const list = body().prefixes; for (const x of list) if (await as(uid, `with d as (delete from storage.objects where bucket_id = 'goal-photos' and name = ${lit(x)} returning 1) select count(*) from d;`) === '1') files.delete(x); return json([]); }
          return await as(uid, `select count(*) from storage.objects where bucket_id = 'goal-photos' and name = ${lit(f)};`) === '1' ? route.fulfill({ status: 200, headers: CORS, contentType: files.get(f).type, body: files.get(f).body }) : json({ message: 'not found' }, 404); }
        return json({ message: `假雲端沒有做：${method} ${p}` }, 501);
      } catch (e) { if (statusOf(e.code) === 501) console.error('假雲端', method, u.pathname + u.search, e.message); return json({ code: e.code || '', message: e.message }, statusOf(e.code)); }
    } };
}
