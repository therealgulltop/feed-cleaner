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
