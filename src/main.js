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
