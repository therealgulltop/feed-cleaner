  // ================= shared by every site: storage, menu, counter and breakdown, update check, anonymous counts =================
  const VER = __VER__, NAME = 'Resocializer';
  const FILE = '__FILE__';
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
  const API = '__API__';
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
