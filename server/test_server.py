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

def A_(uid): return s.admin.banned(uid)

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

    def test_missions(self):
        self.assertEqual(sorted(s.MISSIONS), list(range(1, 113)))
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

    def test_outfits(self):
        """Saved outfits keep clothes only, at most 8, and anything broken is dropped"""
        o = {'name': 'Eid', 'f': False, 'look': {'outfit': 'thobe', 'cloth': '#f7f7f2', 'vest': '#1a1512', 'agal': 'tails', 'bad key!': 1}}
        s.clean_soft(self.b, {'outfits': [o] * 12 + ['x', {'look': {'outfit': 'robot'}}]})
        out = self.b.st['outfits']
        self.assertEqual(len(out), 8); self.assertEqual(out[0]['look']['agal'], 'tails'); self.assertNotIn('bad key!', out[0]['look'])
        s.clean_soft(self.b, {'outfits': [{'look': {'outfit': 'robot'}}, 'x']})
        self.assertEqual(self.b.st['outfits'], [])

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

    def test_cars(self):
        """Fuel, wear, repairs, insurance, garages and selling: prices and limits are the server's"""
        import cars, life
        a, b = self.a, self.b; st = a.st; C = cars.C(); do = lambda p, **m: s.act(p, m) or p.ws.out[-1]; funds = lambda p: p.st['money'] + p.st['bank']
        dealer = next(q for q, x in s.POIS.items() if x['type'] == 'dealer'); shop = next(q for q, x in s.POIS.items() if x['type'] == 'workshop'); gas = next(x for x in s.POIS.values() if x['type'] == 'fuel')
        car = st['vehicles'][0]; self.assertTrue(car['opt']['plate'] and car['reg'] and car['owners'] == ['aaa'] and 0 < car['fuel'] < cars.tank(car))
        # driving: no more distance than possible in the time, dents never disappear by themselves
        a.drove = s.time.time() - 60; f0 = car['fuel']; do(a, a='cuse', car='car1', km=900, dmg=40); self.assertLess(car['odo'], 7); self.assertGreater(car['odo'], 5); self.assertLess(car['fuel'], f0)
        self.no(a, a='cuse', car='car1', km=-5, dmg=0); do(a, a='cuse', car='car1', km=0, dmg=0); self.assertEqual(car['damage'], 40); self.assertGreater(car['odo'], 5); self.no(a, a='cuse', car='nope', km=1)
        # dents: 5 letters each, only more of them until a repair; anything else is ignored
        do(a, a='cuse', car='car1', km=0, dmg=40, dents='AbCdE'); self.assertEqual(car['dents'], 'AbCdE'); do(a, a='cuse', car='car1', km=0, dmg=40, dents='')
        for bad in ('AbCd', 'AbCd!', 'A' * 85, 5, None): do(a, a='cuse', car='car1', km=0, dmg=40, dents=bad)
        self.assertEqual(car['dents'], 'AbCdE'); do(a, a='cuse', car='car1', km=0, dmg=40, dents='AbCdEfGh-_'); self.assertEqual(car['dents'], 'AbCdEfGh-_')
        # filling up
        a.x = a.z = 0; self.no(a, a='cfuel', car='car1', l=10); a.x, a.z = gas['x'], gas['z']; m0, f0 = funds(a), car['fuel']; do(a, a='cfuel', car='car1', l=10); self.assertEqual([funds(a), car['fuel']], [m0 - 21, round(f0 + 10, 2)])
        self.no(a, a='cfuel', car='car1', l=float('inf')); do(a, a='cfuel', car='car1'); self.assertEqual(car['fuel'], cars.tank(car)); self.no(a, a='cfuel', car='car1', l=5); self.no(a, a='chelp', car='car1', what='fuel'); car['fuel'] = 0; m0 = funds(a); do(a, a='chelp', car='car1', what='fuel'); self.assertEqual([car['fuel'], funds(a)], [C['can'], m0 - C['canPrice']])
        # repairs and insurance
        self.no(a, a='crepair', car='car1'); a.inside = shop; full, pay = cars.repair_price(car); self.assertEqual(full, pay); self.no(a, a='cins', car='car1', plan='gold'); do(a, a='cins', car='car1', plan='full'); car['damage'] = 90; full, pay = cars.repair_price(car); self.assertEqual(pay, 150); self.assertGreater(full, pay)
        m0 = funds(a); do(a, a='crepair', car='car1'); self.assertEqual([car['damage'], funds(a), car.get('dents')], [0, m0 - 150, None]); self.no(a, a='crepair', car='car1')
        car['dents'] = 'AbCdE'; do(a, a='crepair', car='car1'); self.assertNotIn('dents', car); self.no(a, a='crepair', car='car1')  # dents alone can be repaired
        for k in range(6):
            try: s.act(a, dict(a='cins', car='car1', plan='full'))
            except s.Fail: pass
        m0 = funds(a); self.no(a, a='cins', car='car1', plan='full'); self.assertEqual(funds(a), m0); self.assertLess(car['ins']['u'], s.time.time() + 40 * 86400)
        # customising
        m0 = funds(a); do(a, a='buy', kind='tune', id='car1', what='finish', val='pearl'); self.assertEqual([funds(a), car['opt']['finish']], [m0 - C['finish']['pearl'], 'pearl']); self.no(a, a='buy', kind='tune', id='car1', what='finish', val='gold'); self.no(a, a='buy', kind='tune', id='car1', what='finish', val='pearl')
        do(a, a='buy', kind='tune', id='car1', what='rims', val='turbine|#5d6670'); self.assertEqual(car['opt']['rim'], 'turbine')
        # dealer: buying and selling straight away loses money
        self.no(a, a='csell', car='car1'); a.inside = dealer; m0 = funds(a); do(a, a='buy', kind='car', id='falcon_gt', color='#7a1018'); new = st['vehicles'][-1]; self.assertEqual([new['fuel'], new['paid']], [cars.tank(new), s.CARS['falcon_gt']])
        self.assertLess(cars.value(new), s.CARS['falcon_gt']); v = cars.value(new); do(a, a='csell', car=new['id']); self.assertEqual(funds(a), m0 - s.CARS['falcon_gt'] + v); self.no(a, a='csell', car=new['id'])
        # from player to player
        do(a, a='buy', kind='car', id='oryx_sedra', color='#f4f4f2'); new = st['vehicles'][-1]; v = cars.value(new); self.no(a, a='coffer', to=b.uid, car=new['id'], price=1); self.no(a, a='coffer', to=b.uid, car=new['id'], price=v * 3); self.no(a, a='coffer', to=a.uid, car=new['id'], price=v); self.no(b, a='cbuy', **{'from': a.uid, 'car': new['id']})
        do(a, a='coffer', to=b.uid, car=new['id'], price=v); new['damage'] = 60; self.no(b, a='cbuy', **{'from': a.uid, 'car': new['id']}); new['damage'] = 0; ma, mb, old = funds(a), funds(b), new['id']; do(b, a='cbuy', **{'from': a.uid, 'car': old})
        self.assertEqual([funds(a), funds(b)], [ma + v, mb - v]); self.assertFalse([c for c in st['vehicles'] if c['id'] == old]); got = b.st['vehicles'][-1]; self.assertEqual([got['owners'], got['model']], [['aaa', 'bbb'], 'oryx_sedra']); self.no(b, a='cbuy', **{'from': a.uid, 'car': old})
        # garages
        st['properties'].append('h1'); home = s.POIS['h1']; a.inside = None; a.x = a.z = 0; self.no(a, a='cstore', car='car1', prop='h1'); a.x, a.z = home['x'], home['z']; self.no(a, a='cstore', car='car1', prop='h2'); do(a, a='cstore', car='car1', prop='h1'); self.assertEqual(car['at'], 'h1')
        for k in range(life.kind_of('h1')['garage'] - 1): st['vehicles'].append(cars.fill_in({'id': 'x%d' % k, 'model': 'oryx_sedra', 'color': '#f4f4f2', 'at': 'h1'}, 'aaa'))
        st['vehicles'].append(cars.fill_in({'id': 'y', 'model': 'oryx_sedra', 'color': '#f4f4f2'}, 'aaa')); self.no(a, a='cstore', car='y', prop='h1'); m0 = funds(a); do(a, a='ctake', car='car1'); self.assertEqual(funds(a), m0); do(a, a='ctake', car='y'); self.assertEqual(funds(a), m0 - C['valet']); do(a, a='cstore', car='y', prop='h1')
        key = 'h1#%dg' % a.uid; self.assertEqual(life.place(a, key), ('h1', key)); self.assertEqual(life.place(b, key), (None, None))
        do(a, a='psell', prop='h1'); self.assertFalse([c for c in st['vehicles'] if c.get('at')])

    def test_businesses(self):
        """Goods, prices, staff, till, serving and selling a shop follow the server's rules"""
        import biz
        a, b = self.a, self.b; st = a.st; do = lambda p, **m: s.act(p, m) or p.ws.out[-1]; funds = lambda p: p.st['money'] + p.st['bank']
        pid = 'poi43'; real = s.now; clock = [real()]; s.now = lambda: clock[0]; self.addCleanup(setattr, s, 'now', real)
        self.no(a, a='bget', prop=pid); a.inside = pid; m0 = funds(a); do(a, a='buy', kind='business', id=pid); self.assertEqual(funds(a), m0 - s.POIS[pid]['biz'][0]); d = st['bizData'][pid]
        do(a, a='bget', prop=pid); self.assertEqual(len(d['cand']), 4); self.assertLess(biz.resale(pid, d), s.POIS[pid]['biz'][0])
        for k in (0, 1): self.no(b, a='bprice', prop=pid, i=0, pct=100 + k)
        do(a, a='bprice', prop=pid, i=0, pct=120); self.assertEqual(d['pr'][0], 120); self.no(a, a='bprice', prop=pid, i=9, pct=100)
        m0 = funds(a); do(a, a='bhire', prop=pid, k=0); self.assertEqual([funds(a), d['staff'], len(d['crew'])], [m0 - s.BIZ['hire'], 1, 1]); do(a, a='bfire', prop=pid, k=0); self.assertEqual(d['staff'], 0); self.no(a, a='bfire', prop=pid, k=0)
        m0 = funds(a); do(a, a='border', prop=pid, i='all'); self.assertLess(funds(a), m0); self.assertEqual(d['st'], [biz.cap(pid, d, i) for i in range(5)]); self.no(a, a='border', prop=pid, i='all')
        do(a, a='bup', prop=pid, what='sign'); self.no(a, a='bup', prop=pid, what='sign'); self.no(a, a='bup', prop=pid, what='casino'); do(a, a='bpromo', prop=pid); self.no(a, a='bpromo', prop=pid)
        # one day passes: sales fill the till, and a long absence does not count for more than a day without a manager
        self.no(a, a='bcollect', prop=pid); clock[0] += 1440; do(a, a='bget', prop=pid); day = d['till']; self.assertGreater(day, 500); m0 = funds(a); do(a, a='bcollect', prop=pid); self.assertEqual(funds(a), m0 + int(day))
        clock[0] += 1440 * 30; do(a, a='bget', prop=pid); self.assertLess(d['till'], day * 2)
        # serving: one customer at a time, only inside the shop
        n = d['st'][1]; m0 = st['money']; a.served = 0; do(a, a='bserve', prop=pid, i=1, ok=1, q=1); self.assertEqual(d['st'][1], n - 1); self.assertGreater(st['money'], m0); self.no(a, a='bserve', prop=pid, i=1, ok=1, q=1); self.no(b, a='bserve', prop=pid, i=1, ok=1, q=1)
        m0 = funds(a); worth = biz.resale(pid, d) + int(d['till']); do(a, a='bsell', prop=pid); self.assertEqual(funds(a), m0 + worth); self.assertNotIn(pid, st['businesses']); self.no(a, a='bsell', prop=pid)

    def test_messages_groups_events(self):
        """Only friends write to each other, groups and events follow their rules, transfers come from the bank"""
        a, b = self.a, self.b; c = player('ccc'); s.join_room(c); do = lambda p, **m: s.act(p, m); real = s.now; clock = [real()]; s.now = lambda: clock[0]; self.addCleanup(setattr, s, 'now', real)
        got = lambda p, k: [m for m in p.ws.out if m.get('kind') == k]
        self.no(a, a='msgsend', to=b.uid, x='hi'); s.db.w("INSERT INTO friends (a,b,st) VALUES (?,?,'ok')", b.uid, a.uid)
        r = do(a, a='msgsend', to=b.uid, x='Salam <b>'); self.assertEqual(r['c'], 'd:%d:%d' % (a.uid, b.uid)); self.assertEqual(len(got(b, 'msg')), 1)
        o = do(b, a='social'); self.assertEqual([o['chats'][0]['new'], o['chats'][0]['name']], [1, 'aaa']); self.assertEqual(len(do(b, a='msgget', c=r['c'])['msgs']), 1); self.assertEqual(do(b, a='social')['chats'][0]['new'], 0)
        self.no(c, a='msgget', c=r['c']); self.no(c, a='msgsend', c=r['c'], x='x'); self.no(a, a='msgget', c='d:%d:%d' % (b.uid, a.uid)); self.no(a, a='msgsend', to=b.uid, x='   ')
        for i in range(140):
            clock[0] += 5; do(a, a='msgsend', to=b.uid, x='n%d' % i)
        self.assertLessEqual(s.db.one('SELECT COUNT(*) FROM msgs')[0], 121); self.assertEqual(do(a, a='msgget', c=r['c'])['msgs'][-1]['x'], 'n139')
        # groups: only friends are invited, strangers cannot read, the leader passes on
        g = do(a, a='groupnew', name='Car club', icon='x', ids=[b.uid, c.uid]); self.assertEqual(g['asked'], 1); g = g['g']; self.no(b, a='msgsend', c='g:%d' % g, x='early'); self.no(c, a='groupans', g=g, ok=True); do(b, a='groupans', g=g, ok=True)
        clock[0] += 60; do(b, a='msgsend', c='g:%d' % g, x='hello all'); self.assertEqual(got(a, 'msg')[-1]['g'], 'Car club'); self.no(c, a='msgget', c='g:%d' % g); self.no(b, a='groupleave', g=g, id=a.uid)
        do(a, a='groupleave', g=g); self.assertEqual(s.db.one('SELECT owner FROM groups WHERE id=?', g)[0], b.uid); do(b, a='groupleave', g=g); self.assertEqual(s.db.one('SELECT COUNT(*) FROM groups')[0] + s.db.one("SELECT COUNT(*) FROM msgs WHERE chat LIKE 'g:%'")[0], 0)
        # events: place, time, people; the reward needs a second real person and is paid once
        self.no(a, a='eventnew', kind='party', who='all', mins=0, x=0, z=0); self.no(a, a='eventnew', kind='meet', who='all', mins=7, x=0, z=0)
        e = do(a, a='eventnew', kind='meet', who='friends', mins=30, x=a.x, z=a.z, name='', place='Corniche')['id']; self.assertEqual(len(do(b, a='social')['events']), 1); self.assertEqual(do(c, a='social')['events'], []); self.no(c, a='eventgo', id=e, ok=True); do(b, a='eventgo', id=e, ok=True)
        self.no(a, a='eventhere', id=e); clock[0] += 25 * 60; h = a.st['hasanat']; do(a, a='eventhere', id=e); self.assertEqual(a.st['hasanat'], h); self.no(a, a='eventhere', id=e)
        b.x, b.z = a.x + 500, a.z; b.inside = None; self.no(b, a='eventhere', id=e); b.x = a.x; hb = b.st['hasanat']; self.assertEqual(do(b, a='eventhere', id=e)['here'], 2); self.assertEqual([a.st['hasanat'] - h, b.st['hasanat'] - hb], [15, 15]); self.no(b, a='eventend', id=e)
        clock[0] += 3 * 3600; self.assertEqual(do(a, a='social')['events'], []); self.assertEqual(s.db.one('SELECT COUNT(*) FROM going')[0], 0)
        # transfer and handshake
        a.st['bank'] = 3000; n = b.st['bank']; self.no(a, a='transfer', to=c.uid, amt=10); self.no(a, a='transfer', to=b.uid, amt=3001); self.no(a, a='transfer', to=b.uid, amt=-5); do(a, a='transfer', to=b.uid, amt=1000); self.assertEqual([a.st['bank'], b.st['bank']], [2000, n + 1000])
        self.no(b, a='shake', to=a.uid, ok=True); do(a, a='shake', to=b.uid); do(b, a='shake', to=a.uid, ok=True); self.assertEqual(len(got(a, 'shakeGo')) + len(got(b, 'shakeGo')), 2); self.no(b, a='shake', to=a.uid, ok=True)

    def clock(self, day, hour=12):
        """Sets the server's clock to a day number and an hour in Doha; returns a list whose first value can be moved"""
        real, c = s.now, [day * 86400 + (hour - 3) * 3600.0]; s.now = lambda: c[0]; self.addCleanup(setattr, s, 'now', real); return c

    def test_challenges(self):
        """The server counts the progress; a reward is paid once, only when it is earned, and the list changes every day and week"""
        G = s.goals; c = self.clock(20801); a = self.a; C = s.life.LIFE['goals']
        for L in (C['daily'], C['weekly']): self.assertEqual(len({x['id'] for x in L}), len(L))
        for d in range(20801, 20861):
            D, W = G.picks(d); self.assertEqual([len({x['id'] for x in D}), len({x['id'] for x in W})], [3, 3]); self.assertFalse({x['id'] for x in D} & {x['id'] for x in G.picks(d + 1)[0]}); self.assertFalse({x['id'] for x in W} & {x['id'] for x in G.picks(d + 7)[1]})
        self.assertEqual([x['id'] for x in G.picks(20801)[0]], ['dtaxi', 'ddeeds', 'dmission'])
        self.no(a, a='goalget', id='dtaxi'); self.no(a, a='goalget', id='dpray'); self.no(a, a='goalget', id=7); self.no(a, a='goalget', id='w:camp')
        s.act(a, {'a': 'earn', 'amt': 100, 'key': 'fare'}); self.no(a, a='goalget', id='dtaxi'); s.act(a, {'a': 'earn', 'amt': 100, 'key': 'fare'})
        m = a.st['money']; self.assertEqual(s.act(a, {'a': 'goalget', 'id': 'dtaxi'})['money'], 400); self.assertEqual(a.st['money'], m + 400); self.no(a, a='goalget', id='dtaxi')
        s.act(a, {'a': 'deed', 'cat': 'helping', 'pts': 40}); s.act(a, {'a': 'deed', 'cat': 'greeting', 'pts': 1}); self.no(a, a='goalget', id='ddeeds'); s.act(a, {'a': 'deed', 'cat': 'feeding', 'pts': 20})
        h = a.st['hasanat']; n = a.st['stats']['deedsN']; s.act(a, {'a': 'goalget', 'id': 'ddeeds'}); self.assertEqual([a.st['hasanat'] - h, a.st['stats']['deedsN'] - n, a.st['goals']['p']['deeds']], [40, 0, 2])  # the reward itself is not a good deed
        self.assertEqual([a.st['goals']['q'].get(k) for k in ('fare', 'earn', 'help', 'deeds')], [2, 200, 2, 2])
        # a game page cannot write its own progress
        s.clean_soft(a, {'goals': {'d': 20801, 'w': 1, 'p': {'mission': 9}, 'q': {}, 'got': []}}); self.no(a, a='goalget', id='dmission')
        c[0] += 86400; self.no(a, a='goalget', id='dmission'); self.assertEqual([a.st['goals']['p'], a.st['goals']['q']['fare'], a.st['goals']['got']], [{}, 2, []])
        c[0] += 7 * 86400; G.roll(a.st); self.assertEqual(a.st['goals']['q'], {})
        # missions of a special day
        self.no(a, a='mstart', id=111); self.no(a, a='mstart', id=112); c[0] = 20805 * 86400.0; s.act(a, {'a': 'mstart', 'id': 112}); c[0] = 20887 * 86400.0; s.act(a, {'a': 'mstart', 'id': 111}); self.no(a, a='mstart', id=112)
        self.assertEqual([G.ramadan(x) for x in (20856, 20857, 20885, 20886)], [False, True, True, False])

    def test_charity_campaign(self):
        """Real donations of all players count together, everybody online sees the new total, the thank-you needs the goal"""
        c = self.clock(20801); a, b = self.a, self.b; do = lambda p, **m: s.act(p, m); goal = s.life.LIFE['goals']['campGoal']
        self.assertEqual(do(a, a='campinfo')['camp'], {'w': 2972, 'id': s.goals.camp(2972)['id'], 'sum': 0, 'n': 0, 'me': 0})
        self.no(a, a='campgive', amt=5); self.no(a, a='campgive', amt=-50); self.no(b, a='campgive', amt=600_000)
        m, h = a.st['money'], a.st['hasanat']; r = do(a, a='campgive', amt=1000); self.assertEqual([m - a.st['money'], a.st['hasanat'] - h, a.st['stats']['charity'], a.st['goals']['q']['give']], [1000, 390, 1000, 1000])
        do(a, a='campgive', amt=500); self.assertEqual(do(b, a='campinfo')['camp'], {'w': 2972, 'id': r['camp']['id'], 'sum': 1500, 'n': 1, 'me': 0}); self.assertEqual([x['sum'] for x in b.ws.out if x.get('kind') == 'camp'], [1000, 1500])
        self.no(a, a='goalget', id='w:camp'); do(b, a='campgive', amt=goal); self.assertEqual(do(a, a='goalget', id='w:camp')['pts'], 150); self.no(a, a='goalget', id='w:camp')
        c[0] += 7 * 86400; self.assertEqual([do(a, a='campinfo')['camp'][k] for k in ('sum', 'me')], [0, 0]); self.assertNotEqual(s.goals.camp()['id'], r['camp']['id']); self.no(a, a='goalget', id='w:camp')
        c[0] = 20860 * 86400.0; self.assertEqual(s.goals.camp()['id'], 'iftar')

    def test_school_and_voice(self):
        """Only teachers run classes, only in the school; a teacher's class ends when they leave; voice messages only pass between players who switched voice chat on"""
        import asyncio
        S = s.school; a, b = self.a, self.b; old = S.FILE; S.FILE = None; self.addCleanup(setattr, S, 'FILE', old)
        sid = sorted(S.SCHOOLS)[0]; err = lambda p, **m: S.handle(p, m, s.clean_text)
        self.assertEqual(err(a, op='role', role='teacher'), 'Go into the school first.')
        a.inside = b.inside = sid
        self.assertEqual(err(b, op='start', c='c1'), 'Only teachers can do this.')
        self.assertIsNone(err(a, op='role', role='teacher')); self.assertIsNone(err(b, op='role', role='student')); self.assertEqual(err(b, op='role', role='admin'), 'bad request')
        self.assertIsNone(err(a, op='start', c='c1')); self.assertEqual(err(b, op='start', c='c1'), 'Only teachers can do this.')
        self.assertEqual([err(b, op='mute', c='c1', who=[a.uid], on=1), err(b, op='end', c='c1'), err(b, op='board', c='c1', text='x')], ['Only teachers can do this.'] * 3)
        self.assertIsNone(err(a, op='mute', c='c1', who=[b.uid, a.uid, 99999, 'x'], on=1)); self.assertIsNone(err(a, op='board', c='c1', text='<b>' + 'x' * 400))
        cl = a.room.school['classes'][sid + ':c1']; self.assertEqual([cl['muted'], len(cl['board']) <= 160], [[b.uid], True])
        self.assertEqual([cl['lesson'], cl['page']], [S.today(), 0]); self.assertEqual(b.ws.out[-1]['day'], S.today())
        self.assertIsNone(err(a, op='page', c='c1', page=3)); self.assertEqual(err(b, op='page', c='c1', page=1), 'Only teachers can do this.')
        self.assertEqual([err(a, op='page', c='c1', page=v) for v in (-1, 300, '2', True, None)], ['bad request'] * 5)
        self.assertIsNone(err(a, op='start', c='c1')); self.assertEqual(a.room.school['classes'][sid + ':c1']['page'], 3)  # starting again keeps the page
        self.assertEqual(err(a, op='page', c='c2', page=1), 'This is not your class.')
        # lesson slides: only the teacher turns them; the students hand in once, after the slides are finished
        self.assertEqual(err(b, op='handin', c='c1'), 'bad request'); self.assertEqual(err(b, op='slide', c='c1', slide=1), 'Only teachers can do this.')
        self.assertEqual([err(a, op='slide', c='c1', slide=v) for v in (-1, 100, '2', True, None)], ['bad request'] * 5)
        self.assertIsNone(err(a, op='slide', c='c1', slide=4)); cl = a.room.school['classes'][sid + ':c1']; self.assertEqual([cl['slide'], cl['done']], [4, False])
        self.assertIsNone(err(a, op='slide', c='c1', slide=9, done=True)); self.assertIsNone(err(a, op='slide', c='c1', slide=2, done=False)); self.assertEqual([cl['slide'], cl['done']], [2, True])
        self.assertIsNone(err(b, op='handin', c='c1')); self.assertIsNone(err(b, op='handin', c='c1')); self.assertEqual(cl['handed'], [[b.uid, b.name]])
        self.assertEqual(err(a, op='handin', c='c1'), 'bad request'); self.assertEqual(err(b, op='handin', c='c3'), 'There is no class in this classroom now.')
        self.assertIsNone(err(a, op='start', c='c1')); self.assertEqual(a.room.school['classes'][sid + ':c1']['handed'], [[b.uid, b.name]])  # starting again keeps them
        cl = a.room.school['classes'][sid + ':c1']
        self.assertEqual(err(a, op='start', c='c9'), 'bad request'); self.assertIsNone(err(b, op='door', d='c1', open=False)); self.assertEqual(err(b, op='door', d='zz', open=True), 'bad request')
        self.assertEqual(b.ws.out[-1]['t'], 'school'); self.assertEqual(b.ws.out[-1]['doors'], {sid + ':c1': False})
        asyncio.run(s.handle_msg(b, {'t': 's', 'p': [0, 0, 0], 'i': None}))  # the student walked out: no role any more
        self.assertEqual(a.room.school['roles'], {a.uid: 'teacher'})
        s.leave_room(a); self.assertEqual([x for x in b.ws.out if x['t'] == 'school'][-1]['classes'], {}); s.join_room(a); a.inside = sid
        self.assertEqual(a.ws.out[-1]['t'], 'voices')
        # voice: nothing passes until both switched it on
        n = len(b.ws.out); S.rtc(a, {'to': b.uid, 'd': {'k': 'offer', 'sdp': 'x'}}); self.assertEqual(len(b.ws.out), n)
        S.voice(a, {'on': 1, 'mic': 1}); S.rtc(a, {'to': b.uid, 'd': {'k': 'offer', 'sdp': 'x'}}); self.assertEqual(len(b.ws.out), n + 1)
        S.voice(b, {'on': 1, 'mic': 0}); S.rtc(a, {'to': b.uid, 'd': {'k': 'offer', 'sdp': 'x'}}); self.assertEqual(b.ws.out[-1], {'t': 'rtc', 'from': a.uid, 'd': {'k': 'offer', 'sdp': 'x'}})
        S.rtc(a, {'to': b.uid, 'd': {'k': 'offer', 'sdp': 'x' * 20000}}); S.rtc(a, {'to': a.uid, 'd': {}}); self.assertEqual(b.ws.out[-1]['d']['sdp'], 'x')
        self.assertEqual(S.turn_urls(' relay.example.org '), ['turn:relay.example.org:80', 'turn:relay.example.org:80?transport=tcp', 'turn:relay.example.org:443', 'turns:relay.example.org:443?transport=tcp'])
        self.assertEqual([S.turn_urls('turn:x:3478, turns:x:5349'), S.turn_urls(''), S.turn_urls(None)], [['turn:x:3478', 'turns:x:5349'], [], []])
        self.assertIsNone(S.report(b, {'who': a.uid, 'why': 'noise'})); self.assertIsNotNone(S.report(b, {'who': a.uid, 'why': 'noise'})); self.assertEqual(S.REPORTS[-1]['name'], 'aaa')

    def test_admin_is_one_account_only(self):
        """Every admin request of anybody else is refused and changes nothing, whatever the browser sends"""
        A = s.admin; a, b = self.a, self.b; old = s.ADMIN; self.addCleanup(setattr, s, 'ADMIN', old)
        tries = [dict(do='money', k='money', amt=10 ** 6), dict(do='money', k='bank', amt=5, set=1), dict(do='power', k='car', on=1), dict(do='power', k='hide', on=1), dict(do='car', model='falcon_saqr'), dict(do='fix'), dict(do='place', id='homes'), dict(do='place', id='shops'),
                 dict(do='clothes'), dict(do='mission', id='all', on=1), dict(do='clock', h=60), dict(do='weather', w='storm', hold=1), dict(do='who'), dict(do='see', id=a.uid), dict(do='give', id=a.uid, amt=5), dict(do='pull', id=a.uid), dict(do='say', text='hi', all=1),
                 dict(do='kick', id=a.uid), dict(do='ban', name='aaa', days=0), dict(do='unban', id=a.uid), dict(do='bans'), dict(do='managers'), dict(do='mgr_add', name='bbb'), dict(do='mgr_set', id=b.uid, k='ban', on=1), dict(do='mgr_del', id=a.uid), dict(do='reports')]
        self.assertEqual({q['do'] for q in tries}, set(A.DO))
        def refused(p):
            room = p.room; before = json.dumps([p.st, a.st, room.weather, room.time0, sorted(s.ONLINE), s.db.q('SELECT * FROM bans')], default=str); n = len(a.ws.out)
            for q in tries:
                with self.assertRaises(s.Fail) as e: s.act(p, {'a': 'admin', **q})
                self.assertEqual(str(e.exception), 'unknown action')
            self.assertEqual(before, json.dumps([p.st, a.st, room.weather, room.time0, sorted(s.ONLINE), s.db.q('SELECT * FROM bans')], default=str)); self.assertEqual(n, len(a.ws.out))
        s.ADMIN = ''; refused(a); refused(b)          # the variable is not set: nobody
        a.name = ''; refused(a); a.name = 'aaa'
        s.ADMIN = 'AAA'; refused(b)                   # somebody else is the admin
        s.clean_soft(b, {'adm': {'car': 1, 'hide': 1}, 'admin': True}); self.assertNotIn('adm', b.st); refused(b)
        b.st['adm'] = {'car': 1, 'hide': 1}; self.assertFalse(A.power(b, 'car') or A.hidden(b))   # powers of an account that is not admin (any more) do nothing
        self.assertEqual([A.named(x) for x in ('aaa', 'Aaa', 'aaa ', 'aaab', '', None)], [True, True, False, False, False, False])

    def test_every_table_is_loaded_again(self):
        """A table that is missing in TABLES would be empty after a restart on the free host"""
        import re
        self.assertEqual({re.search(r'EXISTS (\w+) \(', q)[1] for q in s.SCHEMA if 'CREATE TABLE' in q}, {n for n, _ in s.TABLES})
        for n, cols in s.TABLES: self.assertEqual([r[1] for r in s.db.q('PRAGMA table_info(%s)' % n)], cols.split(', '))

    def test_managers(self):
        """A manager can do what the admin switched on, with limits, and nothing else"""
        A = s.admin; old = s.ADMIN; self.addCleanup(setattr, s, 'ADMIN', old); s.ADMIN = 'aaa'; a, b, c, d = self.a, self.b, player('ccc'), player('ddd'); s.join_room(c); s.join_room(d)
        T = [s.now()]; real = s.now; s.now = lambda: T[0]; self.addCleanup(setattr, s, 'now', real); A.LAST.clear()
        boss = lambda **m: s.act(a, {'a': 'admin', **m})
        def do(**m): T[0] += 20; return s.act(b, {'a': 'admin', **m})
        def no(err, /, **m):
            before = json.dumps([b.st, s.db.q('SELECT * FROM bans'), s.db.q('SELECT * FROM managers'), s.db.q('SELECT * FROM mlog'), b.room.weather]); T[0] += 20
            with self.assertRaises(s.Fail) as e: s.act(b, {'a': 'admin', **m})
            self.assertIn(err, str(e.exception)); self.assertEqual(before, json.dumps([b.st, s.db.q('SELECT * FROM bans'), s.db.q('SELECT * FROM managers'), s.db.q('SELECT * FROM mlog'), b.room.weather]))
        self.assertEqual([A.welcome(a), A.welcome(b)], [{'admin': True}, {}]); no('unknown action', do='who')
        # the admin chooses
        q = boss(do='mgr_add', name='BBB'); self.assertEqual([q['id'], q['name'], q['managers'][0]['rights']], [b.uid, 'bbb', list(A.START)]); self.assertNotIn('ban', A.START)
        self.assertEqual([b.ws.out[-1]['kind'], b.ws.out[-1]['m'], A.welcome(b)], ['mgr', A.rights(b.uid), {'mgr': A.rights(b.uid)}])
        for n in ('bbb', 'aaa', 'nobody', None): self.no(a, a='admin', do='mgr_add', name=n)
        boss(do='mgr_add', name='ccc'); self.no(a, a='admin', do='mgr_set', id=d.uid, k='ban', on=1); self.no(a, a='admin', do='mgr_set', id=b.uid, k='money', on=1); self.no(a, a='admin', do='mgr_del', id=d.uid)
        # never for a manager
        for m in (dict(do='money', k='money', amt=5), dict(do='car', model='falcon_saqr'), dict(do='fix'), dict(do='place', id='homes'), dict(do='clothes'), dict(do='mission', id='all', on=1), dict(do='give', id=d.uid, amt=5),
                  dict(do='managers'), dict(do='mgr_add', name='ddd'), dict(do='mgr_set', id=b.uid, k='ban', on=1), dict(do='mgr_del', id=c.uid), *[dict(do='power', k=k, on=1) for k in ('fly', 'car', 'turbo', 'hide')], dict(do='weather', w='storm', hold=1), dict(do='ban', name='ddd', days=1), dict(do='bans'), dict(do='unban', id=d.uid)):
            no('Managers cannot do this', **m)
        no('own session', do='say', text='hi', all=1)
        for k, i in (('kick', a.uid), ('kick', c.uid), ('pull', a.uid), ('pull', c.uid)): no('to the admin or to each other', do=k, id=i)
        # what it may do
        self.assertEqual({x['name'] for x in do(do='who')['list']}, {'aaa', 'ccc', 'ddd'}); q = do(do='see', id=d.uid); self.assertEqual([q['name'], q['safe'], 'money' in q, do(do='see', id=a.uid)['safe'], 'money' in boss(do='see', id=d.uid)], ['ddd', False, False, True, True])
        do(do='power', k='run', on=1); self.assertTrue(A.power(b, 'run')); b.st['adm'].update(hide=1, car=1); self.assertFalse(A.hidden(b) or A.power(b, 'car')); b.st['adm'] = {'run': 1}
        do(do='weather', w='rain'); self.assertEqual(b.room.weather, 'rain'); do(do='clock', h=600); self.assertAlmostEqual(b.room.game_time(), 600, delta=1)
        do(do='say', text='Salam to all'); self.assertEqual([a.ws.out[-1]['text'], a.ws.out[-1]['by']], ['Salam to all', 'bbb']); self.no(b, a='admin', do='say', text='again')   # too soon
        b.x, b.z = 5, 6; do(do='pull', id=d.uid); self.assertEqual([d.ws.out[-1]['x'], d.ws.out[-1]['mgr']], [5, 1])
        do(do='kick', id=d.uid, why='rude'); self.assertEqual([d.ws.out[-1]['t'], d.ws.out[-1]['reason'], d.room], ['kick', 'A manager removed you from the session. rude', None])
        # private sessions of others and an invisible admin are not shown
        s.join_room(d, create=True); self.assertNotIn('ddd', {x['name'] for x in do(do='who')['list']}); no('not online', do='see', id=d.uid); no('not online', do='kick', id=d.uid); s.join_room(d)
        boss(do='power', k='hide', on=1); self.assertNotIn('aaa', {x['name'] for x in do(do='who')['list']}); no('not online', do='see', id=a.uid); boss(do='power', k='hide', on=0)
        # closing accounts: only after the admin allows it, one day, five a day, never over a decision of the admin
        boss(do='mgr_set', id=b.uid, k='ban', on=1); no('one day only', do='ban', name='ddd', days=0); no('one day only', do='ban', name='ddd', days=2); no('to the admin', do='ban', name='aaa', days=1); no('each other', do='ban', name='ccc', days=1)
        boss(do='ban', name='ddd', days=0); no('closed already', do='ban', name='ddd', days=1); self.assertEqual(do(do='bans')['bans'], []); no('closed yourself', do='unban', id=d.uid); boss(do='unban', id=d.uid)
        do(do='ban', name='ddd', days=1, why='bad words'); self.assertIn('bad words', A_(d.uid)); self.assertEqual([x['name'] for x in do(do='bans')['bans']], ['ddd']); do(do='unban', id=d.uid); self.assertEqual(A_(d.uid), '')
        do(do='ban', name='ddd', days=1); boss(do='ban', name='ddd', days=7); no('closed yourself', do='unban', id=d.uid); boss(do='unban', id=d.uid)
        for k in range(3): do(do='ban', name='ddd', days=1); do(do='unban', id=d.uid)
        no('5 accounts', do='ban', name='ddd', days=1)
        # the admin reads it, switches rights off and removes the manager
        L = boss(do='managers')['log']; self.assertEqual([L[0]['by'], L[0]['act'], L[0]['name']], ['bbb', 'unban', 'ddd']); self.assertEqual({x['act'] for x in L}, {'kick', 'ban', 'unban', 'pull', 'say', 'clock', 'weather'}); self.assertTrue(all(x['by'] == 'bbb' for x in L))
        for k in A.RIGHTS: boss(do='mgr_set', id=b.uid, k=k, on=0)
        self.assertEqual([A.rights(b.uid), A.power(b, 'run'), len(do(do='who')['list'])], [[], False, 2])
        for m in (dict(do='say', text='x'), dict(do='clock', h=5), dict(do='weather', w='rain'), dict(do='kick', id=a.uid), dict(do='power', k='run', on=1)): no('Managers cannot do this', **m)
        boss(do='mgr_del', id=b.uid); self.assertEqual([A.welcome(b), b.ws.out[-1]['m']], [{}, None]); no('unknown action', do='who')
        s.ADMIN = 'ccc'; self.assertEqual(A.welcome(c), {'admin': True})   # a manager who becomes the admin

    def test_admin_can_do_it(self):
        s_ = s.ADMIN; self.addCleanup(setattr, s, 'ADMIN', s_); s.ADMIN = 'aaa'; a, b, st = self.a, self.b, self.a.st; do = lambda **m: s.act(a, {'a': 'admin', **m}); r = a.room
        do(do='money', k='money', amt=10 ** 8); self.assertEqual(st['money'], 102_000_000); do(do='money', k='money', amt=7, set=1); self.assertEqual(st['money'], 7); do(do='money', k='bank', amt=-5); self.assertEqual(st['bank'], 0)
        do(do='money', k='hasanat', amt=10 ** 12); do(do='money', k='hasanat', amt=10 ** 12); self.assertEqual(st['hasanat'], 10 ** 12); do(do='money', k='hasanat', amt=0, set=1); self.no(a, a='admin', do='money', k='stats', amt=1); self.no(a, a='admin', do='money', k='money', amt=float('inf'))
        n = len(st['vehicles']); cid = do(do='car', model='falcon_saqr', color='#7A1018')['id']; c = st['vehicles'][-1]; self.assertEqual([len(st['vehicles']), c['id'], c['color'], c['paid'], c['fuel']], [n + 1, cid, '#7a1018', 0, s.cars.tank(c)]); self.no(a, a='admin', do='car', model='tank'); self.no(a, a='admin', do='car', model='oryx_sedra', color='red')
        c['damage'] = 100; c['fuel'] = 0; do(do='fix'); self.assertEqual([c['damage'], c['fuel']], [0, s.cars.tank(c)])
        a.drove -= 1000; s.act(a, {'a': 'cuse', 'car': cid, 'km': 20, 'dmg': 50}); self.assertEqual(c['damage'], 50); do(do='power', k='car', on=1); a.drove -= 1000; s.act(a, {'a': 'cuse', 'car': cid, 'km': 20, 'dmg': 90}); self.assertEqual([c['damage'], c['fuel'], c['odo']], [0, s.cars.tank(c), 40])
        self.assertEqual(do(do='power', k='car', on=0)['adm'], {}); self.no(a, a='admin', do='power', k='everything', on=1)
        for _ in range(40):
            if len(st['vehicles']) >= s.cars.C()['maxCars']: break
            do(do='car', model='gazelle_600')
        self.no(a, a='admin', do='car', model='gazelle_600')
        self.assertEqual([do(do='place', id='homes')['n'], do(do='place', id='homes')['n'], do(do='place', id='poi43')['n']], [24, 0, 1]); self.assertEqual(do(do='place', id='shops')['n'], 23); self.assertEqual([len(st['properties']), len(st['businesses'])], [24, 24]); s.shops.settle(st, 'poi43'); self.no(a, a='admin', do='place', id='poi0')
        do(do='clothes'); self.assertEqual(set(st['wardrobe']) >= set(s.OUTFITS), True); self.assertEqual(do(do='clothes')['n'], 0)
        m = st['money']; q = do(do='mission', id=111, on=1); self.assertEqual([q['n'], st['money'] - m, st['q']['111']], [1, s.MISSIONS[111].get('money', 0), 1]); self.assertEqual(do(do='mission', id='all', on=1)['n'], 111); self.assertEqual(do(do='mission', id='all', on=1)['money'], 0); do(do='mission', id=5, on=0); self.assertEqual(len(st['q']), 111); do(do='mission', id='all', on=0); self.assertEqual(st['q'], {}); self.no(a, a='admin', do='mission', id=999, on=1)
        # clock and weather reach everybody in the session
        d = r.day(); do(do='clock', h=1200); self.assertAlmostEqual(r.game_time(), 1200, delta=1); self.assertEqual(r.day(), d); w = b.ws.out[-1]; self.assertEqual([w['t'], round(w['tm'])], ['w', 1200]); do(do='clock', h=3); self.assertEqual(r.day(), d); self.no(a, a='admin', do='clock', h=1440)
        do(do='weather', w='storm', hold=1); self.assertEqual([r.weather, b.ws.out[-1]['wx'], r.next_weather, do(do='who')['hold']], ['storm', 'storm', float('inf'), True]); do(do='weather'); self.assertEqual(r.weather, 'storm'); self.assertLess(r.next_weather, s.now() + 301); self.no(a, a='admin', do='weather', w='snow')
        # invisible: the others are told that the admin left, and newcomers do not see the admin
        k = len(b.ws.out); do(do='power', k='hide', on=1); self.assertEqual(b.ws.out[k:], [{'t': 'pleave', 'id': a.uid}]); c = player('ccc'); s.join_room(c); self.assertEqual([x['id'] for x in next(x for x in c.ws.out if x['t'] == 'room')['players']], [b.uid])
        self.assertTrue(any(x['t'] == 'pjoin' and x['id'] == c.uid for x in a.ws.out)); sent = []; b.ws.send_text = c.ws.send_text = a.ws.send_text = sent.append; s.send_world(r, s.now(), ',"x":1'); self.assertEqual(len(sent), 3); self.assertFalse([x for x in sent[1:] if '[%d,' % a.uid in x])
        do(do='power', k='hide', on=0); self.assertEqual([b.ws.out[-1]['t'], b.ws.out[-1]['id']], ['pjoin', a.uid])
        # other players
        self.assertEqual({x['name'] for x in do(do='who')['list']}, {'bbb', 'ccc'}); self.assertEqual([do(do='see', id=b.uid)[k] for k in ('name', 'money', 'here')], ['bbb', 500_000, True]); do(do='give', id=b.uid, amt=1000); self.assertEqual(b.st['money'], 501_000); self.no(a, a='admin', do='give', id=b.uid, amt=-1); self.no(a, a='admin', do='give', id=a.uid, amt=1)
        a.x, a.z = 10, 20; do(do='pull', id=b.uid); self.assertEqual([b.ws.out[-1][k] for k in ('kind', 'x', 'z')], ['pull', 10, 20]); s.join_room(c, create=True); self.no(a, a='admin', do='pull', id=c.uid)
        self.assertEqual(do(do='say', text=' <b>Salam</b> ', all=1)['n'], 3); self.assertEqual(c.ws.out[-1]['kind'], 'admin'); self.no(a, a='admin', do='say', text='  ')
        do(do='kick', id=c.uid); self.assertEqual([c.ws.out[-1]['t'], c.room], ['kick', None]); self.no(a, a='admin', do='kick', id=a.uid)
        do(do='ban', name='BBB', days=2, why='test'); self.assertEqual([b.ws.out[-1]['t'], b.room], ['kick', None]); self.assertIn('Reason: test', A_(b.uid)); self.assertEqual(A_(c.uid), ''); self.assertEqual([x['name'] for x in do(do='bans')['bans']], ['bbb']); self.no(a, a='admin', do='ban', name='aaa', days=0); self.no(a, a='admin', do='ban', name='nobody', days=0)
        s.db.w('UPDATE bans SET until=5'); self.assertEqual([A_(b.uid), do(do='bans')['bans']], ['', []]); do(do='ban', name='bbb', days=0); self.assertIn('for ever', A_(b.uid)); self.assertEqual([do(do='unban', id=b.uid)['bans'], A_(b.uid)], [[], ''])

    def test_progress_survives_restart(self):
        s.act(self.b, {'a': 'spend', 'amt': 100, 'why': 'x'}); s.flush(self.b)
        self.assertEqual(s.load_user(self.b.uid)[2]['money'], 499_900)

if __name__ == '__main__':
    unittest.main(verbosity=1)
