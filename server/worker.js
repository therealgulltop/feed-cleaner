// resocializer.app: the page, the counts API the script talks to, and the private installs page.
import PAGE from './page.js';
import ADMIN from './admin.js';
import ICON from './icon.js';
import SHARE from './share.js'; // the picture other sites show beside a link to the page, as base64

const HOST = 'resocializer.app';
const MAX = 1000; // most any one count may add per report (a busy 5 minutes is a few hundred)
const IP_MAX = 30; // most requests of one type from one network address in 5 minutes (a household or office of browsers)
const DAY = 86400;
const FAMS = ['fb', 'li'];
const KINDS = ['ads', 'suggestions', 'strangers', 'ai', 'reels', 'reactions', 'comments', 'randos'];
const LAUNCH = 1764547200; // no count can be older than the script

const now = () => Math.floor(Date.now() / 1000);
const utcDay = (t = now()) => new Date(t * 1000).toISOString().slice(0, 10);
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v, max) => Math.max(0, Math.min(max, Math.trunc(Number(v)) || 0));
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const hmac = async (s, key) => hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), new TextEncoder().encode(s)));

// ---- scrambling ----
let salt = '';
const getSalt = async db => {
  if (salt) return salt;
  await db.prepare("INSERT OR IGNORE INTO settings (name, value) VALUES ('salt', ?)").bind(hex(crypto.getRandomValues(new Uint8Array(32)))).run();
  return salt = await db.prepare("SELECT value FROM settings WHERE name = 'salt'").first('value');
};
const idHash = async (db, id) => { const c = String(id ?? '').toLowerCase().replace(/[^a-f0-9]/g, ''); return c.length >= 8 ? (await sha(c + '|' + await getSalt(db))).slice(0, 16) : ''; };
const acctKey = async (db, fam, acct) => typeof acct === 'string' && /^[a-f0-9]{64}$/.test(acct) ? (await hmac(fam + '|' + acct, await getSalt(db))).slice(0, 32) : '';

const ipOf = req => req.headers.get('CF-Connecting-IP') || '';
const rateKey = async (db, ip, type) => type + (await sha(ip + '|' + await getSalt(db))).slice(0, 16);
// true when this address has sent too many requests of this type
const tooMany = async (db, ip, type) => {
  const t = now(), k = await rateKey(db, ip, type);
  const n = await db.prepare('INSERT INTO rates (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT (k) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END RETURNING n').bind(k, t + 300, t).first('n');
  return n > IP_MAX;
};

// Installs from before the move may only talk to the old address on the blog, which passes their reports along, signed with
// the scrambling key both sides hold.  Then the address to count requests by is the one the blog saw.
const senderIp = async (req, db, path, body) => {
  const h = k => req.headers.get('X-Blog-' + k) || '', at = h('Time');
  if (!h('Sig') || !(Math.abs(now() - Number(at)) < 300)) return ipOf(req);
  return await hmac([at, path, h('Ip'), await sha(body)].join('|'), await getSalt(db)) === h('Sig') ? h('Ip') : ipOf(req);
};
const readReport = async (req, db) => {
  const body = await req.text(), ip = await senderIp(req, db, new URL(req.url).pathname, body);
  let p; try { p = JSON.parse(body); } catch (e) { return null; }
  if (!isObj(p)) return null;
  const tool = String(p.tool ?? '').toLowerCase().replace(/[^a-z-]/g, '').slice(0, 16), fam = tool.split('-')[0];
  return FAMS.includes(fam) ? { p, tool, fam, ip } : null;
};

