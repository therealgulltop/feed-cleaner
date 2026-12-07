# Feed Cleaner

One userscript that hides ads, suggestions and posts from strangers in your Facebook and LinkedIn feeds, on a computer or a phone.  It replaces FB Cleaner and LI Cleaner.

- **Install:** https://raw.githubusercontent.com/therealgulltop/feed-cleaner/main/feed-cleaner.user.js (needs Tampermonkey)
- **About, setup steps and totals:** https://blog.throbs.net/feed-cleaner/

## What it hides

**Facebook:** ads and Sponsored posts, Follow and Join suggestions, posts from people and pages you don't follow, posts labeled "AI content", "Suggested for you" blocks, the Reels and Stories trays, right-column ads, colored backgrounds on text posts, and "get the app" popups.

**LinkedIn:** posts shown only because someone reacted or commented, posts from people you're not connected to (2nd and 3rd+), and right-column ads.

Each hidden post shrinks to one line with Undo.  The percentage in the corner opens the tally; the logo opens the settings.

## What it sends

Once a day it shares anonymous counts of how many posts it hid, by type, with a random install number.  That can be turned off in the menu.  It also checks this repo for a newer version.  Nothing about you or your feed leaves your browser.

## For maintainers

`feed-cleaner.user.js` is the source.  It's one file in sections marked `// =================`: the shared core (menu, counter, tally, update check, counts), Facebook's follow list and AI label, the Facebook phone layout, the Facebook computer layout, LinkedIn, and the site picker at the end.  Bump the version in three places: `@version`, `root.dataset.feedCleaner` and `const VER`.  All shared UI is built with createElement because LinkedIn blocks innerHTML.

Not affiliated with Facebook, Meta or LinkedIn.
