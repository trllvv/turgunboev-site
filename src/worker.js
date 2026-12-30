// turgunboev.com
// 1. One address for the site: www.turgunboev.com -> turgunboev.com (permanent redirect).
// 2. A small, private visit log: the page sends anonymous visit facts to /api/v (no cookies, no IP stored),
//    kept for 90 days in a SQLite Durable Object; the owner reads them from /api/visits with a key.
// 3. Old file addresses that Google still remembers: renamed files move to the new name (301),
//    removed files answer 410 Gone so Google drops them sooner (see OLD_FILES).
// 4. Everything else is served straight from the static files in ./public.

// SHA-256 of the owner's read key (the key itself is not in this public code)
const READ_KEY_SHA256 = '4ed45e7a9bdc9462542eca7e87a0c5812c73ba862ac4c224ae6edd1d585a0893';
const SITE_HOST = 'turgunboev.com';

// Files removed or renamed in redesigns (Nov to Dec 2026). A string is the file that replaced it;
// null means the file is gone for good.
const OLD_FILES = {
  '/img/og.jpg': '/img/og-2026.jpg',
  '/img/g7-gym-900.webp': '/img/g7-gym-600.webp',
  '/img/n-class.webp': '/img/n-class2.webp',
  '/img/n-class-760.webp': '/img/n-class2-760.webp',
  '/img/n-techstars.webp': '/img/n-techstars2.webp',
  '/img/n-camera-760.webp': '/img/n-camera-tile-760.webp',
  '/img/n-cifs-760.webp': '/img/n-cifs-tile-760.webp',
  '/img/jus.webp': null, '/img/jus-900.webp': null,
  '/img/g5-sea.webp': null, '/img/g5-sea-900.webp': null,
  '/img/n-football.webp': null, '/img/n-football-760.webp': null,
  '/img/t-passport.webp': null, '/img/t-passport-760.webp': null,
  '/img/earth-2048.webp': null, '/img/earth-4096.webp': null,
  '/img/clouds-2048.webp': null, '/img/clouds-4096.webp': null,
  '/img/pin-fukuoka.webp': null, '/img/pin-tashkent.webp': null,
  '/fonts/name-am.woff2': null, '/fonts/name-bn.woff2': null, '/fonts/name-gu.woff2': null,
  '/fonts/name-kn.woff2': null, '/fonts/name-ml.woff2': null, '/fonts/name-pa.woff2': null,
  '/fonts/name-si.woff2': null, '/fonts/name-ta.woff2': null, '/fonts/name-te.woff2': null
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === 'www.turgunboev.com') {
      url.hostname = SITE_HOST;
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === '/api/v') return logVisit(request, env, url);
    if (url.pathname === '/api/visits') return readVisits(request, env, url);
    if (Object.hasOwn(OLD_FILES, url.pathname)) {
      const to = OLD_FILES[url.pathname];
      if (to) return Response.redirect('https://' + SITE_HOST + to, 301);
      return new Response('Gone', { status: 410, headers: { 'cache-control': 'public, max-age=86400', 'x-robots-tag': 'noindex' } });
    }
    return env.ASSETS.fetch(request);
  }
};

const store = env => env.VISITS.get(env.VISITS.idFromName('main'));
const nocache = { 'cache-control': 'no-store' };

async function logVisit(request, env, url) {
  if (request.method !== 'POST' || url.hostname !== SITE_HOST) return new Response(null, { status: 204, headers: nocache });
  let d;
  try {
    const text = await request.text();
    if (text.length > 4000) return new Response(null, { status: 413 });
    d = JSON.parse(text);
  } catch { return new Response(null, { status: 400 }); }
  if (typeof d.s !== 'string' || !/^[a-z0-9]{12,40}$/.test(d.s)) return new Response(null, { status: 400 });
  const cf = request.cf || {};
  const ua = request.headers.get('user-agent') || '';
  if (/bot|crawl|spider|headless|lighthouse|preview|facebookexternalhit|telegrambot/i.test(ua)) return new Response(null, { status: 204, headers: nocache });
  const p = parseUA(ua);
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const num = (v, max) => (Number.isFinite(+v) ? Math.max(0, Math.min(max, Math.round(+v))) : 0);
  const list = (v, n, len) => (Array.isArray(v) ? v.slice(0, n).map(x => str(String(x), len)) : []);
  // "name:number,name:number" and nothing else
  const pairs = (v, n) => (typeof v === 'string' ? v.split(',').filter(x => /^[a-z0-9-]{1,24}:\d{1,6}$/.test(x)).slice(0, n).join(',') : '');
  const row = {
    sid: d.s,
    country: str(cf.country, 4), city: str(cf.city, 60), region: str(cf.region, 60),
    os: p.os, osv: p.osv, browser: p.browser, bver: p.bver, device: p.device,
    model: str(d.mo, 40), screen: str(d.sc, 20), tz: str(d.tz, 40),
    ref: str(d.r, 80), langs: list(d.ls, 12, 3).join('>'), secs: list(d.se, 10, 12).join(','),
    maxsec: str(d.mx, 12), dur: num(d.du, 86400), pages: num(d.pg, 500),
    stime: /^[a-z]{1,12}:\d{1,5}(,[a-z]{1,12}:\d{1,5}){0,9}$/.test(d.st || '') ? d.st : '',
    // new or returning (random number), link mark (?s=tg), links pressed, photos looked at (seconds), opening speed (ms)
    vid: /^[a-z0-9]{12,24}$/.test(d.v || '') ? d.v : '',
    src: /^[a-z0-9]{1,12}$/.test(d.sr || '') ? d.sr : '',
    clicks: pairs(d.ck, 6), photos: pairs(d.ph, 60), perf: pairs(d.pf, 2),
    // 'Tap to enter' (ms until it was pressed, or 'no'), and the section each language change was made in
    gate: /^(no|\d{1,8})$/.test(d.gt || '') ? d.gt : '',
    lsec: (Array.isArray(d.lc) ? d.lc : []).filter(x => /^[a-z]{2}@[a-z]{1,12}$/.test(x)).slice(0, 12).join(',')
  };
  await store(env).fetch('https://do/log', { method: 'POST', body: JSON.stringify(row) });
  return new Response(null, { status: 204, headers: nocache });
}