// ---- a report: public totals, the install, and the person's own browsers ----
const cleanEnv = e => {
  const o = {};
  const str = { ua: 400, platform: 60, os: 60, osv: 40, model: 60, brands: 240, lang: 20, tz: 60, mgr: 60, opts: 300, layout: 20 };
  for (const k in str) if (['string', 'number'].includes(typeof e[k])) o[k] = String(e[k]).replace(/<[^>]*>/g, '').replace(/[\x00-\x1f]+/g, ' ').trim().slice(0, str[k]);
  for (const k of ['sw', 'sh', 'vw', 'vh', 'depth', 'touch', 'cores', 'mem']) if (e[k] != null && Number.isFinite(Number(e[k]))) o[k] = int(e[k], 100000);
  if (Number.isFinite(Number(e.dpr))) o.dpr = Math.round(Math.max(0, Math.min(10, Number(e.dpr))) * 100) / 100;
  for (const k of ['dark', 'mobile']) if (e[k] != null) o[k] = e[k] ? 1 : 0;
  return o;
};
const hit = async (req, db) => {
  const r = await readReport(req, db);
  if (!r) return json({ ok: false }, 400);
  if (await tooMany(db, r.ip, 'h')) return json({ ok: false, skipped: true }, 429); // the script keeps its counts and sends them next time
  const { p, tool, fam } = r, t = now(), day = utcDay(t), v = int(p.v, 1e6), idh = await idHash(db, p.id);
  // at most one report every 50 seconds from an install on each site (the script waits at least a minute)
  if (idh && await db.prepare("SELECT 1 FROM sites WHERE idh = ? AND substr(tool, 1, 2) = ? AND last > ?").bind(idh, fam, t - 50).first()) return json({ ok: true, skipped: true });

  const by = {}; let cleaned = 0;
  for (const k of KINDS) { const n = int(isObj(p.hidden) ? p.hidden[k] : 0, MAX); if (n) { by[k] = n; cleaned += n; } }
  const plain = int(p.plain, MAX), seen = Math.max(int(p.seen, MAX), cleaned); // every cleaned post was also seen
  const add = db.prepare('INSERT INTO counts (fam, kind, n) VALUES (?, ?, ?) ON CONFLICT (fam, kind) DO UPDATE SET n = n + excluded.n');
  const w = Object.entries({ ...by, seen, plain }).filter(x => x[1]).map(([k, n]) => add.bind(fam, k, n));
  if (seen) w.push(db.prepare('INSERT INTO days (fam, day, seen, cleaned) VALUES (?, ?, ?, ?) ON CONFLICT (fam, day) DO UPDATE SET seen = COALESCE(seen, 0) + excluded.seen, cleaned = cleaned + excluded.cleaned').bind(fam, day, seen, cleaned));
  if (cleaned || plain) w.push(db.prepare('INSERT INTO recent (fam, t, plain, hidden) VALUES (?, ?, ?, ?)').bind(fam, t, plain, JSON.stringify(by)));
  w.push(db.prepare('DELETE FROM recent WHERE t < ?').bind(t - 600), db.prepare('DELETE FROM rates WHERE until < ?').bind(t - 300));
  if (idh) {
    w.push(db.prepare('INSERT INTO sites (idh, tool, last, v) VALUES (?, ?, ?, ?) ON CONFLICT (idh, tool) DO UPDATE SET last = excluded.last, v = excluded.v').bind(idh, tool, t, v));
    if (v >= 80 && isObj(p.env)) w.push(db.prepare('INSERT INTO installs (idh, first, last, reports, v, env) VALUES (?1, ?2, ?2, 1, ?3, ?4) ON CONFLICT (idh) DO UPDATE SET last = ?2, reports = reports + 1, v = ?3, env = ?4').bind(idh, t, v, JSON.stringify(cleanEnv(p.env))));
  }
  await db.batch(w);
  if (!idh || p.acct === undefined) return json({ ok: true });
  await savePerson(db, fam, tool, idh, p);
  return json({ ok: true, early: await isEarly(db, await acctKey(db, fam, p.acct)) });
};

