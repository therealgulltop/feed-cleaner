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
