"""Låtsasserver för Xtream. Allt innehåll är påhittat. Kör: python3 test/mock.py [port]
Lägg test.mkv och test.ts i samma mapp för att även prova uppspelning."""
import base64, json, os, random, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from urllib.parse import parse_qs, urlparse
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8099
b = lambda s: base64.b64encode(s.encode()).decode()
A = ['Fyren', 'Spårvagn', 'Arkivet', 'Månbas', 'Toppstugan', 'Vintervägen', 'Portvik', 'Stormen', 'Lotsen', 'Myren', 'Nattåget', 'Bruket', 'Sundet', 'Glasbåten', 'Ravinen', 'Kajen']
B = ['på Grisslan', '14', 'i Tallmo', 'Ymer', 'vid sjön', 'norrut', 'i mörker', 'i väst', 'utan hamn', 'viskar', 'till Vik', 'som brann']
name = lambda i: f'{A[i % 16]} {B[i * 7 % 12]}'
VC = ['AR | Arabic Movies', 'SE | Nya filmer', 'SE | Drama', 'SE | Barnfilm', 'EN | Action', 'EN | Comedy', 'XXX | Adult'] + [f'EN | Samling {i}' for i in range(20)]
SC = ['ARABIC SERIES', 'SE | Svenska serier', 'SE | Krim', 'EN | Series A-Z', 'Kids'] + [f'EN | Serier {i}' for i in range(10)]
LC = ['SE | Sverige', 'SE | Sport', 'NO | Norge', 'UK | General', 'Film', 'AR | MBC', '|EG| Egypt', 'TR | Ulusal', 'DE | Vollprogramm'] + [f'Övrigt {i}' for i in range(20)]
LN = ['Nordkanalen HD', 'Sport Ett FHD', 'Kust TV', 'Nyhetsrummet', 'Film Natt', 'Vildmark 4K', 'Barnkanalen Kul', 'Retro 80']
PG = ['Kvällsnytt', 'Båtbyggarna – på djupt vatten', 'Fotboll: Norrvik–Söderhamra', 'Frågekampen', 'Å, vilken dag!']
PLOT = 'När ljuset tänds efter trettio mörka år återvänder Maja till ön för att ta reda på vem som bor där. Men någon har redan packat hennes väska.'
cats = lambda l: [{'category_id': str(i), 'category_name': n} for i, n in enumerate(l)]
base = f'http://{os.environ.get("MOCK_HOST", "127.0.0.1")}:{PORT}'