// ---- one person's counts across all their browsers ----
// Each report carries that browser's whole running totals, which replace the ones saved before.  So a repeated or missed
// report can't make the sums drift, and a person's total is always exactly their browsers added up.
const askerDay = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && v >= utcDay(now() - DAY) && v <= utcDay(now() + DAY) ? v : utcDay();
const kindList = c => {
  const o = {};
  for (const [k, n] of Object.entries({ ...(isObj(c.hidden) ? c.hidden : {}), seen: c.seen })) if ((k === 'seen' || k === 'plain' || KINDS.includes(k)) && Number(n) > 0) o[k] = int(n, 1e7);
  return o;
};
const personOf = (db, akey) => db.prepare('SELECT person FROM accounts WHERE akey = ?').bind(akey).first('person');
const hasSite = async (db, person, fam) => !!await db.prepare('SELECT 1 FROM accounts WHERE person = ? AND fam = ?').bind(person, fam).first();
const isEarly = async (db, akey) => !!akey && await db.prepare('SELECT p.early FROM people p JOIN accounts a ON a.person = p.person WHERE a.akey = ?').bind(akey).first('early') === 1;
const savePerson = async (db, fam, tool, idh, p) => {
  const akey = await acctKey(db, fam, p.acct);
  if (!akey || !idh) return;
  const day = askerDay(p.day), t = now(), src = isObj(p.life) ? p.life : isObj(p.base) ? p.base : {};
  const life = { all: kindList(src), days: {} };
  if (!isObj(p.life)) for (const [k, n] of Object.entries(kindList(p))) life.all[k] = (life.all[k] || 0) + n; // v97 to v100 sent what they'd reported before, and what was new
  else for (const [d, c] of Object.entries(isObj(src.days) ? src.days : {}).slice(0, 8)) if (isObj(c) && /^20\d\d-\d\d-\d\d$/.test(d) && d <= day) life.days[d] = kindList(c);
  let since = int(src.since, 1e11); if (since < LAUNCH || since > t) since = t;

  let person = await personOf(db, akey);
  // who else this browser reports for; joined only across the two sites, so two people sharing a computer aren't added together
  const near = await db.prepare('SELECT person FROM browsers WHERE idh = ? AND substr(tool, 1, 2) <> ? ORDER BY person LIMIT 1').bind(idh, fam).first('person');
  if (!person) {
    person = near && !await hasSite(db, near, fam) ? near : await db.prepare('INSERT INTO people (started, since) VALUES (?, ?) RETURNING person').bind(day, since).first('person');
    await db.prepare('INSERT OR IGNORE INTO accounts (akey, fam, person) VALUES (?, ?, ?)').bind(akey, fam, person).run();
    person = await personOf(db, akey); // another browser may have got there first
  } else if (near && near !== person && !await hasSite(db, near, fam) && !await hasSite(db, person, fam === 'fb' ? 'li' : 'fb')) {
    // the same browser reported a Facebook account and a LinkedIn account: they're one person
    await db.batch([
      db.prepare('UPDATE accounts SET person = ?2 WHERE person = ?1').bind(near, person), db.prepare('UPDATE browsers SET person = ?2 WHERE person = ?1').bind(near, person),
      db.prepare('UPDATE people SET since = MIN(since, (SELECT since FROM people WHERE person = ?1)), started = MIN(started, (SELECT started FROM people WHERE person = ?1)), early = MAX(early, (SELECT early FROM people WHERE person = ?1)) WHERE person = ?2').bind(near, person),
      db.prepare('DELETE FROM people WHERE person = ?').bind(near)]);
  }
  const name = k => isObj(p.name) && typeof p.name[k] === 'string' ? p.name[k].replace(/[^A-Za-z0-9 .()_-]/g, '').slice(0, 40) : '';
  // a browser belongs to the first account it reported on each site
  await db.batch([
    db.prepare('INSERT INTO browsers (idh, tool, person, browser, sys, first, last, life) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT (idh, tool) DO UPDATE SET browser = ?4, sys = ?5, first = MIN(first, ?6), last = ?7, life = ?8 WHERE person = ?3').bind(idh, tool, person, name('browser'), name('system'), since, t, JSON.stringify(life)),
    db.prepare('UPDATE people SET since = ?1 WHERE person = ?2 AND since > ?1 AND EXISTS (SELECT 1 FROM browsers WHERE idh = ?3 AND tool = ?4 AND person = ?2)').bind(since, person, idh, tool)]);
};
// who is asking, or the refusal to send back
const asker = async (req, db) => {
  const r = await readReport(req, db);
  if (!r) return json({ ok: false }, 400);
  if (await tooMany(db, r.ip, 'm')) return json({ ok: false }, 429);
  const akey = await acctKey(db, r.fam, r.p.acct);
  if (!akey) return json({ ok: false }, 400);
  const idh = await idHash(db, r.p.id);
  if (isObj(r.p.life)) await savePerson(db, r.fam, r.tool, idh, r.p); // so a browser shows up in the others as soon as it asks
  return { p: r.p, idh, person: await personOf(db, akey) };
};
// every browser on the account the script is signed in to, with its totals on each site.  The script does the adding up.
const mine = async (req, db) => {
  const q = await asker(req, db); if (q instanceof Response) return q;
  const who = q.person && await db.prepare('SELECT started, since, early FROM people WHERE person = ?').bind(q.person).first();
  if (!who) return json({ ok: true, found: false });
  const week = utcDay(Date.parse(askerDay(q.p.day) + 'T00:00:00Z') / 1000 - 6 * DAY), list = new Map();
  const split = c => { const { seen = 0, ...hidden } = c; return { seen, hidden }; };
  for (const r of (await db.prepare('SELECT * FROM browsers WHERE person = ? ORDER BY last DESC').bind(q.person).all()).results) {
    // Facebook and LinkedIn in one browser are one row; the latest report names it.  (seen and cleaned here are for v100)
    if (!list.has(r.idh)) list.set(r.idh, { me: r.idh === q.idh, browser: r.browser, system: r.sys, first: r.first, last: r.last, tools: {}, seen: 0, cleaned: 0 });
    const b = list.get(r.idh), life = JSON.parse(r.life), all = split(life.all), w = {};
    for (const d in life.days) if (d >= week) for (const k in life.days[d]) w[k] = (w[k] || 0) + life.days[d][k];
    b.first = Math.min(b.first, r.first); b.tools[r.tool] = { ...all, week: split(w) };
    b.seen += all.seen; b.cleaned += Object.values(all.hidden).reduce((a, n) => a + n, 0);
  }
  const here = list.get(q.idh);
  return json({ ok: true, found: true, here: !!here, joined: here ? Object.keys(here.tools) : [], browsers: list.size, started: who.started, since: who.since, early: who.early === 1, list: [...list.values()] });
};
// Early features on or off, for every browser on the account.  Any of them may: it only shows or hides features everyone already has.
const setEarly = async (req, db) => {
  const q = await asker(req, db); if (q instanceof Response) return q;
  if (!q.person) return json({ ok: false }, 403);
  await db.prepare('UPDATE people SET early = ? WHERE person = ?').bind(q.p.on ? 1 : 0, q.person).run();
  return json({ ok: true, early: !!q.p.on });
};

