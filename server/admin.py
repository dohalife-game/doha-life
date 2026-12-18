"""The admin: one account that may do anything in the game.

Which account this is stands in the environment variable ADMIN of the server (the name of an existing game account), never
in these files, because they are public. Without the variable nobody is admin. The browser shows the admin menu only
to this account, but that is not the protection: every request below is checked here again.

The admin can choose managers. A manager has only the rights that the admin switched on (RIGHTS), each with limits, and
never money, gifts, free things, missions, invisibility or flying. Managers can do nothing to the admin or to each other.
"""
import time
import cars
import biz as shops
from life import action, s  # s = the names of server.py

POWERS = ('god', 'run', 'fly', 'car', 'turbo', 'hide')
MAX = 10 ** 12
RIGHTS = {  # what each right of a manager opens
    'out': ('kick',), 'ban': ('ban', 'unban', 'bans'), 'say': ('say',), 'world': ('clock', 'weather'), 'move': ('pull',), 'fun': ('power',)}
START = ('out', 'say', 'world', 'move', 'fun')  # what a new manager has; closing accounts must be switched on by the admin
FUN = ('god', 'run')
WAIT = {'kick': 2, 'ban': 2, 'pull': 3, 'say': 10, 'clock': 5, 'weather': 5}  # seconds between two actions of a manager
BANS_A_DAY = 5
MANAGERS = 20
LAST = {}
DO = {}


def named(name):
    """Is this the account name of the admin? Account names do not distinguish capital letters."""
    return bool(s.ADMIN) and isinstance(name, str) and name.lower() == s.ADMIN.lower()


def is_admin(p):
    return named(p.name)


def rights(uid):
    """The rights of a manager, or None for everybody else."""
    r = s.db.one('SELECT rights FROM managers WHERE uid=?', uid)
    return [k for k in r[0].split(',') if k in RIGHTS] if r else None


def safe(uid):
    """The admin and the managers: no manager can do anything to them."""
    return named(s.name_of(uid)) or rights(uid) is not None


def welcome(p):
    if is_admin(p):
        return {'admin': True}
    R = rights(p.uid)
    return {} if R is None else {'mgr': R}


def power(p, k):
    return bool((p.st.get('adm') or {}).get(k)) and (is_admin(p) or (k in FUN and 'fun' in (rights(p.uid) or ())))


def hidden(p):
    return power(p, 'hide')


def do(fn):
    DO[fn.__name__] = fn
    return fn


@action
def admin(p, st, m, out):
    R = None if is_admin(p) else rights(p.uid)
    s.need(is_admin(p) or R is not None, 'unknown action')  # the same answer as for something that does not exist
    k = m.get('do')
    fn = DO.get(k) if isinstance(k, str) else None
    s.need(fn, 'unknown action')
    if R is not None:
        s.need(k in ('who', 'see') or any(k in RIGHTS[q] for q in R), 'Managers cannot do this')
        key, t = (p.uid, k), s.now()
        s.need(t - LAST.get(key, 0) >= WAIT.get(k, 0), 'Wait a few seconds')
    fn(p, st, m, out)
    if R is not None and k in WAIT:
        LAST[key] = t
    if fn not in (who, see, bans, managers, reports):
        s.log('manager ' + p.name if R is not None else 'admin', k, str({k: v for k, v in m.items() if k not in ('t', 'a', 'do', 'rid')})[:160])


def note(p, act, tid=0, x=0, text=''):
    """Write down what a manager did, so that the admin can read it. The admin's own actions are not listed."""
    if is_admin(p):
        return
    i = s.social.new_id()
    s.db.w('INSERT OR REPLACE INTO mlog (id, uid, act, tid, x, note) VALUES (?,?,?,?,?,?)', i, p.uid, act, tid, x, text[:80])
    old = s.db.one('SELECT id FROM mlog ORDER BY id DESC LIMIT 1 OFFSET 500')
    if old:
        s.db.w('DELETE FROM mlog WHERE id<=?', old[0])


# ------------------------------------------------------------------ the managers (only for the admin)
def find_name(name):
    r = s.db.one('SELECT id, name FROM users WHERE name=?', str(name or '')[:16])
    s.need(r, 'No player with this name')
    return r


