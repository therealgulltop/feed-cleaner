// ==UserScript==
// @name         Feed Cleaner
// @version      114
// @namespace    https://github.com/therealgulltop/feed-cleaner
// @description  Puts the social back in social media: hides ads, suggestions and posts from strangers in your Facebook and LinkedIn feeds, on a phone or a computer.
// @updateURL    https://raw.githubusercontent.com/therealgulltop/feed-cleaner/main/feed-cleaner.user.js
// @downloadURL  https://raw.githubusercontent.com/therealgulltop/feed-cleaner/main/feed-cleaner.user.js
// @match        https://www.facebook.com/*
// @match        https://m.facebook.com/*
// @match        https://www.linkedin.com/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM.getValue
// @grant        GM.setValue
// @connect      raw.githubusercontent.com
// @connect      www.facebook.com
// @connect      blog.throbs.net
// ==/UserScript==
// One script for Facebook (phone and computer layouts) and LinkedIn.  It only changes what's on your screen.
// Tap the logo in the bottom corner for settings, and the percentage beside it for what's been hidden.
(async () => {
  const root = document.documentElement;
  if (root.dataset.feedCleaner) return; // another copy of this script is already running
  if (root.dataset.fbmcRunning || root.dataset.fbcdRunning || root.dataset.licRunning) return; // an older FB Cleaner / LI Cleaner is cleaning this page
  root.dataset.feedCleaner = '114';
  // ================= shared by every site: storage, menu, counter and breakdown, update check, anonymous counts =================
  const VER = 114, NAME = 'Resocializer';
  const FILE = 'https://raw.githubusercontent.com/therealgulltop/feed-cleaner/main/feed-cleaner.user.js';
  // Early mode: everyone runs the same build; features still being tried are hidden unless early() is true (none right now).
  // Switched on from the hidden developer rows, saved on the blog, and picked up by your other browsers when a page loads or the menu opens.
  const early = () => store.get('fc-early', 0) === 1;
  const setEarly = on => store.set('fc-early', on ? 1 : 0);
  const verLabel = () => 'v' + VER + (early() ? ' early' : '');
  const DAY = 864e5, REPORT = 3e5, LEAVE = 6e4, RED = '#e0245e';
  const TOUCH = matchMedia('(pointer:coarse)').matches;
  // Saved in the page's own storage, with a copy in the userscript manager's storage: a site can wipe its page storage
  // (Facebook did, taking the totals with it), so a missing key is restored from the copy.
  // Some managers (Userscripts, for Safari) only have the newer GM.getValue, which answers later.  There, the copies are read
  // before anything else starts, and COPIES lists their names.  If they can't be read, they aren't written either.
  const COPIES = 'fc-copies', copies = {};
  let copy = null;
  if (typeof GM_getValue === 'function' && typeof GM_setValue === 'function') copy = { get: k => GM_getValue(k, null), set: (k, s) => GM_setValue(k, s) };
  else if (typeof GM === 'object' && GM && typeof GM.getValue === 'function' && typeof GM.setValue === 'function') {
    const read = async () => {
      const names = JSON.parse(await GM.getValue(COPIES, '[]'));
      const all = await Promise.all(names.map(k => GM.getValue(k, null)));
      names.forEach((k, i) => { copies[k] = all[i]; });
      return true;
    };
    const failed = e => { console.warn(NAME + ': could not write to the userscript manager\'s storage', e); };
    const ok = await Promise.race([read().catch(() => false), new Promise(no => setTimeout(no, 3000, false))]);
    if (ok) copy = { get: k => k in copies ? copies[k] : null, set: (k, s) => {
      const isNew = !(k in copies); copies[k] = s;
      GM.setValue(k, s).catch(failed);
      if (isNew) GM.setValue(COPIES, JSON.stringify(Object.keys(copies))).catch(failed);
    } };
  }
  const store = {
    get(k, d) {
      try {
        let raw = localStorage.getItem(k);
        if (copy) {
          const c = copy.get(k);
          if (raw === null && typeof c === 'string') { raw = c; try { localStorage.setItem(k, c); } catch (e) {} } // wiped: put it back
          else if (raw !== null && typeof c !== 'string') copy.set(k, raw); // no copy yet: make one
        }
        const v = JSON.parse(raw || 'null'); return v === null ? d : v;
      } catch (e) { return d; }
    },
    set(k, v) {
      const s = typeof v === 'string' ? v : JSON.stringify(v);
      try { localStorage.setItem(k, s); } catch (e) {}
      if (copy) try { copy.set(k, s); } catch (e) {}
    },
  };
  const loadOpt = (key, defaults) => Object.assign({}, defaults, store.get(key, {}));
  // every element is built with createElement: LinkedIn refuses innerHTML (Trusted Types)
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; };
  const SOFT = '#cfd2d6'; // secondary text: still quieter than the main text, but easy to read on the glass
  const GLASS = 'background:rgba(36,37,38,.7);-webkit-backdrop-filter:blur(14px) saturate(160%);backdrop-filter:blur(14px) saturate(160%);border:1px solid rgba(255,255,255,.14)';
  const logo = () => {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
    const add = (tag, a) => { const n = document.createElementNS(NS, tag); Object.keys(a).forEach(k => n.setAttribute(k, a[k])); s.appendChild(n); };
    s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('width', '100%'); s.setAttribute('height', '100%'); s.style.display = 'block';
    add('circle', { cx: 50, cy: 50, r: 42, fill: 'none', stroke: RED, 'stroke-width': 9 });
    add('line', { x1: 69, y1: 31, x2: 31, y2: 69, stroke: RED, 'stroke-width': 9, 'stroke-linecap': 'round' });
    add('circle', { cx: 34, cy: 36, r: 8, fill: 'none', stroke: '#8a8d91', 'stroke-width': 6 });
    add('circle', { cx: 66, cy: 64, r: 8, fill: 'none', stroke: '#8a8d91', 'stroke-width': 6 });
    return s;
  };

  // ---- update check: the userscript manager updates the script by itself, but slowly.  So the notice waits until this browser has
  // been behind for 3 days, and closing it keeps it away for a week ----
  // manual (a tap on the version) skips the waiting and the 5-minute memory; done(latest or null) reports back
  const WAIT = 3 * DAY, QUIET = 7 * DAY, STRIP = 34;
  const checkLatest = (site, manual, done) => {
    if (typeof GM_xmlhttpRequest !== 'function') { if (done) done(null); return; }
    const KEY = 'fc-latest';
    const tell = latest => {
      if (!(latest > VER) || document.querySelector('.fc-stale')) return;
      let behind = store.get('fc-behind', null);
      if (!behind || behind.ver !== VER) store.set('fc-behind', behind = { ver: VER, at: Date.now() });
      if (!manual && (Date.now() - behind.at < WAIT || Date.now() - store.get('fc-quiet', 0) < QUIET)) return;
      // a slim strip under the site's own header.  It pushes the page down and scrolls away with it; after a tap on the version it stays in view
      let top = 0;
      document.querySelectorAll('[role="banner"],[role="banner"] *').forEach(e => {
        const q = e.getBoundingClientRect();
        if (q.top <= 1 && q.height > 30 && q.height < 150 && getComputedStyle(e).position === 'fixed') top = Math.max(top, q.bottom);
      });
      const b = el('div', 'position:' + (manual ? 'fixed' : 'absolute') + ';left:0;right:0;top:' + top + 'px;z-index:2;height:' + STRIP + 'px;box-sizing:border-box;background:#242526;color:#e4e6eb;border-bottom:1px solid #3e4042;font:13px/1 system-ui,sans-serif;display:flex;gap:6px;align-items:center;justify-content:center;white-space:nowrap');
      b.className = 'fc-stale';
      const pad = document.body.style.paddingTop;
      // Update opens the script itself, which the userscript manager turns into its update page
      const a = el('a', 'color:#ff6b93;font-weight:600;text-decoration:underline', 'Update');
      a.target = '_blank'; a.rel = 'noopener'; a.href = FILE + '?v=' + latest;
      const x = el('span', 'cursor:pointer;color:#b0b3b8;font-size:15px;padding:8px', '✕');
      x.setAttribute('role', 'button'); x.title = 'Dismiss';
      x.addEventListener('click', () => { b.remove(); document.body.style.paddingTop = pad; store.set('fc-quiet', Date.now()); });
      b.append(el('span', '', NAME + ' v' + latest + ' is out.'), a, el('span', '', 'then reopen ' + site), x);
      document.body.appendChild(b);
      if (!manual) document.body.style.paddingTop = STRIP + 'px';
    };
    const c = store.get(KEY, null);
    if (!manual && c && Date.now() - c.at < 5 * 60000) return tell(c.v);
    GM_xmlhttpRequest({ method: 'GET', url: FILE + (manual ? '?_=' + Date.now() : ''), onload: r => {
      const m = /@version\s+(\d+)/.exec(r.responseText || ''); if (!m) { if (done) done(null); return; }
      store.set(KEY, { at: Date.now(), v: +m[1] });
      tell(+m[1]);
      if (done) done(+m[1]);
    }, onerror: () => { if (done) done(null); } });
  };

  // ---- "Share my results": a picture of your counts, drawn here and sent nowhere unless you share it ----
  const PAGE = 'resocializer.app', HOME = 'https://' + PAGE + '/';
  // the day as the person's own calendar has it, n days ago
  const dayKey = (n = 0) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const since = t => 'since ' + new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const WEEK = 'in the last 7 days';
  // hidden counts under one name per kind (a stranger is 'strangers' on Facebook, 'others' or 'randos' on LinkedIn)
  const KIND = { others: 'strangers', randos: 'strangers' };
  const addTo = (to, seen, hidden) => { to.seen += seen; Object.keys(hidden || {}).forEach(k => { const t = KIND[k] || k; to.hidden[t] = (to.hidden[t] || 0) + hidden[k]; }); return to; };
  // a full week has been kept by day once counting by day began 7 or more days ago; until then use everything since the count started
  const fullWeek = started => !!started && started <= dayKey(6);
  const cleanedOf = t => Object.values(t.hidden || {}).reduce((a, b) => a + b, 0);
  // Everything about more than one browser (Total, Browsers, the share picture) comes from one list, a row per browser:
  // { me, browser, system, first, last, tools: { 'fb-desktop': { seen, hidden, week: { seen, hidden } }, li: ... } }
  const rowTotal = b => { const o = { seen: 0, cleaned: 0 }; Object.values(b.tools).forEach(t => { o.seen += t.seen; o.cleaned += cleanedOf(t); }); return o; };
  const siteOf = tool => /^li/.test(tool) ? 'LinkedIn' : 'Facebook';
  const sumUp = (list, week) => {
    const o = { seen: 0, hidden: {}, sites: {} };
    list.forEach(b => Object.keys(b.tools).forEach(k => { const t = week ? b.tools[k].week : b.tools[k], n = cleanedOf(t); addTo(o, t.seen, t.hidden); if (n) o.sites[siteOf(k)] = (o.sites[siteOf(k)] || 0) + n; }));
    return o;
  };
  // wording for people who've never seen the menu
  const CARD_LABEL = { ads: 'Ads', suggestions: 'Suggestions', strangers: 'Strangers', plain: 'Backgrounds', ai: 'AI content', reels: 'Reels', reactions: 'Someone reacted', comments: 'Someone commented' };
  // the same kinds as the menu names them, in the order the Total tab lists them
  const ROW_LABEL = { ads: 'Ads', suggestions: 'Suggestions', strangers: 'Randos', ai: 'AI content', reels: 'Reels', reactions: 'Reactions', comments: 'Comments', plain: 'Backgrounds removed' };
  // res: { seen, hidden, sites, when, browsers, everyone }.  detail adds a bar for each kind
  const drawCard = (res, detail) => {
    const names = Object.keys(res.sites);
    const rows = !detail ? [] : Object.keys(res.hidden).filter(t => res.hidden[t] > 0).sort((a, b) => res.hidden[b] - res.hidden[a]);
    // with the breakdown it's as tall as its rows need, at least square, so every kind is listed and they add up to the total
    const top = names.length > 1 ? 595 : 545, step = 58, last = top + (rows.length - 1) * step;
    const S = 1080, H = detail ? Math.max(S, last + 170) : top + 95, M = 54, cv = el('canvas'), g = cv.getContext('2d'), F = 'system-ui, sans-serif';
    cv.width = S; cv.height = H;
    const text = (t, x, y, font, color, align) => { g.font = font + ' ' + F; g.fillStyle = color; g.textAlign = align || 'left'; g.fillText(t, x, y); };
    const ring = (x, y, rad, w, color) => { g.beginPath(); g.arc(x, y, rad, 0, 7); g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
    g.fillStyle = '#18191a'; g.fillRect(0, 0, S, H);
    g.fillStyle = RED; g.fillRect(0, 0, S, 14);
    // the logo, same shape as logo()
    const lx = M, ly = 70, k = .9;
    ring(lx + 50 * k, ly + 50 * k, 42 * k, 9 * k, RED);
    g.beginPath(); g.moveTo(lx + 69 * k, ly + 31 * k); g.lineTo(lx + 31 * k, ly + 69 * k); g.lineCap = 'round'; g.stroke();
    ring(lx + 34 * k, ly + 36 * k, 8 * k, 6 * k, '#8a8d91'); ring(lx + 66 * k, ly + 64 * k, 8 * k, 6 * k, '#8a8d91');
    text(NAME, M + 112, 132, '600 50px', '#e4e6eb');
    const total = cleanedOf(res);
    text(total.toLocaleString(), M - 6, 310, '800 150px', '#fff');
// on one line, as big as fits
    const what = (total === 1 ? 'post' : 'posts') + ' cleaned ' + (res.everyone ? 'globally in ' : 'from my ') + names.join(' and ') + (names.length > 1 ? ' feeds' : ' feed');
    g.font = '600 100px ' + F; text(what, M, 404, '600 ' + Math.min(60, Math.floor(100 * (S - 2 * M) / g.measureText(what).width)) + 'px', '#fff');
    text(res.when + (res.seen ? ' · ' + Math.round(100 * total / res.seen) + '% of the feed' : '') + (res.browsers > 1 ? ' · ' + res.browsers + ' browsers' : ''), M, 462, '400 34px', '#b0b3b8');
    if (names.length > 1) text(names.map(n => n + ' ' + res.sites[n].toLocaleString()).join('  ·  '), M, 511, '400 34px', '#b0b3b8');
    // the bars start after the longest label and stop before the longest number
    const label = t => CARD_LABEL[t] || t, wide = (list, font) => { g.font = font + ' ' + F; return Math.max(0, ...list.map(t => g.measureText(t).width)); };
    const bx = M + wide(rows.map(label), '400 36px') + 32, bw = S - M - wide(rows.map(t => res.hidden[t].toLocaleString()), '600 36px') - 32 - bx;
    rows.forEach((t, i) => {
      const y = top + i * step;
      text(label(t), M, y, '400 36px', '#e4e6eb');
      g.fillStyle = RED; g.fillRect(bx, y - 24, Math.max(6, bw * res.hidden[t] / res.hidden[rows[0]]), 24);
      text(res.hidden[t].toLocaleString(), S - M, y, '600 36px', '#e4e6eb', 'right');
    });
    text('Resocialize yours, free:  ' + PAGE, M, H - 70, '600 38px', '#fff');
    return cv;
  };
  // ---- filling in a new post for you (computer layouts).  It stops there: posting is always your own click ----
  const waitFor = async (find, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = find(); if (v) return v; await new Promise(r => setTimeout(r, 150)); } throw new Error('not found'); };
  const paste = (box, data) => { box.focus(); const d = new DataTransfer(); if (typeof data === 'string') d.setData('text/plain', data); else d.items.add(data); box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); };
  // the new post's empty text box; one you've already started is left alone
  const emptyBox = async find => { const box = await waitFor(find); await new Promise(r => setTimeout(r, 400)); if (box.innerText.trim()) throw new Error('started'); return box; };
  const postText = res => NAME + (res.everyone ? ' has' : '') + ' cleaned ' + cleanedOf(res).toLocaleString() + ' posts ' + (res.everyone ? 'globally in ' : 'out of my ') + Object.keys(res.sites).join(' and ') + (Object.keys(res.sites).length > 1 ? ' feeds ' : ' feed ') + res.when + '.\n\nIt\'s free: ' + HOME;

  // draft: ({ file, text }) => {} fills in a new post on this site, or undefined where that isn't possible
  // pending: a promise of { res, note }; the box opens at once and the picture follows
  // everyone's totals, the same ones as the counter on the page
  const COUNTING_SINCE = new Date(2026, 11, 7);
  const askEveryone = () => new Promise((ok, no) => GM_xmlhttpRequest({ method: 'GET', url: API + 'totals', timeout: 8000, anonymous: true, onerror: no, ontimeout: no, onload: r => {
    try {
      const t = JSON.parse(r.responseText), res = { seen: 0, hidden: {}, sites: {}, everyone: true, browsers: 0, when: since(COUNTING_SINCE) };
      Object.keys(TOTAL_SITES).forEach(k => { const h = Object.assign({}, t[k].hidden, { plain: t[k].plain }); addTo(res, t[k].seen, h); res.sites[TOTAL_SITES[k]] = cleanedOf({ hidden: h }); });
      ok(res);
    } catch (e) { no(e); }
  } }));
  const TOTAL_SITES = { fb: 'Facebook', li: 'LinkedIn' };
  const openCard = (pending, draft) => {
    const back = el('div', 'position:fixed;inset:0;z-index:10002;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);font:14px/1.4 system-ui,sans-serif');
    back.className = 'fc-card'; back.setAttribute('role', 'dialog'); back.setAttribute('aria-label', 'Share my results');
    const box = el('div', 'box-sizing:border-box;width:min(420px,calc(100vw - 24px),calc(100vh - 130px));padding:12px;border-radius:12px;background:#242526;color:#e4e6eb');
    const bar = el('div', 'display:flex;flex-wrap:wrap;gap:8px;margin-top:10px'), note = el('div', 'margin-top:8px;color:' + SOFT + ';font-size:14px');
    note.setAttribute('role', 'status');
    const close = () => { back.remove(); removeEventListener('keydown', esc, true); };
    const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const button = (label, main, fn) => {
      const b = el('button', 'cursor:pointer;padding:7px 14px;border-radius:6px;border:1px solid ' + (main ? RED : '#5d6064') + ';background:' + (main ? RED : 'transparent') + ';color:#fff;font:600 14px/1.2 system-ui,sans-serif', label);
      b.type = 'button'; b.addEventListener('click', fn); bar.appendChild(b);
    };
    // whose results, and how much of them.  The breakdown choice is remembered
    const picks = el('div', 'display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;margin-top:10px'), pic = el('div');
    const pick = (type, label, on, fn) => {
      const l = el('label', 'display:flex;align-items:center;gap:6px;cursor:pointer'), i = el('input', 'width:15px;height:15px;margin:0;cursor:pointer;accent-color:' + RED);
      i.type = type; if (type === 'radio') i.name = 'fc-who'; i.checked = on; i.addEventListener('change', () => { fn(i.checked); draw(); }); l.append(i, label); picks.appendChild(l);
    };
    let who = 'mine', detail = store.get('fc-card-detail', 0) === 1, turn = 0;
    const asked = { mine: pending }; // each is asked for once
    pick('radio', 'Mine', true, () => { who = 'mine'; }); pick('radio', 'Everyone’s', false, () => { who = 'all'; asked.all = asked.all || askEveryone().then(res => ({ res, note: '' })); });
    pick('checkbox', 'Show the breakdown', detail, on => { detail = on; store.set('fc-card-detail', on ? 1 : 0); });
    // the picture is made ahead of the tap: browsers only allow sharing and copying right after one
    // (canShare is false where the site itself forbids sharing; a phone then gets Save, since apps rarely take a pasted picture)
    let file = null, shown = null;
    const save = () => { const a = el('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); note.textContent = 'Saved to your downloads.  Add it to a post as a photo.'; };
    const failed = what => e => { if (e && e.name === 'AbortError') return; note.textContent = what + ' didn\'t work here.  Use Save instead.'; };
    const buttons = () => {
      let canShare = false; try { canShare = TOUCH && !!navigator.canShare && navigator.canShare({ files: [file] }); } catch (e) {}
      if (draft) button('Start my post', true, () => {
        back.style.display = 'none'; // the site's own box opens in its place
        draft({ file, text: postText(shown) }).then(close, e => { back.style.display = 'flex'; note.textContent = e.message === 'started' ? 'You already have a post started, so I left it alone.' : 'Couldn\'t fill in the post here.  Use Copy picture instead.'; });
      });
      if (canShare) button('Share', true, () => { navigator.share({ files: [file], text: 'https://' + PAGE + '/' }).catch(failed('Sharing')); });
      else if (!TOUCH && navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem === 'function') button('Copy picture', !draft, () => { navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]).then(() => { note.textContent = 'Copied.  Paste it into a new post.'; }, failed('Copying')); });
      button('Save', !bar.childElementCount, save);
      button('Close', false, close);
    };
    const draw = () => {
      const mine = ++turn, late = () => mine !== turn || !back.isConnected; // closed, or another choice made, while waiting
      bar.style.visibility = 'hidden'; pic.style.opacity = '.3'; // no sharing the last picture by mistake
      note.textContent = who === 'mine' ? 'Adding up your browsers...' : 'Getting everyone\'s total...';
      asked[who].then(({ res, note: why }) => {
        if (late()) return;
        const cv = drawCard(res, detail);
        cv.style.cssText = 'display:block;width:100%;height:auto;border-radius:8px';
        box.style.width = 'min(420px,calc(100vw - 24px),calc((100vh - 170px) * ' + (cv.width / cv.height).toFixed(3) + '))';
        pic.replaceChildren(cv);
        cv.toBlob(blob => {
          if (late()) return;
          if (!blob) { note.textContent = 'This browser couldn\'t make the picture.'; return; }
          file = new File([blob], 'resocializer-results.png', { type: 'image/png' }); shown = res; note.textContent = why;
          if (!bar.childElementCount) buttons();
          bar.style.visibility = pic.style.opacity = '';
        }, 'image/png');
      }, () => { if (late()) return; asked[who] = null; note.textContent = 'Couldn\'t get everyone\'s total.  Try again in a minute.'; });
    };
    draw();
    box.append(pic, picks, bar, note); back.appendChild(box);
    back.addEventListener('click', e => { e.stopPropagation(); if (e.target === back) close(); });
    addEventListener('keydown', esc, true);
    document.body.appendChild(back);
  };

  // ---- one scrambled ID for the account you're signed in to, the same in all your browsers, so their counts can be added up ----
  // the account number itself is never sent; the site scrambles this again with its own secret before saving it
  const scramble = async (fam, acct) => {
    const enc = new TextEncoder(), key = await crypto.subtle.importKey('raw', enc.encode(String(acct)), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('feed-cleaner|' /* the old name stays: changing it would split people's saved counts */ + fam), iterations: 300000 }, key, 256);
    return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
  };
  const API = 'https://blog.throbs.net/wp-json/cleaner/v1/';
  const askBlog = (path, data) => new Promise(ok => {
    const no = () => ok(null);
    GM_xmlhttpRequest({ method: 'POST', url: API + path, data: JSON.stringify(data), headers: { 'Content-Type': 'application/json' }, timeout: 8000, anonymous: true,
      onload: r => { try { ok(r.status === 200 ? JSON.parse(r.responseText) : null); } catch (e) { no(); } }, onerror: no, ontimeout: no });
  });

  // ---- the controls for one site.  cfg:
  //   site       'Facebook' / 'LinkedIn' (shown beside the name)
  //   about      the page the name links to
  //   opt, optKey   the settings object and where it's saved
  //   options    [[setting, label, parent setting for an indented sub-option, tooltip], ...]; 'debug' stays hidden (see below)
  //   types      [[key, label], ...] the kinds of hidden post, in the order the breakdown lists them
  //   counts     () => ({ seen, hidden: { key: n }, plain }) for this tab since it loaded (plain is optional: backgrounds removed)
  //   note       () => a line for the foot of the Total tab, or ''
  //   side       'right' or 'left': which bottom corner the controls start in
  //   posKey, lifeKey, teleKey   where the spot, the lifetime totals and the last report are saved
  //   tool       the name this site's counts are reported under; teleNames renames a type in the report ({ others: 'randos' })
  //   account    () => a promise of the signed-in account's number on this site, or null
  //   draft      optional: fills in a new post on this site, see openCard
  //   onSetting  k => {} called after a setting changes
  const startUI = cfg => {
    const { opt, side } = cfg, other = side === 'right' ? 'left' : 'right';
    const save = () => store.set(cfg.optKey, opt);
    // ---- lifetime totals for this browser (the Total tab): this tab's new counts are added to the saved totals every few seconds ----
    const zero = () => { const h = {}; cfg.types.forEach(([k]) => { h[k] = 0; }); return h; };
    const readLife = () => { const l = store.get(cfg.lifeKey, null); return Object.assign({ since: Date.now(), seen: 0, plain: 0 }, l, { hidden: Object.assign(zero(), l && l.hidden) }); };
    let life = readLife(), sent = { seen: 0, plain: 0, hidden: zero() }, lifeAt = 0;
    const now = () => { const c = cfg.counts(); return { seen: c.seen, plain: c.plain || 0, hidden: Object.assign(zero(), c.hidden) }; };
    const saveLife = c => {
      if (Date.now() - lifeAt < 3000 || (c.seen === sent.seen && c.plain === sent.plain && cfg.types.every(([k]) => c.hidden[k] === sent.hidden[k]))) return;
      lifeAt = Date.now();
      life = readLife(); // another tab may have added to it
      life.seen += c.seen - sent.seen; life.plain += c.plain - sent.plain;
      cfg.types.forEach(([k]) => { life.hidden[k] += c.hidden[k] - sent.hidden[k]; });
      // the same additions kept by day, for the last 7 days on the share picture (an Undo can lower a day, never below zero)
      if (!life.daysFrom) life.daysFrom = dayKey();
      const days = life.days = life.days || {}, d = days[dayKey()] = days[dayKey()] || { seen: 0, hidden: zero() };
      d.seen = Math.max(0, d.seen + c.seen - sent.seen);
      cfg.types.forEach(([k]) => { d.hidden[k] = Math.max(0, (d.hidden[k] || 0) + c.hidden[k] - sent.hidden[k]); });
      d.hidden.plain = Math.max(0, (d.hidden.plain || 0) + c.plain - sent.plain);
      const oldest = dayKey(6); Object.keys(days).forEach(k => { if (k < oldest) delete days[k]; });
      sent = c;
      store.set(cfg.lifeKey, life);
      shareCounts();
    };
    // ---- anonymous counts for the totals on the page: every 5 minutes while in use, only what was added since the last report ----
    // ---- what this browser is, for the private install list: only what any website already sees (no name, no account, no address) ----
    let hiUA = null;
    try { if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) navigator.userAgentData.getHighEntropyValues(['platformVersion', 'model', 'fullVersionList']).then(v => { hiUA = v; }).catch(() => {}); } catch (e) {}
    const envInfo = () => {
      const d = navigator.userAgentData;
      const e = { ua: navigator.userAgent, platform: navigator.platform || '', lang: navigator.language || '', sw: screen.width, sh: screen.height, vw: innerWidth, vh: innerHeight, depth: screen.colorDepth, dpr: devicePixelRatio || 1,
        touch: navigator.maxTouchPoints || 0, cores: navigator.hardwareConcurrency || 0, mem: navigator.deviceMemory || 0, dark: matchMedia('(prefers-color-scheme: dark)').matches ? 1 : 0, layout: cfg.tool };
      try { e.tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (x) {}
      try { e.mgr = typeof GM_info === 'object' && GM_info ? ((GM_info.scriptHandler || '') + ' ' + (GM_info.version || '')).trim() : ''; } catch (x) {}
      if (d) { e.os = d.platform || ''; e.mobile = d.mobile ? 1 : 0; e.brands = ((hiUA && hiUA.fullVersionList) || d.brands || []).map(x => x.brand + ' ' + x.version).join(', '); }
      if (hiUA) { e.osv = hiUA.platformVersion || ''; e.model = hiUA.model || ''; }
      e.opts = Object.keys(cfg.opt).filter(k => cfg.opt[k] === true).join(',');
      return e;
    };
    // what to call this browser in your own list
    const myName = () => {
      const u = navigator.userAgent, d = navigator.userAgentData, major = v => String(v).split('.')[0];
      const list = ((hiUA && hiUA.fullVersionList) || (d && d.brands) || []).filter(b => !/^Not|Not.?A.?Brand/i.test(b.brand));
      const b = list.find(x => x.brand !== 'Chromium') || list[0];
      const m = /(Edg|EdgA|Firefox|OPR|SamsungBrowser|Chrome|Version)\/(\d+)/.exec(u.replace(/Chrome\/\d+(?=.*(Edg|EdgA|OPR|SamsungBrowser)\/)/, ''));
      let browser = b ? b.brand.replace(/^(Microsoft|Google) /, '') + ' ' + major(b.version) : m ? ({ Edg: 'Edge', EdgA: 'Edge', OPR: 'Opera', SamsungBrowser: 'Samsung Internet', Version: 'Safari' }[m[1]] || m[1]) + ' ' + m[2] : 'Browser';
      let system = d && d.platform || (/Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Mac/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : '');
      const v = hiUA && hiUA.platformVersion ? +major(hiUA.platformVersion) : 0;
      if (system === 'Windows') system += v >= 13 ? ' 11' : v ? ' 10' : ''; else if (v && system !== 'Linux') system += ' ' + v;
      // Two Android browsers don't give their own name.  Via's built-in userscript manager is called Via.  Quetta says it's Google Chrome
      // in every way a page can see, but Chrome on Android can't run Tampermonkey, so this is Quetta (or, rarely, another copy of Chrome).
      const mgr = typeof GM_info === 'object' && GM_info && GM_info.scriptHandler || '';
      if (mgr === 'Via') browser = 'Via';
      else if (/^Android/.test(system)) browser = browser.replace(/^Chrome (\d+)/, 'Quetta (likely) $1');
      if (hiUA && hiUA.model) system += ' (' + hiUA.model + ')';
      return { browser, system };
    };
    let acctP = null; // asked for once per page
    const acctId = () => acctP = acctP || Promise.resolve().then(cfg.account).then(a => a ? scramble(cfg.tool.split('-')[0], a) : null).catch(() => null);
    const shareName = k => (cfg.teleNames || {})[k] || k;
    // one install number per browser, shared by every site: random, tied to nothing, and kept in the saved copy so a site wiping its own storage can't change it
    const instId = () => {
      const inst = store.get('fc-install', null), old = store.get(cfg.teleKey, null); if (inst && inst.id) return inst.id;
      const id = old && old.id || [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
      store.set('fc-install', { id }); return id;
    };
    // asking also tells: this browser's totals go along, so your other browsers have them without waiting for the next report
    const askMine = async (path, more) => {
      const acct = await acctId(), id = instId(); life = readLife();
      return acct && askBlog(path, Object.assign({ tool: cfg.tool, acct, id, day: dayKey(), name: myName(), life: lifeOut() }, more));
    };
    let earlyBusy = false;
    const takeEarly = a => { if (!earlyBusy && a && typeof a.early === 'boolean' && a.early !== early()) { setEarly(a.early); show(); earlyBox.checked = early(); if (!verBusy) verEl.textContent = verLabel(); } };
    // has another of your browsers switched early mode?  asked at most every 5 minutes, or every 10 seconds when you open the menu
    const checkEarly = gap => {
      if (!opt.share || typeof GM_xmlhttpRequest !== 'function' || Date.now() - store.get('fc-early-at', 0) < gap) return;
      store.set('fc-early-at', Date.now()); askMine('mine').then(takeEarly);
    };
    // ---- all your browsers: the blog's list, with this browser's row brought up to the moment from its own counts ----
    let mine = null, mineAt = 0, mineMsg = '';
    const loadMine = async () => {
      if (Date.now() - mineAt < 10000) return;
      mineAt = Date.now();
      if (!opt.share || typeof GM_xmlhttpRequest !== 'function') { mine = null; mineMsg = 'This browser only: turn on telemetry in settings to add up all your browsers.'; mineAt = 0; }
      else {
        if (!mine) { mineMsg = 'Adding up your browsers...'; show(); }
        const srv = await askMine('mine');
        if (srv && srv.ok) { mine = srv.found && srv.list ? srv : null; mineMsg = ''; takeEarly(srv); store.set('fc-mine', { at: Date.now(), acct: await acctId(), mine }); }
        else if (!mine) { mineMsg = 'This browser only: couldn\'t reach the others.'; }
      }
      show();
    };
    // the counter needs the total on every page, so the last answer is kept, for this account only, and asked again after an hour
    const lastMine = async () => {
      if (!opt.share || typeof GM_xmlhttpRequest !== 'function') return;
      const kept = store.get('fc-mine', null), acct = await acctId();
      if (!acct || mine) return;
      const ours = kept && kept.acct === acct;
      if (ours && kept.mine) { mine = kept.mine; show(); }
      if (!ours || Date.now() - kept.at > 36e5) loadMine();
    };
    const lifeKinds = h => { const o = {}; Object.keys(h).forEach(k => { o[shareName(k)] = h[k]; }); return o; };
    const lifeRow = () => {
      const w = { seen: 0, hidden: {} };
      for (let n = 0; n < 7; n++) { const d = (life.days || {})[dayKey(n)]; if (d) { w.seen += d.seen; const h = lifeKinds(d.hidden); Object.keys(h).forEach(k => { w.hidden[k] = (w.hidden[k] || 0) + h[k]; }); } }
      return { seen: life.seen, hidden: Object.assign(lifeKinds(life.hidden), { plain: life.plain }), week: w };
    };
    // the same totals as sent to the blog
    const lifeOut = () => {
      const row = lifeRow(), days = {};
      Object.keys(life.days || {}).forEach(k => { days[k] = { seen: life.days[k].seen, hidden: lifeKinds(life.days[k].hidden) }; });
      return { since: Math.floor(life.since / 1000), seen: row.seen, hidden: row.hidden, days };
    };
    const allRows = () => {
      const list = mine ? mine.list.slice() : [], i = list.findIndex(b => b.me), old = i < 0 ? { first: life.since / 1000, tools: {} } : list.splice(i, 1)[0];
      return [Object.assign({}, old, myName(), { me: true, first: Math.min(old.first, life.since / 1000), last: Date.now() / 1000, tools: Object.assign({}, old.tools, { [cfg.tool]: lifeRow() }) })].concat(list);
    };
    const firstSeen = list => Math.min(...list.map(b => b.first)) * 1000;
    const drawMine = () => {
      const t = el('table', 'border-collapse:collapse;width:100%;' + NUM), day = s => new Date(s * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).replace(/ /g, '\u00a0');
      const cell = (tag, main, sub, right) => { const c = el(tag, 'padding:3px 0 3px ' + (right ? 12 : 0) + 'px;vertical-align:top;font-weight:400;text-align:' + (right ? 'right' : 'left') + ';color:' + (tag === 'th' ? SOFT : '#e4e6eb'), main); if (sub) c.appendChild(el('div', 'color:' + SOFT + ';font-size:13px', sub)); return c; };
      const hr = el('tr'); ['Browser', 'First seen', 'Last seen', 'Cleaned'].forEach((h, i) => hr.appendChild(cell('th', h, '', i > 0))); t.appendChild(hr);
      allRows().forEach(b => {
        const n = rowTotal(b);
        const tr = el('tr', 'border-top:1px solid #3e4042'), name = cell('td', b.browser || 'Browser', b.system + (b.me ? ' · this one' : ''));
        tr.append(name, cell('td', day(b.first), '', true), cell('td', day(b.last), '', true), cell('td', n.cleaned.toLocaleString(), (n.seen ? Math.round(100 * n.cleaned / n.seen) : 0) + '%', true)); t.appendChild(tr);
      });
      const wrap = el('div', 'max-height:min(320px,60vh);overflow-y:auto'); wrap.appendChild(t); return mineMsg ? [wrap, el('div', 'max-width:280px;margin-top:4px;color:' + SOFT + ';font-size:13px', mineMsg)] : [wrap];
    };
    // what the share picture shows: the last 7 days once there's a full week, else everything
    const cardData = async () => {
      await loadMine();
      const wk = fullWeek(mine ? mine.started : life.daysFrom), list = allRows(), t = sumUp(list, wk);
      return { res: Object.assign(t, { when: wk ? WEEK : since(firstSeen(list)), browsers: list.length }), note: mineMsg };
    };
    // every 5 minutes while you browse, and when you leave the page, so the last few posts don't sit here until next time
    const shareCounts = (every = REPORT) => {
      if (!opt.share || typeof GM_xmlhttpRequest !== 'function') return;
      let s = store.get(cfg.teleKey, null);
      s = Object.assign({ at: 0, id: '', seen: 0, plain: 0 }, s, { hidden: Object.assign({}, s && s.hidden) });
      if (Date.now() - s.at < every) return;
      s.id = instId();
      const d = { tool: cfg.tool, v: VER, id: s.id, seen: Math.max(0, life.seen - s.seen), plain: Math.max(0, life.plain - s.plain), hidden: {}, env: envInfo(), name: myName(), day: dayKey() };
      Object.keys(life.hidden).forEach(k => { d.hidden[shareName(k)] = Math.max(0, life.hidden[k] - (s.hidden[k] || 0)); });
      // this browser's whole running totals, for adding up your browsers: they replace the ones it sent before
      d.life = lifeOut();
      if (!d.seen) return;
      // an Undo can lower the totals; remember the higher figure so a post is never reported twice
      const snap = { seen: Math.max(s.seen, life.seen), plain: Math.max(s.plain, life.plain), hidden: {} };
      Object.keys(life.hidden).forEach(k => { snap.hidden[k] = Math.max(s.hidden[k] || 0, life.hidden[k]); });
      // mark it sent first so two tabs don't both report; a failure, or a report the server skipped as too soon, goes again next time
      store.set(cfg.teleKey, Object.assign({}, s, { at: Date.now() }));
      const retry = () => {};
      acctId().then(acct => GM_xmlhttpRequest({ method: 'POST', url: API + 'hit', data: JSON.stringify(Object.assign(d, acct ? { acct } : {})), headers: { 'Content-Type': 'application/json' }, timeout: 20000, anonymous: true,
        onload: r => { try { const a = JSON.parse(r.responseText); takeEarly(a); } catch (e) {} if (r.status >= 200 && r.status < 300 && !/"skipped":true/.test(r.responseText || '')) store.set(cfg.teleKey, Object.assign({ id: s.id, at: Date.now() }, snap)); else retry(); }, onerror: retry, ontimeout: retry }));
    };

    let leaving = 0;
    document.addEventListener('visibilitychange', () => {
      clearTimeout(leaving);
      if (!document.hidden) return;
      const last = (store.get(cfg.teleKey, null) || {}).at || 0; // the site takes one report a minute
      leaving = setTimeout(() => shareCounts(LEAVE), Math.max(0, last + LEAVE - Date.now()));
    });

    // ---- the counter (only the share of posts cleaned, in total) and, from a tap on it, the breakdown ----
    const box = el('div', 'position:fixed;' + side + ':56px;bottom:8px;min-height:36px;box-sizing:border-box;display:flex;align-items:center;z-index:9999;padding:4px 10px;border-radius:8px;' + GLASS + ';color:#fff;font:13px/1.4 system-ui,sans-serif;cursor:grab;user-select:none');
    const stats = el('div', 'position:fixed;z-index:10000;display:none;box-sizing:border-box;min-width:250px;max-width:calc(100vw - 8px);padding:6px 10px;border-radius:8px;' + GLASS + ';color:#fff;font:14px/1.5 system-ui,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.6)');
    let statTab = 1; // 0 = this session, 1 = total, 2 = browsers
    const NUM = 'font-variant-numeric:tabular-nums';
    const T0 = Date.now(); // when this page's count started
    const drawStats = c => {
      const every = statTab === 1 ? allRows() : null, sum = every && sumUp(every), src = statTab === 1 ? life : c, vals = cfg.types.map(([k]) => src.hidden[k]);
      const note = statTab === 1 && cfg.note ? cfg.note() : '';
      const sig = (statTab === 2 ? [2, mineMsg, mine && JSON.stringify(mine.list), life.seen, life.plain, JSON.stringify(life.hidden)] : [statTab, src.seen, src.plain, life.since, note, every && JSON.stringify(sum) + mineMsg]).concat(statTab === 2 ? [] : vals).join('|');
      if (stats.dataset.v === sig) return;
      stats.dataset.v = sig;
      const tabs = el('div', 'display:flex;gap:14px;margin:-2px 0 4px;line-height:1.8');
      ['This session', 'Total', 'Browsers'].forEach((t, i) => {
        const s = el('span', 'cursor:pointer;padding:0 1px;border-bottom:2px solid ' + (statTab === i ? RED : 'transparent') + ';color:' + (statTab === i ? '#e4e6eb' : SOFT), t);
        s.setAttribute('role', 'tab'); s.dataset.tab = i; tabs.appendChild(s);
      });
      if (statTab === 2) { stats.replaceChildren(tabs, ...drawMine()); return; }
      const grid = el('div', 'display:grid;grid-template-columns:1fr auto;gap:1px 14px;' + NUM);
      // same rows and wording as the totals on the Resocializer page; a removed background is one more kind of cleaning
      const rows = every ? Object.keys(ROW_LABEL).filter(k => sum.hidden[k] > 0).map(k => [ROW_LABEL[k], sum.hidden[k]]) : cfg.types.map(([, label], i) => [label, vals[i]]);
      if (!every && 'plain' in cfg.counts()) rows.push([ROW_LABEL.plain, src.plain || 0]);
      rows.forEach(([label, n]) => grid.append(el('span', '', label), el('span', 'text-align:right', n.toLocaleString())));
      const tot = el('div', 'display:flex;justify-content:space-between;gap:14px;border-top:1px solid #3e4042;margin-top:4px;padding-top:4px;font-weight:700;font-size:17px;' + NUM);
      tot.append(el('span', '', 'Total cleaned'), el('span', '', rows.reduce((a, r) => a + r[1], 0).toLocaleString()));
      stats.replaceChildren(tabs, grid, tot);
      // both tabs end the same way: when their count started (this page load, or the first count in this browser), as a full date and time
      const from = new Date(every ? firstSeen(every) : statTab ? life.since : T0);
      if (every) stats.appendChild(el('div', 'color:' + SOFT + ';font-size:13px;margin-top:2px', mineMsg || (every.length > 1 ? 'Your ' + every.length + ' browsers' + (Object.keys(sum.sites).length > 1 ? ', Facebook and LinkedIn' : '') : 'This browser only so far')));
      stats.appendChild(el('div', 'color:' + SOFT + ';font-size:13px;margin-top:2px', 'Since ' + from.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).replace(/ /g, '\u00a0') + ' ' + from.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/ /g, '\u00a0')));
      if (note) note.split('\n').forEach(line => stats.appendChild(el('div', 'color:' + SOFT + ';font-size:13px', line))); // one fact per line
      if (cfg.types.some(([k]) => life.hidden[k] > 0)) {
        const b = el('button', 'display:block;width:100%;margin:6px 0 2px;padding:5px 10px;cursor:pointer;border-radius:6px;border:1px solid ' + RED + ';background:transparent;color:#fff;font:600 14px/1.4 system-ui,sans-serif', 'Share my results');
        b.type = 'button'; b.dataset.share = '1'; stats.appendChild(b);
      }
    };
    const show = () => {
      const c = now();
      saveLife(c);
      if (!box.isConnected) document.body.appendChild(box);
      const all = sumUp(allRows()), pct = (all.seen ? Math.min(100, Math.round(100 * cleanedOf(all) / all.seen)) : 0) + '%'; // in total, on all your browsers
      if (box.textContent !== pct) { box.textContent = pct; place(); }
      if (stats.style.display !== 'block') return;
      drawStats(c);
      // above the counter, edges lined up on the side the controls sit, kept on screen
      stats.style.left = '4px'; // measured with the whole width free, or it comes out too narrow
      const b = box.getBoundingClientRect(), w = stats.offsetWidth;
      stats.style.left = Math.max(4, Math.min(side === 'right' ? b.right - w : b.left, innerWidth - 4 - w)) + 'px';
      stats.style.top = (b.top - stats.offsetHeight - 8 >= 4 ? b.top - stats.offsetHeight - 8 : b.bottom + 8) + 'px';
    };
    stats.addEventListener('click', e => {
      if (e.target.closest('[data-share]')) { e.stopPropagation(); toggleStats(false); openCard(cardData(), cfg.draft); return; } const t = e.target.closest('[data-tab]'); if (!t) return; e.stopPropagation(); statTab = +t.dataset.tab; show(); if (statTab) loadMine(); });
    const toggleStats = open => {
      if (!stats.isConnected) document.body.appendChild(stats);
      stats.style.display = (open === undefined ? stats.style.display !== 'block' : open) ? 'block' : 'none';
      if (stats.style.display === 'block' && statTab) loadMine();
      show();
    };
    box.addEventListener('click', e => { e.stopPropagation(); if (moved) { moved = false; return; } if (panel.style.display === 'block') { panel.style.display = 'none'; place(); } toggleStats(); });
    // it closes on another tap of the percentage, a tap anywhere else that reaches us, or scrolling the feed
    addEventListener('pointerdown', e => { if (stats.style.display === 'block' && !stats.contains(e.target) && !box.contains(e.target)) toggleStats(false); }, true);
    addEventListener('scroll', () => { if (stats.style.display === 'block') toggleStats(false); }, { passive: true, capture: true }); // capture: LinkedIn scrolls a box of its own, not the window

    // ---- settings button (the logo) + menu ----
    const gear = el('div', 'position:fixed;' + side + ':12px;bottom:8px;z-index:10000;width:36px;height:36px;padding:3px;box-sizing:border-box;border-radius:50%;' + GLASS + ';box-shadow:0 1px 4px rgba(0,0,0,.5);cursor:pointer;user-select:none');
    gear.title = NAME + ' settings';
    gear.appendChild(logo());
    const panel = el('div', 'position:fixed;' + side + ':12px;bottom:52px;z-index:10000;box-sizing:border-box;max-width:calc(100vw - 24px);padding:8px 12px;border-radius:10px;' + GLASS + ';color:#e4e6eb;font:400 14px/1.65 system-ui,sans-serif;box-shadow:0 2px 12px rgba(0,0,0,.6);display:none');
    const head = el('div', 'display:flex;align-items:center;gap:6px;padding:0 0 6px;margin-bottom:4px;border-bottom:1px solid #3e4042;font:400 16px/1.2 system-ui,sans-serif');
    const mark = el('span', 'flex:none;width:20px;height:20px'); mark.appendChild(logo());
    const about = el('a', 'color:inherit;text-decoration:none', NAME); // the name links to the page about it
    about.href = cfg.about; about.target = '_blank'; about.rel = 'noopener'; about.title = 'About ' + NAME;
    about.addEventListener('mouseenter', () => { about.style.textDecoration = 'underline'; });
    about.addEventListener('mouseleave', () => { about.style.textDecoration = 'none'; });
    const verEl = el('span', 'font-weight:400;font-size:13px;color:' + SOFT + ';margin-left:auto;padding-left:12px;cursor:pointer;user-select:none', verLabel());
    verEl.setAttribute('role', 'button'); verEl.title = 'Check for updates';
    head.append(mark, about, el('span', 'color:' + SOFT, '· ' + cfg.site), verEl);
    panel.appendChild(head);
    const boxes = {};
    const syncSubs = () => cfg.options.forEach(([k, , parent]) => { if (parent) { boxes[k].disabled = !opt[parent]; boxes[k].parentElement.style.opacity = opt[parent] ? '' : '.5'; } });
    cfg.options.forEach(([k, text, parent, tip]) => {
      const row = el('label', 'display:flex;align-items:center;gap:7px;cursor:pointer;font-weight:400;color:#e4e6eb' + (parent ? ';padding-left:20px' : '')); // the sites style labels their own way
      if (tip) row.title = tip;
      const cb = el('input', 'width:15px;height:15px;margin:0;accent-color:#7d8187');
      cb.type = 'checkbox'; cb.checked = !!opt[k];
      cb.addEventListener('change', () => { opt[k] = cb.checked; save(); syncSubs(); cfg.onSetting(k); });
      row.append(cb, document.createTextNode(text));
      panel.appendChild(row);
      boxes[k] = cb;
    });
    syncSubs();
    // ---- Debug labels are for the author: the option stays hidden unless you press Ctrl+Alt+D (or tap the version number 5 times) ----
    const dev = () => String(store.get('fbc-dev', 0)) === '1';
    // early mode: one switch for all your browsers
    const earlyRow = el('label', 'display:none;align-items:center;gap:7px;cursor:pointer;font-weight:400;color:#e4e6eb'), earlyBox = el('input', 'width:15px;height:15px;margin:0;accent-color:#7d8187'), earlyText = el('span', '', 'Early features, on all my browsers');
    earlyBox.type = 'checkbox'; earlyRow.append(earlyBox, earlyText); panel.appendChild(earlyRow);
    earlyBox.addEventListener('change', async () => {
      const on = earlyBox.checked; earlyBox.disabled = true; earlyBusy = true; earlyText.textContent = 'Saving...';
      const r = opt.share && typeof GM_xmlhttpRequest === 'function' ? await askMine('early', { on }) : null, ok = !!(r && r.ok);
      earlyBox.disabled = false; earlyBusy = false; if (ok) { setEarly(on); verEl.textContent = verLabel(); } else earlyBox.checked = early();
      earlyText.textContent = ok ? 'Early features, on all my browsers' : opt.share ? 'Couldn\'t save: try again after about 5 minutes of use' : 'Turn on telemetry first';
    });
    const syncDev = init => {
      earlyRow.style.display = dev() ? 'flex' : 'none'; earlyBox.checked = early();
      if (!boxes.debug) return;
      boxes.debug.parentElement.style.display = dev() ? 'flex' : 'none';
      if (!dev() && opt.debug) { opt.debug = false; boxes.debug.checked = false; save(); if (!init) cfg.onSetting('debug'); }
    };
    const toggleDev = () => { store.set('fbc-dev', dev() ? '0' : '1'); syncDev(); };
    addEventListener('keydown', e => { if (e.ctrlKey && e.altKey && /^d$/i.test(e.key)) { e.preventDefault(); toggleDev(); } });
    // the version: one tap checks GitHub for a newer one; five quick taps show or hide the developer rows
    // The check waits for the tapping to stop, so nothing moves under your finger, and stray taps just after the menu changes size are ignored, on the page too.
    let taps = [], verBusy = false, verWait = 0, calmUntil = 0;
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(t => addEventListener(t, e => { if (Date.now() < calmUntil) { e.preventDefault(); e.stopImmediatePropagation(); } }, true));
    const checkVer = () => {
      if (verBusy) return; verBusy = true; verEl.textContent = 'Checking...';
      checkLatest(cfg.site, true, latest => { verEl.textContent = latest === null ? 'Check failed' : latest > VER ? 'v' + latest + ' is out' : 'Up to date'; setTimeout(() => { verEl.textContent = verLabel(); verBusy = false; }, 3000); });
    };
    verEl.addEventListener('click', e => {
      e.stopPropagation(); clearTimeout(verWait);
      const t = Date.now(); taps = taps.filter(x => t - x < 3000).concat(t);
      if (taps.length < 5) { verWait = setTimeout(checkVer, 700); return; }
      taps = []; calmUntil = t + 1000; toggleDev(); place();
    });
    syncDev(true);
    gear.addEventListener('click', e => { e.stopPropagation(); if (moved) { moved = false; return; } panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; if (panel.style.display === 'block') { toggleStats(false); earlyBox.checked = early(); if (!verBusy) verEl.textContent = verLabel(); checkEarly(10000); } show(); place(); });

    // a click anywhere else closes the menu
    document.addEventListener('click', e => { if (panel.style.display === 'block' && !panel.contains(e.target) && !gear.contains(e.target)) { panel.style.display = 'none'; place(); } });

    // ---- drag the button and counter (together) out of the way; the spot is remembered in this browser ----
    let pos = Object.assign({ x: 0, y: 0 }, store.get(cfg.posKey, {})), moved = false, drag = null;
    const place = () => {
      const at = (x, y) => `translate(${x}px,${y}px)`;
      gear.style.transform = box.style.transform = panel.style.transform = at(pos.x, pos.y);
      if (!gear.isConnected) return;
      // keep the pair on screen (a smaller window or a turned phone can push it off)
      const g = gear.getBoundingClientRect(), b = box.isConnected ? box.getBoundingClientRect() : g;
      const L = Math.min(g.left, b.left), R = Math.max(g.right, b.right), T = Math.min(g.top, b.top), B = Math.max(g.bottom, b.bottom);
      const fx = L < 4 ? 4 - L : R > innerWidth - 4 ? innerWidth - 4 - R : 0;
      const fy = T < 4 ? 4 - T : B > innerHeight - 4 ? innerHeight - 4 - B : 0;
      if (fx || fy) { pos.x += fx; pos.y += fy; gear.style.transform = box.style.transform = panel.style.transform = at(pos.x, pos.y); }
      // the menu follows; it opens below the button instead if there's no room above, and slides sideways to stay on screen
      if (panel.style.display === 'block') {
        const p = panel.getBoundingClientRect(), g2 = gear.getBoundingClientRect();
        const py = p.top < 4 ? g2.bottom + 8 - p.top : 0;
        const px = p.left < 4 ? 4 - p.left : p.right > innerWidth - 4 ? innerWidth - 4 - p.right : 0;
        if (px || py) panel.style.transform = at(pos.x + px, pos.y + py);
      }
    };
    [gear, box].forEach(h => {
      h.style.touchAction = 'none';
      h.addEventListener('pointerdown', e => {
        if (e.button) return;
        drag = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y }; moved = false;
        try { h.setPointerCapture(e.pointerId); } catch (err) {}
      });
      h.addEventListener('pointermove', e => {
        if (!drag) return;
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        if (!moved && Math.hypot(dx, dy) < 6) return; // a tap, not a drag
        moved = true; e.preventDefault();
        pos.x = drag.ox + dx; pos.y = drag.oy + dy; place();
      });
      const end = () => { if (!drag) return; drag = null; if (moved) store.set(cfg.posKey, pos); };
      h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    });
    addEventListener('resize', place);
    setTimeout(() => checkLatest(cfg.site), 5000);
    setTimeout(() => checkEarly(REPORT), 2000);
    setTimeout(lastMine, 1500);
    return { gear, panel, box, stats, boxes, show, place, save };
  };
  // ================= Facebook, both layouts: who you follow, and the "AI content" label =================
  // hook.changed() after a new list arrives, hook.status() when its status line changes, hook.tick() to look at the page again
  const fbKnow = (opt, hook) => {
  const showKnown = () => hook.status();
  const clean = s => s.replace(/[\uE000-\uF8FF\u{F0000}-\u{FFFFD}\u{100000}-\u{10FFFD}\uFE0F\u200B-\u200F\u202A-\u202E\u2060-\u2069\u00AD]/gu, '').replace(/\s+/g, ' ').trim();
  // ---- who you know: your friends, the people and pages you follow, and you (fetched from Facebook about once a day, kept in this browser) ----
  const KNOWN_KEY = 'fbc-known';
  const norm = s => clean(s).normalize('NFKC').toLowerCase();
  const loose = s => s.replace(/[^\p{L}\p{N}]+/gu, ''); // letters and digits only, so a dash, quote or ampersand drawn differently still matches
  let known = null; // { at, self, friends, following, names: [...] } or { at, error }
  known = store.get(KNOWN_KEY, null); // kept with the script too: Facebook wipes the page's storage
  let knownSet = new Set(known && known.names || []), knownBusy = 0; // when the update started
  const pause = ms => new Promise(r => setTimeout(r, ms));
  // ask Facebook with your own sign-in: this site first, then www.facebook.com through Tampermonkey
  const send = (host, path, body) => new Promise((ok, fail) => {
    const method = body ? 'POST' : 'GET', headers = body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {};
    if (host === location.host) { const ac = new AbortController(); setTimeout(() => ac.abort(), 20000); return fetch(path, { method, body, headers, credentials: 'include', signal: ac.signal }).then(r => r.text()).then(ok, () => fail(new Error('timeout or network'))); }
    if (typeof GM_xmlhttpRequest !== 'function') return fail(new Error('no GM_xmlhttpRequest'));
    // www.facebook.com sends phones to m.facebook.com, so these requests say they come from a computer browser
    if (host === 'www.facebook.com') headers['User-Agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    setTimeout(() => fail(new Error('no answer')), 25000);
    GM_xmlhttpRequest({ method, url: 'https://' + host + path, data: body, headers, onload: r => ok(r.responseText || ''), onerror: () => fail(new Error('network')), ontimeout: () => fail(new Error('timeout')), timeout: 20000 });
  });
  const HOSTS = [...new Set([location.host, 'www.facebook.com'])];
  let goodHost = null; // the host whose answers worked last
  // try each host until the answer passes the test; the error says what each host returned
  const ask = async (path, body, test) => {
    const notes = [];
    for (const h of goodHost ? [goodHost, ...HOSTS.filter(x => x !== goodHost)] : HOSTS) {
      for (let i = 0; i < 3; i++) { // Facebook sometimes answers a request with a passing server error: wait and try again
        if (i) await pause(1500 * i);
        try { const t = await send(h, path, body); const v = test(t); if (v) { goodHost = h; return v; } notes.push(h.split('.')[0] + ':' + t.length + ':' + t.slice(0, 120).replace(/\s+/g, ' ')); }
        catch (e) { notes.push(h.split('.')[0] + ':' + (e.message || e)); }
      }
    }
    throw new Error(path.split('?')[0] + ' -- ' + [...new Set(notes)].join(' | '));
  };
  // the session token Facebook requires on these requests: from this page's own code, or asked for
  const pageToken = () => { for (const s of document.querySelectorAll('script:not([src])')) { const m = s.textContent.match(/"(?:DTSGInitialData|DTSGInitData)",\[\],\{"token":"([^"]+)"/) || s.textContent.match(/"dtsg":\{"token":"([^"]+)"/) || s.textContent.match(/name="fb_dtsg" value="([^"]+)"/); if (m) return m[1]; } const i = document.querySelector('input[name="fb_dtsg"]'); return i ? i.value : null; };
  const firstJson = t => JSON.parse(t.replace(/^for \(;;\);/, '').split('\n')[0]);
  const refreshKnown = async () => {
    if (knownBusy && Date.now() - knownBusy < 5 * 6e4) return; knownBusy = Date.now(); showKnown();
    try {
      const uid = (document.cookie.match(/c_user=(\d+)/) || [])[1]; if (!uid) throw new Error('not signed in');
      const dt = [null, pageToken() || await ask('/ajax/dtsg/?__a=true', null, t => (t.match(/"token":"([^"]+)"/) || [])[1])];
      const gql = (doc, vars) => ask('/api/graphql/', new URLSearchParams({ fb_dtsg: dt[1], doc_id: doc, variables: JSON.stringify(vars) }).toString(), t => { try { return firstJson(t).data || null; } catch (e) { return null; } });
      const names = new Set();
      let followErr = null;
      // friends
      let friends = 0, cur = null;
      do { const c = (await gql('26206414195674994', { count: 30, cursor: cur, name: null, scale: 1 })).viewer.all_friends; c.edges.forEach(e => { if (e.node.name) { names.add(norm(e.node.name)); friends++; } }); cur = c.page_info.has_next_page ? c.page_info.end_cursor : null; await pause(150); } while (cur);
      // your name and your Following list's id come from the route Facebook uses to open your Following tab
      const rt = await ask('/ajax/bulk-route-definitions/', new URLSearchParams({ fb_dtsg: dt[1], 'route_urls[0]': '/' + uid + '/following', __a: '1', __user: uid, __comet_req: '15' }).toString(), t => /collectionToken/.test(t) && t).catch(e => { followErr = String(e.message || e).slice(0, 400); return ''; });
      const self = (rt.match(/"title":"([^"]+)"/) || [])[1]; if (self) names.add(norm(JSON.parse('"' + self + '"')));
      const col = (rt.match(/"collectionToken":"(YXBwX2NvbGxlY3Rpb246[A-Za-z0-9=]+)"/) || [])[1];
      let following = 0;
      if (col) { cur = null; do { const c = (await gql('40194301110185320', { count: 8, cursor: cur, scale: 1, search: null, id: col })).node.pageItems; c.edges.forEach(e => { const n = e.node.title && e.node.title.text; if (n) { names.add(norm(n)); following++; } }); cur = c.page_info.has_next_page ? c.page_info.end_cursor : null; await pause(150); } while (cur); }
      // your groups, from the list behind Groups > settings > Following.  The ones you follow count as known, so "Brian was live in
      // Cinci Live Music" is fine; the ones you joined but unfollowed are treated like strangers
      let groups = 0, unfollowed = new Set();
      try {
        cur = null;
        do {
          const l = (await gql('8573209569470569', { count: 20, cursor: cur, ordering: ['name'], scale: 1 })).viewer.groups_tab.tab_groups_list;
          l.edges.forEach(e => {
            if (!e.node.name) return;
            if (e.node.subscribe_status === 'CAN_SUBSCRIBE') unfollowed.add(norm(e.node.name)); else { names.add(norm(e.node.name)); groups++; }
          });
          cur = l.page_info.has_next_page ? l.page_info.end_cursor : null; await pause(150);
        } while (cur);
      } catch (e) { groups = null; unfollowed = new Set(); } // without the whole list, leave group posts alone
      if (friends < 1) throw new Error('empty friends list');
      known = { at: Date.now(), v: VER, self: !!self, friends, following: col ? following : null, groups, unfollowed: [...unfollowed], names: [...names], followErr };
      knownSet = names;
      hook.changed(); // recheck posts already seen
    } catch (e) { known = Object.assign({}, known, { at: Date.now(), v: VER, error: String(e.message || e).slice(0, 300) }); }
    store.set(KNOWN_KEY, known);
    knownBusy = 0; showKnown(); hook.tick();
  };
  // a post from one person or page you don't know? (posts in groups you follow, and others with a second name line, are left alone)
  const TIME = /^(\d+\s?(s|m|h|d|w|y|min|mins|hr|hrs|seconds?|minutes?|hours?|days?|weeks?|years?)\b|an? (minute|hour|day|week|year) ago|Just now|Yesterday|(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b)/i;
  // the dots between header items are drawn, not text, so the label shows up as "Lori Raby AI content 19h": it has to be followed by the time
  const AI_LABEL = /(^|\s|[·•])AI (content|info)\s*[·•]?\s*(\d+\s?(s|m|h|d|w|y|min|mins|hr|hrs|seconds?|minutes?|hours?|days?|weeks?|years?)\b|an? (minute|hour|day|week|year) ago|Just now|Yesterday|(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b|$)/i;
  // the label as its own short piece of text anywhere in the post; Facebook may split "AI" and "content" or use a no-break space
  const hasAiLabel = post => {
    const w = document.createTreeWalker(post, NodeFilter.SHOW_TEXT);
    let prev = '';
    for (let n; (n = w.nextNode());) {
      if (n.parentElement.closest('.fbmc-dbg,.fbmc-bar')) continue;
      const s = clean(n.data); if (!s) continue;
      if (s.length < 60 && AI_LABEL.test(s)) return true;
      if (/^(content|info)( ?[·•])?$/i.test(s) && /(^|[·•] ?)AI$/.test(prev)) return true;
      prev = s;
    }
    return false;
  };
  // only on feed views (Home, Friends, Favorites and the other feeds): in a group or on someone's page, posts from people you don't follow are the point
  const homeFeed = () => /^\/((home\.php)?|feeds?(\/.*)?|groups\/feed\/?)$/.test(location.pathname);
  let whyKnown = ''; // why the last post checked counts as known (for the debug label)
  const stranger = ls => {
    whyKnown = '';
    if (knownSet.size < 20) { whyKnown = 'no list'; return false; }
    if (!known || known.following == null) { whyKnown = 'no Following list'; return false; } // without the pages you follow, every page would look like a stranger
    if (unfollowedGroup(ls[0])) return true;
    if (!ls[1] || !TIME.test(ls[1])) { whyKnown = 'not one author'; return false; }
    const head = norm(ls[0]);
    if (knownSet.has(head)) { whyKnown = 'known'; return false; }
    if (looseOf() .has(loose(head))) { whyKnown = 'known (loose)'; return false; }
    // a long name Facebook cut short ("Pohlman Lanes & Family Entertain..."): the start of a name you know
    const cut = head.match(/^(.{6,}?)\s*(\.\.\.|…)$/);
    if (cut) for (const n of knownSet) if (n.startsWith(cut[1])) { whyKnown = 'known: ' + n; return false; }
    for (const n of knownSet) if (head.startsWith(n + ' ')) { whyKnown = 'known: ' + n; return false; } // "Jim McNulty is with ...", "Jim McNulty shared a memory"
    // someone you don't know posting in a group of yours or with someone you know ("Brian was live in Cinci Live Music."); short names don't count here
    for (const n of knownSet) if (n.length >= 8 && n.includes(' ') && (' ' + head.replace(/[.!]+$/, '') + ' ').includes(' ' + n + ' ')) { whyKnown = 'known: ' + n; return false; }
    return true;
  };
  // a post in a group you joined but don't follow.  A group you follow under the same name wins
  const unfollowedGroup = head => {
    const h = loose(norm(head)); if (!h || !known.unfollowed || looseOf().has(h)) return false;
    if (known.unfollowed.some(n => loose(n) === h)) return true;
    const cut = norm(head).match(/^(.{6,}?)\s*(\.\.\.|…)$/); // cut short by Facebook: only when no name you know starts that way
    return !!cut && known.unfollowed.some(n => n.startsWith(cut[1])) && ![...knownSet].some(n => n.startsWith(cut[1]));
  };
  let looseSet = null, looseFrom = null;
  const looseOf = () => { if (looseFrom !== knownSet) { looseFrom = knownSet; looseSet = new Set([...knownSet].map(loose)); } return looseSet; };
  const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  // the list's size and age, shown at the foot of the breakdown's Total tab
  const knownText = () => !opt.strangers ? '' : knownBusy ? 'Updating your list...' : !known ? 'List not loaded yet' : known.error ? 'List update failed (' + known.error + ')' : known.friends + ' friends, ' + (known.following === null ? '? ' : known.following + ' ') + 'followed' + (known.groups ? ', ' + known.groups + ' groups' : '') + '\n' + 'Updated ' + ago(known.at) + (known.followErr ? ' (followed list failed: ' + known.followErr + ')' : '');
  // fetch the list on its own: when it's missing or a day old, or 30 minutes after a failed try.
  // Its age is shared by every tab, so opening Facebook again doesn't fetch it again.
  const autoKnown = () => {
    try { const s = store.get(KNOWN_KEY, null); if (s && (!known || s.at > known.at)) { known = s; if (s.names) knownSet = new Set(s.names); showKnown(); } } catch (e) {} // another tab may have fetched it
    if (opt.strangers && (!known || !known.names || (known.unfollowed === undefined && !known.error) || Date.now() - known.at > (known.error ? 18e5 : DAY))) refreshKnown(); };
  // ---- Marketplace: ad tiles in the listings grid ----
  // Start from each "Ad" or "Sponsored" label and climb to the tile: the ancestor whose parent also holds listings
  // (a listing link or a price).  Facebook empties tiles that are off screen, so the check reads raw text, not what's drawn.
  const ADLINE = /^(Ad|Sponsored)$/, PRICE = /(^|\s)(\$\d|FREE\b)/;
  const marketAds = hit => {
    if (!/^\/marketplace(\/|$)/.test(location.pathname)) return;
    const w = document.createTreeWalker(document.querySelector('[role="main"]') || document.body, NodeFilter.SHOW_TEXT), found = [];
    for (let n; (n = w.nextNode());) if (ADLINE.test(clean(n.data))) found.push(n.parentElement);
    found.forEach(e0 => {
      for (let e = e0, i = 0; e && e.parentElement && i < 16; e = e.parentElement, i++) {
        const p = e.parentElement;
        if (p.children.length >= 4 && [...p.children].some(c => c !== e && (c.querySelector('a[href*="/marketplace/item/"]') || PRICE.test(c.textContent)))) {
          if (!e.dataset.fbcMad) { e.dataset.fbcMad = '1'; e.style.display = 'none'; hit(); }
          break;
        }
      }
    });
  };
  return { clean, norm, marketAds, TIME, AI_LABEL, hasAiLabel, homeFeed, stranger, why: () => whyKnown, knownText, start: () => { setTimeout(autoKnown, 8000); setInterval(autoKnown, 3e5); } };
  };
  // ================= Facebook, phone layout =================
  const fbPhone = opt => {
  let ui = null;
  const show = () => ui.show(), place = () => ui.place();
  const enabled = kind => kind === 'ad' || !!opt[kind];

  const AD = /(^|\s)(Ad|Sponsored)(\s|[·•]|$)/, SUGG = /([·•]|\s)(Follow|Join|Add friend)$/;
  // headings of Facebook's suggestion carousels
  const SUGG_BLOCK = /^(Suggested for you|People you may know|Suggested groups|Groups you might like|Pages you may like|Suggested pages|Reels and short videos|Discover more creators to follow|(Discover )?(more )?creators to follow)\b/i;
  const kept = new Set(); // posts you tapped Undo on (until the tab closes), by postKey
  const restore = new WeakMap();
  let posts = 0, ads = 0, sugg = 0, reels = 0, strangers = 0, ai = 0, plained = 0; // plained: backgrounds removed

  // strip Facebook's icon-font glyphs (private-use characters, incl. the supplementary planes) and invisible joiners
  const K = fbKnow(opt, { changed: () => document.querySelectorAll('[data-fbmc="post"]').forEach(x => delete x.dataset.fbmc), status: () => { if (ui) show(); }, tick: () => tick() });
  const { clean, AI_LABEL, hasAiLabel, homeFeed, stranger, knownText } = K;
  const resolveUse = u => {
    let el = u; const seen = new Set();
    while (el && el.querySelector) {
      const v = el.tagName === 'use' ? el : el.querySelector('use');
      if (!v) break;
      const nx = document.getElementById((v.getAttribute('href') || v.getAttribute('xlink:href') || '').slice(1));
      if (!nx || seen.has(nx)) return '';
      seen.add(nx); el = nx;
    }
    return el ? el.textContent : '';
  };
  // the first few text pieces of a post, in page order (no layout needed, so it works before the post is drawn)
  const nodeTexts = (post, max) => {
    const out = [], w = document.createTreeWalker(post, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode()) && out.length < max;) {
      if (n.parentElement.closest('.fbmc-dbg,.fbmc-bar')) continue;
      const t = clean(n.data);
      if (t) out.push(t);
    }
    return out;
  };
  // one post, not its source: the first pieces of its text (header and the start of the post)
  const postKey = post => nodeTexts(post, 8).join('|');
  const shown = el => { const s = getComputedStyle(el); return s.visibility !== 'hidden' && +s.opacity > 0; };
  // visible text of the top of a post, grouped into lines, read left to right

  const headerLines = post => {
    const dbg = post.querySelector(':scope > .fbmc-dbg');
    const top0 = (dbg ? dbg.getBoundingClientRect().bottom : post.getBoundingClientRect().top), bits = [];
    const w = document.createTreeWalker(post, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      if (!n.data.trim() || !shown(n.parentElement) || n.parentElement.closest('.fbmc-dbg,.fbmc-bar')) continue; // skip our own labels
      const r = document.createRange(); r.selectNodeContents(n);
      const q = [...r.getClientRects()].find(q => q.width > 1 && q.height > 1);
      if (q && q.top - top0 < 170) bits.push({ t: n.data, x: q.left, y: q.top + q.height / 2 });
    }
    post.querySelectorAll('svg use').forEach(u => {
      const q = u.closest('svg').getBoundingClientRect(), t = resolveUse(u);
      if (t.trim() && q.width > 1 && q.top - top0 < 170) bits.push({ t, x: q.left, y: q.top + q.height / 2 });
    });
    bits.sort((a, b) => a.y - b.y);
    let l = 0, top = -1e9;
    bits.forEach(b => { if (b.y - top > 8) { l++; top = b.y; } b.l = l; });
    bits.sort((a, b) => a.l - b.l || a.x - b.x);
    const out = [];
    bits.forEach(b => { out[b.l - 1] = (out[b.l - 1] === undefined ? '' : out[b.l - 1] + ' ') + b.t; });
    return out.filter(s => s !== undefined).map(clean).filter(Boolean);
  };

  // ---- collapse / expand ----
  // match Facebook's light or dark theme by the page's background brightness
  const palette = () => {
    const bg = [document.body, document.documentElement].map(e => getComputedStyle(e).backgroundColor).find(v => !/^rgba\(.*,\s*0\)$|transparent/.test(v));
    const m = (bg && bg.match(/\d+/g)) || [255, 255, 255];
    const dark = (+m[0] * 299 + +m[1] * 587 + +m[2] * 114) / 1000 < 128;
    return dark ? { card: '#242526', text: '#e4e6eb', sub: '#b0b3b8', button: '#3a3b3c' }
                : { card: '#ffffff', text: '#050505', sub: '#65676b', button: '#e4e6eb' };
  };
  // compact, low-key card that stands in for a hidden post:  [x] Label · name ............ [Undo]
  // Facebook's phone page catches taps on posts before they reach anything inside them, so Undo buttons are answered here,
  // on the window before Facebook sees the tap: a tap (not a scroll) that lands on an Undo button
  const undoOf = new WeakMap();
  let tx = 0, ty = 0;
  // every layer under the finger, since Facebook can lay an invisible tap layer over the post
  const undoAt = (x, y) => { for (const el of document.elementsFromPoint(x, y)) for (let e = el; e; e = e.parentElement) if (undoOf.has(e)) return e; return null; };
  ['touchstart', 'pointerdown', 'mousedown'].forEach(ev => addEventListener(ev, e => {
    const p = e.touches ? e.touches[0] : e; tx = p.clientX; ty = p.clientY;
    if (undoAt(tx, ty)) e.stopImmediatePropagation();
  }, { capture: true, passive: true }));
  ['touchend', 'pointerup', 'mouseup', 'click'].forEach(ev => addEventListener(ev, e => {
    const p = e.changedTouches ? e.changedTouches[0] : e;
    const b = undoAt(p.clientX, p.clientY); if (!b) return;
    e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
    if (Math.hypot(p.clientX - tx, p.clientY - ty) <= 10 || e.type === 'click') undoOf.get(b)();
  }, { capture: true }));
  // Taps inside Facebook's feed never reach the Undo buttons on the phone, but taps on our own controls (outside the feed) do.
  // So each visible Undo button gets an invisible tap target of our own, laid over it from outside the feed and kept in place as you scroll.
  const undoBtns = new Set(), hitOf = new Map();
  const hits = document.createElement('div');
  hits.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:9998;pointer-events:none';
  let undoRaf = 0;
  const placeHits = () => {
    undoRaf = 0;
    if (!hits.isConnected) document.body.appendChild(hits);
    undoBtns.forEach(b => {
      const r = b.isConnected ? b.getBoundingClientRect() : null;
      let h = hitOf.get(b);
      if (!r || !r.width || r.bottom < 0 || r.top > innerHeight) { if (h) h.style.display = 'none'; if (!b.isConnected) { if (h) h.remove(); hitOf.delete(b); undoBtns.delete(b); } return; }
      if (!h) {
        h = document.createElement('div');
        h.style.cssText = 'position:fixed;pointer-events:auto;cursor:pointer;background:transparent';
        h.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); const f = undoOf.get(b); if (f) f(); h.remove(); hitOf.delete(b); undoBtns.delete(b); });
        hits.appendChild(h); hitOf.set(b, h);
      }
      Object.assign(h.style, { display: '', left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
    });
  };
  const trackUndo = () => { if (!undoRaf) undoRaf = requestAnimationFrame(placeHits); };
  ['scroll', 'resize', 'touchmove'].forEach(ev => addEventListener(ev, () => { if (undoBtns.size) trackUndo(); }, { passive: true, capture: true }));
  setInterval(() => { if (undoBtns.size) trackUndo(); }, 500); // posts above can change height without a scroll
  const makeBar = (c, label, sub, onUndo) => {
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 6px 4px 10px;background:' + c.card + ';border-radius:8px;font:13px/20px system-ui,sans-serif;color:' + c.sub;
    bar.innerHTML = '<span style="flex:none;width:12px;height:12px;border-radius:3px;text-align:center;font:bold 8px/12px system-ui,sans-serif"></span><span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span><button style="flex:none;border:0;border-radius:6px;padding:1px 7px;font:600 11px/16px system-ui,sans-serif;cursor:pointer">Undo</button>';
    const [icon, text, btn] = bar.children;
    const dim = c.card === '#242526' ? '#7c7f84' : '#8a8d91'; // same gray as the description
    icon.textContent = '✕'; icon.style.background = c.card === '#242526' ? '#4e4f52' : '#c6c9cd'; icon.style.color = c.card;
    text.textContent = label + (sub ? ' · ' + sub : '');
    text.style.cssText += ';font-size:12px;font-style:italic;color:' + dim; // dimmer than the rest of the card
    btn.style.background = c.card === '#242526' ? '#303132' : '#eef0f2'; btn.style.color = dim;
    let done = false;
    undoOf.set(btn, () => { if (!done) { done = true; onUndo(); } });
    undoBtns.add(btn); trackUndo();
    return bar;
  };
  const collapse = (post, label, name) => {
    post.dataset.fbmc = 'hidden';
    const kids = [...post.children].filter(k => !k.classList.contains('fbmc-dbg'));
    kids.forEach(k => { k.dataset.fbmcDisp = k.style.display; k.style.display = 'none'; });
    post.dataset.fbmcH = post.style.height;
    post.dataset.fbmcPad = post.style.padding;
    post.style.height = 'auto'; post.style.padding = '0'; // just the bar's own padding, like the desktop card
    const expand = () => {
      bar.remove();
      kids.forEach(k => { k.style.display = k.dataset.fbmcDisp || ''; delete k.dataset.fbmcDisp; });
      post.style.height = post.dataset.fbmcH || ''; delete post.dataset.fbmcH;
      post.style.padding = post.dataset.fbmcPad || ''; delete post.dataset.fbmcPad;
      restore.delete(post);
    };
    restore.set(post, expand);
    const bar = makeBar(palette(), label, name, () => { kept.add(postKey(post)); expand(); post.dataset.fbmc = 'shown'; });
    bar.className = 'fbmc-bar';
    bar.style.position = 'relative'; bar.style.zIndex = '10'; // above any tap layer Facebook puts over the post (and below our own tap targets)
    post.prepend(bar);
  };
  const LABEL = { ad: 'Ad cleaned', follow: 'Suggestion cleaned', join: 'Group suggestion cleaned', reels: 'Reels cleaned', suggestions: 'Suggestions cleaned', strangers: 'Rando cleaned', ai: 'AI content cleaned' };
  const act = (post, kind, name) => {
    post.dataset.fbmcKind = kind;
    if (!enabled(kind)) { post.dataset.fbmc = 'off'; return; }
    collapse(post, LABEL[kind], name);
  };

  // ---- debug labels ----
  const tag = (el, msg) => {
    if (!opt.debug) return;
    let d = el.querySelector(':scope > .fbmc-dbg');
    if (!d) { d = document.createElement('div'); d.className = 'fbmc-dbg'; d.style.cssText = 'font:10px/1.3 monospace;color:#ff0;background:#600;padding:1px 4px;white-space:pre-wrap'; el.prepend(d); }
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    const m = msg + '  [' + cs.position + ' h' + Math.round(r.height) + ' kids' + el.children.length + ']';
    if (d.textContent !== m) d.textContent = m;
  };
  const OPTIONS = [['friends', 'Open the Friends feed'], ['follow', 'Hide Follow suggestions'], ['join', 'Hide Join (group) suggestions'], ['suggestions', 'Hide "Suggested for you" blocks'], ['reels', 'Hide Reels tray'], ['stories', 'Hide Stories tray'], ['errors', 'Hide "Something went wrong" tiles'], ['plain', 'Remove colored backgrounds from text posts'], ['nags', 'Close "Get the app" popups'], ['strangers', 'Hide posts from people, pages and groups you don\'t follow'], ['ai', 'Hide posts labeled "AI content"'], ['share', 'Share anonymous telemetry and combine my browsers'], ['debug', 'Debug labels']];
  const applySettings = k => {
    if (k === 'debug' && !opt.debug) document.querySelectorAll('.fbmc-dbg').forEach(d => d.remove());
    if (k === 'debug' || k === 'strangers' || k === 'ai') { document.querySelectorAll('[data-fbmc="post"], [data-fbmc="shown"]').forEach(p => delete p.dataset.fbmc); }
    document.querySelectorAll('[data-fbmc-kind="' + k + '"]').forEach(p => {
      if (opt[k] && p.dataset.fbmc === 'off') delete p.dataset.fbmc; // re-check and collapse on next pass
      if (!opt[k] && p.dataset.fbmc === 'hidden') { const ex = restore.get(p); if (ex) ex(); p.dataset.fbmc = 'off'; }
    });
    tick();
  };
  ui = startUI({
    site: 'Facebook', about: HOME, opt, optKey: 'fbmc-settings', options: OPTIONS, side: 'right',
    types: [['ads', 'Ads'], ['suggestions', 'Suggestions'], ['strangers', 'Randos'], ['ai', 'AI content'], ['reels', 'Reels']],
    counts: () => ({ seen: posts, plain: plained, hidden: { ads, suggestions: sugg, strangers, ai, reels } }),
    note: knownText, posKey: 'fbc-pos-mobile', lifeKey: 'fbc-life-mobile', teleKey: 'fbc-tele-mobile', tool: 'fb-mobile', account: async () => (document.cookie.match(/c_user=(\d+)/) || [])[1] || null, onSetting: k => applySettings(k),
  });
  const { gear, panel, box } = ui;
  K.start();
  // ---- fast checks (plain text only, no layout), run before each repaint so posts collapse before you see them ----
  // Facebook reuses post blocks as you scroll; if it dropped our bar, un-hide what we hid (else it shows as a black box)
  const heal = () => {
    document.querySelectorAll('[data-fbmc-disp]').forEach(k => {
      const p = k.parentElement;
      if (p && p.querySelector(':scope > .fbmc-bar')) return;
      k.style.display = k.dataset.fbmcDisp || ''; delete k.dataset.fbmcDisp;
      if (p) { if ('fbmcH' in p.dataset) { p.style.height = p.dataset.fbmcH; delete p.dataset.fbmcH; } if ('fbmcPad' in p.dataset) { p.style.padding = p.dataset.fbmcPad; delete p.dataset.fbmcPad; } delete p.dataset.fbmc; restore.delete(p); }
    });
  };
  const quickCheck = post => {
    const nt = nodeTexts(post, 6);
    if (nt[0] === 'Reels') { // Reels tray with a plain "Reels" heading
      if (!post.dataset.fbmcKind) { posts++; reels++; }
      tag(post, 'REELS');
      act(post, 'reels', '');
      return true;
    }
    if (nt[0] && SUGG_BLOCK.test(nt[0])) { // suggestion carousel heading
      if (!post.dataset.fbmcKind) { posts++; sugg++; }
      tag(post, 'SUGGESTIONS: ' + nt[0]);
      act(post, 'suggestions', nt[0].match(SUGG_BLOCK)[1]);
      return true;
    }
    // "Ad" as its own text piece right after the name: catches ads before Facebook draws them
    const adAt = nt.findIndex((x, i) => i > 0 && i < 4 && /^(Ad|Sponsored)( ?[\u00b7\u2022])?$/.test(x));
    if (adAt > 0) {
      const nm = nt.slice(0, adAt).join(' ');
      if (!post.dataset.fbmcKind) { posts++; ads++; }
      tag(post, 'AD (text): ' + nm);
      if (kept.has(postKey(post))) { post.dataset.fbmcKind = 'ad'; post.dataset.fbmc = 'shown'; return true; }
      act(post, 'ad', nm);
      return true;
    }
    return false;
  };
  // full check of one post (reads layout)
  const check = post => {
    if (quickCheck(post)) return;
    const ls = headerLines(post);
    if (ls[0] && SUGG_BLOCK.test(ls[0])) { // a suggestion carousel: one heading line, no name/date line
      if (!post.dataset.fbmcKind) { posts++; sugg++; }
      tag(post, 'SUGGESTIONS: ' + ls[0]);
      act(post, 'suggestions', ls[0].match(SUGG_BLOCK)[1]);
      return;
    }
    if (ls.length < 2) { // not drawn yet; check again later
      if (opt.debug) { // say what this block holds, to identify blocks that never get a header
        const txt = clean([...post.childNodes].filter(n => !(n.classList && n.classList.contains('fbmc-dbg'))).map(n => n.textContent).join(' ')).slice(0, 60);
        const labels = [...post.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label').slice(0, 25)).slice(0, 4).join(' | ');
        tag(post, 'WAIT: ' + ls.join(' / ') + '\n text="' + txt + '"\n labels=' + labels + '\n video=' + post.querySelectorAll('video').length + ' img=' + post.querySelectorAll('img').length);
      }
      return;
    }
    const m = ls[0].match(SUGG);
    let name = ls[0].replace(/\s*[·•]?\s*(Follow|Join|Add friend)$/, '').trim();
    // the Ad label sits on a short line under the name (line 3 if the name wraps); long lines are post text
    let isAd = [ls[1], ls[2] || ''].some(l => l.length < 20 && AD.test(l));
    // ads with a "Friends follow Netflix." line above the name push the Ad label further down: it then has to be the whole line
    if (!isAd) { const j = ls.findIndex((l, i) => i >= 3 && i < 6 && /^(Ad|Sponsored)\s*([·•].*)?$/.test(l)); if (j > 0) { isAd = true; name = ls[j - 1]; } }
    // "Add friend" counts as a suggestion like Follow; in a group or on someone's page, Follow/Join/Add friend posts are left alone
    const kind = isAd ? 'ad' : m && homeFeed() ? (m[2] === 'Join' ? 'join' : 'follow') : 'post';
    // Facebook's own "AI content" label, on the line under the name ("Joe Miller · AI content · 16h"),
    // also on a post shared inside another (further down than the header lines reach)
    if (kind === 'post' && opt.ai && (ls.slice(1, 4).some(l => AI_LABEL.test(l)) || hasAiLabel(post))) {
      if (!post.dataset.fbmcKind) { posts++; ai++; }
      tag(post, 'AI: ' + ls.slice(0, 2).join(' / '));
      if (kept.has(postKey(post))) { post.dataset.fbmcKind = 'ai'; post.dataset.fbmc = 'shown'; return; }
      act(post, 'ai', name);
      return;
    }
    if (kind === 'post' && opt.strangers && homeFeed() && stranger(ls)) {
      if (!post.dataset.fbmcKind) { posts++; strangers++; }
      tag(post, 'STRANGER: ' + ls.slice(0, 2).join(' / '));
      if (kept.has(postKey(post))) { post.dataset.fbmcKind = 'strangers'; post.dataset.fbmc = 'shown'; return; }
      act(post, 'strangers', name);
      return;
    }
    if (kind === 'post') {
      tag(post, 'POST' + (opt.strangers ? ' (' + K.why() + ')' : '') + ': ' + ls.slice(0, 2).join(' / '));
      post.dataset.fbmcSeen = (+post.dataset.fbmcSeen || 0) + 1;
      if (+post.dataset.fbmcSeen > 3) { post.dataset.fbmc = 'post'; posts++; }
      return;
    }
    if (!post.dataset.fbmcKind) { posts++; if (kind === 'ad') ads++; else sugg++; }
    tag(post, kind.toUpperCase() + ': ' + ls.slice(0, 2).join(' / '));
    if (kept.has(postKey(post))) { post.dataset.fbmcKind = kind; post.dataset.fbmc = 'shown'; return; }
    act(post, kind, name);
  };
  let qf = 0;
  const quick = () => {
    qf = 0;
    if (!document.querySelector('[data-mcomponent]')) return;
    heal();
    // posts on or near the screen get the full check now, before the repaint, so Follow/Join posts don't shrink in view;
    // the rest get the cheap text check and wait for the regular pass
    document.querySelectorAll('[data-type="vscroller"] > [data-tracking-duration-id]:not([data-fbmc])').forEach(post => {
      const r = post.getBoundingClientRect();
      if (r.bottom > -innerHeight && r.top < innerHeight * 2) check(post); else quickCheck(post);
    });
    show();
  };

  // ---- text posts on a colored/picture background: show the words as a normal post instead ----
  // undo one: put that post's colors back (it stays that way until the tab closes)
  const unplain = box => {
    const p = box.querySelector(':scope > .fbmc-plain');
    if (p) p.remove();
    [...box.children].forEach(k => { k.style.display = k.dataset.fbmcPlainDisp || ''; delete k.dataset.fbmcPlainDisp; });
    for (let e = box; e; e = e.parentElement) { if ('fbmcPlainH' in e.dataset) { e.style.height = e.dataset.fbmcPlainH; delete e.dataset.fbmcPlainH; } if (e.dataset.trackingDurationId) break; }
    if (box.dataset.fbmcPlainBg) { try { const [bi, bc] = JSON.parse(box.dataset.fbmcPlainBg); box.style.backgroundImage = bi; box.style.backgroundColor = bc; } catch (e) {} delete box.dataset.fbmcPlainBg; }
    delete box.dataset.fbmcPlain;
  };
  const toPlain = (box, words) => {
    const oldH = box.getBoundingClientRect().height;
    [...box.children].forEach(k => { k.dataset.fbmcPlainDisp = k.style.display; k.style.display = 'none'; });
    const c = palette();
    const p = document.createElement('div');
    p.className = 'fbmc-plain';
    p.style.cssText = 'color:' + c.text + ';font:18px/1.33 system-ui,sans-serif;padding:0 12px 10px;white-space:pre-wrap;overflow-wrap:anywhere';
    // top-right: a small note that the colors were taken off, with Undo
    const note = document.createElement('div');
    note.style.cssText = 'display:flex;justify-content:flex-end;align-items:center;gap:6px;padding:4px 0 2px;font:italic 12px/20px system-ui,sans-serif;color:' + (c.card === '#242526' ? '#7c7f84' : '#8a8d91');
    note.innerHTML = '<span>Background removed</span><span role="button" style="flex:none;padding:0 8px;border-radius:6px;font-style:normal;cursor:pointer"></span>';
    const btn = note.lastChild;
    btn.textContent = 'Undo'; btn.style.background = c.card === '#242526' ? '#303132' : '#eef0f2';
    const words_ = document.createElement('div'); words_.textContent = words;
    p.append(note, words_);
    box.append(p); box.dataset.fbmcPlain = '1'; plained++;
    // the box may paint the colors itself: take its own background off too
    box.dataset.fbmcPlainBg = JSON.stringify([box.style.backgroundImage, box.style.backgroundColor]); box.style.backgroundImage = 'none'; box.style.backgroundColor = 'transparent';
    box.dataset.fbmcPlainH = box.style.height; box.style.height = 'auto';
    // Facebook sizes every box on the phone page by hand, so shrink the post's boxes by what we saved
    const delta = oldH - box.getBoundingClientRect().height;
    for (let e = box.parentElement; e; e = e.parentElement) { const h = parseFloat(e.style.height); if (h) { e.dataset.fbmcPlainH = e.style.height; e.style.height = (h - delta) + 'px'; } if (e.dataset.trackingDurationId) break; }
    // taps inside the feed don't reach it, so it uses the same outside tap targets as the hidden-post bars
    let done = false;
    undoOf.set(btn, () => { if (done) return; done = true; box.dataset.fbmcPlainKept = '1'; unplain(box); });
    undoBtns.add(btn); trackUndo();
  };
  const plain = () => {
    if (!opt.plain) { document.querySelectorAll('[data-fbmc-plain]').forEach(unplain); document.querySelectorAll('[data-fbmc-plain-seen]').forEach(e => delete e.dataset.fbmcPlainSeen); return; }
    document.querySelectorAll('[data-tracking-duration-id] [data-mcomponent="TextArea"]:not([data-fbmc-plain-seen])').forEach(ta => {
      const sp = ta.querySelector('span'), tr = ta.getBoundingClientRect();
      if (!sp || !tr.width) return; // not drawn yet; look again next pass
      const words = ta.innerText.trim();
      if (!/\p{L}/u.test(words)) return;
      const post = ta.closest('[data-tracking-duration-id]');
      const big = parseFloat(getComputedStyle(sp).fontSize) >= 22;
      let box = null;
      // 1) words drawn on top of a full-width picture
      const img = ta.parentElement.querySelector(':scope > [data-mcomponent="ImageArea"]');
      if (img && parseFloat(ta.style.marginTop) < 0 && big) {
        const ir = img.getBoundingClientRect();
        if (ir.width >= innerWidth * 0.9 && tr.width >= ir.width * 0.5) box = ta.parentElement;
      }
      // 2) words on a colored or gradient background: a full-width box just above the words that paints its own background
      if (!box && big) {
        const postBg = getComputedStyle(post).backgroundColor;
        for (let e = ta, n = 0; e && e !== post && n < 5; e = e.parentElement, n++) {
          const cs = getComputedStyle(e);
          const painted = cs.backgroundImage !== 'none' || (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent' && cs.backgroundColor !== postBg);
          if (painted && e.getBoundingClientRect().width >= innerWidth * 0.9) { box = e; break; }
        }
      }
      // 3) words over a full-width picture somewhere behind them (some colored backgrounds are a picture, not a CSS background)
      if (!box && big) {
        for (let e = ta.parentElement, n = 0; e && e !== post && n < 4 && !box; e = e.parentElement, n++) {
          for (const pic of e.querySelectorAll(':scope > [data-mcomponent="ImageArea"], :scope > img')) {
            const ir = pic.getBoundingClientRect();
            if (ir.width >= innerWidth * 0.9 && ir.top <= tr.top + 4 && ir.bottom >= tr.bottom - 4) { box = e; break; }
          }
        }
      }
      // pictures and colors can arrive after the words: look again on the next few passes before giving up on this post
      if (!box) { const tries = (+ta.dataset.fbmcPlainTries || 0) + 1; ta.dataset.fbmcPlainTries = tries; if (tries < 8) { if (opt.debug) tag(post, 'TEXT plain? not yet (' + tries + '): font ' + getComputedStyle(sp).fontSize); return; } }
      ta.dataset.fbmcPlainSeen = '1';
      if (opt.debug) tag(post, 'TEXT ' + (box ? 'ON COLOR -> plain' : 'plain? no') + ': font ' + getComputedStyle(sp).fontSize + (img ? ' img' : '') + ' "' + words.slice(0, 30) + '"');
      if (!box || box.dataset.fbmcPlain || box.dataset.fbmcPlainKept) return;
      toPlain(box, words);
    });
  };

  // ---- "Facebook is better on the app" and similar get-the-app sheets: press their own "Not now" ----
  const NAG = /better on the app|get the (facebook )?app|open (it )?in the app|use the app|download the app|continue in the app/i, NOT_NOW = /^(Not now|No thanks|Maybe later|Continue in browser|Stay on web)$/i;
  let nagAt = 0;
  const nags = () => {
    if (!opt.nags || Date.now() - nagAt < 1000) return; // a full text walk, so at most once a second
    nagAt = Date.now();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      if (!NOT_NOW.test(n.data.trim()) || n.parentElement.closest('.fbmc-bar,[data-fbmc-nag]')) continue;
      // the sheet: the nearest box around the button that also carries the get-the-app pitch
      let sheet = n.parentElement;
      while (sheet && sheet !== document.body && !NAG.test(sheet.textContent)) sheet = sheet.parentElement;
      if (!sheet || sheet === document.body || sheet.textContent.length > 600) continue;
      const btn = n.parentElement.closest('[role="button"],button,a,[data-action-id],[tabindex]') || n.parentElement;
      btn.dataset.fbmcNag = '1';
      btn.click();
      setTimeout(() => { // still up: hide the sheet's whole pop-up layer
        if (!sheet.isConnected || !sheet.getBoundingClientRect().height) return;
        let layer = sheet;
        for (let e = sheet; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).position === 'fixed') { layer = e; break; }
        layer.style.display = 'none';
      }, 600);
    }
  };

  // ---- main pass ----
  const scan = () => {
    if (!document.querySelector('[data-mcomponent]')) return; // desktop layout: leave it to the desktop script
    if (!gear.isConnected) { document.body.append(gear, panel); place(); }
    // only show our controls on the feed: on a post, photo or profile they'd cover Facebook's own buttons
    const onFeed = !/^\/(story\.php|permalink\.php|photo|reel|watch|video|notifications|messages|marketplace|search|profile\.php|groups\/[^/]+\/(posts|permalink)\/|[^/]+\/(posts|photos|videos)\/)/.test(location.pathname);
    [gear, panel, box].forEach(e => { e.style.visibility = onFeed ? '' : 'hidden'; });
    if (!onFeed) panel.style.display = 'none';
    K.marketAds(() => { posts++; ads++; }); // Marketplace ads
    heal();
    plain();
    nags();
    // Reels tray
    document.querySelectorAll('[aria-label^="reels" i]').forEach(r => {
      const post = r.closest('[data-tracking-duration-id]');
      if (post && !post.dataset.fbmc) { if (!post.dataset.fbmcKind) { posts++; reels++; } act(post, 'reels', ''); tag(post, 'REELS'); }
    });
    // Posts: blocks directly inside the feed scroller
    document.querySelectorAll('[data-type="vscroller"] > [data-tracking-duration-id]:not([data-fbmc])').forEach(check);
    // Facebook's own error tiles ("Something went wrong ... Reload Page")
    document.querySelectorAll('[data-type="vscroller"] > *').forEach(el => {
      if (el.dataset.fbmcErr) { el.style.display = opt.errors ? 'none' : ''; return; }
      // the Stories tray at the top of the feed (not counted: it's on every page load)
      if (el.dataset.fbmcStories || (!el.dataset.fbmc && /Create story/.test(el.textContent) && !/on your mind/.test(el.textContent) && el.textContent.length < 4000)) { el.dataset.fbmcStories = 1; el.style.display = opt.stories ? 'none' : ''; return; }
      if (/Something went wrong/.test(el.textContent) && /Reload Page/.test(el.textContent)) { el.dataset.fbmcErr = 1; if (opt.errors) el.style.display = 'none'; }
    });
    if (opt.debug) document.querySelectorAll('[data-type="vscroller"] > *:not([data-tracking-duration-id])').forEach(el => tag(el, 'OTHER BLOCK'));
    show();
  };

  let t = 0;
  const tick = () => { if (!t) t = setTimeout(() => { t = 0; scan(); }, 120); };
  new MutationObserver(() => { if (!qf) qf = requestAnimationFrame(quick); tick(); }).observe(document.body, { childList: true, subtree: true });
  ['scroll', 'pageshow', 'popstate', 'focus'].forEach(ev => addEventListener(ev, tick, { passive: true }));
  document.addEventListener('visibilitychange', tick);
  setInterval(tick, 1500);
  tick();

  // Unstick the feed: collapsing makes the page shorter than Facebook expects, and it can stop loading more.
  // If you're near the bottom and nothing new has loaded for 1.5s, scroll up a screen and straight back
  // (what fixed it by hand). At most 3 tries until the page grows again.
  let lastH = 0, lastGrow = Date.now(), lastTry = 0, tries = 0;
  setInterval(() => {
    const se = document.scrollingElement, h = se.scrollHeight, now = Date.now();
    if (h !== lastH) { lastH = h; lastGrow = now; tries = 0; return; }
    if (document.hidden || tries >= 3 || now - lastGrow < 1500 || now - lastTry < 2500) return;
    if (se.scrollTop + innerHeight < h - innerHeight * 1.5 || !document.querySelector('[data-fbmc="hidden"]')) return;
    lastTry = now; tries++;
    const y = se.scrollTop;
    se.scrollTop = Math.max(0, y - innerHeight);
    requestAnimationFrame(() => requestAnimationFrame(() => { se.scrollTop = y; }));
  }, 500);
  };
  // ================= Facebook, computer layout =================
  const fbDesk = opt => {
  let ui = null;
  const show = () => ui.show(), place = () => ui.place();
  const K = fbKnow(opt, { changed: () => document.querySelectorAll('[data-adseen]').forEach(x => delete x.dataset.adseen), status: () => { if (ui) show(); }, tick: () => tick() });
  const AD = /(^|\s)(Ad|Sponsored)(\s|·|$)/, SUGG = /·\s*(Follow|Join|Add friend)\s*$/, suggKind = m => m[1] === 'Join' ? 'join' : 'follow'; // "Add friend" counts as a suggestion like Follow
  const SUGG_BLOCK = /^(Your group suggestions|Suggested for you|People you may know|Suggested groups|Groups you might like|Pages you may like|Suggested pages|(Discover )?(more )?creators to follow)\b/i;
  const REELS = /^(Reels|Reels and short videos)$/i, STORIES = /^Stories$/i;
  const kept = new Set(), posts = new Set(), ads = new Set(), sugg = new Set(), strangers = new Set(), ai = new Set();
  let reels = 0, blocks = 0, plained = 0; // plained: backgrounds removed
  const shown = el => { const s = getComputedStyle(el); return s.visibility !== 'hidden' && +s.opacity > 0 && parseFloat(s.fontSize) > 1 && s.color !== 'rgba(0, 0, 0, 0)'; };
  const textLines = (root, sep = '') => {
    const box = root.getBoundingClientRect(), bits = [];
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      if (!n.data.trim() || !shown(n.parentElement)) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      const rc = [...r.getClientRects()].find(q => q.width > 1 && q.height > 1 && q.right > box.left && q.left < box.right && q.bottom > box.top && q.top < box.bottom);
      if (rc) bits.push({ t: n.data, x: rc.left, y: rc.top + rc.height / 2 });
    }
    // FB also draws labels as <svg><use href="#id"> pointing at a hidden <text>
    root.querySelectorAll('svg > use').forEach(u => {
      const s = u.parentElement, rc = s.getBoundingClientRect();
      if (rc.width <= 1 || rc.height <= 1 || !shown(s)) return;
      // follow the <use> chain to the end, however deep (FB nests them several levels)
      let el = u;
      const seen = new Set();
      while (el && el.querySelector) {
        const v = el.tagName === 'use' ? el : el.querySelector('use');
        if (!v) break;
        const nx = document.getElementById((v.getAttribute('href') || v.getAttribute('xlink:href') || '').slice(1));
        if (!nx || seen.has(nx)) { el = null; break; }
        seen.add(nx); el = nx;
      }
      if (el && el.textContent.trim()) bits.push({ t: el.textContent, x: rc.left, y: rc.top + rc.height / 2 });
    });
    // group into lines by vertical center, then read each line left to right
    bits.sort((a, b) => a.y - b.y);
    let line = 0, top = -1e9;
    bits.forEach(b => { if (b.y - top > 8) { line++; top = b.y; } b.l = line; });
    bits.sort((a, b) => a.l - b.l || a.x - b.x);
    const out = [];
    bits.forEach(b => { out[b.l - 1] = (out[b.l - 1] === undefined ? '' : out[b.l - 1] + sep) + b.t; });
    return out.filter(l => l !== undefined);
  };
  const visibleText = root => textLines(root).join('\n');
  const name = x => x.getAttribute('aria-label').replace(/^Hide post by /, '');
  const key = x => { const s = x.closest('[data-virtualized]'), m = s && s.querySelector('[data-ad-preview="message"]'); return name(x) + '|' + (m ? m.textContent.slice(0, 60) : ''); };
  // ---- debug labels ----
  const st = document.createElement('style');
  st.textContent = '[data-adread]::before{content:attr(data-adread);display:block;padding:2px 6px;font:11px/1.3 monospace;color:#ff0;background:#600;white-space:pre-wrap}[data-fbcd-wide]{width:100%!important;max-width:none!important}';
  document.head.appendChild(st);
  const stamp = (el, msg) => { const s = opt.debug && el.closest('[data-virtualized]'); if (s && s.dataset.adread !== msg) s.dataset.adread = msg; };

  // ---- collapse / expand (for blocks Facebook gives no hide button) ----
  const palette = () => {
    const bg = [document.body, document.documentElement].map(e => getComputedStyle(e).backgroundColor).find(v => !/^rgba\(.*,\s*0\)$|transparent/.test(v));
    const m = (bg && bg.match(/\d+/g)) || [255, 255, 255];
    const dark = (+m[0] * 299 + +m[1] * 587 + +m[2] * 114) / 1000 < 128;
    return dark ? { card: '#242526', text: '#e4e6eb', sub: '#b0b3b8', button: '#3a3b3c' }
                : { card: '#ffffff', text: '#050505', sub: '#65676b', button: '#e4e6eb' };
  };
  const restore = new WeakMap();
  // compact, low-key card that stands in for a hidden post:  [x] Label · name ............ [Undo]
  const makeBar = (c, label, sub, onUndo) => {
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 6px 4px 10px;background:' + c.card + ';border-radius:8px;font:13px/20px system-ui,sans-serif;color:' + c.sub;
    bar.innerHTML = '<span style="flex:none;width:12px;height:12px;border-radius:3px;text-align:center;font:bold 8px/12px system-ui,sans-serif"></span><span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span><button style="flex:none;border:0;border-radius:6px;padding:1px 7px;font:600 11px/16px system-ui,sans-serif;cursor:pointer">Undo</button>';
    const [icon, text, btn] = bar.children;
    const dim = c.card === '#242526' ? '#7c7f84' : '#8a8d91'; // same gray as the description
    icon.textContent = '✕'; icon.style.background = c.card === '#242526' ? '#4e4f52' : '#c6c9cd'; icon.style.color = c.card;
    text.textContent = label + (sub ? ' · ' + sub : '');
    text.style.cssText += ';font-size:12px;font-style:italic;color:' + dim; // dimmer than the rest of the card
    btn.style.background = c.card === '#242526' ? '#303132' : '#eef0f2'; btn.style.color = dim;
    btn.addEventListener('click', e => { e.stopPropagation(); onUndo(); });
    return bar;
  };
  const collapse = (slot, label, sub) => {
    slot.dataset.fbcd = 'hidden';
    const kids = [...slot.children].filter(k => !k.classList.contains('fbcd-bar'));
    kids.forEach(k => { k.dataset.fbcdDisp = k.style.display; k.style.display = 'none'; });
    const expand = () => {
      bar.remove();
      kids.forEach(k => { k.style.display = k.dataset.fbcdDisp || ''; delete k.dataset.fbcdDisp; });
      restore.delete(slot);
    };
    const bar = makeBar(palette(), label, sub, () => { expand(); slot.dataset.fbcd = 'shown'; });
    bar.className = 'fbcd-bar';
    restore.set(slot, expand);
    slot.prepend(bar);
  };
  // Facebook reuses feed slots as you scroll; if it dropped our card, un-hide what we hid and check the slot again
  const heal = () => {
    document.querySelectorAll('[data-fbcd-disp]').forEach(k => {
      const s = k.parentElement;
      if (s && s.querySelector(':scope > .fbcd-bar')) return;
      k.style.display = k.dataset.fbcdDisp || ''; delete k.dataset.fbcdDisp;
    });
    document.querySelectorAll('[data-fbcd="hidden"]').forEach(s => { if (!s.querySelector(':scope > .fbcd-bar')) { delete s.dataset.fbcd; restore.delete(s); } });
  };
  // blocks with no hide button: Reels tray, suggestion carousels, error tiles
  const checkBlocks = () => {
    document.querySelectorAll('[data-virtualized]:not([data-fbcd])').forEach(slot => {
      if (slot.querySelector('[aria-label^="Hide post"]') || !slot.firstElementChild) return;
      const hs = [...slot.querySelectorAll('h2,h3,h4')].map(h => h.textContent.trim());
      const first = (slot.innerText || '').trim().split('\n')[0] || '';
      let kind = '', label = '', sub = '';
      if (hs.some(h => REELS.test(h))) { kind = 'reels'; label = 'Reels cleaned'; }
      // a Stories tray: the one at the top of the feed is a region named Stories; one dropped into the feed has a
      // "Stories" heading, a plain span next to a book icon titled Stories
      else if (slot.querySelector('[role="region"][aria-label="Stories"]') || hs.some(h => STORIES.test(h)) || STORIES.test(first) || [...slot.querySelectorAll('svg title, span')].some(x => !x.childElementCount && STORIES.test(bare(x)))) { kind = 'stories'; label = 'Stories cleaned'; }
      else if (SUGG_BLOCK.test(first) || hs.some(h => SUGG_BLOCK.test(h)) || slot.querySelector('[aria-label="Suggested for you"]')) {
        kind = 'suggestions'; label = 'Suggestions cleaned';
        sub = (hs.find(h => SUGG_BLOCK.test(h)) || (SUGG_BLOCK.test(first) ? first : '') || 'Suggested for you').match(/^[^\d]*/)[0].trim();
      }
      else if (/Something went wrong/i.test(slot.innerText || '')) { kind = 'errors'; label = 'Error tile cleaned'; }
      if (!kind) return;
      if (!slot.dataset.fbcdCounted) { slot.dataset.fbcdCounted = 1; if (kind === 'reels') reels++; else if (kind === 'suggestions' || (kind === 'stories' && !slot.querySelector('[aria-label="Create story"]'))) blocks++; } // the top tray is on every page load, so it isn't counted
      slot.dataset.fbcdKind = kind;
      stamp(slot, kind.toUpperCase() + ': ' + (hs[0] || first));
      if (!opt[kind]) { slot.dataset.fbcd = 'off'; return; }
      if (kind === 'errors') { slot.dataset.fbcd = 'err'; slot.dataset.fbcdDispSelf = slot.style.display; slot.style.display = 'none'; return; }
      collapse(slot, label, sub);
    });
  };

  const OPTIONS = [['friends', 'Open the Friends feed'], ['sidebar', 'Hide Sponsored ads in the right column'], ['widen', 'Widen the feed into that space', 'sidebar'], ['slimnav', 'Fit the left menu to its items'], ['follow', 'Hide Follow suggestions'], ['join', 'Hide Join (group) suggestions'], ['suggestions', 'Hide "Suggested for you" blocks'], ['reels', 'Hide Reels tray'], ['stories', 'Hide Stories tray'], ['errors', 'Hide "Something went wrong" tiles'], ['plain', 'Remove colored backgrounds from text posts'], ['strangers', 'Hide posts from people, pages and groups you don\'t follow'], ['ai', 'Hide posts labeled "AI content"'], ['share', 'Share anonymous telemetry and combine my browsers'], ['debug', 'Debug labels']];
  // ---- right column: hide its Sponsored ads; optionally drop the whole column and widen the feed into the space ----
  const OTHER_RAIL = /^(Contacts|Birthdays|Group chats|Community chats|Friend requests|Your Pages and profiles)$/;
  const bare = el => el.textContent.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim(); // Facebook pads labels with invisible characters
  const rail = () => {
    const c = document.querySelector('[role="complementary"]');
    const sp = c && [...c.querySelectorAll('span,h2,h3')].find(x => bare(x) === 'Sponsored');
    let wide = false;
    if (sp) { // climb to the Sponsored section, stopping before anything that also holds Contacts, Birthdays, etc.
      let s = sp;
      while (s.parentElement && s.parentElement !== c && ![...s.parentElement.querySelectorAll('span,h2,h3')].some(x => OTHER_RAIL.test(bare(x)))) s = s.parentElement;
      s.dataset.fbcdSponsored = '1';
      wide = opt.sidebar && opt.widen && K.homeFeed(); // only on feeds: other pages (events, groups, profiles) keep Facebook's own layout
    }
    document.querySelectorAll('[data-fbcd-sponsored]').forEach(s => { s.style.display = opt.sidebar ? 'none' : ''; });
    document.querySelectorAll('[data-fbcd-rail]').forEach(r => { if (!wide || r !== c) { r.style.display = ''; delete r.dataset.fbcdRail; } });
    const main = document.querySelector('[role="main"]');
    if (wide && main) {
      if (!main.dataset.fbcdWide) { // measure the feed as Facebook lays it out with the right column showing, so photos keep that size
        const was = c.style.display; c.style.display = '';
        const s0 = main.querySelector('[data-virtualized]'); feedW = s0 ? s0.getBoundingClientRect().width : 0;
        c.style.display = was;
      }
      c.dataset.fbcdRail = '1'; c.style.display = 'none';
      if (!main.dataset.fbcdWide) main.dataset.fbcdWide = '1';
      main.querySelectorAll('[data-virtualized]').forEach(slot => { for (let e = slot.parentElement; e && e !== main; e = e.parentElement) if (!e.dataset.fbcdWide) e.dataset.fbcdWide = '1'; });
    } else document.querySelectorAll('[data-fbcd-wide]').forEach(e => delete e.dataset.fbcdWide);
    media(wide && !!main);
  };
  // ---- when the feed is widened, keep photos and videos at the size they had before (bigger text from page zoom, not bigger pictures) ----
  let feedW = 0; // feed width before widening
  const outerOf = new WeakMap();
  const media = wide => {
    const main = document.querySelector('[role="main"]');
    if (!wide || !main || !feedW) {
      document.querySelectorAll('[data-fbcd-pt]').forEach(e => { e.style.paddingTop = e.dataset.fbcdPt; e.style.aspectRatio = e.style.width = e.style.height = e.style.maxWidth = e.style.marginLeft = e.style.marginRight = ''; delete e.dataset.fbcdPt; });
      document.querySelectorAll('[data-fbcd-zoom]').forEach(e => { e.style.zoom = ''; delete e.dataset.fbcdZoom; });
      document.querySelectorAll('[data-fbcd-vw]').forEach(e => { e.style.maxWidth = e.style.marginLeft = e.style.marginRight = ''; delete e.dataset.fbcdVw; });
      return;
    }
    main.querySelectorAll('[data-virtualized]').forEach(slot => {
      const sw = slot.getBoundingClientRect().width;
      if (sw < feedW + 8) return;
      // photos: Facebook sizes them with a padding-top percentage of the feed width; pin the box to the old width instead
      slot.querySelectorAll('[style*="padding-top"]').forEach(e => {
        const m = /^(?:calc\()?([\d.]+)%\)?$/.exec(e.style.paddingTop);
        if (!m || !e.querySelector('img,video') || e.parentElement.getBoundingClientRect().width < sw * 0.9) return; // only boxes as wide as the feed; narrower ones are sized by screen height
        // a ratio box instead of a fixed height, so it still shrinks with a narrower window, like Facebook's own
        e.dataset.fbcdPt = e.style.paddingTop;
        e.style.paddingTop = '0';
        e.style.aspectRatio = String(100 / parseFloat(m[1]));
        e.style.width = '100%'; e.style.height = 'auto'; // Facebook's own classes give this box no width or height of its own
        e.style.maxWidth = feedW + 'px'; e.style.marginLeft = e.style.marginRight = 'auto';
      });
      // other full-width photos (tall ones Facebook sizes by the image itself, with no ratio box): cap the photo's outer box at the old feed width
      slot.querySelectorAll('img').forEach(im => {
        const ir = im.getBoundingClientRect();
        if (ir.width < sw * 0.85 || ir.height < 150 || im.closest('[data-fbcd-pt],[data-fbcd-vw]')) return;
        let top = null;
        for (let e = im; e && e !== slot; e = e.parentElement) { const r = e.getBoundingClientRect(); if (Math.abs(r.height - ir.height) <= 3 && r.width >= sw * 0.85) top = e; else if (top) break; }
        if (top && top.style.maxWidth !== feedW + 'px') { top.style.maxWidth = feedW + 'px'; top.style.marginLeft = top.style.marginRight = 'auto'; top.dataset.fbcdVw = '1'; }
      });
      // full-width videos: the player gets a fixed pixel size from the feed width; scale it and its same-height wrappers back down
      slot.querySelectorAll('video').forEach(v => {
        let box = null;
        for (let e = v; e && e !== slot; e = e.parentElement) if (/px$/.test(e.style.height) && e.style.width) { box = e; break; }
        if (!box) { // a player that just stretches to the feed's width (shared videos): cap its box at the old feed width, like photos
          let top = null;
          const vr = v.getBoundingClientRect();
          if (vr.width < sw * 0.85) return;
          for (let e = v; e && e !== slot; e = e.parentElement) { const r = e.getBoundingClientRect(); if (Math.abs(r.height - vr.height) <= 3 && r.width >= sw * 0.85) top = e; else if (top) break; }
          if (top && top.style.maxWidth !== feedW + 'px') { top.style.maxWidth = feedW + 'px'; top.style.marginLeft = top.style.marginRight = 'auto'; top.dataset.fbcdVw = '1'; }
          return;
        }
        if (parseFloat(box.style.width) < sw * 0.85) return; // narrow (portrait) players are capped by height, not the feed width
        let outer = outerOf.get(box);
        if (!outer || !outer.isConnected || !outer.contains(box)) {
          outer = box;
          const h = box.getBoundingClientRect().height;
          for (let e = box.parentElement; e && e !== slot; e = e.parentElement) { if (Math.abs(e.getBoundingClientRect().height - h) <= 3) outer = e; else break; }
          outerOf.set(box, outer);
        }
        const z = String(Math.round(feedW / sw * 1000) / 1000);
        if (outer.style.zoom !== z) { outer.style.zoom = z; outer.dataset.fbcdZoom = '1'; }
      });
    });
  };
  addEventListener('resize', () => { feedW = 0; document.querySelectorAll('[data-fbcd-wide]').forEach(e => delete e.dataset.fbcdWide); media(false); rail(); fitNav(); tick(); }); // measure and widen again at once, before the browser draws, or the feed flashes narrow


  // ---- left menu: Facebook gives it a fixed 360px; shrink it to its longest top item so the feed gets the room ----
  const fitNav = () => {
    // On a narrower window Facebook drops the left menu to keep room for the right column.  With that column gone and the
    // menu fitted to its items there is room for it again, so bring it back (it sits beside the feed, as a sibling of main).
    const hid = [...document.querySelectorAll('[role="navigation"]')].find(n => (n.dataset.fbcdNavshow || getComputedStyle(n).display === 'none') && n.parentElement && [...n.parentElement.children].some(c => c.getAttribute('role') === 'main'));
    if (hid) {
      const want = K.homeFeed() && opt.slimnav && opt.sidebar && opt.widen && innerWidth >= 760;
      if (want && !hid.dataset.fbcdNavshow) { hid.style.display = 'flex'; hid.dataset.fbcdNavshow = '1'; }
      else if (!want && hid.dataset.fbcdNavshow) { hid.style.display = ''; delete hid.dataset.fbcdNavshow; }
    }
    const nav = [...document.querySelectorAll('[role="navigation"]')].find(n => n.getBoundingClientRect().left < 50 && n.getBoundingClientRect().height > 200);
    if (!nav) return;
    const undo = () => { [nav, ...nav.querySelectorAll('[data-fbcd-navfix]')].forEach(e => { e.style.flex = e.style.width = e.style.maxWidth = e.style.minWidth = ''; delete e.dataset.fbcdNavfix; }); delete nav.dataset.fbcdNav; };
    if (!opt.slimnav || !K.homeFeed()) { if (nav.dataset.fbcdNav) undo(); return; } // only on feeds
    const L = nav.getBoundingClientRect().left;
    // Home: the main list (shortcut names below it can be long and just wrap); Feeds and other views: every link and the heading
    const ul = nav.querySelector('ul');
    const items = ul && ul.querySelector(':scope > li') ? [...ul.querySelectorAll(':scope > li')] : [...nav.querySelectorAll('a, [role="link"], h1, h2')];
    const labels = items.map(li => [...li.querySelectorAll('span'), li].find(x => !x.childElementCount && x.textContent.trim())).filter(Boolean);
    if (!labels.length) return;
    const need = Math.ceil(Math.max(...labels.map(x => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect().right - L; }))) + 24;
    if (need < 100 || need > 360) return;
    // the menu sits in a fixed or sticky box with its own 360px width, which would cover the feed; Facebook can redraw that box, so check it every time
    const boxes = () => [...nav.querySelectorAll('div:not([data-fbcd-navfix])')].filter(d => /^(fixed|sticky)$/.test(getComputedStyle(d).position)).forEach(d => { d.style.width = d.style.maxWidth = need + 'px'; d.dataset.fbcdNavfix = '1'; });
    if (nav.dataset.fbcdNav === String(need)) { boxes(); return; }
    undo();
    nav.style.flex = '0 0 ' + need + 'px'; nav.style.width = nav.style.maxWidth = nav.style.minWidth = need + 'px'; nav.dataset.fbcdNav = need;
    boxes();
  };

  // ---- text posts on a colored/picture background: show the words as a normal post instead ----
  const plain = () => {
    document.querySelectorAll('.fbcd-plain').forEach(p => { const b = p.previousElementSibling; if (!b || !b.dataset.fbcdPlain || !opt.plain) { if (b && b.dataset.fbcdPlain) { b.style.display = ''; delete b.dataset.fbcdPlain; } p.remove(); } });
    if (!opt.plain) return;
    document.querySelectorAll('[data-virtualized] div[style*="background-image"]:not([data-fbcd-plain]):not([data-fbcd-keep])').forEach(bg => {
      if (!bg.querySelector('div[style*="font-size"]')) return; // only the big-text kind, not photos
      const shownText = [...bg.children].find(k => getComputedStyle(k).position === 'absolute' && k.innerText.trim()); // FB draws the words twice; this is the visible copy
      const words = (shownText || bg).innerText.trim();
      if (!words) return;
      const p = document.createElement('div');
      p.className = 'fbcd-plain';
      const c = palette();
      p.style.cssText = 'color:' + c.text + ';font:15px/1.34 system-ui,sans-serif;padding:0 16px 12px;white-space:pre-wrap;overflow-wrap:anywhere';
      // top-right: a small note that the colors were taken off, with Undo (that post keeps its colors from then on)
      const note = el('div', 'display:flex;justify-content:flex-end;align-items:center;gap:6px;padding:0 0 2px;white-space:normal;font:italic 12px/20px system-ui,sans-serif;color:' + (c.card === '#242526' ? '#7c7f84' : '#8a8d91'));
      const btn = el('span', 'flex:none;padding:0 8px;border-radius:6px;font-style:normal;cursor:pointer;background:' + (c.card === '#242526' ? '#303132' : '#eef0f2'), 'Undo');
      btn.setAttribute('role', 'button');
      btn.addEventListener('click', e => { e.stopPropagation(); bg.style.display = ''; delete bg.dataset.fbcdPlain; bg.dataset.fbcdKeep = '1'; p.remove(); plained = Math.max(0, plained - 1); show(); });
      note.append(el('span', '', 'Background removed'), btn);
      p.append(note, el('div', '', words));
      bg.dataset.fbcdPlain = '1'; bg.style.display = 'none';
      bg.after(p); plained++;
    });
  };
  const applySettings = k => {
    if (k === 'debug' && !opt.debug) document.querySelectorAll('[data-adread]').forEach(s => delete s.dataset.adread);
    document.querySelectorAll('[data-fbcd-kind="' + k + '"]').forEach(s => {
      if (opt[k] && s.dataset.fbcd === 'off') delete s.dataset.fbcd; // collapse on next pass
      if (!opt[k] && s.dataset.fbcd === 'hidden') { const ex = restore.get(s); if (ex) ex(); s.dataset.fbcd = 'off'; }
      if (!opt[k] && s.dataset.fbcd === 'err') { s.style.display = s.dataset.fbcdDispSelf || ''; s.dataset.fbcd = 'off'; }
    });
    // Follow/Join posts already hidden through Facebook stay hidden (use its Undo); turning these on catches new ones
    if ((k === 'follow' || k === 'join' || k === 'strangers' || k === 'ai' || k === 'debug') && opt[k]) document.querySelectorAll('[data-adseen]').forEach(x => delete x.dataset.adseen);
    tick();
  };
  ui = startUI({
    draft: async ({ file, text }) => {
      (await waitFor(() => [...document.querySelectorAll('[role="main"] [role="button"]')].find(b => /^What's on your mind/.test(b.textContent.trim()) && b.offsetParent))).click();
      const find = () => document.querySelector('[role="dialog"] [contenteditable="true"][role="textbox"]'), box = await emptyBox(find);
      // the picture first, so Facebook doesn't make a preview of the link instead
      paste(box, file); await waitFor(() => box.closest('[role="dialog"]').querySelector('img[src^="blob:"]'));
      paste(await waitFor(find), text); await waitFor(() => find().innerText.trim());
    },
    site: 'Facebook', about: HOME, opt, optKey: 'fbmc-settings', options: OPTIONS, side: 'left',
    types: [['ads', 'Ads'], ['suggestions', 'Suggestions'], ['strangers', 'Randos'], ['ai', 'AI content'], ['reels', 'Reels']],
    counts: () => ({ seen: posts.size + blocks + reels, plain: plained, hidden: { ads: ads.size, suggestions: sugg.size + blocks, strangers: strangers.size, ai: ai.size, reels } }),
    note: K.knownText, posKey: 'fbc-pos-desktop', lifeKey: 'fbc-life-desktop', teleKey: 'fbc-tele-desktop', tool: 'fb-desktop', account: async () => (document.cookie.match(/c_user=(\d+)/) || [])[1] || null, onSetting: k => applySettings(k),
  });
  const { gear, panel, box } = ui;
  K.start();

  // ---- posts with Facebook's hide button: ads, Follow/Join suggestions, "AI content" and people you don't follow ----
  // the label as its own piece of text in a post's header
  const aiPiece = h => { const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) if (/^AI (content|info)$/i.test(K.clean(n.data)) && shown(n.parentElement)) return true; return false; };
  const scan = () => {
    if (document.querySelector('[data-mcomponent]')) return; // mobile layout: leave it to the mobile script
    if (!gear.isConnected) { document.body.append(gear, panel); place(); }
    // only show our controls on the feed: on a post, photo or profile they'd cover Facebook's own buttons
    const onFeed = !/^\/(story\.php|permalink\.php|photo|reel|watch|video|notifications|messages|marketplace|search|profile\.php|groups\/[^/]+\/(posts|permalink)\/|[^/]+\/(posts|photos|videos)\/)/.test(location.pathname);
    [gear, panel, box].forEach(e => { e.style.visibility = onFeed ? '' : 'hidden'; });
    if (!onFeed) panel.style.display = 'none';
    K.marketAds(() => { const k = 'mad' + Date.now() + Math.random(); posts.add(k); ads.add(k); }); // Marketplace ads: hidden with the other ads
    heal();
    checkBlocks();
    rail();
    fitNav();
    plain();
    const now = Date.now();
    document.querySelectorAll('[aria-label^="Hide post"]:not([data-adhit])').forEach(x => {
      if (now - (+x.dataset.adseen || 0) < 1000) return; // checked <1s ago; skip to keep passes cheap
      let h = x.parentElement;
      while (h && !h.querySelector('h2,h3,h4,strong')) h = h.parentElement;
      if (!h) { stamp(x, 'NO HEADER'); return; }
      const ls = textLines(h);
      const hd = h.querySelector('h2,h3,h4,strong');
      const sub = ls.join('\n').replace(visibleText(hd), ' ');
      // same text with a space between pieces, so hidden labels glued onto "Ad"
      // (e.g. the avatar's "Online status indicator") can't hide the word
      const subSp = textLines(h, ' ').join('\n').replace(textLines(hd, ' ').join('\n'), ' ');
      const read = ls.join(' / ');
      if (!sub.includes('·')) { stamp(x, 'WAIT (no dot): ' + read); return; } // line not fully drawn yet; check again later
      const k = key(x);
      posts.add(k);
      const sm = (ls[0] || '').match(SUGG);
      // not marked done when neither: labels can render late, so recheck next pass
      let why = '';
      if (AD.test(sub) || AD.test(subSp)) { ads.add(k); why = 'ad'; }
      else if (sm && K.homeFeed() && opt[suggKind(sm)]) { sugg.add(k); why = suggKind(sm); } // off the feeds, a Follow or Join button on a post is the point
      // Facebook's "AI content" / "AI info" label, in the lines under the name or as its own piece of the header
      else if (opt.ai && (ls.slice(1, 4).some(l => K.AI_LABEL.test(l)) || aiPiece(h))) { ai.add(k); why = 'ai'; }
      // one person or page you don't follow, on a feed view (not in a group or on someone's page)
      else if (!sm && opt.strangers && K.homeFeed() && K.stranger(ls.map(K.clean).filter((l, i) => !i || l.length > 2))) { strangers.add(k); why = 'strangers'; }
      else { x.dataset.adseen = now; stamp(x, (sm ? 'SUGG (off or not a feed): ' : 'POST' + (opt.strangers ? ' (' + K.why() + ')' : '') + ': ') + read); return; }
      stamp(x, why.toUpperCase() + ': ' + read);
      if (!kept.has(k)) { const s = x.closest('[data-virtualized]'); if (s) { s.dataset.fbcdWhy = why; s.dataset.fbcdKey = k; } x.dataset.adhit = 1; x.click(); }
    });
    show();
  };

  // Remember the advertiser on hide; on Undo, leave that one post alone (other posts from the same source still get hidden)
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('a,[role="button"]');
    const slot = t && t.closest('[data-virtualized]');
    if (!slot) return;
    if (/^Hide post by /.test(t.getAttribute('aria-label') || '')) slot.dataset.adhint = name(t);
    else if (/^(Undo|Unhide post)$/.test(t.textContent.trim()) && slot.dataset.fbcdKey) kept.add(slot.dataset.fbcdKey);
  }, true);

  let t = 0;
  const tick = () => { if (!t) t = setTimeout(() => { t = 0; scan(); }, 120); };

  // Facebook's own "Ad hidden" card is big; cover it with the same compact card (Facebook's Undo still does the undoing).
  // Follow/Join posts get a bigger "Why aren't you interested?" card instead, with "Unhide post" rather than Undo;
  // that one is covered too, and our Undo just shows Facebook's card again.  Also rescans as the feed loads.
  new MutationObserver(() => {
    document.querySelectorAll('[data-adhint]').forEach(slot => {
      const ctl = [...slot.querySelectorAll('[role="button"],[role="menuitem"],[role="link"],[tabindex]')].filter(b => !b.closest('.fbcd-bar'));
      const undo = ctl.find(b => b.textContent.trim() === 'Undo'), unhide = !undo && ctl.find(b => b.textContent.trim() === 'Unhide post');
      const mine = slot.querySelector(':scope > .fbcd-bar[data-fb]');
      if (!undo && !unhide) { if (mine) mine.remove(); delete slot.dataset.fbcdOpen; return; } // post is back
      if (slot.dataset.fbcdOpen) return; // Facebook's card was asked for
      [...slot.children].forEach(k => { if (k !== mine && !k.classList.contains('fbcd-bar') && !('fbcdDisp' in k.dataset)) { k.dataset.fbcdDisp = k.style.display; k.style.display = 'none'; } });
      if (mine) return;
      const why = slot.dataset.fbcdWhy || (/Ad hidden|won.t see this ad/i.test(slot.textContent) ? 'ad' : '');
      const bar = makeBar(palette(), { ad: 'Ad cleaned', follow: 'Suggestion cleaned', join: 'Group suggestion cleaned', strangers: 'Rando cleaned', ai: 'AI content cleaned' }[why] || 'Post cleaned', slot.dataset.adhint, () => {
        bar.remove();
        slot.querySelectorAll(':scope > [data-fbcd-disp]').forEach(k => { k.style.display = k.dataset.fbcdDisp || ''; delete k.dataset.fbcdDisp; });
        if (undo) undo.click(); else slot.dataset.fbcdOpen = '1';
      });
      bar.className = 'fbcd-bar'; bar.dataset.fb = '1';
      slot.prepend(bar);
    });
    tick();
  }).observe(document.body, { childList: true, subtree: true });

  // also rescan on back/forward (page restored from cache), tab refocus, and every 1.5s as a backstop
  ['scroll', 'pageshow', 'popstate', 'focus'].forEach(ev => addEventListener(ev, tick, { passive: true }));
  document.addEventListener('visibilitychange', tick);
  setInterval(tick, 1500);
  tick();
  };
  // ================= LinkedIn (one page layout for phone and computer; only where the controls sit differs) =================
  const linkedin = () => {
  const opt = loadOpt('lic-settings', { network: false, reactions: true, comments: true, others: true, sidebar: true, widen: true, share: true, debug: false });
  // ---- open the Network feed (connections and people you follow) instead of "For you" when you arrive at LinkedIn's feed ----
  // Only on arrival from outside LinkedIn (typed address, bookmark, new tab, refresh), so clicking For you inside LinkedIn
  // still shows it.  Skipped if we already did it in the last 10 seconds, so it can't cause a reload loop.
  const fromLinkedIn = /^https:\/\/([a-z0-9-]+\.)*linkedin\.com\//.test(document.referrer);
  if (opt.network && !fromLinkedIn && /^\/feed\/(foryou\/?)?$/.test(location.pathname)) {
    let last = 0;
    try { last = +sessionStorage.getItem('lic-network-at') || 0; sessionStorage.setItem('lic-network-at', Date.now()); } catch (e) {}
    if (Date.now() - last > 10000) { location.replace('/feed/network/'); return; }
  }
  // the list of posts: "For you" and "Network" name theirs differently
  const FEED = ':is([data-testid="mainFeed"],[data-testid="NetworkFeedListCollection"])';
  let ui = null;
  const show = () => ui.show(), place = () => ui.place();
  // phone layout: controls go bottom-right; on a computer LinkedIn's messaging bar is there, so they go bottom-left
  const phone = /Mobi|Android/i.test(navigator.userAgent) || innerWidth < 768;
  const side = phone ? 'right' : 'left';
  // ---- state ----
  // every LinkedIn reaction (Like, Celebrate, Support, Love, Insightful, Funny), plus comments
  const VERBS = /\s((likes?|loves?|celebrates?|supports?) this|finds? this (insightful|funny)|commented( on this)?)$/i;
  const DONE = 'data-lic';
  const labels = {};   // post id -> one-line label for LinkedIn's "Post hidden" panel
  const kinds = {};    // post id -> 'reactions' | 'comments', for posts we hid
  const undoBtn = {};  // post id -> LinkedIn's Undo button for posts we hid
  const undone = {};   // post id -> 1 once you click Undo; we leave that post alone
  const seen = {};
  const count = { reactions: 0, comments: 0, others: 0 };

  const idOf = card => { const m = (card.id || '').match(/^expanded(.+?)FeedType_/); return m ? m[1] : null; };
  const author = (card, headerP) => {
    for (const a of card.querySelectorAll('a')) {
      if (headerP && headerP.contains(a)) continue;
      if (/^Visit/.test(a.getAttribute('aria-label') || '')) continue;
      const t = a.innerText.replace(/\s+/g, ' ').trim();
      if (!t) continue;
      const deg = t.match(/\b(1st|2nd|3rd\+?)(?!\w)/);
      return { name: t.split('•')[0].trim(), degree: deg ? deg[1] : '' };
    }
    return null;
  };

  // ---- debug labels ----
  const tag = (card, msg) => {
    if (!opt.debug) return;
    let d = card.querySelector(':scope > .lic-dbg');
    if (!d) { d = document.createElement('div'); d.className = 'lic-dbg'; d.style.cssText = 'font:10px/1.3 monospace;color:#ff0;background:#600;padding:1px 4px;white-space:pre-wrap'; card.prepend(d); }
    if (d.textContent !== msg) d.textContent = msg;
  };

  const check = card => {
    if (card.hasAttribute(DONE)) return;
    const id = idOf(card);
    if (!id) return;
    seen[id] = 1;
    const x = card.querySelector('button[aria-label^="Hide post by"]');
    if (!x) { if (/FeedType_NETWORK_FEED$/.test(card.id) && card.querySelector('button[aria-label^="Open control menu"]')) card.setAttribute(DONE, 'plain'); return; } // Network posts have no Hide button and are all from people you follow: count them, keep them.  Otherwise not drawn yet
    const anchor = card.querySelector('[data-sdui-anchor-id^="feed-header-"]');
    const p = anchor && anchor.closest('p');
    const who = author(card, p);
    if (!who) return;
    const header = p ? p.textContent.replace(/\s+/g, ' ').trim() : '';
    const vm = header.match(VERBS);
    let kind, label;
    if (vm) {
      kind = /^commented/i.test(vm[1]) ? 'comments' : 'reactions';
      label = header + ': ' + who.name + (who.degree ? ' - ' + who.degree : '');
    } else if (/^(2nd|3rd\+?)$/.test(who.degree) && !/\sreposted\b/i.test(header)) {
      // the post's own author is a 2nd or 3rd+ person (company pages have no degree and stay; reposts are shares and stay)
      kind = 'others';
      label = 'Rando: ' + who.name + ' - ' + who.degree;
    } else { card.setAttribute(DONE, 'plain'); tag(card, 'KEEP  ' + (header ? 'header: ' + header : who.name + ' ' + (who.degree || '(page)'))); return; }
    card.dataset.licKind = kind;
    if (who.degree === '1st') { card.setAttribute(DONE, 'kept'); tag(card, 'KEEP  ' + who.name + ' is 1st'); return; }
    if (undone[id]) { card.setAttribute(DONE, 'undone'); tag(card, 'KEEP  you clicked Undo'); return; }
    if (!opt[kind]) { card.setAttribute(DONE, 'off'); tag(card, 'OFF  ' + kind + ' setting is off'); return; }
    card.setAttribute(DONE, 'hidden');
    labels[id] = label;
    if (!kinds[id]) count[kind]++;
    kinds[id] = kind;
    x.click();
  };

  // ---- the same compact, low-key card FB Cleaner uses:  [x] Post hidden · who/what ............ [Undo] ----
  // match LinkedIn's light or dark theme by the hidden-post panel's own background
  const palette = el => {
    const bg = getComputedStyle(el).backgroundColor;
    const m = (bg && !/^rgba\(.*,\s*0\)$|transparent/.test(bg) && bg.match(/\d+/g)) || [255, 255, 255];
    const dark = (+m[0] * 299 + +m[1] * 587 + +m[2] * 114) / 1000 < 128;
    return dark ? { card: bg || '#1b1f23', sub: '#b0b3b8', dim: '#7c7f84', icon: '#4e4f52', btn: '#303132', dark }
                : { card: bg || '#ffffff', sub: '#65676b', dim: '#8a8d91', icon: '#c6c9cd', btn: '#eef0f2', dark };
  };
  const makeBar = (c, label, sub, onUndo) => {
    const bar = document.createElement('div'), icon = document.createElement('span'), text = document.createElement('span'), btn = document.createElement('button');
    bar.className = 'lic-bar';
    bar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 6px 4px 10px;background:' + c.card + ';border-radius:8px;font:13px/20px system-ui,sans-serif;color:' + c.sub;
    icon.style.cssText = 'flex:none;width:12px;height:12px;border-radius:3px;text-align:center;font:bold 8px/12px system-ui,sans-serif;background:' + c.icon + ';color:' + c.card;
    icon.textContent = '✕';
    text.style.cssText = 'flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;font-style:italic;color:' + c.dim; // dimmer than the rest of the card
    text.textContent = label + (sub ? ' · ' + sub : '');
    btn.type = 'button';
    btn.style.cssText = 'flex:none;border:0;border-radius:6px;padding:1px 7px;font:600 11px/16px system-ui,sans-serif;cursor:pointer;background:' + c.btn + ';color:' + c.dim;
    btn.textContent = 'Undo';
    btn.addEventListener('click', e => { e.stopPropagation(); onUndo(); });
    bar.append(icon, text, btn);
    return bar;
  };

  // LinkedIn swaps the post for a big "Post hidden in feed" panel; cover it with the compact card (LinkedIn's Undo still does the undoing)
  const compact = panelEl => {
    if (panelEl.hasAttribute(DONE)) return;
    const id = (panelEl.getAttribute('componentkey') || '').replace('feed.confirmation_confirmation-', '');
    const label = labels[id];
    if (!label) return;
    const undo = [...panelEl.querySelectorAll('button')].find(b => /^Undo$/.test(b.textContent.trim()));
    if (!undo) return; // not drawn yet
    panelEl.setAttribute(DONE, '1');
    const c = palette(panelEl);
    const kids = [...panelEl.children];
    kids.forEach(k => { k.dataset.licDisp = k.style.display; k.style.display = 'none'; });
    const saved = { padding: panelEl.style.padding, background: panelEl.style.background, border: panelEl.style.border };
    panelEl.style.padding = '0'; panelEl.style.background = 'transparent'; panelEl.style.border = '0';
    const bar = makeBar(c, 'Post cleaned', label, () => {
      bar.remove();
      kids.forEach(k => { k.style.display = k.dataset.licDisp || ''; delete k.dataset.licDisp; });
      Object.assign(panelEl.style, saved);
      undo.click();
    });
    panelEl.prepend(bar);
    undoBtn[id] = undo;
    undo.addEventListener('click', () => {
      if (undo.dataset.licAuto) return; // turned off in settings, not you
      undone[id] = 1;
      if (kinds[id]) { count[kinds[id]] = Math.max(0, count[kinds[id]] - 1); delete kinds[id]; delete labels[id]; delete undoBtn[id]; }
    }, true);
  };
  // [setting, label, parent setting for an indented sub-option, computer only, tooltip]
  const OPTIONS = [['network', 'Open the Network feed', '', 0, 'Your connections and people you follow, in place of LinkedIn’s “For you” picks'], ['reactions', 'Hide posts others reacted to'], ['comments', 'Hide posts others commented on'], ['others', 'Hide posts from randos', '', 0, 'People you’re not connected to (2nd and 3rd+), even when none of your connections reacted'], ['sidebar', 'Hide ads in the right column', '', 1], ['widen', 'Widen the feed into that space', 'sidebar', 1], ['debug', 'Debug labels']];
  // ---- right column (computer): hide its ads; optionally drop the whole column and widen the feed into the space ----
  const rail = () => {
    const ra = document.querySelector('aside[aria-label="Aside"]'), sec = document.querySelector('section[aria-label="Primary content"]');
    if (!ra || !sec) return;
    // LinkedIn's ad slots, and any block labeled Promoted, climbing no higher than the part that holds the news or the footer
    const ads = [...ra.querySelectorAll('iframe[title="advertisement"]')];
    ra.querySelectorAll('span,p,div').forEach(x => { if (!x.children.length && /^Promoted$/.test(x.textContent.trim())) ads.push(x); });
    ads.forEach(a => {
      let s = a;
      while (s.parentElement && s.parentElement !== ra && !s.parentElement.querySelector('footer') && !/LinkedIn News/.test(s.parentElement.textContent)) s = s.parentElement;
      s.dataset.licAd = '1';
    });
    document.querySelectorAll('[data-lic-ad]').forEach(a => { a.style.display = opt.sidebar ? 'none' : ''; });
    const wide = !phone && opt.sidebar && opt.widen;
    if (wide && !ra.dataset.licRail) {
      ra.dataset.licRail = '1'; ra.style.display = 'none';
      sec.dataset.licW = Math.round(sec.getBoundingClientRect().width) - 2; // how wide pictures were before widening
      sec.dataset.licCol = sec.style.gridColumn;
      sec.style.gridColumn = getComputedStyle(sec).gridColumnStart + ' / -1';
    } else if (!wide && ra.dataset.licRail) {
      delete ra.dataset.licRail; ra.style.display = '';
      sec.style.gridColumn = sec.dataset.licCol || ''; delete sec.dataset.licCol;
      document.querySelectorAll('[data-lic-media]').forEach(b => { b.style.maxWidth = b.style.marginLeft = b.style.marginRight = ''; delete b.dataset.licMedia; });
    }
    // widened: the text uses the extra room, but pictures and videos keep their old size (centered) instead of growing taller
    if (wide && +sec.dataset.licW > 0) {
      const textLen = el => (el.innerText || '').replace(/\s+/g, '').length;
      document.querySelectorAll(FEED + ' [id^="expanded"] img, ' + FEED + ' [id^="expanded"] video').forEach(m => {
        const card = m.closest('[role="listitem"]'); if (!card || m.closest('[data-lic-media]')) return;
        const mw = m.getBoundingClientRect().width;
        if (mw < card.getBoundingClientRect().width * 0.9) return; // only full-width media (not loaded yet, or a small thumbnail: skip)
        // climb to the box that holds just the picture: same width, no text, not the post's header
        let box = m;
        while (box.parentElement && box.parentElement !== card && Math.abs(box.parentElement.getBoundingClientRect().width - mw) < 3 && textLen(box.parentElement) === textLen(box) && !box.parentElement.querySelector('button[aria-label^="Hide post by"]')) box = box.parentElement;
        box.dataset.licMedia = '1'; box.style.maxWidth = sec.dataset.licW + 'px'; box.style.marginLeft = box.style.marginRight = 'auto';
      });
      // several pictures in a grid: no single picture is full width, so cap the box that holds them all
      document.querySelectorAll(FEED + ' [role="listitem"]').forEach(card => {
        if (card.querySelector('[data-lic-media]')) return;
        const imgs = [...card.querySelectorAll('img')].filter(i => i.getBoundingClientRect().width > 120);
        if (imgs.length < 2) return;
        let box = imgs[0].parentElement;
        while (box && box !== card && !imgs.every(i => box.contains(i))) box = box.parentElement;
        if (!box || box === card || box.getBoundingClientRect().width < card.getBoundingClientRect().width * 0.9 || textLen(box) > 40) return;
        box.dataset.licMedia = '1'; box.style.maxWidth = sec.dataset.licW + 'px'; box.style.marginLeft = box.style.marginRight = 'auto';
      });
    }
  };
  const applySettings = k => {
    if (k === 'debug') {
      if (!opt.debug) document.querySelectorAll('.lic-dbg').forEach(d => d.remove());
      else document.querySelectorAll('[' + DONE + ']:not([' + DONE + '="hidden"])').forEach(c => { if (idOf(c)) c.removeAttribute(DONE); });
    } else if (opt[k]) {
      // turned on: look at the posts we skipped for this setting again
      document.querySelectorAll('[' + DONE + '="off"][data-lic-kind="' + k + '"]').forEach(c => c.removeAttribute(DONE));
    } else {
      // turned off: bring back the posts we hid for it, using LinkedIn's own Undo
      Object.keys(kinds).forEach(id => {
        if (kinds[id] !== k) return;
        const u = undoBtn[id];
        if (u && u.isConnected) { u.dataset.licAuto = '1'; u.click(); }
        delete kinds[id]; delete labels[id]; delete undoBtn[id];
        count[k] = Math.max(0, count[k] - 1);
      });
    }
    tick();
  };
  ui = startUI({
    draft: phone ? undefined : async ({ file, text }) => {
      (await waitFor(() => [...document.querySelectorAll('button,a,[role="button"]')].find(b => /^Start a post$/i.test(b.textContent.trim()) && b.offsetParent))).click();
      const box = await emptyBox(() => document.querySelector('dialog [contenteditable="true"],[role="dialog"] [contenteditable="true"]'));
      paste(box, text); await waitFor(() => box.innerText.trim());
      // LinkedIn ignores a pasted picture: use its Media button, and hand the picture to the file box instead of letting the file picker open
      let input = null;
      const catchPicker = e => { const t = e.composedPath()[0]; if (t.tagName === 'INPUT' && t.type === 'file') { input = t; e.preventDefault(); } };
      addEventListener('click', catchPicker, true);
      const inDialog = re => [...document.querySelectorAll('dialog button,[role="dialog"] button')].find(b => re.test(b.getAttribute('aria-label') || b.textContent.trim()) && b.offsetParent && !b.disabled);
      try {
        (await waitFor(() => inDialog(/^(Media|Add media|Photo)$/i))).click();
        await waitFor(() => input);
      } finally { removeEventListener('click', catchPicker, true); }
      const d = new DataTransfer(); d.items.add(file); input.files = d.files;
      ['input', 'change'].forEach(t => input.dispatchEvent(new Event(t, { bubbles: true })));
      (await waitFor(() => inDialog(/^Next$/))).click(); // from LinkedIn's picture editor back to the post
      await waitFor(() => !inDialog(/^Next$/));
    },
    site: 'LinkedIn', about: HOME + '#linkedin', opt, optKey: 'lic-settings', side,
    options: OPTIONS.filter(o => o[0] !== 'debug' && (!o[3] || !phone)).map(o => [o[0], o[1], o[2], o[4]]).concat([['share', 'Share anonymous telemetry and combine my browsers'], ['debug', 'Debug labels']]),
    types: [['reactions', 'Reactions'], ['comments', 'Comments'], ['others', 'Randos']], teleNames: { others: 'randos' },
    counts: () => ({ seen: Object.keys(seen).length, hidden: { reactions: count.reactions, comments: count.comments, others: count.others } }),
    posKey: phone ? 'lic-pos-mobile' : 'lic-pos-desktop', lifeKey: 'lic-life', teleKey: 'lic-tele', tool: 'li', account: async () => { const t = (document.cookie.match(/JSESSIONID="?([^";]+)/) || [])[1]; return t ? (await (await fetch('/voyager/api/me', { headers: { 'csrf-token': t, accept: 'application/json' } })).json()).plainId || null : null; }, onSetting: k => applySettings(k),
  });
  const { gear, panel, box } = ui;
  // ---- main pass ----
  const scan = () => {
    if (!gear.isConnected) { document.body.append(gear, panel); place(); }
    // only show our controls on the feed: on a single post they'd cover LinkedIn's comment box
    const onFeed = /^\/feed(\/|$)/.test(location.pathname) && !/^\/feed\/update\//.test(location.pathname);
    [gear, panel, box].forEach(e => { e.style.visibility = onFeed ? '' : 'hidden'; });
    if (!onFeed) panel.style.display = 'none';
    if (onFeed) {
      document.querySelectorAll(FEED + ' [id^="expanded"]:not([' + DONE + '])').forEach(check);
      document.querySelectorAll('[componentkey^="feed.confirmation_confirmation-"]:not([' + DONE + '])').forEach(compact);
      rail();
    }
    show();
  };

  let t = 0;
  const tick = () => { if (!t) t = setTimeout(() => { t = 0; scan(); }, 200); };
  new MutationObserver(tick).observe(document.body, { childList: true, subtree: true });
  ['popstate', 'focus'].forEach(ev => addEventListener(ev, tick));
  setInterval(tick, 1500);
  tick();

  // Unstick the feed: hiding posts makes the page shorter than LinkedIn expects, and it can stop loading more.
  // If you're near the bottom and nothing new has loaded for 1.5s, scroll up a screen and straight back
  // (what fixed it by hand), or press LinkedIn's "Load more" button if it's showing.  At most 3 tries until the feed grows again.
  let lastH = 0, lastGrow = Date.now(), lastTry = 0, tries = 0;
  setInterval(() => {
    if (!/^\/feed(\/|$)/.test(location.pathname)) return;
    const ws = document.querySelector('main#workspace'), se = ws && ws.scrollHeight > ws.clientHeight ? ws : document.scrollingElement; // LinkedIn scrolls its own <main>
    const vh = se.clientHeight || innerHeight, h = se.scrollHeight, now = Date.now();
    if (h !== lastH) { lastH = h; lastGrow = now; tries = 0; return; }
    if (document.hidden || tries >= 3 || now - lastGrow < 1500 || now - lastTry < 2500) return;
    // LinkedIn's own "Load more" button, shown when the page is too short to scroll: press it when it's on screen or within a screen below
    const more = [...document.querySelectorAll(FEED + ' button')].find(x => /^Load more( posts)?$/i.test(x.textContent.trim()));
    if (more) { const r = more.getBoundingClientRect(); if (r.height && r.top < innerHeight + vh) { lastTry = now; tries++; more.click(); return; } }
    if (se.scrollTop + vh < h - vh * 1.5 || !document.querySelector('.lic-bar')) return;
    lastTry = now; tries++;
    const y = se.scrollTop;
    se.scrollTop = Math.max(0, y - vh);
    requestAnimationFrame(() => requestAnimationFrame(() => { se.scrollTop = y; }));
  }, 500);
  };
  // ================= which site, which layout =================
  const facebook = () => {
    const opt = loadOpt('fbmc-settings', { friends: false, sidebar: true, widen: true, follow: true, join: true, reels: true, stories: true, slimnav: true, suggestions: true, errors: true, plain: true, nags: true, strangers: true, ai: true, share: true, debug: false });
    // ---- open the Friends feed instead of the main feed when you arrive at Facebook's home page ----
    // Only on arrival from outside Facebook (typed address, bookmark, new tab, link from another site), so clicking
    // Home inside Facebook still gets you the main feed.  Skipped if we already did it in the last 10 seconds, so a
    // site that drops the filter can't cause a reload loop.
    const fromFacebook = /^https:\/\/([a-z0-9-]+\.)*facebook\.com\//.test(document.referrer);
    if (opt.friends && !fromFacebook && location.pathname === '/' && !/[?&](filter|sk)=/.test(location.search)) {
      let last = 0;
      try { last = +sessionStorage.getItem('fbc-friends-at') || 0; sessionStorage.setItem('fbc-friends-at', Date.now()); } catch (e) {}
      if (Date.now() - last > 10000) { location.replace('/?filter=friends&sk=h_chr'); return; }
    }
    // Facebook serves two different pages: the phone layout marks its blocks with data-mcomponent, the computer layout has a banner and a main region
    let tries = 0;
    const pick = () => {
      if (document.querySelector('[data-mcomponent]')) return fbPhone(opt);
      if (document.querySelector('[role="banner"],[role="main"]')) return fbDesk(opt);
      if (++tries < 80) setTimeout(pick, 250); // neither yet: the page is still being built
    };
    pick();
  };
  // (a page opened from a file is a test page, which names its site itself)
  const host = location.protocol === 'file:' || location.hostname === 'localhost' ? root.dataset.fcSite || '' : location.hostname;
  if (/(^|\.)facebook\.com$/.test(host)) facebook();
  else if (/(^|\.)linkedin\.com$/.test(host)) linkedin();
})();