// ---- the one-time move from the blog ----
// It only takes the exact copy whose fingerprint was put in settings.import_sha256 beforehand, and only once.
const takeMove = async (req, db) => {
  const body = await req.text(), want = await db.prepare("SELECT value FROM settings WHERE name = 'import_sha256'").first('value');
  if (!want || await sha(body) !== want) return json({ ok: false }, 403);
  const m = JSON.parse(body), t = now(), rows = (sql, list) => db.prepare(sql + ' FROM json_each(?)').bind(JSON.stringify(list)), f = n => "value->>'$[" + n + "]'";
  const iso = d => d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8), noon = d => Math.min(t, Date.parse(iso(d) + 'T12:00:00Z') / 1000);
  const counts = [], days = [], recent = [], sites = new Map(), site = (idh, tool, last, v) => sites.set(idh + tool, [idh, tool, last, v]);
  for (const fam of FAMS) {
    const s = m.stats[fam]; if (!s) continue;
    for (const [k, n] of Object.entries({ ...s.hidden, seen: s.seen, plain: s.plain })) counts.push([fam, k, n]);
    for (const [d, n] of Object.entries(s.days)) days.push([fam, iso(d), s.sdays[d] ?? null, n]);
    for (const x of s.recent) recent.push([fam, x.t, x.p, JSON.stringify(isObj(x.h) ? x.h : {})]);
    // browsers counted before the list of installs began: which layout they used wasn't kept
    for (const [idh, d] of Object.entries(s.ids)) if (!Object.keys(m.installs[idh]?.tools || {}).some(x => x.startsWith(fam))) site(idh, fam, noon(d), 78);
  }
  for (const [idh, i] of Object.entries(m.installs)) for (const [tool, last] of Object.entries(i.tools)) site(idh, tool, last, i.v);
  const lives = {};
  for (const [idh, tool, day, kind, n] of m.totals) { const l = lives[idh + tool] ||= { all: {}, days: {} }; (day === '2000-01-01' ? l.all : l.days[day] ||= {})[kind] = n; }
  await db.batch([
    ...['settings', 'counts', 'days', 'recent', 'installs', 'sites', 'browsers', 'accounts', 'people', 'rates', 'files'].map(x => db.prepare('DELETE FROM ' + x)),
    db.prepare("INSERT INTO settings (name, value) VALUES ('salt', ?)").bind(m.salt),
    rows(`INSERT INTO counts (fam, kind, n) SELECT ${f(0)}, ${f(1)}, ${f(2)}`, counts), rows(`INSERT INTO days (fam, day, seen, cleaned) SELECT ${f(0)}, ${f(1)}, ${f(2)}, ${f(3)}`, days),
    rows(`INSERT INTO recent (fam, t, plain, hidden) SELECT ${f(0)}, ${f(1)}, ${f(2)}, ${f(3)}`, recent),
    rows(`INSERT INTO installs (idh, first, last, reports, v, env) SELECT ${[0, 1, 2, 3, 4, 5].map(f)}`, Object.entries(m.installs).map(([idh, i]) => [idh, i.first, i.last, i.n, i.v, JSON.stringify(isObj(i.env) ? i.env : {})])),
    rows(`INSERT INTO sites (idh, tool, last, v) SELECT ${[0, 1, 2, 3].map(f)}`, [...sites.values()]),
    rows(`INSERT INTO people (person, started, since, early) SELECT ${[0, 1, 2, 3].map(f)}`, m.people), rows(`INSERT INTO accounts (akey, fam, person) SELECT ${[0, 1, 2].map(f)}`, m.accounts),
    rows(`INSERT INTO browsers (idh, tool, person, browser, sys, first, last, life) SELECT ${[0, 1, 2, 3, 4, 5, 6, 7].map(f)}`, m.browsers.map(b => [...b, JSON.stringify(lives[b[0] + b[1]] || { all: {}, days: {} })])),
    ...Object.entries(m.files).map(([name, x]) => db.prepare('INSERT INTO files (name, type, data) VALUES (?, ?, ?)').bind(name, x.type, x.data))]);
  salt = ''; kept = { at: 0, body: null };
  const n = await db.batch(['counts', 'days', 'installs', 'sites', 'people', 'accounts', 'browsers', 'files'].map(x => db.prepare(`SELECT '${x}' name, COUNT(*) n FROM ${x}`)));
  return json({ ok: true, rows: Object.fromEntries(n.map(x => [x.results[0].name, x.results[0].n])) });
};

