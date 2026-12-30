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