async function readVisits(request, env, url) {
  const key = request.headers.get('x-key') || '';
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map(b => b.toString(16).padStart(2, '0')).join('');
  if (!key || hash !== READ_KEY_SHA256) return new Response('Not found', { status: 404, headers: nocache });
  const from = Date.parse(url.searchParams.get('from') || '') || Date.now() - 864e5;
  const to = Date.parse(url.searchParams.get('to') || '') || Date.now();
  const r = await store(env).fetch(`https://do/read?from=${from}&to=${to}`);
  return new Response(r.body, { headers: { 'content-type': 'application/json', ...nocache } });
}

// Operating system, browser and device type from the user agent (the page adds the phone model where the browser offers it)
function parseUA(ua) {
  let os = 'Other', osv = '', device = 'desktop', m;
  if ((m = ua.match(/iPhone OS (\d+)[_.](\d+)/))) { os = 'iOS'; osv = m[1] + '.' + m[2]; device = 'phone'; }
  else if ((m = ua.match(/iPad.*OS (\d+)[_.](\d+)/))) { os = 'iPadOS'; osv = m[1] + '.' + m[2]; device = 'tablet'; }
  else if ((m = ua.match(/Android (\d+(?:\.\d+)?)/))) { os = 'Android'; osv = m[1]; device = /Mobile/.test(ua) ? 'phone' : 'tablet'; }
  else if (/Windows NT/.test(ua)) os = 'Windows';
  else if ((m = ua.match(/Mac OS X (\d+)[_.](\d+)/))) { os = 'macOS'; osv = m[1] + '.' + m[2]; }
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = 'Linux';
  const B = [['Instagram', /Instagram (\d+)/], ['Facebook', /FBAV\/(\d+)/], ['Telegram', /Telegram\/?(\d+)?/], ['Yandex', /YaBrowser\/(\d+)/],
    ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Edge', /Edg[A-Za-z]*\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+).*Safari/]];
  let browser = 'Other', bver = '';
  for (const [name, re] of B) { const x = ua.match(re); if (x) { browser = name; bver = x[1] || ''; break; } }
  return { os, osv, browser, bver, device };
}

const EXTRA = ['vid', 'src', 'clicks', 'photos', 'perf', 'gate', 'lsec'];

// The visit log: one row per visit (a visit continues across language switches in the same tab;
// coming back after a minute or more away starts a new one)
export class VisitLog {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS visits (
      sid TEXT PRIMARY KEY, first INTEGER, last INTEGER, country TEXT, city TEXT, region TEXT,
      os TEXT, osv TEXT, browser TEXT, bver TEXT, device TEXT, model TEXT, screen TEXT, tz TEXT,
      ref TEXT, langs TEXT, secs TEXT, maxsec TEXT, dur INTEGER, pages INTEGER)`);
    // seconds spent in each section ("about:40,early:25"), added Dec 2026
    try { this.sql.exec('ALTER TABLE visits ADD COLUMN stime TEXT'); } catch {}
    // visitor number, link mark, links pressed, photos looked at, opening speed, added late Dec 2026
    for (const c of EXTRA) { try { this.sql.exec(`ALTER TABLE visits ADD COLUMN ${c} TEXT`); } catch {} }
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/log') {
      const r = await request.json(), now = Date.now();
      const old = this.sql.exec('SELECT * FROM visits WHERE sid = ?', r.sid).toArray()[0];
      this.sql.exec(`INSERT OR REPLACE INTO visits (sid, first, last, country, city, region, os, osv, browser, bver, device,
        model, screen, tz, ref, langs, secs, maxsec, dur, pages, stime, ${EXTRA.join(', ')}) VALUES (${Array(21 + EXTRA.length).fill('?').join(',')})`,
        r.sid, old ? old.first : now, now, r.country, r.city, r.region, r.os, r.osv, r.browser, r.bver, r.device,
        r.model, r.screen, r.tz, r.ref, r.langs, r.secs, r.maxsec, Math.max(r.dur, old ? old.dur : 0), Math.max(r.pages, old ? old.pages : 0),
        r.stime || (old ? old.stime : '') || '', ...EXTRA.map(k => r[k] || (old ? old[k] : '') || ''));
      if (Math.random() < 0.02) this.sql.exec('DELETE FROM visits WHERE last < ?', now - 90 * 864e5);
      return new Response(null, { status: 204 });
    }
    if (url.pathname === '/read') {
      const rows = this.sql.exec('SELECT * FROM visits WHERE first >= ? AND first < ? ORDER BY first',
        +url.searchParams.get('from'), +url.searchParams.get('to')).toArray();
      return Response.json(rows);
    }
    return new Response(null, { status: 404 });
  }
}
