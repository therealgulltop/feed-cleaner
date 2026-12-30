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
