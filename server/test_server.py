"""Checks of the server's rules. Run: python server/test_server.py  (uses a temporary database)"""
import json, tempfile, unittest
from pathlib import Path
import server as s

class FakeWS:
    def __init__(self): self.out = []
    def send(self, o): self.out.append(o)
    def close(self): pass

def player(name, **st):
    s.db.q('INSERT INTO users (name,pw,salt,created,state) VALUES (?,?,?,?,?)', name, b'', b'', 0, json.dumps(s.new_state()))
    uid, nm, state = s.load_user(s.db.one('SELECT id FROM users WHERE name=?', name)[0])
    state.update(st)
    p = s.Player(FakeWS(), uid, nm, state); s.ONLINE[uid] = p
    return p

class Rules(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        s.db = s.DB(Path(self.tmp.name) / 't.db'); s.ONLINE.clear(); s.ROOMS.clear()
        self.a, self.b = player('aaa', money=2_000_000), player('bbb', money=500_000)
        s.join_room(self.a); s.join_room(self.b)
    def tearDown(self): s.db.c.close(); self.tmp.cleanup()
    def no(self, p, **m):
        before = json.dumps([p.st['money'], p.st['bank'], p.st['hasanat'], p.st['q']])
        with self.assertRaises(s.Fail): s.act(p, m)
        self.assertEqual(before, json.dumps([p.st['money'], p.st['bank'], p.st['hasanat'], p.st['q']]))

    def test_device_copy_is_complete(self):
        """sw.js names every file the game loads, and the packed map is exactly the current map"""
        import gzip, hashlib, re, struct
        body = s.service_worker().decode()
        files = json.loads(re.search(r'const FILES = (\{.*?\});', body)[1])
        self.assertIn("const VERSION = '%s';" % s.SW['version'], body); self.assertRegex(s.SW['version'], '^[0-9a-f]{16}$')
        page = s.page().decode()
        need = ['/' + p.lstrip('/') for p in re.findall(r'(?:src|href)="((?:js|css|/assets)[^"]+)"', page)] + ['/', '/data/catalog.json', '/data/missions.json', '/data/map/offline.json', '/js/main.js', '/js/install.js']
        for f in (s.ROOT / 'js').glob('[a-z]*.js'):
            need += ['/js/' + m for m in re.findall(r"from '\./([\w.]+)'", f.read_text(encoding='utf-8'))]
        for p in need: self.assertIn(p, files)
        self.assertFalse([p for p in files if '/_' in p or p.endswith('sw.js')])
        self.assertEqual(files['/js/main.js'], hashlib.sha256((s.ROOT / 'js/main.js').read_bytes()).hexdigest()[:16])
        m = s.ROOT / 'data' / 'map'; info = json.loads((m / 'offline.json').read_text()); pack = (m / info['file']).read_bytes()
        self.assertEqual([len(pack), hashlib.sha256(pack).hexdigest(), len(list(m.glob('offline-*')))], [info['size'], info['sha'], 1])
        n = struct.unpack('<I', pack[:4])[0]; index = json.loads(pack[4:4 + n])
        real = {f.relative_to(m).as_posix(): f for f in m.rglob('*') if f.is_file() and not f.name.startswith('offline')}
        self.assertEqual(set(index), set(real))
        for k, f in real.items(): self.assertEqual(gzip.decompress(pack[4 + n + index[k][0]:4 + n + sum(index[k])]), f.read_bytes(), 'run tools/pack_map.py again')

    def test_hundred_missions(self):
        self.assertEqual(sorted(s.MISSIONS), list(range(1, 101)))
        for m in s.MISSIONS.values():
            for k in ('title', 'desc', 'loc'): self.assertTrue(m[k])
            self.assertTrue(m['money'] or m['hasanat'])
            if m.get('passive'): self.assertTrue(m['req'])

    def test_every_passive_requirement_is_enforced(self):
        p = player('ccc', money=0, vehicles=[])
        for m in s.MISSIONS.values():
            if m.get('passive'): self.no(p, a='mission', id=m['id'])

    def test_purchases_use_server_prices(self):
        a = self.a
        self.no(a, a='buy', kind='car', id='oryx_sedra', color='#ffffff', price=1)
        a.inside = 'poi33'; s.act(a, {'a': 'buy', 'kind': 'car', 'id': 'oryx_sedra', 'color': '#ffffff', 'price': 1})
        self.assertEqual(a.st['money'], 2_000_000 - 85000)
        a.inside = 'poi48'; s.act(a, {'a': 'buy', 'kind': 'property', 'id': 'poi64'})
        self.no(a, a='buy', kind='property', id='poi64')
        s.act(a, {'a': 'mission', 'id': 63}); self.no(a, a='mission', id=63)

    def test_partnership_and_mission_89(self):
        a, b = self.a, self.b
        a.inside = b.inside = 'poi43'
        s.act(a, {'a': 'buy', 'kind': 'business', 'id': 'poi43'})
        self.no(b, **{'a': 'bizjoin', 'from': a.uid, 'biz': 'poi43'})
        s.act(a, {'a': 'bizinvite', 'to': b.uid, 'biz': 'poi43'})
        s.act(b, {'a': 'bizjoin', 'from': a.uid, 'biz': 'poi43'})
        self.assertEqual(b.st['money'], 500_000 - 18000)
        for p in (a, b): s.act(p, {'a': 'mission', 'id': 82})
        s.act(b, {'a': 'mstart', 'id': 89}); self.no(b, a='mission', id=89)  # too fast
        b.mstart[89] -= 60; a.inside = None; a.x = a.z = 5000; self.no(b, a='mission', id=89)  # partner not there
        a.inside = 'poi43'; s.act(b, {'a': 'mission', 'id': 89})
        self.assertEqual(b.st['stats']['mpDone'], 1); s.act(b, {'a': 'mission', 'id': 90})
        s.act(b, {'a': 'daily'}); self.assertGreater(b.st['bank'], 0); self.no(b, a='daily')

    def test_soft_save_cannot_touch_money(self):
        s.clean_soft(self.b, {'money': 10 ** 9, 'hasanat': 10 ** 9, 'q': {'100': 1}, 'stats': {'earned': 10 ** 9}, 'vehicles': [], 'look': {'outfit': 'thobe'}})
        self.assertEqual((self.b.st['money'], self.b.st['hasanat'], self.b.st['q']), (500_000, 0, {}))

    def test_bad_numbers(self):
        for v in (-5, 'x', None, 1e400, float('nan'), [], True and -1):
            for a in ('spend', 'earn', 'penalty', 'deed'): self.no(self.b, a=a, amt=v, pts=v, cat='helping')
            self.no(self.b, a='gift', to=self.a.uid, amt=v)

    def test_homes(self):
        """Furniture, walls, locks, guests and selling follow the server's rules and prices"""
        import life
        a, b = self.a, self.b; do = lambda p, **m: s.act(p, m) or p.ws.out[-1]
        H = life.H(); pid = 'h1'; poi = s.POIS[pid]
        self.no(b, a='hbuy', prop=pid, i='sofa3', x=0, z=0, r=0)
        a.inside = pid; do(a, a='buy', kind='property', id=pid); st = a.st
        self.assertEqual(st['money'], 2_000_000 - poi['price']); h = life.home_of(st, pid); n = len(h['it'])
        self.no(a, a='hbuy', prop=pid, i='golden_throne', x=0, z=0, r=0); self.no(a, a='hbuy', prop=pid, i='sofa3', x=float('nan'), z=0, r=0)
        self.no(a, a='hbuy', prop=pid, i='armchair', x=99, z=1, r=45); m0 = st['money']; do(a, a='hbuy', prop=pid, i='armchair', x=2, z=1, r=45, c='#7a1d2a'); h = st['homes'][pid]
        self.assertEqual([st['money'], len(h['it']), h['it'][n]], [m0 - H['items']['armchair'][2], n + 1, ['armchair', 2, 1, 45, '#7a1d2a', 0]])
        self.no(a, a='hmove', prop=pid, k=n, i='sofa3', x=0, z=0, r=0); do(a, a='hmove', prop=pid, k=n, i='armchair', x=1, z=1, r=90); self.assertEqual(h['it'][n][1:4], [1, 1, 90])
        do(a, a='hsave', prop=pid, slot=0, name='<b>One</b>'); do(a, a='hmove', prop=pid, k=n, i='armchair'); self.assertIsNone(h['it'][n][1]); do(a, a='hload', prop=pid, slot=0); self.assertEqual(h['it'][n][1], 1)
        m0 = st['money']; do(a, a='hwall', prop=pid, room='all', c=H['walls'][3]); do(a, a='hwall', prop=pid, room=0, c=H['walls'][3]); self.assertEqual(st['money'], m0 - H['paint']); self.no(a, a='hwall', prop=pid, room=0, c='red')
        m0 = st['money']; do(a, a='hsell', prop=pid, k=n, i='armchair'); self.assertEqual(st['money'], m0 + H['items']['armchair'][2] // 2)
        # guests: no entry without permission
        key = '%s#%d' % (pid, a.uid); self.assertEqual(life.place(b, key), (None, None)); self.assertEqual(life.place(a, key), (pid, key)); a.place = key
        b.x = b.z = 0; self.no(b, a='hring', to=a.uid, prop=pid); b.x, b.z = poi['x'], poi['z']; do(b, a='hring', to=a.uid, prop=pid); self.assertEqual(life.place(b, key), (None, None))
        do(a, a='hanswer', to=b.uid, ok=1); self.assertEqual(life.place(b, key), (pid, key)); b.place = key
        self.no(b, a='hbuy', prop=pid, i='sofa3', x=0, z=0, r=0); self.no(a, a='psell', prop=pid); b.place = a.place = None
        m0 = st['money'] + st['bank']; worth = life.resale(st, pid); do(a, a='psell', prop=pid); self.assertEqual(st['money'] + st['bank'], m0 + worth); self.assertNotIn(pid, st['properties']); self.no(a, a='psell', prop=pid)
        # buying and selling straight away never makes money
        for q, x in s.POIS.items():
            if x['type'] == 'property': self.assertLess(life.resale({'homes': {}, 'furniture': {}}, q), x['price'], q)

    def test_progress_survives_restart(self):
        s.act(self.b, {'a': 'spend', 'amt': 100, 'why': 'x'}); s.flush(self.b)
        self.assertEqual(s.load_user(self.b.uid)[2]['money'], 499_900)

if __name__ == '__main__':
    unittest.main(verbosity=1)