def tell_manager(uid):
    o = s.ONLINE.get(uid)
    if o:
        o.ws.send({'t': 'ev', 'kind': 'mgr', 'm': rights(uid)})


@do
def managers(p, st, m, out):
    out['managers'] = [{'id': u, 'name': s.name_of(u), 't': t, 'rights': [k for k in R.split(',') if k in RIGHTS], 'on': u in s.ONLINE} for u, t, R in s.db.q('SELECT uid, t, rights FROM managers ORDER BY t')]
    out['log'] = [{'t': i // 1000, 'by': s.name_of(u), 'act': a, 'name': s.name_of(w) if w else '', 'x': x, 'note': n} for i, u, a, w, x, n in s.db.q('SELECT id, uid, act, tid, x, note FROM mlog ORDER BY id DESC LIMIT 40')]


@do
def mgr_add(p, st, m, out):
    uid, name = find_name(m.get('name'))
    s.need(uid != p.uid, 'You are the admin already')
    s.need(rights(uid) is None, 'This player is a manager already')
    s.need(s.db.one('SELECT COUNT(*) FROM managers')[0] < MANAGERS, 'You have %d managers already' % MANAGERS)
    s.db.w('INSERT OR REPLACE INTO managers (uid, t, rights) VALUES (?,?,?)', uid, int(s.now()), ','.join(START))
    tell_manager(uid)
    managers(p, st, m, out)
    out.update(id=uid, name=name)


@do
def mgr_set(p, st, m, out):
    uid, k = s.as_int(m.get('id'), 1, 2 ** 53), m.get('k')
    R = rights(uid)
    s.need(R is not None, 'This player is not a manager')
    s.need(isinstance(k, str) and k in RIGHTS, 'unknown right')
    s.db.w('UPDATE managers SET rights=? WHERE uid=?', ','.join(q for q in RIGHTS if (bool(m.get('on')) if q == k else q in R)), uid)
    tell_manager(uid)
    managers(p, st, m, out)


@do
def mgr_del(p, st, m, out):
    uid = s.as_int(m.get('id'), 1, 2 ** 53)
    s.need(rights(uid) is not None, 'This player is not a manager')
    s.db.w('DELETE FROM managers WHERE uid=?', uid)
    tell_manager(uid)
    managers(p, st, m, out)


# ------------------------------------------------------------------ the admin's own account
@do
def power_(p, st, m, out):
    k = m.get('k')
    s.need(isinstance(k, str) and k in POWERS, 'unknown power')
    s.need(is_admin(p) or k in FUN, 'Managers cannot do this')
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
        c.pop('dents', None)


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
    h = s.as_int(m.get('h'), 0, 1439)
    p.room.time0 += h - p.room.game_time()
    tell(p.room)
    note(p, 'clock', x=h)


@do
def weather(p, st, m, out):
    """Change the weather; with "hold" it stays until the admin changes it."""
    r, w = p.room, m.get('w')
    s.need(r and (w is None or w in [k for k, _ in s.WEATHERS]), 'unknown weather')
    s.need(is_admin(p) or (w and not m.get('hold')), 'Managers cannot do this')
    if w:
        r.weather = w
    r.next_weather = float('inf') if m.get('hold') else s.now() + 300
    tell(r)
    note(p, 'weather', text=w or '')


# ------------------------------------------------------------------ other players
def seen_by(p, o):
    """A manager does not see an invisible admin, nor players in private sessions of others."""
    return is_admin(p) or (not hidden(o) and o.room is not None and (o.room is p.room or not o.room.private))


def online(p, uid):
    o = s.ONLINE.get(uid) if isinstance(uid, int) else None
    s.need(o and seen_by(p, o), 'This player is not online any more')
    return o


def other(p, uid):
    o = online(p, uid)
    s.need(o is not p, 'That is you')
    s.need(is_admin(p) or not safe(o.uid), 'Managers cannot do this to the admin or to each other')
    return o


@do
def who(p, st, m, out):
    r = p.room
    out['list'] = [{'id': o.uid, 'name': o.name, 'room': o.room.name if o.room else '', 'here': o.room is r} for o in list(s.ONLINE.values()) if o is not p and seen_by(p, o)][:200]
    out['hold'] = bool(r and r.next_weather == float('inf'))


@do
def see(p, st, m, out):
    o = online(p, m.get('id'))
    x, z = o.eff()
    q = o.st
    out.update(id=o.uid, name=o.name, x=x, z=z, code=o.room.code if o.room else '', room=o.room.name if o.room else '', here=o.room is p.room,
               inside=s.POIS[o.inside]['name'] if o.inside in s.POIS else '', car=bool(o.veh), safe=safe(o.uid), mgr=rights(o.uid) is not None)
    if is_admin(p):  # what a player owns is nobody else's business
        out.update(money=int(q['money']), bank=int(q['bank']), hasanat=int(q['hasanat']),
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
    o.ws.send({'t': 'ev', 'kind': 'pull', 'name': p.name, 'x': round(x, 1), 'z': round(z, 1), **({} if is_admin(p) else {'mgr': 1})})
    note(p, 'pull', o.uid)


@do
def say(p, st, m, out):
    text = s.clean_text(m.get('text') or '', 200)
    s.need(text, 'Write a message first')
    s.need(is_admin(p) or not m.get('all'), 'Managers can write only to their own session')
    rooms = list(s.ROOMS.values()) if m.get('all') else [p.room] if p.room else []
    for r in rooms:
        r.broadcast({'t': 'ev', 'kind': 'admin', 'text': text, **({} if is_admin(p) else {'by': p.name})})
    out['n'] = sum(len(r.players) for r in rooms)
    note(p, 'say', text=text)


def put_out(o, why):
    o.ws.send({'t': 'kick', 'reason': why})
    s.leave_room(o)
    s.flush(o)
    o.ws.close()


@do
def kick(p, st, m, out):
    o = other(p, m.get('id'))
    why = s.clean_text(m.get('why') or '', 80)
    put_out(o, ('The admin removed you from the session. ' if is_admin(p) else 'A manager removed you from the session. ') + why)
    note(p, 'kick', o.uid, text=why)


@do
def ban(p, st, m, out):
    """Close the online game for an account: for some days, or for ever (days 0). A manager can close it for one day."""
    r = find_name(m.get('name'))
    s.need(r[0] != p.uid, 'You cannot ban yourself')
    days, why = s.as_int(m.get('days'), 0, 3650), s.clean_text(m.get('why') or '', 80)
    until = int(time.time()) + days * 86400 if days else 0
    if not is_admin(p):
        s.need(not safe(r[0]), 'Managers cannot do this to the admin or to each other')
        s.need(days == 1, 'Managers can close an account for one day only')
        s.need(not banned(r[0]), 'This account is closed already')
        s.need(s.db.one("SELECT COUNT(*) FROM mlog WHERE uid=? AND act='ban' AND id>?", p.uid, int((s.now() - 86400) * 1000))[0] < BANS_A_DAY, 'You can close %d accounts in one day' % BANS_A_DAY)
    s.db.w('INSERT OR REPLACE INTO bans (uid, until, why) VALUES (?,?,?)', r[0], until, why)
    note(p, 'ban', r[0], until, why)
    o = s.ONLINE.get(r[0])
    if o:
        put_out(o, banned(r[0]))
    out['name'] = r[1]


@do
def unban(p, st, m, out):
    uid = s.as_int(m.get('id'), 1, 2 ** 53)
    s.need(is_admin(p) or own_ban(p, uid), 'You can open only accounts that you closed yourself')
    s.db.w('DELETE FROM bans WHERE uid=?', uid)
    note(p, 'unban', uid)
    bans(p, st, m, out)


def own_ban(p, uid):
    """Did this manager close the account, and has nobody changed that since?"""
    return bool(s.db.one("SELECT 1 FROM bans b JOIN mlog l ON l.tid=b.uid AND l.x=b.until AND l.act='ban' WHERE b.uid=? AND l.uid=?", uid, p.uid))


@do
def bans(p, st, m, out):
    out['bans'] = [{'id': u, 'name': s.name_of(u), 'until': t, 'why': w} for u, t, w in s.db.q('SELECT uid, until, why FROM bans ORDER BY rowid DESC LIMIT 200') if (not t or t > time.time()) and (is_admin(p) or own_ban(p, u))]


@do
def reports(p, st, m, out):
    """What players reported about voice chat, newest first. Only the admin reads them."""
    s.need(is_admin(p), 'unknown action')
    import school
    out['reports'] = school.REPORTS[-100:][::-1]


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
