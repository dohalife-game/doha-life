"""Checks hosting on a computer that erases its disk. Run: python server/test_cloud.py
Starts real servers against a stand-in for the online database, then restarts and breaks things."""
import base64, http.server, json, os, secrets, socket, sqlite3, struct, subprocess, sys, tempfile, threading, time, unittest, urllib.error, urllib.request
from pathlib import Path
from cloud import Cloud, SqlError, dec, enc
from move_accounts import find_key, move

HERE = Path(__file__).resolve().parent
TOKEN = secrets.token_hex(8)

class FakeTurso(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    down = False
    timeout = None
    lose = None
    db = None
    lock = threading.Lock()
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        code, out = 200, []
        if FakeTurso.down: code = 503
        elif self.headers.get('Authorization') != 'Bearer ' + TOKEN or self.path != '/v2/pipeline': code = 401
        else:
            for r in body['requests']:
                if r['type'] == 'close': out.append({'type': 'ok', 'response': {'type': 'close'}}); continue
                try:
                    with self.lock:
                        c = self.db.execute(r['stmt']['sql'], [dec(a) for a in r['stmt']['args']])
                        rows = c.fetchall()
                    out.append({'type': 'ok', 'response': {'type': 'execute', 'result': {'rows': [[enc(v) for v in row] for row in rows], 'last_insert_rowid': str(c.lastrowid or 0)}}})
                except sqlite3.Error as e: out.append({'type': 'error', 'error': {'message': str(e)}})
        if FakeTurso.lose and FakeTurso.lose in json.dumps(body): FakeTurso.lose = None; self.close_connection = True; return
        data = json.dumps({'results': out}).encode()
        self.send_response(code); self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)

class Quiet(http.server.ThreadingHTTPServer):
    daemon_threads = True
    def handle_error(self, *a): pass  # servers are killed on purpose

class Client:
    """Minimal WebSocket player."""
    all = []
    def __init__(self, port, token):
        self.s = socket.create_connection(('127.0.0.1', port), 10); self.s.settimeout(10); self.got = b''; self.bytes = 0; Client.all.append(self)
        self.s.sendall(('GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: %s\r\n\r\n' % base64.b64encode(secrets.token_bytes(16)).decode()).encode())
        while b'\r\n\r\n' not in self.got: self.got += self.s.recv(4096)
        self.got = self.got.split(b'\r\n\r\n', 1)[1]
        self.send(t='auth', token=token)
    def send(self, **m):
        d = json.dumps(m).encode(); k = secrets.token_bytes(4)
        h = bytes([0x81, 0x80 | len(d)]) if len(d) < 126 else bytes([0x81, 0xFE]) + struct.pack('!H', len(d))
        self.s.sendall(h + k + bytes(b ^ k[i % 4] for i, b in enumerate(d)))
    def need(self, n):
        while len(self.got) < n:
            d = self.s.recv(65536)
            if not d: raise ConnectionError
            self.got += d; self.bytes += len(d)
        out, self.got = self.got[:n], self.got[n:]
        return out
    def recv(self):
        h = self.need(2); n = h[1]
        if n == 126: n = struct.unpack('!H', self.need(2))[0]
        elif n == 127: n = struct.unpack('!Q', self.need(8))[0]
        d = self.need(n)
        return json.loads(d) if h[0] & 15 == 1 else None
    def until(self, *t):
        end = time.time() + 12
        while time.time() < end:
            m = self.recv()
            if m and m['t'] in t: return m
        raise AssertionError('no ' + str(t))
    def act(self, **m):
        self.send(t='act', rid=1, **m); return self.until('r')

