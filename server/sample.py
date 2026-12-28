# made-up installs for trying the site before the move: python3 server/sample.py > sample.sql
import json, random, hashlib
random.seed(4); D = 86400
W = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/%d.0.0.0 Safari/537.36'
A = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/%d.0.0.0 Mobile Safari/537.36'
TZ = ['America/New_York'] * 5 + ['America/Chicago', 'America/Los_Angeles', 'Europe/London', 'America/Denver']
print("INSERT OR REPLACE INTO settings VALUES ('sample','1');")
for i in range(32):
    phone = i % 3 == 2; n = random.choice([157, 158, 159]); edge = i % 4 == 1; idh = hashlib.sha256(b'sample%d' % i).hexdigest()[:16]
    env = dict(ua=(A if phone else W + (' Edg/%d.0.0.0' if edge else '')) % ((n, n) if edge and not phone else n), os='Android' if phone else 'Windows', osv='16' if phone else '15.0.0', brands='Not_A Brand 24, Chromium %d, %s %d' % (n, 'Google Chrome' if phone or not edge else 'Microsoft Edge', n),
        lang='en-US', tz=random.choice(TZ), mgr='Tampermonkey 5.5.1', sw=412 if phone else random.choice([1920, 2560, 1536]), sh=915 if phone else random.choice([1080, 1440, 864]), vw=412 if phone else 1500, vh=780, depth=24, touch=5 if phone else 0, cores=8, mem=8, dpr=2.6 if phone else 1.25, dark=i % 2, opts='sidebar,widen,follow,join,reels,stories,strangers,ai,share')
    first, last = random.randint(2, 21) * D, random.randint(60, 2 * D)
    print("INSERT INTO installs VALUES ('%s',unixepoch()-%d,unixepoch()-%d,%d,%d,'%s');" % (idh, first, last, random.randint(3, 400), random.choice([106, 107, 108, 108]), json.dumps(env)))
    for t in (['fb-mobile'] if phone else ['fb-desktop']) + (['li'] if i % 2 else []):
        print("INSERT INTO sites VALUES ('%s','%s',unixepoch()-%d,108);" % (idh, t, last))
# one person on two browsers, and one whose install number changes every visit
print("INSERT INTO people (person, started, since) VALUES (1,'2026-12-20',1797700000);")
for i in (0, 1): print("INSERT INTO browsers VALUES ('%s','fb-desktop',1,'','',1,1,'{}');" % hashlib.sha256(b'sample%d' % i).hexdigest()[:16])
for i in range(5):
    print("INSERT INTO installs VALUES ('%s',unixepoch()-%d,unixepoch()-%d,1,96,'%s');" % (hashlib.sha256(b'again%d' % i).hexdigest()[:16], 9000 + i, 9000 + i, json.dumps(dict(ua='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15', tz='Europe/Warsaw', sw=1680, sh=1050, dpr=2, lang='pl', mgr='Userscripts 4.8.6'))))
