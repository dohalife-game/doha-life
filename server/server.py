#!/usr/bin/env python3
"""Doha Life multiplayer server.

One process serves the game files, the account API and the real-time WebSocket sessions.
Uses only the Python standard library (3.9+): asyncio, sqlite3, hashlib.

The server owns every number that matters (money, bank, Hasanat, cars, properties, businesses,
missions). Browsers can only *request* actions; each request is checked against the price list
(data/catalog.json), the mission table (data/missions.json), reward caps, rate limits and the
player's last reported position before anything changes.

Environment variables:
  PORT          listening port (default 8765)
  HOST          bind address (default 127.0.0.1 = this computer only; hosting uses 0.0.0.0)
  DATA_DIR      folder for the SQLite database (default ./server_data next to the project)
  TRUST_PROXY   1 = use X-Forwarded-For for client IPs (set this behind a hosting proxy),
                or the name of the header the host sets, such as fly-client-ip
  TURSO_DATABASE_URL, TURSO_AUTH_TOKEN   keep accounts in this online database (for hosts that erase
                their disk). DATA_DIR then only holds a working copy.
  ADMIN         name of the one game account that may do anything (admin.py). Empty = nobody.
  MAP_BASE      address the browser loads data/map from. On Render the public GitHub copy is used.
"""
import asyncio, base64, gzip, hashlib, hmac, html, json, math, os, random, re, secrets, signal, sqlite3, struct, sys, time, zlib
from pathlib import Path
from urllib.parse import urlsplit, unquote
from cloud import Cloud, CloudError, SqlError, SCHEMA
import life

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get('DATA_DIR', ROOT / 'server_data'))
PORT = int(os.environ.get('PORT', '8765'))
HOST = os.environ.get('HOST', '127.0.0.1')
TRUST_PROXY = os.environ.get('TRUST_PROXY', '0').lower()
MAP_BASE = os.environ.get('MAP_BASE', '')
ADMIN = os.environ.get('ADMIN', '').strip()
if not MAP_BASE and re.fullmatch(r'[\w.-]+/[\w.-]+', os.environ.get('RENDER_GIT_REPO_SLUG', '')) and re.fullmatch(r'[0-9a-f]{7,40}', os.environ.get('RENDER_GIT_COMMIT', '')):
    MAP_BASE = 'https://cdn.jsdelivr.net/gh/%s@%s/data/map/' % (os.environ['RENDER_GIT_REPO_SLUG'], os.environ['RENDER_GIT_COMMIT'])
MAX_MSG = 64 * 1024
ROOM_MAX = 20
TICK = 0.1

def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)

# ------------------------------------------------------------------ game data
CAT = json.loads((ROOT / 'data' / 'catalog.json').read_text(encoding='utf-8'))
MIS = json.loads((ROOT / 'data' / 'missions.json').read_text(encoding='utf-8'))
POIS = {}
for row in CAT['pois']:
    pid, typ, name, x, z = row[:5]
    extra = row[5] if len(row) > 5 else {}
    POIS[pid] = dict(id=pid, type=typ, name=name, x=x, z=z, **extra)
for q in CAT.get('more', []):  # homes, shops and fuel stations added later (tools/more_places.py)
    POIS[q['id']] = dict(q)
life.setup(globals())
import cars  # vehicle ownership; adds its actions to life.ACTIONS
import biz as shops  # businesses
import social  # messages, groups, events
import goals  # challenges, charity campaigns, Ramadan and Eid dates
import admin  # the one account that may do anything
import school  # the school (real teachers and students) and voice chat
school.init(POIS, str(DATA_DIR))
LANDMARKS = {r[0]: dict(id=r[0], name=r[1], x=r[2], z=r[3]) for r in CAT['landmarks']}
HIDDEN = [dict(name=r[0], x=r[1], z=r[2]) for r in CAT['hidden']]
CARS, CAR_TYPES, OUTFITS, FURN, GOODS, BIZ = CAT['cars'], CAT['carTypes'], CAT['outfits'], CAT['furniture'], CAT['goods'], CAT['business']
MISSIONS = {m['id']: m for m in MIS['list']}
TUNE_OPT = {'rims': r'(classic|sport|mesh|deep|multi|turbine|cross)\|#[0-9a-f]{6}', 'tint': r'none|light|dark|black', 'cabin': r'#[0-9a-f]{6}', 'plate': r'[0-9]{1,6}', 'finish': r'[a-z]{4,9}'}
ACTIVITIES = MIS['activities']
HEX = re.compile(r'^#[0-9a-fA-F]{6}$')
NAME_RE = re.compile(r'^[A-Za-z0-9_]{3,16}$')

# reward rules ---------------------------------------------------------------
EARN = {  # key: (max per event, max per 10 minutes)
    'fare': (1500, 12000), 'shift': (1000, 6000), 'gift': (150, 450), 'misc': (500, 2000),
}
DEED = {  # category: (max points per event, max events per hour)
    'greeting': (1, 40), 'prayer': (27, 14), 'fasting': (70, 8), 'kindness': (20, 12), 'charity': (25, 12),
    'feeding': (35, 12), 'helping': (70, 10), 'honesty': (60, 8), 'cleaning': (2, 80), 'elderly': (40, 10),
    'neighbours': (30, 10), 'volunteering': (60, 6), 'quran': (5, 20), 'mosque': (15, 6), 'learning': (10, 4),
}
SPEND_DEED_CATS = {'charity', 'mosque', 'fairness', 'neighbours', 'feeding', 'kindness'}
QUIET_DEEDS = {'greeting', 'cleaning', 'prayer', 'quran', 'mission', 'goal'}  # not counted for "10 good deeds"
PROTECTED = ['money', 'bank', 'hasanat', 'vehicles', 'properties', 'businesses', 'bizData', 'wardrobe', 'furniture',
             'goods', 'missions', 'q', 'photos', 'hidden', 'visited', 'stats', 'deeds', 'transactions', 'homes', 'goals']
LAZY = {'homes', 'vehicles', 'bizData'}  # bigger parts the browser never changes by itself: only sent when they changed
SOFT = {'phone', 'look', 'presets', 'outfits', 'mapv', 'pos', 'carPos', 'activeCar', 'home', 'inventory', 'settings', 'day', 'prayed', 'fasting', 'tutorial',
        'greetDay', 'greetN', 'cleanDay', 'visitDay', 'learnDay', 'appts', 'rx', 'leftDay', 'majlisDay', 'taxiTaken', 'created', 'health', 'stamina'}

def new_state():
    return {
        'money': 5000, 'bank': 0, 'hasanat': 0,
        'vehicles': [{'id': 'car1', 'model': 'oryx_sedra', 'color': '#f4f4f2', 'damage': 0}], 'activeCar': 'car1',
        'properties': [], 'businesses': [], 'bizData': {}, 'wardrobe': ['thobe:#f7f7f2', 'head:ghutra'], 'furniture': {}, 'homes': {},
        'goods': {}, 'missions': {'done': {}, 'progress': {}}, 'q': {}, 'photos': [], 'hidden': [], 'visited': [],
        'stats': {'earned': 0, 'spent': 0, 'charity': 0, 'distance': 0, 'deliveries': 0, 'fares': 0, 'tradeProfit': 0,
                  'carsBought': 0, 'deedsN': 0, 'tuned': 0, 'mpDone': 0, 'mpHelp': 0, 'shifts': 0},
        'deeds': [], 'transactions': [], 'goals': {}, 'created': False, 'day': 1,
        '_t': {},  # server-only timers
    }

def dist(ax, az, bx, bz):
    return math.hypot(ax - bx, az - bz)

def now():
    return time.time()

