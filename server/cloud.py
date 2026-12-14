"""Online copy of the accounts database (Turso / libSQL over HTTPS), standard library only.

Free hosts erase their disk on every restart, so the server works on a local SQLite copy and this
module loads that copy at start and sends every change to the online database.
"""
import asyncio, base64, http.client, json, threading, time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

SCHEMA = [
    '''CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE COLLATE NOCASE NOT NULL,
       pw BLOB NOT NULL, salt BLOB NOT NULL, created INTEGER NOT NULL, state TEXT NOT NULL)''',
    'CREATE TABLE IF NOT EXISTS sessions (th TEXT PRIMARY KEY, uid INTEGER NOT NULL, exp INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS friends (a INTEGER NOT NULL, b INTEGER NOT NULL, st TEXT NOT NULL, PRIMARY KEY (a, b))',
    'CREATE TABLE IF NOT EXISTS recovery (uid INTEGER PRIMARY KEY, h TEXT NOT NULL, t INTEGER NOT NULL)',  # fingerprint of each player's recovery code
    'CREATE TABLE IF NOT EXISTS partners (biz TEXT NOT NULL, owner INTEGER NOT NULL, uid INTEGER NOT NULL, PRIMARY KEY (biz, owner, uid))',
    'CREATE TABLE IF NOT EXISTS gives (w INTEGER NOT NULL, uid INTEGER NOT NULL, amt INTEGER NOT NULL, PRIMARY KEY (w, uid))',  # charity campaign of each week (goals.py)
    'CREATE TABLE IF NOT EXISTS bans (uid INTEGER PRIMARY KEY, until INTEGER NOT NULL, why TEXT NOT NULL)',  # until 0 = for ever (admin.py)
    'CREATE TABLE IF NOT EXISTS managers (uid INTEGER PRIMARY KEY, t INTEGER NOT NULL, rights TEXT NOT NULL)',  # helpers of the admin (admin.py)
    'CREATE TABLE IF NOT EXISTS mlog (id INTEGER PRIMARY KEY, uid INTEGER NOT NULL, act TEXT NOT NULL, tid INTEGER NOT NULL, x INTEGER NOT NULL, note TEXT NOT NULL)',  # what the managers did
    # messages, groups and community events (social.py)
    'CREATE TABLE IF NOT EXISTS msgs (id INTEGER PRIMARY KEY, chat TEXT NOT NULL, uid INTEGER NOT NULL, text TEXT NOT NULL)',
    'CREATE INDEX IF NOT EXISTS msgs_chat ON msgs (chat, id)',
    'CREATE TABLE IF NOT EXISTS seen (uid INTEGER NOT NULL, chat TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (uid, chat))',
    'CREATE TABLE IF NOT EXISTS groups (id INTEGER PRIMARY KEY, name TEXT NOT NULL, owner INTEGER NOT NULL, icon TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS gmembers (gid INTEGER NOT NULL, uid INTEGER NOT NULL, st TEXT NOT NULL, PRIMARY KEY (gid, uid))',
    'CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, owner INTEGER NOT NULL, t INTEGER NOT NULL, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS going (eid INTEGER NOT NULL, uid INTEGER NOT NULL, st TEXT NOT NULL, PRIMARY KEY (eid, uid))',
]

class CloudError(Exception):
    """The online database could not be reached."""

class SqlError(Exception):
    """The online database refused a statement."""

def enc(v):
    if v is None:
        return {'type': 'null'}
    if isinstance(v, int):
        return {'type': 'integer', 'value': str(int(v))}
    if isinstance(v, float):
        return {'type': 'float', 'value': v}
    if isinstance(v, (bytes, bytearray)):
        return {'type': 'blob', 'base64': base64.b64encode(v).decode().rstrip('=')}
    return {'type': 'text', 'value': str(v)}

def dec(c):
    t = c.get('type')
    if t == 'null':
        return None
    if t == 'integer':
        return int(c['value'])
    if t == 'float':
        return float(c['value'])
    if t == 'blob':
        s = c['base64']
        return base64.b64decode(s + '=' * (-len(s) % 4))
    return c['value']