// ---- public totals, for the page's counter ----
let kept = { at: 0, body: null }; // many people watching the counter share one answer for 5 seconds
const totals = async db => {
  if (Date.now() - kept.at > 5000) {
    const t = now(), q = (s, ...a) => db.prepare(s).bind(...a);
    const [counts, days, recent, uses] = (await db.batch([
      q('SELECT fam, kind, n FROM counts'), q('SELECT fam, day, seen, cleaned FROM days WHERE day > ? ORDER BY day', utcDay(t - 40 * DAY)),
      q('SELECT fam, t, plain, hidden FROM recent WHERE t > ? ORDER BY t', t - 600),
      // before v78 one browser could have several install numbers, so only later versions are counted
      q('SELECT substr(tool, 1, 2) fam, idh, MAX(last) last FROM sites WHERE v >= 78 AND last > ? GROUP BY 1, 2', t - 30 * DAY)])).map(r => r.results);
    const out = {}, week = utcDay(t - 7 * DAY);
    for (const fam of FAMS) {
      const mineOnly = a => a.filter(x => x.fam === fam), c = Object.fromEntries(mineOnly(counts).map(x => [x.kind, x.n]));
      if (!Object.keys(c).length) continue;
      const { seen = 0, plain = 0, ...hidden } = c, d = mineOnly(days);
      out[fam] = { recent: mineOnly(recent).map(r => ({ age: t - r.t, h: JSON.parse(r.hidden), p: r.plain })), seen, plain, hidden, total: Object.values(hidden).reduce((a, n) => a + n, 0),
        week: d.filter(x => x.day > week).reduce((a, x) => a + x.cleaned, 0), installs: mineOnly(uses).length,
        daily: d.filter(x => x.seen !== null).map(x => ({ d: x.day.replace(/-/g, ''), seen: x.seen, cleaned: x.cleaned })), updated: Math.max(0, ...mineOnly(uses).map(x => x.last)) };
    }
    out.all = { installs: new Set(uses.map(x => x.idh)).size };
    kept = { at: Date.now(), body: out };
  }
  return json(kept.body, 200, { 'Access-Control-Allow-Origin': '*' });
};

