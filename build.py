# python3 build.py <version>
# One program, two files.  Tampermonkey tells scripts apart by name and may stop updating a renamed one, so people who
# installed it as Feed Cleaner keep a file with that name in its header; new installs get the Resocializer file.
import sys
ver = sys.argv[1]
RAW = 'https://raw.githubusercontent.com/therealgulltop/'
BUILDS = [
    # file, @name, repo in its addresses, where it sends counts.  Old installs may only contact the blog, which passes them along.
    ('feed-cleaner.user.js', 'Feed Cleaner', 'feed-cleaner', 'https://blog.throbs.net/wp-json/cleaner/v1/'),
    ('resocializer.user.js', 'Resocializer', 'resocializer', 'https://resocializer.app/api/'),
]
code = ''.join(open('src/' + f).read() for f in ['head.js', 'core.js', 'fb-know.js', 'fb-phone.js', 'fb-desk.js', 'li.js', 'main.js'])
for file, name, repo, api in BUILDS:
    out = code
    for key, value in {
        '__VER__': ver, '__NAME__': name, '__REPO__': 'https://github.com/therealgulltop/' + repo,
        '__FILE__': RAW + repo + '/main/' + file,
        '__API__': api, '__CONNECT__': '// @connect      ' + api.split('/')[2],
    }.items():
        out = out.replace(key, value)
    open(file, 'w').write(out)

# The website: one Worker file, with the page, the installs page and the logo inside it.  Before the move, the page's
# counter reads the live totals from the blog; `python3 build.py <version> live` points it at this site's own.
import base64, json
live = sys.argv[2:] == ['live']
page = open('site/index.src.html').read().replace('__VER__', ver).replace('__TOTALS__', '/api/totals' if live else 'https://blog.throbs.net/wp-json/cleaner/v1/totals')
if not live: page = page.replace(RAW + 'resocializer/main/resocializer.user.js', RAW + 'feed-cleaner/main/feed-cleaner.user.js').replace('https://github.com/therealgulltop/resocializer', 'https://github.com/therealgulltop/feed-cleaner')  # until the repo is renamed
worker = open('server/worker.js').read()
for name, var, text in [('page', 'PAGE', page), ('admin', 'ADMIN', open('site/admin.html').read().replace('__LAND__', open('site/land.txt').read()).replace('__ZONES__', open('site/zones.txt').read())), ('icon', 'ICON', open('site/favicon.svg').read()), ('share', 'SHARE', base64.b64encode(open('site/share.png', 'rb').read()).decode())]:
    line = "import %s from './%s.js';" % (var, name)
    assert line in worker
    worker = worker.replace(line, 'const %s = %s;' % (var, json.dumps(text, ensure_ascii=False)))
open('site/worker.bundle.js', 'w').write(worker)
