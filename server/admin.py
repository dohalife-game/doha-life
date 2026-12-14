"""The admin: one account that may do anything in the game.

Which account this is stands in the environment variable ADMIN of the server (the name of an existing game account), never
in these files, because they are public. Without the variable nobody is admin. The browser shows the admin menu only
to this account, but that is not the protection: every request below is checked here again.
"""
import time
import cars
import biz as shops
from life import action, s  # s = the names of server.py

POWERS = ('god', 'run', 'fly', 'car', 'turbo', 'hide')
MAX = 10 ** 12
DO = {}


def named(name):
    """Is this the account name of the admin? Account names do not distinguish capital letters."""
    return bool(s.ADMIN) and isinstance(name, str) and name.lower() == s.ADMIN.lower()


def is_admin(p):
    return named(p.name)


def power(p, k):
    return is_admin(p) and bool((p.st.get('adm') or {}).get(k))


def hidden(p):
    return power(p, 'hide')


def do(fn):
    DO[fn.__name__] = fn
    return fn


@action
def admin(p, st, m, out):
    s.need(is_admin(p), 'unknown action')  # the same answer as for something that does not exist
    fn = DO.get(m.get('do'))
    s.need(fn, 'unknown action')
    fn(p, st, m, out)
    if fn not in (who, see, bans):
        s.log('admin', m.get('do'), str({k: v for k, v in m.items() if k not in ('t', 'a', 'do', 'rid')})[:160])


# ------------------------------------------------------------------ the admin's own account
@do
def power_(p, st, m, out):
    k = m.get('k')
    s.need(k in POWERS, 'unknown power')
    on, was = bool(m.get('on')), hidden(p)
    adm = st.setdefault('adm', {})
    if on:
        adm[k] = 1
    else:
        adm.pop(k, None)
    if k == 'car' and on:
        fix(p, st, m, out)
    if k == 'hide' and on != was and p.room:
        p.room.broadcast({'t': 'pleave', 'id': p.uid} if on else {'t': 'pjoin', **p.public()}, skip=p)
    out['adm'] = adm


@do
def money(p, st, m, out):
    k = m.get('k')
    s.need(k in ('money', 'bank', 'hasanat'), 'unknown')
    amt = s.as_int(m.get('amt'), -MAX, MAX)
    new = min(MAX, max(0, amt if m.get('set') else int(st[k]) + amt))
    diff, st[k] = new - int(st[k]), new
    if k != 'hasanat' and diff:
        s.tx(st, diff, 'Admin: ' + ('cash' if k == 'money' else 'bank'))
    out['amt'] = diff


@do
def car(p, st, m, out):
    col = str(m.get('color') or '#f4f4f2').lower()
    s.need(m.get('model') in s.CARS and s.HEX.match(col), 'unknown car')
    s.need(len(st['vehicles']) < cars.C()['maxCars'], 'You have %d cars already. Sell one first' % cars.C()['maxCars'])
    c = cars.new_car(p, m['model'], col, 0)
    c['log'] = [[int(time.time()), 'From the admin menu', 0]]
    if not st.get('activeCar'):
        st['activeCar'] = c['id']
    out['id'] = c['id']


@do
def fix(p, st, m, out):
    for c in st['vehicles']:
        cars.fill_in(c, p.name)
        c['fuel'], c['damage'] = cars.tank(c), 0


def add_place(st, pid):
    q = s.POIS[pid]
    if q['type'] == 'property':
        if pid not in st['properties']:
            st['properties'].append(pid)
            return 1
    elif q.get('biz') and pid not in st['businesses']:
        st['businesses'].append(pid)
        st['bizData'].pop(pid, None)
        shops.fill_in(st, pid)
        return 1
    return 0


@do
def place(p, st, m, out):
    """One home or business, or all of them ("homes", "shops")."""
    pid = m.get('id')
    if pid in ('homes', 'shops'):
        L = [k for k, q in s.POIS.items() if (q['type'] == 'property') == (pid == 'homes') and (q['type'] == 'property' or q.get('biz'))]
    else:
        s.need(isinstance(pid, str) and pid in s.POIS and (s.POIS[pid]['type'] == 'property' or s.POIS[pid].get('biz')), 'unknown place')
        L = [pid]
    out['n'] = sum(add_place(st, k) for k in L)


@do
def clothes(p, st, m, out):
    new = [k for k in s.OUTFITS if k not in st['wardrobe']]
    st['wardrobe'].extend(new)
    out['n'] = len(new)


@do
def mission(p, st, m, out):
    """Complete a mission (with its reward), or make it new again. id "all" = every mission."""
    if m.get('id') == 'all':
        L = list(s.MISSIONS)
    else:
        L = [s.as_int(m.get('id'), 1, max(s.MISSIONS))]
        s.need(L[0] in s.MISSIONS, 'unknown mission')
    money_, has, n = 0, 0, 0
    for mid in L:
        key, ms = str(mid), s.MISSIONS[mid]
        p.mstart.pop(mid, None)
        if m.get('on'):
            if not st['q'].get(key):
                st['q'][key] = 1
                money_, has, n = money_ + (ms.get('money') or 0), has + (ms.get('hasanat') or 0), n + 1
        elif st['q'].pop(key, None):
            st['_t'].pop('m:%d' % mid, None)
            n += 1
    if money_:
        st['money'] += money_
        s.tx(st, money_, 'Admin: missions')
    st['hasanat'] += has
    out.update(n=n, money=money_, hasanat=has)


