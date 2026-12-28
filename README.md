# Resocializer

Puts the social back in social media.  One userscript that hides ads, suggestions and posts from strangers in your Facebook and LinkedIn feeds, on a computer or a phone.

- **Install:** https://raw.githubusercontent.com/therealgulltop/resocializer/main/resocializer.user.js (needs Tampermonkey)
- **About, setup steps and totals:** https://resocializer.app/

It used to be called Feed Cleaner.  If you installed it under that name, it keeps updating.  There's nothing to reinstall.

## What it hides

**Facebook:** ads and Sponsored posts, Follow and Join suggestions, posts from people and pages you don't follow, posts labeled "AI content", "Suggested for you" blocks, the Reels and Stories trays, right-column ads, colored backgrounds on text posts, and "get the app" popups.

**LinkedIn:** posts shown only because someone reacted or commented, posts from people you're not connected to (2nd and 3rd+), and right-column ads.

Each hidden post shrinks to one line with Undo.  The percentage in the corner opens the tally; the logo opens the settings.

## What it sends

While you browse, it shares counts of how many posts it hid, by type, with basic browser details (browser, system, screen size) and a random install number.  To add up your own browsers, it also sends a scrambled ID made from your Facebook or LinkedIn account number, never the number itself.  You can turn all of that off in the menu.  It also checks this repo for a newer version.  It never sends your name, your posts or what's in your feed.

## For maintainers

`src/` holds the source.  `python3 build.py <version>` writes both files and the website's Worker (`site/worker.bundle.js`):

- `resocializer.user.js` is what new people install.
- `feed-cleaner.user.js` is the same program with the old name in its header.  Tampermonkey tells scripts apart by name, so people who installed Feed Cleaner update from this one.  Don't delete it, and don't create a new repo called `feed-cleaner`: their updates arrive through GitHub's redirect from the old repo name.
- `site/` and `server/` are resocializer.app: the page, the installs page and the counts API, run by one Cloudflare Worker with a D1 database (`server/schema.sql`).

All shared UI is built with createElement because LinkedIn blocks innerHTML.

Not affiliated with Facebook, Meta or LinkedIn.