def pic(i, w, h):
    r = random.Random(i)
    c = lambda lo, hi: tuple(r.randint(lo, hi) for _ in range(3))
    im = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(im)
    a, z = c(20, 90), c(110, 230)
    for y in range(h):
        d.line((0, y, w, y), fill=tuple(int(a[k] + (z[k] - a[k]) * y / h) for k in range(3)))
    s = min(w, h)
    x, y = w * r.uniform(.45, .8), h * r.uniform(.25, .45)
    d.ellipse((x - s * .16, y - s * .16, x + s * .16, y + s * .16), fill=c(200, 255))
    for k in range(3):
        f = tuple(v // (k + 2) for v in z)
        p = [(0, h)] + [(w * q / 6, h * (.55 + k * .13) + r.uniform(-.1, .06) * h) for q in range(7)] + [(w, h)]
        d.polygon(p, fill=f)
    o = BytesIO()
    im.save(o, 'JPEG', quality=80)
    return o.getvalue()

def movie(i):
    return {'num': i, 'name': f'{"AR" if i % 11 == 5 else "SE"}| {name(i)} ({2010 + i % 17})', 'stream_id': 5000 + i, 'stream_icon': f'{base}/p/{i}.jpg' if i % 9 else '', 'rating': str(5 + i % 45 / 10), 'added': str(1800000000 - i * 5000), 'category_id': str(1 if i < 60 else i % len(VC)), 'container_extension': 'mkv'}
def serie(i):
    return {'num': i, 'name': f'{name(i + 3)}', 'series_id': 7000 + i, 'cover': f'{base}/p/{i + 500}.jpg', 'plot': PLOT, 'genre': 'Drama, Mystik', 'releaseDate': '2025-10-01', 'rating': '8.1', 'last_modified': str(1800000000 - i * 5000), 'backdrop_path': [f'{base}/b/{i + 500}.jpg'], 'category_id': str(i % len(SC))}
M = [movie(i) for i in range(9000)]
S = [serie(i) for i in range(1500)]
L = [{'num': i, 'name': ('AR: ' if i % 10 == 3 else '') + LN[i % 8] + ('' if i < 8 else f' {i}'), 'stream_id': 1000 + i, 'stream_icon': '', 'category_id': str(0 if i < 400 else i % len(LC))} for i in range(8000)]

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def out(self, o, t='application/json', code=200):
        d = o if isinstance(o, bytes) else json.dumps(o).encode()
        self.send_response(code)
        for k, v in (('Access-Control-Allow-Origin', '*'), ('Content-Type', t), ('Content-Length', str(len(d)))): self.send_header(k, v)
        self.end_headers()
        self.wfile.write(d)
    def file(self, f, t):
        p = os.path.join(HERE, f)
        if not os.path.exists(p): return self.out(b'', code=404)
        n = os.path.getsize(p)
        a, z = 0, n - 1
        r = self.headers.get('Range')
        if r:
            x, y = r.split('=')[1].split('-')
            a, z = int(x or 0), int(y) if y else z
        self.send_response(206 if r else 200)
        for k, v in (('Accept-Ranges', 'bytes'), ('Content-Type', t), ('Content-Length', str(z - a + 1)), ('Content-Range', f'bytes {a}-{z}/{n}')): self.send_header(k, v)
        self.end_headers()
        with open(p, 'rb') as h:
            h.seek(a)
            try: self.wfile.write(h.read(z - a + 1))
            except OSError: pass
    def do_GET(self):
        u = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        s = u.path.split('/')
        print(u.path if s[1] != 'player_api.php' else q.get('action', 'login'), flush=True) if s[1] not in 'pb' else None
        if s[1] == 'p': return self.out(pic(int(s[2][:-4]), 300, 450), 'image/jpeg')
        if s[1] == 'b': return self.out(pic(int(s[2][:-4]), 960, 540), 'image/jpeg')
        if s[1] == 'live': return self.file('test.ts', 'video/mp2t')
        if s[1] in ('movie', 'series'): return self.file('test.mkv', 'video/x-matroska')
        if u.path != '/player_api.php': return self.out(b'', code=404)
        if (q.get('username'), q.get('password')) != ('test', 'test1'): return self.out({'user_info': {'auth': 0}})
        a, c = q.get('action'), q.get('category_id')
        of = lambda l: [x for x in l if c in (None, x['category_id'])]
        if not a: return self.out({'user_info': {'auth': 1, 'status': 'Active', 'exp_date': '1830000000', 'max_connections': '2'}, 'server_info': {}})
        if a == 'get_live_categories': return self.out(cats(LC))
        if a == 'get_vod_categories': return self.out(cats(VC))
        if a == 'get_series_categories': return self.out(cats(SC))
        if a == 'get_live_streams': return self.out(of(L))
        if a == 'get_vod_streams': return self.out(of(M))
        if a == 'get_series': return self.out(of(S))
        if a == 'get_vod_info':
            i = int(q['vod_id']) - 5000
            return self.out({'info': {'plot': PLOT, 'genre': 'Thriller', 'cast': 'Maja Lind, Ove Strand', 'duration_secs': 6300, 'backdrop_path': [f'{base}/b/{i}.jpg']}, 'movie_data': {'container_extension': 'mkv'}})
        if a == 'get_series_info':
            i = int(q['series_id'])
            ep = lambda n, e: {'id': str(i * 1000 + n * 100 + e), 'episode_num': e, 'season': n, 'title': f'{name(i)} - S{n:02}E{e:02} - {["Ljuset", "Fel båt", "Dimman", "Loggboken", "Färjan"][e % 5]}', 'container_extension': 'mkv', 'info': {'duration_secs': 2500 + e * 60, 'movie_image': f'{base}/b/{i * 7 + n * 20 + e}.jpg'}}
            return self.out({'info': S[i - 7000], 'episodes': {str(n): [ep(n, e) for e in range(1, 9)] for n in (1, 2, 3)}})
        if a == 'get_short_epg':
            i = int(q['stream_id']); r = random.Random(i); t = int(time.time()) // 1800 * 1800 - 1800; l = []
            for k in range(0 if i % 8 == 7 else 14):
                d = r.choice([1800, 2700, 3600, 5400])
                l.append({'title': b(PG[(i + k) % 5]), 'description': b('En beskrivning med å, ä och ö.'), 'start_timestamp': str(t), 'stop_timestamp': str(t + d)}); t += d
            return self.out({'epg_listings': l})
        self.out([])

ThreadingHTTPServer(('0.0.0.0', PORT), H).serve_forever()