# ------------------------------------------------------------------ the session: clock and weather
def tell(r):
    r.broadcast({'t': 'w', 'p': [], 'tm': round(r.game_time(), 2), 'day': r.day(), 'wx': r.weather})


@do
def clock(p, st, m, out):
    s.need(p.room, 'Join a session first')
    p.room.time0 += s.as_int(m.get('h'), 0, 1439) - p.room.game_time()
    tell(p.room)


@do
def weather(p, st, m, out):
    """Change the weather; with "hold" it stays until the admin changes it."""
    r, w = p.room, m.get('w')
    s.need(r and (w is None or w in [k for k, _ in s.WEATHERS]), 'unknown weather')
    if w:
        r.weather = w
    r.next_weather = float('inf') if m.get('hold') else s.now() + 300
    tell(r)


# ------------------------------------------------------------------ other players
def online(uid):
    o = s.ONLINE.get(uid)
    s.need(o, 'This player is not online any more')
    return o


def other(p, uid):
    o = online(uid)
    s.need(o is not p, 'That is you')
    return o


@do
def who(p, st, m, out):
    r = p.room
    out['list'] = [{'id': o.uid, 'name': o.name, 'room': o.room.name if o.room else '', 'here': o.room is r} for o in list(s.ONLINE.values())[:200] if o is not p]
    out['hold'] = bool(r and r.next_weather == float('inf'))


@do
def see(p, st, m, out):
    o = online(m.get('id'))
    x, z = o.eff()
    q = o.st
    out.update(id=o.uid, name=o.name, x=x, z=z, code=o.room.code if o.room else '', room=o.room.name if o.room else '', here=o.room is p.room,
               inside=s.POIS[o.inside]['name'] if o.inside in s.POIS else '', car=bool(o.veh), money=int(q['money']), bank=int(q['bank']), hasanat=int(q['hasanat']),
               homes=len(q['properties']), shops=len(q['businesses']), cars=len(q['vehicles']), missions=len(q['q']))


@do
def give(p, st, m, out):
    o, amt = other(p, m.get('id')), s.as_int(m.get('amt'), 1, 10 ** 9)
    o.st['money'] = min(MAX, int(o.st['money']) + amt)
    s.tx(o.st, amt, 'Gift from ' + p.name)
    o.dirty = True
    o.push()
    o.ws.send({'t': 'ev', 'kind': 'gift', 'from': p.uid, 'name': p.name, 'amt': amt})


@do
def pull(p, st, m, out):
    """Bring a player of this session to the admin."""
    o = other(p, m.get('id'))
    s.need(p.room and o.room is p.room, 'This player is in another session')
    x, z = p.eff()
    o.ws.send({'t': 'ev', 'kind': 'pull', 'name': p.name, 'x': round(x, 1), 'z': round(z, 1)})


@do
def say(p, st, m, out):
    text = s.clean_text(m.get('text') or '', 200)
    s.need(text, 'Write a message first')
    rooms = list(s.ROOMS.values()) if m.get('all') else [p.room] if p.room else []
    for r in rooms:
        r.broadcast({'t': 'ev', 'kind': 'admin', 'text': text})
    out['n'] = sum(len(r.players) for r in rooms)


def put_out(o, why):
    o.ws.send({'t': 'kick', 'reason': why})
    s.leave_room(o)
    s.flush(o)
    o.ws.close()


@do
def kick(p, st, m, out):
    o = other(p, m.get('id'))
    put_out(o, 'The admin removed you from the session. ' + (s.clean_text(m.get('why') or '', 80)))


@do
def ban(p, st, m, out):
    """Close the online game for an account: for some days, or for ever (days 0)."""
    r = s.db.one('SELECT id, name FROM users WHERE name=?', str(m.get('name') or '')[:16])
    s.need(r, 'No player with this name')
    s.need(r[0] != p.uid, 'You cannot ban yourself')
    days = s.as_int(m.get('days'), 0, 3650)
    s.db.w('INSERT OR REPLACE INTO bans (uid, until, why) VALUES (?,?,?)', r[0], int(time.time()) + days * 86400 if days else 0, s.clean_text(m.get('why') or '', 80))
    o = s.ONLINE.get(r[0])
    if o:
        put_out(o, banned(r[0]))
    out['name'] = r[1]


@do
def unban(p, st, m, out):
    s.db.w('DELETE FROM bans WHERE uid=?', s.as_int(m.get('id'), 1, 2 ** 53))
    bans(p, st, m, out)


@do
def bans(p, st, m, out):
    out['bans'] = [{'id': u, 'name': s.name_of(u), 'until': t, 'why': w} for u, t, w in s.db.q('SELECT uid, until, why FROM bans ORDER BY rowid DESC LIMIT 200') if not t or t > time.time()]


def banned(uid):
    """The text a banned player reads, or nothing."""
    r = s.db.one('SELECT until, why FROM bans WHERE uid=?', uid)
    if not r or (r[0] and r[0] <= time.time()) or named(s.name_of(uid)):
        return ''
    end = time.strftime('until %d %B %Y', time.gmtime(r[0])) if r[0] else 'for ever'
    return 'The online game is closed for your account %s.%s' % (end, ' Reason: ' + r[1] if r[1] else '')


def at_start():
    if s.ADMIN:
        r = s.db.one('SELECT name FROM users WHERE name=?', s.ADMIN)
        s.log('admin account: ' + (r[0] if r else 'ADMIN is set, but there is no game account with that name'))


DO['power'] = DO.pop('power_')