class Hosting(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        FakeTurso.db = sqlite3.connect(':memory:', check_same_thread=False, isolation_level=None)
        cls.web = Quiet(('127.0.0.1', 0), FakeTurso)
        threading.Thread(target=cls.web.serve_forever, daemon=True).start()
    @classmethod
    def tearDownClass(cls): cls.web.shutdown(); cls.web.server_close(); FakeTurso.db.close()
    def setUp(self): self.procs = []; self.tmps = []; FakeTurso.down = False
    def tearDown(self):
        for c in Client.all: c.s.close()
        Client.all.clear()
        for p in self.procs: p.kill(); p.communicate()
        for t in self.tmps: t.cleanup()
    def start(self, ok=True, **env):
        with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
        t = tempfile.TemporaryDirectory(ignore_cleanup_errors=True); self.tmps.append(t)  # a new, empty disk every time
        e = {**os.environ, 'HOST': '127.0.0.1', 'PORT': str(port), 'DATA_DIR': t.name, 'TURSO_DATABASE_URL': 'http://127.0.0.1:%d' % self.web.server_port, 'TURSO_AUTH_TOKEN': TOKEN, **env}
        p = subprocess.Popen([sys.executable, str(HERE / 'server.py')], env=e, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE); self.procs.append(p)
        if not ok: return p
        for _ in range(100):
            try: urllib.request.urlopen('http://127.0.0.1:%d/api/health' % port, timeout=2).close(); return p, port
            except OSError: time.sleep(0.1)
        raise AssertionError('server did not start')
    def api(self, port, what, name, pw, tok=None, **more):
        r = urllib.request.Request('http://127.0.0.1:%d/api/%s' % (port, what), json.dumps({'name': name, 'password': pw, **more}).encode(), {'Authorization': 'Bearer ' + tok} if tok else {})
        try:
            with urllib.request.urlopen(r, timeout=20) as x: return x.status, json.loads(x.read())
        except urllib.error.HTTPError as e:
            with e: return e.code, json.loads(e.read())
    def stored(self, name): return json.loads(FakeTurso.db.execute('SELECT state FROM users WHERE name=?', (name,)).fetchone()[0])
    def wait(self, f):
        for _ in range(100):
            if f(): return
            time.sleep(0.1)
        raise AssertionError('timeout')

    def test_accounts_and_private_session_survive_a_wiped_disk(self):
        p, port = self.start(); pw = secrets.token_hex(8)
        tok = self.api(port, 'register', 'amal_1', pw)[1]['token']
        self.assertEqual(self.api(port, 'register', 'AMAL_1', pw)[0], 409)
        tok2 = self.api(port, 'register', 'noor_1', pw)[1]['token']
        a, b = Client(port, tok), Client(port, tok2); a.until('welcome'); b.until('welcome')
        a.send(t='friendAdd', name='noor_1'); a.until('friends')
        a.send(t='join', create=True, name='Family'); code = a.until('room')['code']
        self.assertTrue(a.act(a='spend', amt=700, why='x')['ok'])
        a.s.close(); self.wait(lambda: self.stored('amal_1')['money'] == 4300)
        self.wait(lambda: FakeTurso.db.execute('SELECT COUNT(*) FROM sessions').fetchone()[0] == 2)
        p.kill(); p, port = self.start()
        a, b = Client(port, tok), Client(port, tok2)  # still logged in
        self.assertEqual(a.until('welcome')['st']['money'], 4300); self.assertEqual(len(a.until('friends')['sent']), 1); b.until('welcome')
        for c in (a, b): c.send(t='join', code=code, name='Family', rejoin=True)
        ra, rb = a.until('room'), b.until('room')
        self.assertEqual((ra['code'], rb['code'], rb['priv'], len(rb['players'])), (code, code, True, 1))
        self.assertEqual(self.api(port, 'login', 'amal_1', pw)[0], 200); self.assertEqual(self.api(port, 'login', 'amal_1', pw + 'x')[0], 401)

    def test_update_with_two_servers_running(self):
        _, p1 = self.start(); _, p2 = self.start(); pw = secrets.token_hex(8)  # the new one starts before the old one stops
        tok = self.api(p1, 'register', 'old_1', pw)[1]['token']; self.assertEqual(self.api(p2, 'register', 'new_1', pw)[0], 200)
        ids = [r[0] for r in FakeTurso.db.execute('SELECT id FROM users')]; self.assertEqual(len(ids), len(set(ids)))
        a = Client(p1, tok); a.until('welcome'); a.act(a='spend', amt=1000, why='x'); a.s.close()
        self.wait(lambda: self.stored('old_1')['money'] == 4000)
        a = Client(p2, tok); self.assertEqual(a.until('welcome')['st']['money'], 4000)
        self.assertEqual(self.api(p1, 'login', 'new_1', pw)[0], 200)

    def test_forgotten_password(self):
        p, port = self.start(); pw, new = secrets.token_hex(8), secrets.token_hex(8)
        r = self.api(port, 'register', 'Forget_1', pw)[1]; code, tok = r['recovery'], r['token']; self.assertRegex(code, r'^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$')
        a = Client(port, tok); self.assertTrue(a.until('welcome')['rec']); a.act(a='spend', amt=800, why='x')
        self.assertEqual(self.api(port, 'reset', 'Forget_1', new, code='ABCD-ABCD-ABCD-ABCD')[0], 401)
        self.assertEqual(self.api(port, 'reset', 'Nobody_1', new, code=code)[0], 401)
        self.assertEqual(self.api(port, 'reset', 'Forget_1', '123', code=code)[0], 400)
        self.assertNotIn(code.replace('-', ''), ''.join(map(str, FakeTurso.db.execute('SELECT * FROM recovery').fetchall())))  # only a fingerprint is kept
        st, r = self.api(port, 'reset', 'forget_1', new, code=code.lower().replace('-', ' ')); self.assertEqual((st, r['name']), (200, 'Forget_1'))
        self.assertIn('password', a.until('kick')['reason']); self.assertNotEqual(r['recovery'], code)
        self.assertEqual(self.api(port, 'reset', 'forget_1', pw, code=code)[0], 401)  # a code works once
        b = Client(port, tok); b.until('autherr')  # the old login is gone
        p.kill(); p, port = self.start()  # and all of this survives an erased disk
        self.assertEqual(self.api(port, 'login', 'forget_1', pw)[0], 401); self.assertEqual(self.api(port, 'login', 'forget_1', new)[0], 200)
        b = Client(port, r['token']); self.assertEqual(b.until('welcome')['st']['money'], 4200)
        self.assertEqual(self.api(port, 'reset', 'forget_1', pw, code=r['recovery'])[0], 200)

    def test_recovery_code_for_older_accounts(self):
        _, port = self.start(); pw = secrets.token_hex(8); tok = self.api(port, 'register', 'older_1', pw)[1]['token']
        self.wait(lambda: FakeTurso.db.execute('SELECT COUNT(*) FROM recovery WHERE uid=(SELECT id FROM users WHERE name=?)', ('older_1',)).fetchone()[0] == 1)
        FakeTurso.db.execute('DELETE FROM recovery'); _, port = self.start()  # like an account made before codes existed
        a = Client(port, tok); self.assertFalse(a.until('welcome')['rec'])
        self.assertEqual(self.api(port, 'reset', 'older_1', pw, code='')[0], 401)
        self.assertEqual(self.api(port, 'recovery', '', '', tok='x' * 40)[0], 401)
        st, r = self.api(port, 'recovery', '', '', tok=tok); self.assertEqual(st, 200)  # the first code needs no password
        self.assertEqual(self.api(port, 'recovery', '', 'wrong', tok=tok)[0], 403); st, r2 = self.api(port, 'recovery', '', pw, tok=tok); self.assertEqual(st, 200)
        self.assertEqual(self.api(port, 'reset', 'older_1', pw, code=r['recovery'])[0], 401)

    def test_code_made_by_the_owner(self):
        _, port = self.start(); pw = secrets.token_hex(8); self.api(port, 'register', 'lostall_1', secrets.token_hex(8)); time.sleep(2.5)
        give = lambda c, t: FakeTurso.db.execute("INSERT OR REPLACE INTO recovery (uid, h, t) SELECT id, 'once:' || ?, ? FROM users WHERE name = 'lostall_1'", (c, t))
        give('short', time.time()); self.assertEqual(self.api(port, 'reset', 'lostall_1', pw, code='short')[0], 401)
        give('palm tree 2026', time.time() - 4 * 86400); self.assertEqual(self.api(port, 'reset', 'lostall_1', pw, code='palm tree 2026')[0], 401)
        give('palm tree 2026', time.time()); self.assertEqual(self.api(port, 'reset', 'lostall_1', pw, code='Palm-Tree-2026')[0], 200)
        self.assertEqual(self.api(port, 'reset', 'lostall_1', pw, code='Palm-Tree-2026')[0], 401); self.assertEqual(self.api(port, 'login', 'lostall_1', pw)[0], 200)

    def test_no_password_change_while_the_database_is_away(self):
        _, port = self.start(); pw = secrets.token_hex(8); code = self.api(port, 'register', 'away_1', pw)[1]['recovery']; time.sleep(2.5)
        FakeTurso.down = True; self.assertEqual(self.api(port, 'reset', 'away_1', 'another-one', code=code)[0], 503); FakeTurso.down = False
        self.assertEqual(self.api(port, 'login', 'away_1', pw)[0], 200)

    def test_database_outage(self):
        p, port = self.start(); pw = secrets.token_hex(8)
        tok = self.api(port, 'register', 'out_1', pw)[1]['token']; a = Client(port, tok); a.until('welcome')
        FakeTurso.down = True
        self.assertTrue(a.act(a='spend', amt=500, why='x')['ok']); a.s.close()
        self.assertEqual(self.api(port, 'register', 'out_2', pw)[0], 503)
        a = Client(port, tok); self.assertEqual(a.until('welcome')['st']['money'], 4500)  # play goes on
        a.s.close(); FakeTurso.down = False
        self.wait(lambda: self.stored('out_1')['money'] == 4500)

    def test_refuses_to_start_without_accounts(self):
        FakeTurso.down = True; q = self.start(ok=False); self.assertNotEqual(q.wait(40), 0)
        q = self.start(ok=False, RENDER='true', TURSO_DATABASE_URL='', TURSO_AUTH_TOKEN=''); self.assertNotEqual(q.wait(20), 0)

    def test_values_survive_the_trip(self):
        c = Cloud('http://127.0.0.1:%d' % self.web.server_port, TOKEN)
        v = (None, 5, -2 ** 53, 1.5, 'مرحبا 🚗', b'\x00\xff\x01')
        self.assertEqual(c.run([('SELECT ?,?,?,?,?,?', v)])[0][0][0], v)
        with self.assertRaises(SqlError): c.run([('SELECT * FROM nothing', ())])
        with self.assertRaises(ValueError): Cloud('http://example.com', 'x')
        c.conn.close(); c.pool.shutdown()

    def test_moving_the_accounts_from_this_computer(self):
        p, port = self.start(TURSO_DATABASE_URL='', TURSO_AUTH_TOKEN=''); pw = secrets.token_hex(8)
        a = Client(port, self.api(port, 'register', 'home_1', pw)[1]['token']); a.until('welcome'); self.api(port, 'register', 'home_2', pw)
        a.send(t='friendAdd', name='home_2'); a.until('friends'); a.until('friends')
        a.act(a='spend', amt=300, why='x'); a.s.close(); time.sleep(1)
        for t in ('users', 'sessions', 'friends', 'partners', 'recovery'): FakeTurso.db.execute('DROP TABLE IF EXISTS ' + t)
        c = Cloud('http://127.0.0.1:%d' % self.web.server_port, TOKEN); src = Path(self.tmps[-1].name) / 'doha.db'
        self.assertEqual(move(src, c), {'users': 2, 'friends': 1, 'partners': 0})
        with self.assertRaises(SystemExit): move(src, c)  # never twice
        c.conn.close(); c.pool.shutdown()
        _, port = self.start(); code, r = self.api(port, 'login', 'home_1', pw); self.assertEqual(code, 200)  # same password
        b = Client(port, r['token']); self.assertEqual(b.until('welcome')['st']['money'], 4700)
        self.assertEqual(self.api(port, 'register', 'home_3', pw)[0], 200)

    def test_finding_the_key_in_copied_text(self):
        k = 'eyJ' + 'a1' * 10 + '.eyJ' + 'b_' * 30 + '.' + 'c-9' * 25
        for text in (k, k + k, k + k + k, '\x16' + k, '\x1b[200~' + k + '\x1b[201~', '  "' + k + '"\r\n'): self.assertEqual(find_key(text), k)
        for text in ('', None, '\x16', 'hello', 'libsql://doha.turso.io', k.rsplit('.', 1)[0]): self.assertIsNone(find_key(text))

    def test_database_that_closes_quiet_connections(self):
        FakeTurso.timeout = 4  # like the real one
        try:
            _, port = self.start(); pw = secrets.token_hex(8); self.assertEqual(self.api(port, 'register', 'idle_0', pw)[0], 200)
            time.sleep(6); self.assertEqual(self.api(port, 'register', 'idle_1', pw)[0], 200)
        finally: FakeTurso.timeout = None

    def test_answer_lost_while_registering(self):
        _, port = self.start(); pw = secrets.token_hex(8); FakeTurso.lose = 'INSERT INTO users'
        self.assertEqual(self.api(port, 'register', 'lost_1', pw)[0], 200); self.assertIsNone(FakeTurso.lose)  # stored once, answer never came
        self.assertEqual(FakeTurso.db.execute("SELECT COUNT(*) FROM users WHERE name='lost_1'").fetchone()[0], 1)
        self.assertEqual(self.api(port, 'login', 'lost_1', pw)[0], 200); self.assertEqual(self.api(port, 'register', 'lost_1', pw)[0], 409)

    def test_map_address(self):
        _, port = self.start(MAP_BASE='https://example.test/m/')
        with urllib.request.urlopen('http://127.0.0.1:%d/' % port) as r: self.assertIn(b'name="map-base" content="https://example.test/m/"', r.read())

    def test_traffic_is_small_and_movement_arrives(self):
        _, port = self.start(); pw = secrets.token_hex(8); cs = []
        for i in range(4):
            c = Client(port, self.api(port, 'register', 'tr_%d' % i, pw)[1]['token']); c.until('welcome'); c.send(t='join', code='public'); c.until('room'); cs.append(c)
        def seen(c, secs):
            n = {}; end = time.time() + secs; c.bytes = 0
            while time.time() < end:
                m = c.recv()
                for e in (m or {}).get('p', []) if m and m['t'] == 'w' else []: n[e[0]] = n.get(e[0], 0) + 1
            return n, c.bytes / secs
        for i, c in enumerate(cs): c.send(t='s', p=[[0, 0, 0], [50, 0, 0], [60, 0, 0], [5000, 0, 0]][i], y=0, a='move', sp=0, v=0, i=None, rd=0)
        time.sleep(0.5); seen(cs[0], 1); still = seen(cs[0], 3)[1]
        stop = []
        def move():
            x = 0
            while not stop:
                x += 0.3
                cs[1].send(t='s', p=[50 + x, 0, 0], y=0, a='move', sp=3, v=0, i=None, rd=0); cs[3].send(t='s', p=[5000 + x, 0, 0], y=0, a='move', sp=3, v=0, i=None, rd=0); time.sleep(0.05)
        th = threading.Thread(target=move); th.start(); n, rate = seen(cs[0], 5); stop.append(1); th.join()
        counts = sorted(n.values()); print('  standing: %d bytes/s, one near + one far moving: %d bytes/s, updates in 5 s: %s' % (still, rate, counts))
        self.assertLess(still, 120); self.assertGreaterEqual(counts[-1], 35); self.assertTrue(any(3 <= k <= 7 for k in counts))

if __name__ == '__main__':
    unittest.main(verbosity=1)