class Cloud:
    def __init__(self, url, token, log=print):
        u = urlsplit(url.strip())
        self.tls = u.scheme != 'http'
        if not self.tls and u.hostname not in ('127.0.0.1', 'localhost'):
            raise ValueError('the database address must start with libsql:// or https://')
        if not u.hostname:
            raise ValueError('the database address is not valid')
        self.host, self.port, self.token, self.log = u.hostname, u.port, token.strip(), log
        self.conn, self.used = None, 0
        self.lock = threading.Lock()
        self.pool = ThreadPoolExecutor(1)
        self.queue = OrderedDict()  # key -> (sql, args); a newer write with the same key replaces the older one
        self.n = 0
        self.sending = False
        self.fails = 0

    # ---- requests
    def run(self, stmts, tries=3):
        """Run statements in order. Returns [(rows, last_insert_rowid), ...]."""
        body = json.dumps({'requests': [{'type': 'execute', 'stmt': {'sql': s, 'args': [enc(a) for a in args]}} for s, args in stmts]
                           + [{'type': 'close'}]}).encode()
        with self.lock:
            for i in range(tries):
                try:
                    if self.conn and time.monotonic() - self.used > 3:  # the database closes quiet connections
                        self.conn.close()
                        self.conn = None
                    if not self.conn:
                        self.conn = (http.client.HTTPSConnection if self.tls else http.client.HTTPConnection)(self.host, self.port, timeout=10)
                    self.conn.request('POST', '/v2/pipeline', body, {'Authorization': 'Bearer ' + self.token, 'Content-Type': 'application/json'})
                    r = self.conn.getresponse()
                    data = r.read()
                    if r.status != 200:
                        raise CloudError('status %d' % r.status)
                    res = json.loads(data)['results']
                    self.used = time.monotonic()
                    break
                except (OSError, http.client.HTTPException, ValueError, KeyError, CloudError) as e:
                    try:
                        self.conn and self.conn.close()
                    finally:
                        self.conn = None
                    if i == tries - 1:
                        raise CloudError(str(e) or type(e).__name__)
                    time.sleep(0.3 * (i + 1))
        out = []
        for x in res[:len(stmts)]:
            if x.get('type') != 'ok':
                raise SqlError((x.get('error') or {}).get('message', 'refused'))
            q = x['response']['result']
            out.append(([tuple(dec(c) for c in row) for row in q['rows']], int(q.get('last_insert_rowid') or 0)))
        return out

    async def arun(self, stmts, tries=2):
        return await asyncio.get_running_loop().run_in_executor(self.pool, self.run, stmts, tries)

    def setup(self):
        self.run([(s, ()) for s in SCHEMA], tries=6)

    # ---- writes sent in the background
    def put(self, sql, args, key=None):
        self.n += 1
        self.queue[key or self.n] = (sql, args)

    async def push(self):
        """Send one batch. Returns True when it arrived (or nothing was waiting)."""
        if self.sending:
            return False
        if not self.queue:
            return True
        self.sending = True
        batch = [(k, self.queue[k]) for k in list(self.queue)[:40]]
        for k, _ in batch:
            del self.queue[k]
        try:
            await self.arun([v for _, v in batch])
            self.fails = 0
            return True
        except SqlError as e:  # one bad statement must not block the others: send them one by one
            self.log('database refused a batch:', e)
            for i, (k, v) in enumerate(batch):
                try:
                    await self.arun([v])
                except SqlError as e2:
                    self.log('database refused a change:', v[0][:40], e2)
                except CloudError:
                    self.restore(batch[i:])
                    return False
            return True
        except CloudError as e:
            self.restore(batch)
            self.fails += 1
            self.log('database not reachable, %d changes waiting:' % len(self.queue), e)
            return False
        finally:
            self.sending = False

    def restore(self, batch):
        newer = self.queue
        self.queue = OrderedDict(batch)
        for k, v in newer.items():
            self.queue[k] = v

    async def drain(self, seconds):
        end = time.monotonic() + seconds
        while (self.queue or self.sending) and time.monotonic() < end:
            if not await self.push():
                await asyncio.sleep(0.05 if self.sending else 0.3)
        return not self.queue and not self.sending

    async def worker(self):
        while True:
            await asyncio.sleep(1 if not self.fails else min(5, 1 + self.fails))
            try:
                await self.push()
            except Exception as e:
                self.log('database worker error', repr(e))