// ---- the installs page, behind one password: the Worker's ADMIN_PASSWORD secret.  Signing in leaves a signed cookie that lasts
// 400 days (the longest browsers allow) from the last visit.  Changing the password signs everyone out ----
const STAY = 400 * 86400;
const cookie = (value, age) => ({ 'Set-Cookie': `admin=${value}; Path=/admin; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax` });
const sign = async (env, until) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(await getSalt(env.DB) + '|' + env.ADMIN_PASSWORD), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('admin|' + until)))].map(b => b.toString(16).padStart(2, '0')).join('');
};
const stay = async env => { const until = now() + STAY; return cookie(until + '.' + await sign(env, until), STAY); };
const signedIn = async (req, env) => {
  const m = /(?:^|;\s*)admin=(\d{1,12})\.([0-9a-f]{64})(?:;|$)/.exec(req.headers.get('Cookie') || '');
  return !!(m && env.ADMIN_PASSWORD && +m[1] > now() && await sha(m[2]) === await sha(await sign(env, +m[1])));
};
const signInPage = (status, note = '') => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in · Resocializer</title><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>:root{color-scheme:light dark}body{margin:0;padding:16px 20px;font:15px/1.45 system-ui,sans-serif}h1{display:flex;align-items:center;gap:8px;font-size:24px;margin:0 0 12px}h1 img{width:24px;height:24px}form{display:flex;flex-wrap:wrap;gap:8px;align-items:center}input,button{font:inherit;padding:6px 10px}button{cursor:pointer}</style></head>
<body><h1><img src="/favicon.svg" alt="">Installs</h1>${note ? `<p role="alert">${note}</p>` : ''}${status === 403 ? '' : '<form method="post" action="/admin"><input type="text" name="username" value="admin" autocomplete="username" hidden><label for="p">Password</label><input id="p" type="password" name="password" autocomplete="current-password" required autofocus><button>Sign in</button></form>'}</body></html>`,
  { status, headers: { ...PRIVATE, 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
const signIn = async (req, env) => {
  if (!env.ADMIN_PASSWORD) return signInPage(403, 'No password has been set yet.');
  let given = ''; try { given = String((await req.formData()).get('password') || ''); } catch (e) { return signInPage(400, 'That didn\'t come through.  Try again.'); }
  // after 10 wrong guesses even the right one has to wait, or a guesser could just keep going
  const wrong = await env.DB.prepare('SELECT n FROM rates WHERE k = ? AND until >= ?').bind(await rateKey(env.DB, ipOf(req), 'a'), now()).first('n');
  if (wrong >= 10) return signInPage(429, 'Too many wrong passwords.  Try again in 5 minutes.');
  if (await sha(given) === await sha(env.ADMIN_PASSWORD)) return new Response(null, { status: 303, headers: { ...PRIVATE, Location: '/admin', ...await stay(env) } });
  await tooMany(env.DB, ipOf(req), 'a'); // counts it
  return signInPage(401, 'Wrong password.');
};
const installs = async db => {
  const [rows, uses, sample, owners] = (await db.batch([db.prepare('SELECT * FROM installs'), db.prepare('SELECT idh, tool FROM sites'), db.prepare("SELECT 1 FROM settings WHERE name = 'sample'"),
    db.prepare('SELECT idh, MIN(person) person FROM browsers GROUP BY idh')])).map(r => r.results);
  const tools = {}; uses.forEach(u => (tools[u.idh] = tools[u.idh] || []).push(u.tool));
  const person = Object.fromEntries(owners.map(o => [o.idh, o.person])); // only known from v97 on, when the script began sending a scrambled account
  return json({ sample: sample.length > 0, installs: rows.map(r => ({ ...JSON.parse(r.env), id: r.idh.slice(0, 6), first: r.first, last: r.last, n: r.reports, v: r.v, person: person[r.idh] ?? null, tools: tools[r.idh] || [] })) });
};

const html = (body, extra = {}) => new Response(body, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', ...extra } });
const PRIVATE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY' };
export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname.replace(/(.)\/$/, '$1'), db = env.DB;
    if (['resocializer.com', 'www.resocializer.com', 'www.' + HOST].includes(url.hostname)) return Response.redirect('https://' + HOST + url.pathname + url.search, 301);
    try {
      if (req.method === 'POST') {
        if (path === '/api/hit') return await hit(req, db);
        if (path === '/api/mine') return await mine(req, db);
        if (path === '/api/early') return await setEarly(req, db);
        if (path === '/api/move') return await takeMove(req, db);
        if (path === '/admin') return await signIn(req, env);
      } else if (req.method === 'GET' || req.method === 'HEAD') {
        if (path === '/') return html(PAGE, { 'Cache-Control': 'public, max-age=300', ...(env.PREVIEW ? { 'X-Robots-Tag': 'noindex' } : {}) });
        if (path === '/share.png') return new Response(Uint8Array.from(atob(SHARE), c => c.charCodeAt(0)), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' } });
        if (path === '/favicon.svg') return new Response(ICON, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' } });
        if (path.startsWith('/img/')) {
          const x = await db.prepare('SELECT type, data FROM files WHERE name = ?').bind(path.slice(5)).first();
          if (x) return new Response(Uint8Array.from(atob(x.data), c => c.charCodeAt(0)), { headers: { 'Content-Type': x.type, 'Cache-Control': 'public, max-age=604800' } });
        }
        if (path === '/api/totals') return await totals(db);
        if (path === '/admin' || path.startsWith('/admin/')) {
          if (path === '/admin/out') return new Response(null, { status: 303, headers: { ...PRIVATE, Location: '/admin', ...cookie('', 0) } });
          if (!await signedIn(req, env)) return env.ADMIN_PASSWORD ? signInPage(401) : signInPage(403, 'No password has been set yet.');
          if (path === '/admin') return html(ADMIN, { ...PRIVATE, ...await stay(env) });
          if (path === '/admin/installs.json') return await installs(db);
        }
      }
      return new Response('Not found', { status: 404 });
    } catch (e) { console.error(path, e); return json({ ok: false }, 500); }
  },
};