# ------------------------------------------------------------------ database
class DB:
    def __init__(self, path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.c = sqlite3.connect(str(path), isolation_level=None, check_same_thread=False)
        self.c.execute('PRAGMA journal_mode=WAL')
        for s in SCHEMA:
            self.c.execute(s)

    def q(self, sql, *a):
        return self.c.execute(sql, a).fetchall()

    def one(self, sql, *a):
        r = self.c.execute(sql, a).fetchone()
        return r

    def w(self, sql, *a, key=None):
        """A change that must also reach the online database."""
        self.c.execute(sql, a)
        if cloud:
            cloud.put(sql, a, key)

db = None
cloud = None
STOPPING = False
SAVES = {}  # uid -> number of local saves, to notice a save that happened while the online copy was being read

TABLES = [('users', 'id, name, pw, salt, created, state'), ('sessions', 'th, uid, exp'), ('friends', 'a, b, st'), ('partners', 'biz, owner, uid'), ('recovery', 'uid, h, t'),
          ('msgs', 'id, chat, uid, text'), ('seen', 'uid, chat, t'), ('groups', 'id, name, owner, icon'), ('gmembers', 'gid, uid, st'), ('events', 'id, owner, t, data'), ('going', 'eid, uid, st'), ('gives', 'w, uid, amt'), ('bans', 'uid, until, why'),
          ('managers', 'uid, t, rights'), ('mlog', 'id, uid, act, tid, x, note')]

def put_rows(table, cols, rows):
    db.c.executemany('INSERT OR REPLACE INTO %s (%s) VALUES (%s)' % (table, cols, ','.join('?' * len(cols.split(',')))), rows)

def load_all():
    """Fill the empty working copy from the online database."""
    cloud.setup()
    for table, cols in TABLES:
        last, n = 0, 0
        while True:
            rows = cloud.run([('SELECT rowid, %s FROM %s WHERE rowid > ? ORDER BY rowid LIMIT 200' % (cols, table), (last,))], tries=6)[0][0]
            put_rows(table, cols, [r[1:] for r in rows])
            n += len(rows)
            if len(rows) < 200:
                break
            last = rows[-1][0]
        log('loaded %d %s' % (n, table))

async def pull(uid=None, name=None):
    """Read one player again before login: another copy of the server may have saved them during an update."""
    if not cloud or (uid and uid in ONLINE):
        return
    if not await cloud.drain(5):
        return  # our own copy is newer
    before = dict(SAVES)
    top = db.one('SELECT COALESCE(MAX(id), 0) FROM users')[0]
    cols = TABLES[0][1]
    try:
        res = await cloud.arun([
            ('SELECT %s FROM users WHERE id=?' % cols, (uid,)) if uid else ('SELECT %s FROM users WHERE name=?' % cols, (name,)),
            ('SELECT %s FROM users WHERE id>? LIMIT 200' % cols, (top,)),
            ('SELECT a, b, st FROM friends WHERE a=? OR b=?', (uid or 0, uid or 0)),
            ('SELECT biz, owner, uid FROM partners WHERE owner=? OR uid=?', (uid or 0, uid or 0)),
            ('SELECT uid, h, t FROM recovery WHERE uid=?', (uid or 0,))])
    except (CloudError, SqlError) as e:
        log('could not refresh a player:', e)
        return
    for row in res[0][0] + res[1][0]:
        u = row[0]
        if u not in ONLINE and SAVES.get(u) == before.get(u):
            put_rows('users', cols, [row])
    if uid and not cloud.queue:
        db.q('DELETE FROM friends WHERE a=? OR b=?', uid, uid)
        put_rows('friends', 'a, b, st', res[2][0])
        put_rows('partners', 'biz, owner, uid', res[3][0])
        put_rows('recovery', 'uid, h, t', res[4][0])

async def cloud_register(row):
    """Store a new account once, also when the connection breaks before the answer arrives. Returns its id."""
    for last in (False, True):
        try:
            return (await cloud.arun([('INSERT INTO users (name, pw, salt, created, state) VALUES (?,?,?,?,?)', row)], 1))[0][1]
        except CloudError:
            if last:
                raise
        except SqlError:  # name taken: by someone else, or by our own first try (the random salt tells)
            mine = (await cloud.arun([('SELECT id FROM users WHERE name=? AND salt=?', (row[0], row[2]))]))[0][0]
            if not mine:
                raise
            return mine[0][0]

async def find_session(tok):
    uid = uid_for_token(tok)
    if uid or not cloud or not isinstance(tok, str) or len(tok) > 100:
        return uid
    try:
        put_rows('sessions', 'th, uid, exp', (await cloud.arun([('SELECT th, uid, exp FROM sessions WHERE th=?', (tok_hash(tok),))]))[0][0])
    except (CloudError, SqlError) as e:
        log('could not check a login:', e)
        raise ConnectionError('database')  # the browser tries again; its login must not be thrown away
    return uid_for_token(tok)

def hash_pw(pw, salt):
    return hashlib.pbkdf2_hmac('sha256', pw.encode('utf-8'), salt, 200_000)

def tok_hash(tok):
    return hashlib.sha256(tok.encode()).hexdigest()

def new_session(uid):
    tok = secrets.token_urlsafe(32)
    db.w('INSERT INTO sessions (th, uid, exp) VALUES (?,?,?)', tok_hash(tok), uid, int(now()) + 30 * 86400)
    return tok

def uid_for_token(tok):
    if not isinstance(tok, str) or len(tok) > 100:
        return None
    r = db.one('SELECT uid, exp FROM sessions WHERE th=?', tok_hash(tok))
    if not r or r[1] < now():
        return None
    return r[0]

def load_user(uid):
    r = db.one('SELECT id, name, state FROM users WHERE id=?', uid)
    if not r:
        return None
    st = new_state()
    try:
        st.update(json.loads(r[2]))
    except Exception:
        pass
    for k, v in new_state()['stats'].items():
        st['stats'].setdefault(k, v)
    st.setdefault('_t', {})
    return r[0], r[1], st

def save_user(uid, st):
    SAVES[uid] = SAVES.get(uid, 0) + 1
    db.w('UPDATE users SET state=? WHERE id=?', json.dumps(st, separators=(',', ':')), uid, key='state:%d' % uid)

def name_of(uid):
    r = db.one('SELECT name FROM users WHERE id=?', uid)
    return r[0] if r else '?'

# ------------------------------------------------------------------ forgotten passwords
# Every player gets a recovery code. Only its fingerprint is stored, so nobody can read it from the database.
RECOVERY_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'  # no 0/O or 1/I/L

def plain_code(c):
    return re.sub(r'[^A-Z0-9]', '', str(c)[:80].upper())

def code_hash(c):
    return hashlib.sha256(('doha-life-recovery:' + plain_code(c)).encode()).hexdigest()

def recovery_code():
    s = ''.join(secrets.choice(RECOVERY_CHARS) for _ in range(16))
    return '-'.join(s[i:i + 4] for i in range(0, 16, 4))

def give_code(uid):
    code = recovery_code()
    db.w('INSERT OR REPLACE INTO recovery (uid, h, t) VALUES (?,?,?)', uid, code_hash(code), int(now()), key='recovery:%d' % uid)
    return code

def has_code(uid):
    return bool(db.one('SELECT 1 FROM recovery WHERE uid=?', uid))

def code_ok(name, h, t, code):
    if h.startswith('once:'):  # typed into the database by the owner of the game for someone who lost everything (see README)
        mine = plain_code(h[5:])
        b = OWNER_CODE_TRIES.setdefault(name.lower(), Bucket(5 / 3600, 5))
        return b.take() and len(mine) >= 8 and now() - t < 3 * 86400 and hmac.compare_digest(mine, plain_code(code))
    return hmac.compare_digest(h, code_hash(code))

OWNER_CODE_TRIES = {}

async def reset_password(data, writer, ip):
    name, pw, code = str(data.get('name', '')).strip()[:40], str(data.get('password', '')), data.get('code', '')
    if not 6 <= len(pw) <= 128:
        jresp(writer, 400, {'error': 'The new password must be 6–128 characters.'})
        return
    later = {'error': 'The game cannot change passwords right now. Please try again in a minute.'}
    try:
        if cloud:  # always compare with the online database: another copy of the server may have changed something
            if not await cloud.drain(6):
                jresp(writer, 503, later)
                return
            res = await cloud.arun([('SELECT %s FROM users WHERE name=?' % TABLES[0][1], (name,)),
                                    ('SELECT uid, h, t FROM recovery WHERE uid=(SELECT id FROM users WHERE name=?)', (name,))])
            user, rec = (res[0][0] or [None])[0], (res[1][0] or [None])[0]
            if user and not db.one('SELECT 1 FROM users WHERE id=?', user[0]):
                put_rows('users', TABLES[0][1], [user])
            user = user and user[:2]
        else:
            user = db.one('SELECT id, name FROM users WHERE name=?', name)
            rec = user and db.one('SELECT uid, h, t FROM recovery WHERE uid=?', user[0])
        if not user or not rec or not code_ok(user[1], rec[1], rec[2], code):
            jresp(writer, 401, {'error': 'That username and recovery code do not match.'})
            return
        uid, name, salt, fresh = user[0], user[1], secrets.token_bytes(16), recovery_code()
        h = await asyncio.get_running_loop().run_in_executor(None, hash_pw, pw, salt)
        steps = [('UPDATE users SET pw=?, salt=? WHERE id=?', (h, salt, uid)), ('DELETE FROM sessions WHERE uid=?', (uid,)),  # every old login ends
                 ('INSERT OR REPLACE INTO recovery (uid, h, t) VALUES (?,?,?)', (uid, code_hash(fresh), int(now())))]
        if cloud:
            await cloud.arun(steps)
    except (CloudError, SqlError) as e:
        log('password reset failed:', e)
        jresp(writer, 503, later)
        return
    for sql, a in steps:
        db.q(sql, *a)
    old = ONLINE.get(uid)
    if old:
        old.ws.send({'t': 'kick', 'reason': 'The password of this account was changed. Please log in again.'})
        leave_room(old)
        flush(old)
        old.ws.close()
    log('password reset', name, ip)
    jresp(writer, 200, {'token': new_session(uid), 'name': name, 'recovery': fresh})

async def replace_code(data, headers, writer):
    """A logged-in player asks for a recovery code. Replacing an existing one needs the password."""
    auth = headers.get('authorization', '')
    try:
        uid = await find_session(auth[7:]) if auth.startswith('Bearer ') else None
    except ConnectionError:
        jresp(writer, 503, {'error': 'Please try again in a minute.'})
        return
    if not uid:
        jresp(writer, 401, {'error': 'Please log in again.'})
        return
    if has_code(uid):
        pw, salt = db.one('SELECT pw, salt FROM users WHERE id=?', uid)
        h = await asyncio.get_running_loop().run_in_executor(None, hash_pw, str(data.get('password', ''))[:128], salt)
        if not hmac.compare_digest(h, pw):
            jresp(writer, 403, {'error': 'That password is not right.'})
            return
    jresp(writer, 200, {'recovery': give_code(uid)})

# ------------------------------------------------------------------ rate limiting
class Bucket:
    def __init__(self, rate, burst):
        self.rate, self.burst, self.tokens, self.t = rate, burst, burst, now()

    def take(self, n=1):
        t = now()
        self.tokens = min(self.burst, self.tokens + (t - self.t) * self.rate)
        self.t = t
        if self.tokens >= n:
            self.tokens -= n
            return True
        return False

AUTH_BUCKETS = {}

def auth_allowed(ip):
    b = AUTH_BUCKETS.get(ip)
    if not b:
        b = AUTH_BUCKETS[ip] = Bucket(8 / 60, 8)
    if len(AUTH_BUCKETS) > 5000:
        AUTH_BUCKETS.clear()
    return b.take()

def window_sum(st, key, span, add=None):
    """Sum of values recorded under key within the last span seconds; optionally record add."""
    w = st['_t'].setdefault('w:' + key, [])
    t = now()
    w[:] = [e for e in w if t - e[0] < span]
    total = sum(e[1] for e in w)
    if add is not None:
        w.append([t, add])
    return total

# ------------------------------------------------------------------ chat filter
BAD = ['fuck', 'shit', 'bitch', 'cunt', 'dick', 'pussy', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'porn', 'sex', 'casino', 'bet365', 'alcohol', 'beer', 'vodka', 'whisky']
BAD_RE = re.compile('|'.join(re.escape(w) for w in BAD), re.I)

def clean_text(s, n=160):
    s = ''.join(ch for ch in str(s) if ch.isprintable())[:n].strip()
    return BAD_RE.sub(lambda m: '*' * len(m.group(0)), s)

# ------------------------------------------------------------------ websocket helpers
GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

def ws_frame(payload, op=1):
    n = len(payload)
    if n < 126:
        h = bytes([0x80 | op, n])
    elif n < 65536:
        h = bytes([0x80 | op, 126]) + struct.pack('!H', n)
    else:
        h = bytes([0x80 | op, 127]) + struct.pack('!Q', n)
    return h + payload

def unmask(data, mask):
    n = len(data)
    if not n:
        return data
    m = (mask * (n // 4 + 1))[:n]
    return (int.from_bytes(data, 'little') ^ int.from_bytes(m, 'little')).to_bytes(n, 'little')

class WS:
    def __init__(self, reader, writer):
        self.r, self.w = reader, writer
        self.q = asyncio.Queue(maxsize=600)
        self.closed = False
        self.task = asyncio.ensure_future(self._sender())

    async def _sender(self):
        try:
            while True:
                data = await self.q.get()
                if data is None:
                    break
                self.w.write(data)
                await self.w.drain()
        except Exception:
            pass
        finally:
            self.closed = True
            try:
                self.w.close()
            except Exception:
                pass

    def send(self, obj):
        self.send_text(json.dumps(obj, separators=(',', ':')))

    def send_text(self, text):
        if self.closed:
            return
        try:
            self.q.put_nowait(ws_frame(text.encode()))
        except asyncio.QueueFull:
            self.close()

    def close(self):
        if self.closed:
            return
        self.closed = True
        try:
            self.q.put_nowait(ws_frame(b'', 8))
            self.q.put_nowait(None)
        except asyncio.QueueFull:
            try:
                self.w.close()
            except Exception:
                pass

    async def recv(self):
        buf = b''
        while True:
            h = await self.r.readexactly(2)
            fin, op, masked, n = h[0] & 0x80, h[0] & 0x0F, h[1] & 0x80, h[1] & 0x7F
            if n == 126:
                n = struct.unpack('!H', await self.r.readexactly(2))[0]
            elif n == 127:
                n = struct.unpack('!Q', await self.r.readexactly(8))[0]
            if n > MAX_MSG:
                raise ValueError('message too large')
            mask = await self.r.readexactly(4) if masked else None
            data = await self.r.readexactly(n) if n else b''
            if mask:
                data = unmask(data, mask)
            if op == 8:
                return None
            if op == 9:
                try:
                    self.q.put_nowait(ws_frame(data, 10))
                except asyncio.QueueFull:
                    pass
                continue
            if op == 10:
                continue
            buf += data
            if len(buf) > MAX_MSG:
                raise ValueError('message too large')
            if fin:
                return buf.decode('utf-8', 'replace')

# ------------------------------------------------------------------ rooms & players
CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
WEATHERS = [('clear', 44), ('hazy', 18), ('cloudy', 14), ('rain', 10), ('storm', 4), ('sandstorm', 6), ('fog', 4)]

class Room:
    def __init__(self, code, name, private, owner=None):
        self.code, self.name, self.private, self.owner = code, name, private, owner
        self.players = {}
        self.t0 = now()
        self.time0 = 8 * 60 + 30
        self.weather = 'clear'
        self.next_weather = now() + random.uniform(240, 480)
        self.empty_since = None
        self.tick = 0

    def game_time(self):
        return (self.time0 + (now() - self.t0)) % 1440

    def day(self):
        return int((self.time0 + (now() - self.t0)) // 1440) + 1

    def info(self):
        return {'code': self.code, 'name': self.name, 'priv': self.private, 'n': len(self.players), 'owner': self.owner}

    def broadcast(self, obj, skip=None):
        for p in list(self.players.values()):
            if p is not skip:
                p.ws.send(obj)

ROOMS = {}
ONLINE = {}  # uid -> Player

def new_code():
    while True:
        c = ''.join(secrets.choice(CODE_CHARS) for _ in range(6))
        if c not in ROOMS:
            return c

def public_room():
    pubs = sorted((r for r in ROOMS.values() if not r.private), key=lambda r: r.code)
    for r in pubs:
        if len(r.players) < ROOM_MAX:
            return r
    n = len(pubs) + 1
    code = 'DOHA%d' % n
    while code in ROOMS:
        n += 1
        code = 'DOHA%d' % n
    r = ROOMS[code] = Room(code, 'Public Doha #%d' % n, False)
    return r

class Player:
    def __init__(self, ws, uid, name, st):
        self.ws, self.uid, self.name, self.st = ws, uid, name, st
        self.room = None
        self.x = st.get('pos', {}).get('x', 622) if isinstance(st.get('pos'), dict) else 0
        self.z = st.get('pos', {}).get('z', 330) if isinstance(st.get('pos'), dict) else 0
        self.y = 0
        self.yaw = 0
        self.anim, self.sp, self.veh, self.inside, self.ride = 'move', 0, 0, None, 0
        self.mstart = {}
        self.bucket = Bucket(30, 60)
        self.chat_bucket = Bucket(1.2, 5)
        self.school_bucket = Bucket(3, 10)
        self.rtc_bucket = Bucket(20, 80)
        self.voice, self.last_report = [False, False], 0
        self.dirty = False
        self.last_s = now()
        self.biz_inv = {}
        self.ride_req = {}
        self.helped = {}
        self.seen, self.seen_room = {}, None
        self.place, self.sent = None, {}  # place: the building, for homes with the owner (poi7#12)
        self.grants, self.invites, self.knocks, self.rang = {}, {}, {}, {}
        self.drove, self.car_offers, self.served = now(), {}, 0
        for c in st.get('vehicles', []):
            cars.fill_in(c, name)

    def eff(self):
        if self.inside and self.inside in POIS:
            p = POIS[self.inside]
            return p['x'], p['z']
        return self.x, self.z

    def public(self):
        return {'id': self.uid, 'name': self.name, 'look': self.st.get('look') or {}}

    def snap(self):
        out = {}
        for k in PROTECTED:
            v = self.st.get(k)
            if k in LAZY:
                h = hash(json.dumps(v))
                if self.sent.get(k) == h:
                    continue
                self.sent[k] = h
            out[k] = v
        out['partners'] = partners_of(self.uid)
        return out

    def push(self):
        self.ws.send({'t': 'p', 'p': self.snap()})

def partners_of(uid):
    rows = db.q('SELECT biz, owner, uid FROM partners WHERE owner=? OR uid=?', uid, uid)
    return [{'biz': b, 'owner': o, 'uid': u, 'ownerName': name_of(o), 'partnerName': name_of(u)} for b, o, u in rows]

def tx(st, amount, reason):
    st['transactions'].insert(0, {'d': st.get('day', 1), 'a': int(amount), 'r': str(reason)[:60]})
    del st['transactions'][60:]

def add_deed(st, pts, text, cat):
    st['hasanat'] += pts
    st['deeds'].insert(0, {'d': st.get('day', 1), 'text': clean_text(text, 90), 'h': pts, 'cat': cat})
    del st['deeds'][80:]
    if cat not in QUIET_DEEDS:
        st['stats']['deedsN'] = st['stats'].get('deedsN', 0) + 1
    goals.deed(st, cat)

def pay_from_funds(st, price):
    if st['money'] + st['bank'] < price:
        return False
    cash = min(st['money'], price)
    st['money'] -= cash
    st['bank'] -= price - cash
    st['stats']['spent'] += price
    return True

def goods_price(key, market):
    period = int(now() // 1200)
    rng = random.Random(period * 97 + len(key) * 13 + (5 if market == 'pearl' else 1))
    k = 0.8 + rng.random() * 0.25 if market == 'souq' else 1.05 + rng.random() * 0.35
    return round(GOODS[key] * k)

def biz_income(pid, data):
    b = POIS[pid].get('biz')
    if not b:
        return 0
    staff = data.get('staff', 0) if data else 0
    level = data.get('level', 1) if data else 1
    return b[1] * (1 + BIZ['staffBonus'] * staff) * (1 + BIZ['levelBonus'] * (level - 1))

# ------------------------------------------------------------------ requirements
def req_progress(p, req):
    """Returns (ok, fraction)."""
    st = p.st
    fr = []
    for k, v in (req or {}).items():
        have = 0
        if k == 'biz': have = len(st['businesses'])
        elif k == 'bizType':
            have = 1 if any((POIS[b].get('bizType') or POIS[b]['type']) == v for b in st['businesses'] if b in POIS) else 0
            v = 1
        elif k == 'propKind':
            have = 1 if any(POIS[x].get('kind') == v for x in st['properties'] if x in POIS) else 0
            v = 1
        elif k == 'propPrice':
            have = max([POIS[x].get('price', 0) for x in st['properties'] if x in POIS] or [0])
        elif k == 'earned': have = st['stats'].get('earned', 0)
        elif k == 'wealth': have = st['money'] + st['bank']
        elif k == 'carsBought': have = st['stats'].get('carsBought', 0)
        elif k == 'carType':
            have = 1 if any(CAR_TYPES.get(c['model']) == v for c in st['vehicles']) else 0
            v = 1
        elif k == 'cars': have = len(st['vehicles'])
        elif k == 'staff': have = max([d.get('staff', 0) for d in st['bizData'].values()] or [0])
        elif k == 'bizLevel': have = max([d.get('level', 1) for d in st['bizData'].values()] or [0])
        elif k == 'tradeProfit': have = st['stats'].get('tradeProfit', 0)
        elif k == 'partnerships': have = len(partners_of(p.uid))
        elif k == 'deeds': have = st['stats'].get('deedsN', 0)
        elif k == 'hasanat': have = st['hasanat']
        elif k == 'done': have = len(st['q'])
        elif k in ('shifts', 'fares', 'deliveries'): have = st['stats'].get(k, 0)
        elif k == 'mpDone': have = st['stats'].get('mpDone', 0)
        elif k == 'mpHelp': have = st['stats'].get('mpHelp', 0)
        elif k == 'visited': have = len(st['visited'])
        elif k == 'furn': have = max([sum(1 for x in f.values() if x) for f in st['furniture'].values()] + [h.get('n', 0) for h in st['homes'].values()] + [0])
        elif k == 'friends': have = db.one("SELECT COUNT(*) FROM friends WHERE (a=? OR b=?) AND st='ok'", p.uid, p.uid)[0]
        elif k == 'tuned': have = st['stats'].get('tuned', 0)
        elif k == 'photos': have = len(st['photos'])
        elif k == 'hidden': have = len(st['hidden'])
        fr.append(min(1.0, have / v) if v else 1.0)
    if not fr:
        return True, 1.0
    return all(f >= 1 for f in fr), sum(fr) / len(fr)

def others_near(p, r):
    if not p.room:
        return 0
    ex, ez = p.eff()
    n = 0
    for o in p.room.players.values():
        if o is p:
            continue
        ox, oz = o.eff()
        if dist(ex, ez, ox, oz) <= r:
            n += 1
    return n

# ------------------------------------------------------------------ actions
class Fail(Exception):
    pass

def need(cond, msg):
    if not cond:
        raise Fail(msg)

def as_int(v, lo, hi):
    try:
        v = int(v)
    except Exception:
        raise Fail('bad number')
    need(lo <= v <= hi, 'number out of range')
    return v

def act(p, m):
    a = m.get('a')
    st = p.st
    S = st['stats']
    T = st['_t']
    t = now()
    out = {}

    if a == 'earn':
        key = m.get('key') if m.get('key') in EARN else 'misc'
        per, cap = EARN[key]
        amt = as_int(m.get('amt'), 1, 10_000_000)
        used = window_sum(st, 'earn:' + key, 600)
        amt = min(amt, per, max(0, cap - used))
        need(amt > 0, 'earning limit reached for now — take a break and try again later')
        window_sum(st, 'earn:' + key, 600, amt)
        st['money'] += amt
        S['earned'] += amt
        if key == 'fare':
            S['fares'] += 1
        if key == 'shift':
            S['shifts'] = S.get('shifts', 0) + 1
        if key in goals.WORK:
            goals.bump(st, key)
            goals.bump(st, 'earn', amt)
        tx(st, amt, clean_text(m.get('why') or 'Income', 60))
        out['amt'] = amt

    elif a == 'spend':
        amt = as_int(m.get('amt'), 1, 10_000_000)
        need(st['money'] >= amt, 'not enough cash')
        d = m.get('deed')
        if d:
            cat = d.get('cat')
            need(cat in SPEND_DEED_CATS, 'bad deed')
            pts = as_int(d.get('pts'), 1, 5000)
            pts = min(pts, int(min(amt * 0.8, 300 + amt * 0.09)))
        st['money'] -= amt
        S['spent'] += amt
        tx(st, -amt, clean_text(m.get('why') or 'Purchase', 60))
        if d:
            if d.get('cat') in ('charity', 'mosque'):
                S['charity'] += amt
                S['donations'] = S.get('donations', 0) + 1
                goals.bump(st, 'give', amt)
            add_deed(st, pts, d.get('text') or 'Charity', d.get('cat'))
            out['pts'] = pts

    elif a == 'penalty':
        amt = as_int(m.get('amt'), 1, 1000)
        amt = min(amt, st['money'])
        st['money'] -= amt
        tx(st, -amt, clean_text(m.get('why') or 'Fee', 60))

    elif a == 'deed':
        cat = m.get('cat')
        need(cat in DEED, 'unknown deed')
        mx, per_hour = DEED[cat]
        pts = min(as_int(m.get('pts'), 1, 1_000_000), mx)
        need(window_sum(st, 'deed:' + cat, 3600) < per_hour, 'You have done a lot of this recently — try another good deed.')
        window_sum(st, 'deed:' + cat, 3600, 1)
        add_deed(st, pts, m.get('text') or 'Good deed', cat)
        out['pts'] = pts

    elif a == 'deposit':
        amt = min(as_int(m.get('amt'), 0, 10 ** 12), st['money'])
        st['money'] -= amt
        st['bank'] += amt
    elif a == 'withdraw':
        amt = min(as_int(m.get('amt'), 0, 10 ** 12), st['bank'])
        st['bank'] -= amt
        st['money'] += amt

    elif a == 'buy':
        kind, iid = m.get('kind'), m.get('id')
        if kind == 'car':
            need(iid in CARS, 'unknown car')
            col = m.get('color') or '#f4f4f2'
            need(HEX.match(col), 'bad colour')
            need(p.inside and POIS.get(p.inside, {}).get('type') == 'dealer', 'Visit a car dealer to buy cars')
            need(len(st['vehicles']) < cars.C()['maxCars'], 'You own too many cars')
            need(pay_from_funds(st, CARS[iid]), 'not enough funds (cash + bank)')
            vid = cars.new_car(p, iid, col.lower(), CARS[iid])['id']
            st['activeCar'] = vid
            S['carsBought'] += 1
            tx(st, -CARS[iid], 'Car: ' + iid)
            out['id'] = vid
        elif kind == 'property':
            pr = POIS.get(iid)
            need(pr and pr['type'] == 'property', 'unknown property')
            need(iid not in st['properties'], 'already yours')
            ex, ez = p.eff()
            need(p.inside == 'poi48' or dist(ex, ez, pr['x'], pr['z']) < 40, 'Visit the property or Doha Homes Realty')
            need(pay_from_funds(st, pr['price']), 'not enough funds (cash + bank)')
            st['properties'].append(iid)
            tx(st, -pr['price'], 'Property: ' + pr['name'])
        elif kind == 'business':
            pr = POIS.get(iid)
            need(pr and pr.get('biz'), 'not for sale')
            need(iid not in st['businesses'], 'already yours')
            ex, ez = p.eff()
            need(p.inside == iid or dist(ex, ez, pr['x'], pr['z']) < 40, 'Visit the business to buy it')
            need(pay_from_funds(st, pr['biz'][0]), 'not enough funds (cash + bank)')
            st['businesses'].append(iid)
            st['bizData'].pop(iid, None)
            shops.fill_in(st, iid)
            tx(st, -pr['biz'][0], 'Business: ' + pr.get('bizName', pr['name']))
        elif kind == 'outfit':
            need(iid in OUTFITS, 'unknown outfit')
            need(iid not in st['wardrobe'], 'already owned')
            need(p.inside and POIS.get(p.inside, {}).get('type') in ('clothing', 'mall'), 'Visit a tailor or the mall')
            price = OUTFITS[iid]
            need(st['money'] >= price, 'not enough cash')
            st['money'] -= price
            S['spent'] += price
            st['wardrobe'].append(iid)
            tx(st, -price, 'Outfit')
        elif kind == 'furniture':
            prop, item = m.get('prop'), iid
            need(prop in st['properties'] and item in FURN, 'not possible')
            f = st['furniture'].setdefault(prop, {})
            need(not f.get(item), 'already installed')
            need(st['money'] >= FURN[item], 'not enough cash')
            st['money'] -= FURN[item]
            S['spent'] += FURN[item]
            f[item] = True
            tx(st, -FURN[item], 'Home: ' + item)
        elif kind == 'tune':
            car = next((c for c in st['vehicles'] if c['id'] == iid), None)
            need(car, 'unknown car')
            need(cars.inside(p, ('dealer', 'workshop')), 'Visit a car dealer or a workshop to customise')
            what = m.get('what')
            val = str(m.get('val') or '')
            cars.fill_in(car, p.name)
            need(what in CAT['tuning'] or what == 'finish', 'bad option')
            price = cars.tune_price(st, car, what, val) if what == 'finish' else CAT['tuning'][what]
            if what == 'perf':
                need(not car.get('tuned'), 'already upgraded')
            elif what in TUNE_OPT:
                need(re.fullmatch(TUNE_OPT[what], val), 'bad option')
            else:
                need(HEX.match(m.get('color') or ''), 'bad colour')
            need(pay_from_funds(st, price), 'not enough funds')
            if what == 'perf':
                car['tuned'] = True
            elif what in TUNE_OPT:
                car.setdefault('opt', {}).update(dict(zip(('rim', 'rimCol'), val.split('|'))) if what == 'rims' else {what: val})
            else:
                car['color'] = m['color'].lower()
            S['tuned'] = S.get('tuned', 0) + 1
            car['mods'] = car.get('mods', 0) + (price if what != 'plate' else 0)
            cars.note(car, {'perf': 'Performance upgrade', 'rims': 'New rims', 'tint': 'Window tint', 'cabin': 'New interior', 'plate': 'New number plate', 'finish': 'Paint finish'}.get(what, 'Repainted'), -price)
            tx(st, -price, 'Car customisation')
        elif kind in ('hire', 'expand'):
            need(iid in st['businesses'], 'not your business')
            d = shops.settle(st, iid)
            if kind == 'hire':
                need(d['staff'] < BIZ['maxStaff'], 'fully staffed')
                need(pay_from_funds(st, BIZ['hire']), 'not enough funds')
                d['crew'].append(shops.person(iid))
                d['staff'] = len(d['crew'])
                tx(st, -BIZ['hire'], 'Hired staff')
            else:
                need(d['level'] < BIZ['maxLevel'], 'already at maximum size')
                cost = int(POIS[iid]['biz'][0] * BIZ['expandFactor'] * d['level'])
                need(pay_from_funds(st, cost), 'not enough funds')
                d['level'] += 1
                tx(st, -cost, 'Business expansion')
        elif kind in ('tbuy', 'tsell'):
            pr = POIS.get(p.inside or '')
            need(pr and pr.get('market'), 'Trade at Spice Route Traders or the Pearl market')
            need(iid in GOODS, 'unknown goods')
            price = goods_price(iid, pr['market'])
            g = st['goods'].get(iid) or {'n': 0, 'cost': 0}
            if kind == 'tbuy':
                need(sum(x['n'] for x in st['goods'].values()) < 40, 'you cannot carry more')
                need(st['money'] >= price, 'not enough cash')
                st['money'] -= price
                S['spent'] += price
                g['n'] += 1
                g['cost'] += price
                st['goods'][iid] = g
            else:
                need(g['n'] > 0, 'you have none')
                avg = g['cost'] / g['n']
                g['n'] -= 1
                g['cost'] -= avg
                if g['n'] <= 0:
                    st['goods'].pop(iid, None)
                else:
                    st['goods'][iid] = g
                st['money'] += price
                profit = price - avg
                S['tradeProfit'] = round(S.get('tradeProfit', 0) + profit)
                if profit > 0:
                    S['earned'] += round(profit)
            out['price'] = price
        else:
            raise Fail('unknown purchase')

    elif a == 'prices':
        pr = POIS.get(p.inside or '')
        need(pr and pr.get('market'), 'not at a market')
        out['prices'] = {k: goods_price(k, pr['market']) for k in GOODS}

    elif a == 'daily':
        need(t - T.get('daily', 0) > 1080, 'too early')
        T['daily'] = t
        rent = sum(life.rent_of(st, x) for x in st['properties'] if x in POIS and x != st.get('home'))
        biz, share = shops.daily(st), 0
        for row in db.q('SELECT biz FROM partners WHERE uid=?', p.uid):
            if row[0] in POIS:
                share += POIS[row[0]]['biz'][1] * BIZ['partnerStake']
        biz = round(biz + share * random.uniform(0.85, 1.15))
        st['bank'] += rent + biz
        S['earned'] += rent + biz
        if rent + biz:
            tx(st, rent + biz, 'Rent & business income')
        out.update(rent=rent, biz=biz)

    elif a == 'photo':
        lm = LANDMARKS.get(m.get('id'))
        need(lm and lm['id'] not in st['photos'], 'already photographed')
        need(not p.inside and dist(p.x, p.z, lm['x'], lm['z']) < 450, 'too far away')
        st['photos'].append(lm['id'])
        st['money'] += 300
        S['earned'] += 300
        tx(st, 300, 'Photo: ' + lm['name'])
        if len(st['photos']) >= len(LANDMARKS):
            st['money'] += 2000
            S['earned'] += 2000
            tx(st, 2000, 'Capture Doha complete')
    elif a == 'hidden':
        k = as_int(m.get('k'), 0, len(HIDDEN) - 1)
        need(k not in st['hidden'], 'already found')
        h = HIDDEN[k]
        need(not p.inside and dist(p.x, p.z, h['x'], h['z']) < 25, 'too far away')
        st['hidden'].append(k)
        st['money'] += 250
        S['earned'] += 250
        tx(st, 250, 'Hidden gem')
    elif a == 'visit':
        lm = LANDMARKS.get(m.get('id'))
        need(lm and lm['id'] not in st['visited'], 'already visited')
        need(not p.inside and dist(p.x, p.z, lm['x'], lm['z']) < 160, 'too far away')
        st['visited'].append(lm['id'])

    elif a == 'activity':
        aid = m.get('id')
        rule = ACTIVITIES.get(aid)
        need(rule, 'unknown activity')
        done = st['missions']['done']
        if rule.get('once'):
            need(not done.get(aid), 'already completed')
        if rule.get('cd'):
            need(t - T.get('act:' + aid, 0) > rule['cd'], 'too soon')
        T['act:' + aid] = t
        money = min(as_int(m.get('money', 0), 0, 10 ** 7), rule.get('money', 0))
        has = min(as_int(m.get('hasanat', 0), 0, 10 ** 5), rule.get('hasanat', 0))
        done[aid] = done.get(aid, 0) + 1
        if aid == 'delivery':
            S['deliveries'] += 1
        if money:
            st['money'] += money
            S['earned'] += money
            tx(st, money, 'Mission: ' + aid)
            goals.bump(st, 'earn', money)
        if has:
            add_deed(st, has, clean_text(m.get('text') or aid, 90), 'community')
        out.update(money=money, hasanat=has)

    elif a == 'mstart':
        mid = as_int(m.get('id'), 1, max(MISSIONS))
        ms = MISSIONS[mid]
        need(goals.season(ms.get('when')), 'this mission is only open on its special day')
        need(not ms.get('passive'), 'this mission completes automatically')
        if st['q'].get(str(mid)) and not ms.get('repeat'):
            raise Fail('already completed')
        p.mstart[mid] = t

    elif a == 'mission':
        mid = as_int(m.get('id'), 1, max(MISSIONS))
        ms = MISSIONS[mid]
        cnt = st['q'].get(str(mid), 0)
        need(not cnt or ms.get('repeat'), 'already completed')
        if ms.get('repeat') and cnt:
            need(t - T.get('m:%d' % mid, 0) > ms.get('cd', 120), 'take a short break before repeating this job')
        if not ms.get('passive'):
            need(mid in p.mstart, 'mission was not started')
            need(t - p.mstart[mid] >= ms.get('minSec', 10) * 0.9, 'that was impossibly fast')
            if ms.get('end'):
                ex, ez = p.eff()
                need(dist(ex, ez, ms['end'][0], ms['end'][1]) <= ms['end'][2], 'you are not at the mission location')
            if ms.get('mp'):
                need(others_near(p, ms.get('mpR', 100)) >= ms['mp'], 'another real player needs to be with you')
        ok, _ = req_progress(p, ms.get('req'))
        need(ok, 'requirements not met yet')
        p.mstart.pop(mid, None)
        T['m:%d' % mid] = t
        st['q'][str(mid)] = cnt + 1
        goals.bump(st, 'mission')
        if ms.get('money'):
            st['money'] += ms['money']
            S['earned'] += ms['money']
            tx(st, ms['money'], 'Mission %d: %s' % (mid, ms['title']))
            goals.bump(st, 'earn', ms['money'])
        if ms.get('hasanat'):
            add_deed(st, ms['hasanat'], ms['title'], 'mission')
        if ms.get('mp') and not cnt:
            S['mpDone'] = S.get('mpDone', 0) + 1
        out.update(money=ms.get('money', 0), hasanat=ms.get('hasanat', 0), title=ms['title'])

    elif a in ('gift', 'help'):
        o = p.room.players.get(m.get('to')) if p.room else None
        need(o and o is not p, 'player not found')
        ex, ez = p.eff()
        ox, oz = o.eff()
        kind = m.get('kind') if a == 'help' else 'gift'
        need(kind in ('gift', 'water', 'repair', 'up', 'ride', 'greet'), 'bad help')
        if kind != 'ride':
            need(dist(ex, ez, ox, oz) < 15, 'move closer to them')
        if a == 'gift':
            amt = as_int(m.get('amt'), 1, 10000)
            need(st['money'] >= amt, 'not enough cash')
            need(window_sum(st, 'gift', 3600) + amt <= 50000, 'gift limit reached for this hour')
            window_sum(st, 'gift', 3600, amt)
            st['money'] -= amt
            o.st['money'] += amt
            tx(st, -amt, 'Gift to ' + o.name)
            tx(o.st, amt, 'Gift from ' + p.name)
            o.dirty = True
            o.push()
            o.ws.send({'t': 'ev', 'kind': 'gift', 'from': p.uid, 'name': p.name, 'amt': amt})
        key = '%d:%s' % (o.uid, kind)
        fresh = t - p.helped.get(key, 0) > 60
        p.helped[key] = t
        if kind == 'greet':
            if fresh and window_sum(st, 'deed:greeting', 3600) < 40:
                window_sum(st, 'deed:greeting', 3600, 1)
                add_deed(st, 1, 'Greeted %s with salam' % o.name, 'greeting')
            o.ws.send({'t': 'ev', 'kind': 'greet', 'from': p.uid, 'name': p.name})
        else:
            if fresh and kind in ('water', 'repair', 'up', 'ride') or (a == 'gift' and fresh and m.get('amt', 0) >= 50):
                S['mpHelp'] = S.get('mpHelp', 0) + 1
                if window_sum(st, 'deed:mp', 3600) < 20:
                    window_sum(st, 'deed:mp', 3600, 1)
                    add_deed(st, 10, 'Helped %s' % o.name, 'helping')
            if kind == 'repair':
                car = next((c for c in o.st['vehicles'] if c['id'] == o.st.get('activeCar')), None)
                if car and car['damage'] > 30:  # gets the car going again, like roadside help
                    car['damage'] = 30
                    o.dirty = True
                    o.push()
            if a == 'help':
                o.ws.send({'t': 'ev', 'kind': 'help', 'what': kind, 'from': p.uid, 'name': p.name})

    elif a == 'bizinvite':
        o = p.room.players.get(m.get('to')) if p.room else None
        biz = m.get('biz')
        need(o and o is not p, 'player not found')
        need(biz in st['businesses'], 'not your business')
        need(not db.one('SELECT 1 FROM partners WHERE biz=? AND owner=? AND uid=?', biz, p.uid, o.uid), 'already partners')
        stake = int(POIS[biz]['biz'][0] * BIZ['partnerStake'])
        o.biz_inv[(p.uid, biz)] = t
        o.ws.send({'t': 'ev', 'kind': 'bizInvite', 'from': p.uid, 'name': p.name, 'biz': biz, 'bizName': POIS[biz]['name'], 'stake': stake})
    elif a == 'bizjoin':
        frm, biz = m.get('from'), m.get('biz')
        need(t - p.biz_inv.get((frm, biz), 0) < 300, 'the invitation expired')
        owner = ONLINE.get(frm)
        need(owner and biz in owner.st['businesses'], 'the owner no longer has this business')
        stake = int(POIS[biz]['biz'][0] * BIZ['partnerStake'])
        need(pay_from_funds(st, stake), 'not enough funds for the stake')
        owner.st['bank'] += stake
        tx(st, -stake, 'Partner stake: ' + POIS[biz]['name'])
        tx(owner.st, stake, 'Partner investment from ' + p.name)
        db.w('INSERT OR IGNORE INTO partners (biz, owner, uid) VALUES (?,?,?)', biz, frm, p.uid)
        p.biz_inv.pop((frm, biz), None)
        owner.dirty = True
        owner.push()
        owner.ws.send({'t': 'ev', 'kind': 'bizJoined', 'name': p.name, 'bizName': POIS[biz]['name']})
    else:
        need(a in life.ACTIONS, 'unknown action')
        life.ACTIONS[a](p, st, m, out)

    p.dirty = True
    return out

def clean_look(v):
    """Character appearance: flat dict of short strings, booleans and numbers within the slider range."""
    if not isinstance(v, dict) or len(v) > 110:
        return None
    lk = {}
    for k, x in v.items():
        if not isinstance(k, str) or not re.fullmatch(r'[A-Za-z0-9]{1,14}', k):
            continue
        if isinstance(x, bool):
            lk[k] = x
        elif isinstance(x, (int, float)) and math.isfinite(x):
            lk[k] = round(max(0.88, min(1.1, x)) if k == 'height' else max(-1, min(3, x)), 3)
        elif isinstance(x, str) and re.fullmatch(r'#[0-9a-fA-F]{3,6}|[a-z]{1,14}', x):
            lk[k] = x
    return lk if lk.get('outfit') in ('thobe', 'abaya', 'casual') else None

def clean_soft(p, s):
    st = p.st
    if not isinstance(s, dict):
        return
    for k, v in s.items():
        if k not in SOFT:
            continue
        if k == 'activeCar':
            if any(c['id'] == v for c in st['vehicles']):
                st[k] = v
        elif k == 'home':
            if v is None or v in st['properties']:
                st[k] = v
        elif k == 'look':
            lk = clean_look(v)
            if lk:
                st['look'] = lk
        elif k == 'presets':
            if isinstance(v, list):
                out = []
                for e in v[:8]:
                    lk = clean_look(e.get('look')) if isinstance(e, dict) else None
                    if lk:
                        out.append({'name': clean_text(e.get('name') or 'Character', 24), 'look': lk})
                st[k] = out
        elif k == 'outfits':
            if isinstance(v, list):
                out = []
                for e in v[:8]:
                    lk = clean_look(e.get('look')) if isinstance(e, dict) else None
                    if lk:
                        out.append({'name': clean_text(e.get('name') or 'Outfit', 24), 'f': bool(e.get('f')), 'look': lk})
                st[k] = out
        elif k == 'inventory':
            if isinstance(v, dict):
                st[k] = {str(kk)[:20]: max(0, min(99, int(vv))) for kk, vv in list(v.items())[:30] if isinstance(vv, (int, float))}
        else:
            try:
                if len(json.dumps(v)) < 8000:
                    st[k] = v
            except Exception:
                pass
    p.dirty = True

# ------------------------------------------------------------------ friends
def friends_payload(uid):
    rows = db.q("SELECT a, b, st FROM friends WHERE a=? OR b=?", uid, uid)
    out, reqs, sent = [], [], []
    for a, b, s in rows:
        other = b if a == uid else a
        if s == 'ok':
            o = ONLINE.get(other)
            out.append({'id': other, 'name': name_of(other), 'online': bool(o), 'room': o.room.code if o and o.room else None})
        elif b == uid:
            reqs.append({'id': a, 'name': name_of(a)})
        else:
            sent.append({'id': b, 'name': name_of(b)})
    return {'t': 'friends', 'list': out, 'reqs': reqs, 'sent': sent}

def notify_friends(uid):
    for (other,) in db.q("SELECT CASE WHEN a=? THEN b ELSE a END FROM friends WHERE (a=? OR b=?) AND st='ok'", uid, uid, uid):
        o = ONLINE.get(other)
        if o:
            o.ws.send(friends_payload(other))

# ------------------------------------------------------------------ session handling
def join_room(p, code=None, create=False, name=None, rejoin=False):
    leave_room(p)
    if create:
        c = new_code()
        r = ROOMS[c] = Room(c, clean_text(name or ('%s\'s Doha' % p.name), 30), True, p.uid)
    elif not code or str(code).lower() == 'public':
        r = public_room()
    else:
        r = ROOMS.get(str(code).upper())
        if not r and rejoin and re.fullmatch('[%s]{6}' % CODE_CHARS, str(code)):  # the server restarted: reopen the private session
            r = ROOMS[code] = Room(code, clean_text(name or 'Private Doha', 30), True, p.uid)
        if not r:
            p.ws.send({'t': 'err', 'msg': 'That session no longer exists. You joined a public session instead.'})
            r = public_room()
        elif len(r.players) >= ROOM_MAX:
            p.ws.send({'t': 'err', 'msg': 'That session is full. You joined a public session instead.'})
            r = public_room()
    r.players[p.uid] = p
    r.empty_since = None
    p.room = r
    p.ws.send({'t': 'room', **r.info(), 'time': r.game_time(), 'day': r.day(), 'weather': r.weather, 'doha': goals.today(),
               'players': [o.public() for o in r.players.values() if o is not p and not admin.hidden(o)]})
    p.voice = [False, False]  # the browser says again whether voice chat is on
    p.ws.send(school.payload(r))
    p.ws.send(school.voices(r, p))
    if not admin.hidden(p):
        r.broadcast({'t': 'pjoin', **p.public()}, skip=p)
        r.broadcast({'t': 'chat', 'sys': True, 'text': '%s joined the session' % p.name}, skip=p)
    notify_friends(p.uid)
    log('join', p.name, r.code, len(r.players))

def leave_room(p):
    r = p.room
    if not r:
        return
    r.players.pop(p.uid, None)
    p.room = None
    if school.drop(p, r):
        r.broadcast(school.payload(r))
    if not admin.hidden(p):
        r.broadcast({'t': 'pleave', 'id': p.uid})
        r.broadcast({'t': 'chat', 'sys': True, 'text': '%s left the session' % p.name})
    if not r.players:
        r.empty_since = now()

def flush(p):
    if p.dirty:
        save_user(p.uid, p.st)
        p.dirty = False

async def session(ws, ip):
    p = None
    try:
        raw = await asyncio.wait_for(ws.recv(), 20)
        if raw is None:
            return
        m = json.loads(raw)
        uid = await find_session(m.get('token')) if m.get('t') == 'auth' else None
        if not uid:
            ws.send({'t': 'autherr'})
            return
        await pull(uid)
        closed = admin.banned(uid)
        if closed:
            ws.send({'t': 'kick', 'reason': closed})
            return
        old = ONLINE.get(uid)
        if old:
            old.ws.send({'t': 'kick', 'reason': 'You logged in from another window.'})
            leave_room(old)
            flush(old)
            old.ws.close()
        _, name, st = load_user(uid)
        p = Player(ws, uid, name, st)
        ONLINE[uid] = p
        ws.send({'t': 'welcome', 'me': {'id': uid, 'name': name}, 'st': {k: v for k, v in st.items() if k != '_t'},
                 'partners': partners_of(uid), 'rec': has_code(uid), 'ice': school.ICE, **admin.welcome(p)})
        ws.send(friends_payload(uid))
        log('login', name, ip)
        while True:
            raw = await asyncio.wait_for(ws.recv(), 100)
            if raw is None:
                break
            if STOPPING:
                continue  # already saved; the browser reconnects to the new server
            if not p.bucket.take():
                continue
            try:
                m = json.loads(raw)
            except Exception:
                continue
            if not isinstance(m, dict):
                continue
            await handle_msg(p, m)
    except (asyncio.IncompleteReadError, asyncio.TimeoutError, ConnectionError, ValueError, json.JSONDecodeError):
        pass
    except Exception as e:
        log('session error', repr(e))
    finally:
        if p:
            if ONLINE.get(p.uid) is p:
                ONLINE.pop(p.uid, None)
                leave_room(p)
                notify_friends(p.uid)
            flush(p)
            log('logout', p.name)
        ws.close()
        try:  # let queued messages (login expired, kicked, ...) reach the browser
            await asyncio.wait_for(ws.task, 3)
        except Exception:
            pass

async def handle_msg(p, m):
    t = m.get('t')
    if t == 's':
        pos = m.get('p')
        if isinstance(pos, list) and len(pos) == 3 and all(isinstance(v, (int, float)) and abs(v) < 40000 for v in pos):
            p.x, p.y, p.z = pos
        p.yaw = float(m.get('y', 0)) if isinstance(m.get('y'), (int, float)) else 0
        p.anim = str(m.get('a', 'move'))[:10]
        p.sp = float(m.get('sp', 0)) if isinstance(m.get('sp'), (int, float)) else 0
        v = m.get('v')
        p.veh = v if isinstance(v, list) and len(v) <= 10 and len(json.dumps(v)) < 200 else 0
        ins = m.get('i')
        was = p.inside
        p.inside, p.place = life.place(p, ins)
        if was in school.SCHOOLS and p.inside != was and school.drop(p):
            p.room.broadcast(school.payload(p.room))
        p.ride = m.get('rd') if isinstance(m.get('rd'), int) else 0
        p.last_s = now()
    elif t == 'act':
        rid = m.get('rid')
        try:
            out = act(p, m)
            p.ws.send({'t': 'r', 'rid': rid, 'ok': True, 'd': out, 'p': p.snap()})
        except Fail as e:
            p.ws.send({'t': 'r', 'rid': rid, 'ok': False, 'err': str(e), 'p': p.snap()})
    elif t == 'save':
        clean_soft(p, m.get('s'))
        if m.get('look') and p.room:
            p.room.broadcast({'t': 'plook', 'id': p.uid, 'look': p.st.get('look')}, skip=p)
    elif t == 'join':
        join_room(p, m.get('code'), bool(m.get('create')), m.get('name'), bool(m.get('rejoin')))
    elif t == 'rooms':
        p.ws.send({'t': 'rooms', 'list': [r.info() for r in ROOMS.values() if not r.private and r.players]})
    elif t == 'chat':
        if not p.room or not p.chat_bucket.take():
            return
        text = clean_text(m.get('text', ''))
        if text:
            p.room.broadcast({'t': 'chat', 'id': p.uid, 'name': p.name, 'text': text})
    elif t == 'school':
        if p.school_bucket.take():
            err = school.handle(p, m, clean_text)
            if err:
                p.ws.send({'t': 'err', 'msg': err})
    elif t == 'voice':
        if not admin.hidden(p):
            school.voice(p, m)
    elif t == 'rtc':
        school.rtc(p, m)
    elif t == 'vreport':
        err = school.report(p, m)
        p.ws.send({'t': 'err', 'msg': err} if err else {'t': 'vreported', 'id': m.get('who')})
    elif t == 'emote':
        if p.room:
            p.room.broadcast({'t': 'emote', 'id': p.uid, 'e': str(m.get('e', 'wave'))[:12]}, skip=p)
    elif t == 'rideReq':
        o = p.room.players.get(m.get('to')) if p.room else None
        if o:
            o.ride_req[p.uid] = now()
            o.ws.send({'t': 'ev', 'kind': 'rideReq', 'from': p.uid, 'name': p.name})
    elif t == 'rideAns':
        o = p.room.players.get(m.get('to')) if p.room else None
        if o and now() - p.ride_req.get(o.uid, 0) < 60:
            p.ride_req.pop(o.uid, None)
            o.ws.send({'t': 'ev', 'kind': 'rideAns', 'from': p.uid, 'name': p.name, 'ok': bool(m.get('ok'))})
    elif t == 'friendAdd':
        nm = str(m.get('name', ''))[:16]
        r = db.one('SELECT id, name FROM users WHERE name=?', nm)
        if not r or r[0] == p.uid:
            p.ws.send({'t': 'err', 'msg': 'No player called "%s".' % clean_text(nm, 16)})
            return
        other = r[0]
        rev = db.one('SELECT st FROM friends WHERE a=? AND b=?', other, p.uid)
        if rev:
            db.w("UPDATE friends SET st='ok' WHERE a=? AND b=?", other, p.uid)
        else:
            db.w("INSERT OR IGNORE INTO friends (a, b, st) VALUES (?,?,'pending')", p.uid, other)
        p.ws.send(friends_payload(p.uid))
        o = ONLINE.get(other)
        if o:
            o.ws.send(friends_payload(other))
            if not rev:
                o.ws.send({'t': 'ev', 'kind': 'friendReq', 'from': p.uid, 'name': p.name})
    elif t == 'friendAns':
        other = m.get('id')
        if m.get('ok'):
            db.w("UPDATE friends SET st='ok' WHERE a=? AND b=?", other, p.uid)
        else:
            db.w('DELETE FROM friends WHERE a=? AND b=?', other, p.uid)
        p.ws.send(friends_payload(p.uid))
        o = ONLINE.get(other)
        if o:
            o.ws.send(friends_payload(other))
    elif t == 'friendDel':
        other = m.get('id')
        db.w('DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)', p.uid, other, other, p.uid)
        p.ws.send(friends_payload(p.uid))
        o = ONLINE.get(other)
        if o:
            o.ws.send(friends_payload(other))
    elif t == 'friends':
        p.ws.send(friends_payload(p.uid))
    elif t == 'invite':
        o = ONLINE.get(m.get('to'))
        if o and p.room:
            o.ws.send({'t': 'ev', 'kind': 'invite', 'from': p.uid, 'name': p.name, 'code': p.room.code, 'room': p.room.name})

STILL_EVERY = 5.0

def send_every(d):  # js/net.js uses the same distances
    return 0 if d < 80 else 0.25 if d < 300 else 1.0

def send_world(r, t, clock):
    """Positions for everyone in a session. Traffic is limited on free hosting, so each browser only gets
    players that changed: nearby ones 10 times a second, distant ones less often."""
    ents = [(p, json.dumps([p.uid, round(p.x, 2), round(p.y, 2), round(p.z, 2), round(p.yaw, 3), p.anim, round(p.sp, 2), p.veh, p.place, p.ride],
                           separators=(',', ':'))) for p in r.players.values() if not admin.hidden(p)]
    for me in list(r.players.values()):
        if me.seen_room is not r:
            me.seen, me.seen_room = {}, r
        out = []
        for p, s in ents:
            if p is me:
                continue
            last = me.seen.get(p.uid)
            if last and last[2] is p:
                age = t - last[1]
                if age < STILL_EVERY and (s == last[0] or age < send_every(dist(me.x, me.z, p.x, p.z)) - 0.05):
                    continue
            me.seen[p.uid] = (s, t, p)
            out.append(s)
        if out or clock:
            me.ws.send_text('{"t":"w","p":[%s]%s}' % (','.join(out), clock))

async def world_loop():
    tick = 0
    while True:
        await asyncio.sleep(TICK)
        tick += 1
        t = now()
        for code, r in list(ROOMS.items()):
            if not r.players:
                if r.empty_since and t - r.empty_since > (600 if r.private else 60):
                    del ROOMS[code]
                continue
            if t > r.next_weather:
                r.weather = random.choices([w for w, _ in WEATHERS], [k for _, k in WEATHERS])[0]
                r.next_weather = t + random.uniform(240, 480)
            send_world(r, t, ',"tm":%s,"day":%d,"wx":"%s"' % (round(r.game_time(), 2), r.day(), r.weather) if tick % 20 == 0 else '')
        if tick % (300 if cloud else 150) == 0:
            for p in list(ONLINE.values()):
                try:
                    flush(p)
                except Exception as e:
                    log('save error', e)

# ------------------------------------------------------------------ HTTP
MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
        '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.bin': 'application/octet-stream'}
STATIC_DIRS = {'js', 'css', 'data', 'assets'}
GZ_CACHE = {}

def resolve_static(path):
    if path in ('', '/'):
        path = '/index.html'
    parts = [s for s in path.split('/') if s]
    if not parts or any(s.startswith('.') or s == '..' for s in parts):
        return None
    if len(parts) == 1:
        if parts[0] not in ('index.html', 'favicon.ico'):
            return None
    elif parts[0] not in STATIC_DIRS:
        return None
    f = (ROOT / Path(*parts)).resolve()
    try:
        f.relative_to(ROOT)
    except ValueError:
        return None
    if not f.is_file() or f.suffix not in MIME:
        return None
    return f

def page():
    """index.html with the address of the public map copy filled in"""
    return (ROOT / 'index.html').read_bytes().replace(b'name="map-base" content=""', b'name="map-base" content="%s"' % html.escape(MAP_BASE).encode())

def game_files():
    """What a device needs to open the game without internet (the map is saved separately, see js/offline.js)."""
    out = {'/': None, '/data/map/offline.json': ROOT / 'data' / 'map' / 'offline.json'}
    for d in ('js', 'css', 'assets', 'data'):
        for f in sorted((ROOT / d).iterdir()):
            if f.is_file() and f.suffix in MIME and f.name[0] not in '_.' and f.name != 'sw.js':
                out['/%s/%s' % (d, f.name)] = f
    return out

SW = {'key': None, 'body': b'', 'version': ''}

def service_worker():
    """js/sw.js with the fingerprint of every game file, so browsers notice a new version by themselves."""
    files = game_files()
    key = [(p, f.stat().st_mtime_ns, f.stat().st_size) for p, f in files.items() if f] + [(ROOT / 'js' / 'sw.js').stat().st_mtime_ns, (ROOT / 'index.html').stat().st_mtime_ns]
    if SW['key'] != key:
        mark = lambda b: hashlib.sha256(b).hexdigest()[:16]
        lst = json.dumps({p: mark(f.read_bytes() if f else page()) for p, f in files.items()}, separators=(',', ':')).encode()
        SW['body'] = (ROOT / 'js' / 'sw.js').read_bytes().replace(b'const FILES = {};', b'const FILES = ' + lst + b';').replace(b"const VERSION = '';", b"const VERSION = '%s';" % mark(lst).encode())
        SW['key'], SW['version'] = key, mark(lst)
    return SW['body']

def response(writer, code, body=b'', ctype='application/json; charset=utf-8', extra=None, keep=True):
    reason = {200: 'OK', 204: 'No Content', 304: 'Not Modified', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden',
              404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 413: 'Payload Too Large', 429: 'Too Many Requests', 500: 'Server Error', 503: 'Service Unavailable'}.get(code, 'OK')
    h = ['HTTP/1.1 %d %s' % (code, reason), 'Content-Type: ' + ctype, 'Content-Length: %d' % len(body),
         'X-Content-Type-Options: nosniff', 'Referrer-Policy: same-origin', 'Connection: ' + ('keep-alive' if keep else 'close')]
    for k, v in (extra or {}).items():
        h.append('%s: %s' % (k, v))
    writer.write(('\r\n'.join(h) + '\r\n\r\n').encode('latin-1') + body)

def jresp(writer, code, obj):
    response(writer, code, json.dumps(obj).encode(), extra={'Cache-Control': 'no-store'})

async def api(method, path, headers, body, writer, ip):
    if path == '/api/health':
        jresp(writer, 200, {'ok': True, 'online': len(ONLINE), 'rooms': len(ROOMS)})
        return
    if method != 'POST':
        jresp(writer, 405, {'error': 'POST only'})
        return
    try:
        data = json.loads(body or b'{}')
        assert isinstance(data, dict)
    except Exception:
        jresp(writer, 400, {'error': 'bad request'})
        return
    if path in ('/api/register', '/api/login', '/api/reset', '/api/recovery'):
        if not auth_allowed(ip):
            jresp(writer, 429, {'error': 'Too many attempts. Please wait a minute.'})
            return
        if path == '/api/reset':
            await reset_password(data, writer, ip)
            return
        if path == '/api/recovery':
            await replace_code(data, headers, writer)
            return
        name, pw = str(data.get('name', '')).strip(), str(data.get('password', ''))
        if path == '/api/register':
            if not NAME_RE.match(name):
                jresp(writer, 400, {'error': 'Username: 3–16 letters, numbers or _'})
                return
            if BAD_RE.search(name):
                jresp(writer, 400, {'error': 'Please choose a respectful username.'})
                return
            if not 6 <= len(pw) <= 128:
                jresp(writer, 400, {'error': 'Password must be 6–128 characters.'})
                return
            if admin.named(name) or db.one('SELECT 1 FROM users WHERE name=?', name):  # nobody can take the admin's name
                jresp(writer, 409, {'error': 'That username is taken.'})
                return
            salt = secrets.token_bytes(16)
            h = await asyncio.get_running_loop().run_in_executor(None, hash_pw, pw, salt)
            row = (name, h, salt, int(now()), json.dumps(new_state()))
            try:
                if cloud:
                    nid = await cloud_register(row)
                    put_rows('users', TABLES[0][1], [(nid,) + row])
                else:
                    db.q('INSERT INTO users (name, pw, salt, created, state) VALUES (?,?,?,?,?)', *row)
            except CloudError as e:
                log('register failed:', e)
                jresp(writer, 503, {'error': 'The game cannot save new accounts right now. Please try again in a minute.'})
                return
            except (sqlite3.IntegrityError, SqlError):
                jresp(writer, 409, {'error': 'That username is taken.'})
                return
            uid = db.one('SELECT id FROM users WHERE name=?', name)[0]
            log('register', name, ip)
            jresp(writer, 200, {'token': new_session(uid), 'name': name, 'recovery': give_code(uid)})
            return
        if cloud and not db.one('SELECT 1 FROM users WHERE name=?', name):
            await pull(name=name)
        r = db.one('SELECT id, name, pw, salt FROM users WHERE name=?', name)
        if not r:
            await asyncio.get_running_loop().run_in_executor(None, hash_pw, pw, b'0' * 16)  # equalise timing
            jresp(writer, 401, {'error': 'Wrong username or password.'})
            return
        h = await asyncio.get_running_loop().run_in_executor(None, hash_pw, pw, r[3])
        if not hmac.compare_digest(h, r[2]):
            jresp(writer, 401, {'error': 'Wrong username or password.'})
            return
        jresp(writer, 200, {'token': new_session(r[0]), 'name': r[1]})
        return
    if path == '/api/logout':
        auth = headers.get('authorization', '')
        if auth.startswith('Bearer '):
            db.w('DELETE FROM sessions WHERE th=?', tok_hash(auth[7:]))
        jresp(writer, 200, {'ok': True})
        return
    jresp(writer, 404, {'error': 'not found'})

async def handle(reader, writer):
    peer = writer.get_extra_info('peername')
    ip = peer[0] if peer else '?'
    try:
        while True:
            try:
                head = await asyncio.wait_for(reader.readuntil(b'\r\n\r\n'), 30)
            except (asyncio.IncompleteReadError, asyncio.TimeoutError, asyncio.LimitOverrunError, ConnectionError):
                break
            lines = head.decode('latin-1').split('\r\n')
            try:
                method, target, _ = lines[0].split(' ', 2)
            except ValueError:
                break
            headers = {}
            for ln in lines[1:]:
                if ':' in ln:
                    k, v = ln.split(':', 1)
                    headers[k.strip().lower()] = v.strip()
            if TRUST_PROXY not in ('', '0', '1'):
                ip = headers.get(TRUST_PROXY, ip)
            elif TRUST_PROXY == '1':
                ip = headers.get('cf-connecting-ip') or headers.get('x-forwarded-for', ip).split(',')[0].strip()
            path = unquote(urlsplit(target).path)
            if path == '/ws' and headers.get('upgrade', '').lower() == 'websocket':
                key = headers.get('sec-websocket-key', '')
                acc = base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()
                writer.write(('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n' % acc).encode())
                await writer.drain()
                await session(WS(reader, writer), ip)
                return
            cl = int(headers.get('content-length', '0') or 0)
            if cl > 16384:
                response(writer, 413, b'{}', keep=False)
                break
            body = await reader.readexactly(cl) if cl else b''
            if path.startswith('/api/'):
                await api(method, path, headers, body, writer, ip)
            elif method in ('GET', 'HEAD'):
                f = resolve_static(path)
                if path == '/sw.js':
                    response(writer, 200, b'' if method == 'HEAD' else service_worker(), MIME['.js'], {'Cache-Control': 'no-cache'})
                elif path == '/version':
                    service_worker()
                    response(writer, 200, SW['version'].encode(), MIME['.txt'], {'Cache-Control': 'no-store'})
                elif not f:
                    response(writer, 404, b'Not found', 'text/plain; charset=utf-8')
                else:
                    stt = f.stat()
                    etag = '"%x-%x%s"' % (int(stt.st_mtime), stt.st_size, '-%x' % zlib.crc32(MAP_BASE.encode()) if f.name == 'index.html' else '')
                    if headers.get('if-none-match') == etag:
                        response(writer, 304, b'', MIME[f.suffix], {'ETag': etag, 'Cache-Control': 'no-cache'})
                    else:
                        data = page() if f.name == 'index.html' else f.read_bytes()
                        extra = {'ETag': etag, 'Cache-Control': 'no-cache'}
                        if 'gzip' in headers.get('accept-encoding', '') and f.suffix in ('.js', '.css', '.html', '.json', '.bin') and len(data) > 1024 and not f.name.startswith('offline-'):  # already packed
                            ck = (str(f), etag)
                            gz = GZ_CACHE.get(ck)
                            if gz is None:
                                if len(GZ_CACHE) > 600:
                                    GZ_CACHE.clear()
                                gz = GZ_CACHE[ck] = gzip.compress(data, 6)
                            data = gz
                            extra['Content-Encoding'] = 'gzip'
                            extra['Vary'] = 'Accept-Encoding'
                        response(writer, 200, b'' if method == 'HEAD' else data, MIME[f.suffix], extra)
            else:
                response(writer, 405, b'', 'text/plain')
            await writer.drain()
            if headers.get('connection', '').lower() == 'close':
                break
    except Exception as e:
        if not isinstance(e, (ConnectionError, asyncio.IncompleteReadError)):
            log('http error', repr(e))
    finally:
        try:
            writer.close()
        except Exception:
            pass

async def main():
    global db, cloud, STOPPING
    url, token = os.environ.get('TURSO_DATABASE_URL', ''), os.environ.get('TURSO_AUTH_TOKEN', '')
    if bool(url) != bool(token):
        sys.exit('Set both TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.')
    if url:
        for suffix in ('', '-wal', '-shm'):  # only ever the working copy, never doha.db
            (DATA_DIR / ('working_copy.db' + suffix)).unlink(missing_ok=True)
        db = DB(DATA_DIR / 'working_copy.db')
        cloud = Cloud(url, token, log)
        try:
            load_all()
        except (CloudError, SqlError) as e:
            sys.exit('Cannot read the online database, not starting: %s' % e)  # never run with missing accounts
        asyncio.ensure_future(cloud.worker())
    else:
        if os.environ.get('RENDER'):
            sys.exit('TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are missing: accounts would be lost on every restart.')
        db = DB(DATA_DIR / 'doha.db')
    db.w('DELETE FROM sessions WHERE exp < ?', int(now()))
    admin.at_start()
    server = await asyncio.start_server(handle, HOST, PORT, limit=65536)
    asyncio.ensure_future(world_loop())
    log('Doha Life server running on http://%s:%d  (data: %s)' % ('localhost' if HOST == '0.0.0.0' else HOST, PORT, DATA_DIR))
    # hosts stop the server with SIGTERM when redeploying: save everyone first
    stop = asyncio.Event()
    try:
        asyncio.get_running_loop().add_signal_handler(signal.SIGTERM, stop.set)
    except NotImplementedError:  # Windows
        pass
    await stop.wait()
    STOPPING = True
    server.close()
    for p in list(ONLINE.values()):
        flush(p)
    if cloud:
        log('all changes stored' if await cloud.drain(20) else 'SOME CHANGES COULD NOT BE STORED')
    log('saved all players, stopping')
    os._exit(0)

if __name__ == '__main__':
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        for p in list(ONLINE.values()):
            flush(p)
        print('stopped')
