"""Rules of homes (and the other life systems): furniture, walls and floors, locks, guests, selling.

server.py hands over its own names with setup(globals()). The numbers come from data/life.json, which the game reads too.
Every action gets (p, st, m, out) and raises server.Fail when it is not allowed.
"""
import json, re, time

G = {}


class _Srv:
    def __getattr__(self, k):
        return G[k]


s = _Srv()
LIFE = {}
ACTIONS = {}
HEX = re.compile(r'#[0-9a-f]{6}')


def setup(names):
    global G
    G = names
    LIFE.update(json.loads((names['ROOT'] / 'data' / 'life.json').read_text(encoding='utf-8')))


def action(fn):
    ACTIONS[fn.__name__] = fn
    return fn


def num(v, lo, hi):
    s.need(isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi, 'bad number')
    return round(float(v), 2)


# ------------------------------------------------------------------ homes
def H():
    return LIFE['homes']


def kind_of(pid):
    return H()['kinds'].get(s.POIS[pid].get('kind')) or H()['kinds']['apartment']


def starter(st, pid):
    """What a home looks like before the owner changes anything."""
    it = [[i[0], i[1], i[2], i[3], i[4] if len(i) > 4 else '', 0] for i in kind_of(pid)['it']]
    old = st.get('furniture', {}).get(pid) or {}
    have = {i[0] for i in it}
    for k in ('chandelier', 'art'):  # bought before homes could be furnished freely
        if old.get(k) and k not in have:
            it.append([k, None, None, 0, '', 0])
    return {'it': it, 'w': {}, 'f': {}, 'wp': [], 'fp': [], 'lock': 1, 'ds': [], 'n': sum(1 for v in old.values() if v)}


def home_of(st, pid, keep=False):
    h = st.setdefault('homes', {}).get(pid)
    if not h:
        h = starter(st, pid)
        if keep:
            st['homes'][pid] = h
    return h


def my_home(p, m):
    pid = m.get('prop')
    s.need(isinstance(pid, str) and pid in p.st['properties'] and pid in s.POIS, 'This is not your home')
    return pid, home_of(p.st, pid, True)


def spot(pid, m):
    k = kind_of(pid)
    if m.get('x') is None:
        return [None, None, 0]
    return [num(m.get('x'), -k['w'] / 2, k['w'] / 2), num(m.get('z'), -k['d'] / 2, k['d'] / 2), int(num(m.get('r', 0), -360, 720)) % 360]


def item_at(h, m):
    k = s.as_int(m.get('k'), 0, 500)
    s.need(k < len(h['it']) and h['it'][k][0] == m.get('i'), 'That piece of furniture was moved — please try again')
    return k, h['it'][k]


def cash_out(st, price, why):
    s.need(st['money'] + st['bank'] >= price, 'not enough funds (cash + bank)')
    s.pay_from_funds(st, price)
    s.tx(st, -price, why)


def tell_guests(p, pid):
    """Everybody who is inside this home sees the change at once."""
    key = '%s#%d' % (pid, p.uid)
    if p.room:
        msg = {'t': 'ev', 'kind': 'home', 'key': key, 'h': home_of(p.st, pid)}
        for o in p.room.players.values():
            if o is not p and o.place == key:
                o.ws.send(msg)


@action
def hbuy(p, st, m, out):
    pid, h = my_home(p, m)
    f = H()['items'].get(m.get('i'))
    s.need(f, 'unknown furniture')
    s.need(len(h['it']) < H()['max'], 'Your home is full. Sell something first')
    c = str(m.get('c') or '').lower()
    s.need(not c or (f[9] and HEX.fullmatch(c)), 'bad colour')
    place = spot(pid, m)
    cash_out(st, f[2], f[0])
    h['it'].append([m['i']] + place + [c, 0])
    h['n'] = h.get('n', 0) + 1
    if m['i'] in ('chandelier', 'art'):
        st['furniture'].setdefault(pid, {})[m['i']] = True
    out['k'] = len(h['it']) - 1
    tell_guests(p, pid)


@action
def hmove(p, st, m, out):
    pid, h = my_home(p, m)
    _, it = item_at(h, m)
    it[1:4] = spot(pid, m)
    tell_guests(p, pid)


@action
def hsell(p, st, m, out):
    pid, h = my_home(p, m)
    k, it = item_at(h, m)
    back = int(H()['items'][it[0]][2] * H()['sellBack'])
    del h['it'][k]
    st['money'] += back
    s.tx(st, back, 'Sold: ' + H()['items'][it[0]][0])
    out['amt'] = back
    tell_guests(p, pid)


@action
def hset(p, st, m, out):
    """Switch a TV or a lamp; guests may do it too."""
    if m.get('o'):
        o = p.room.players.get(m['o']) if p.room else None
        pid = str(m.get('prop'))
        s.need(o and p.place == '%s#%d' % (pid, o.uid), 'You are not in this home')
        owner, h = o, home_of(o.st, pid, True)
    else:
        pid, h = my_home(p, m)
        owner = p
    _, it = item_at(h, m)
    it[5] = s.as_int(m.get('on'), 0, 9)
    owner.dirty = True
    tell_guests(owner, pid)
    if owner is not p:
        owner.push()


def finish(p, st, m, what, own, val, price, why):
    pid, h = my_home(p, m)
    room = m.get('room')
    n = len(kind_of(pid)['rooms'])
    if room != 'all':
        room = s.as_int(room, 0, n - 1)
    if val not in h[own]:
        cash_out(st, price, why)
        h[own].append(val)
    for r in range(n) if room == 'all' else [room]:
        h[what][str(r)] = val
    tell_guests(p, pid)


@action
def hwall(p, st, m, out):
    s.need(m.get('c') in H()['walls'], 'bad colour')
    finish(p, st, m, 'w', 'wp', m['c'], H()['paint'], 'Wall paint')


@action
def hfloor(p, st, m, out):
    s.need(m.get('f') in H()['floors'], 'bad floor')
    finish(p, st, m, 'f', 'fp', m['f'], H()['floor'], 'New flooring')


@action
def hlock(p, st, m, out):
    _, h = my_home(p, m)
    h['lock'] = 1 if m.get('lock') else 0


@action
def hsave(p, st, m, out):
    """Remember how the home is furnished now."""
    _, h = my_home(p, m)
    d = {'n': s.clean_text(m.get('name') or 'My design', 24), 'it': [i[:4] for i in h['it'] if i[1] is not None], 'w': dict(h['w']), 'f': dict(h['f'])}
    k = s.as_int(m.get('slot'), 0, H()['designs'] - 1)
    if k < len(h['ds']):
        h['ds'][k] = d
    else:
        h['ds'].append(d)


def apply_design(h, d):
    left = [list(i) for i in d['it']]
    for it in h['it']:
        k = next((k for k, q in enumerate(left) if q[0] == it[0]), None)
        it[1:4] = left.pop(k)[1:4] if k is not None else [None, None, 0]
    h['w'], h['f'] = dict(d['w']), dict(d['f'])


@action
def hload(p, st, m, out):
    pid, h = my_home(p, m)
    k = s.as_int(m.get('slot'), 0, H()['designs'] - 1)
    s.need(k < len(h['ds']), 'no such design')
    apply_design(h, h['ds'][k])
    tell_guests(p, pid)


def resale(st, pid):
    h = home_of(st, pid)
    f = sum(H()['items'][i[0]][2] for i in h['it'] if i[0] in H()['items'])
    return int(s.POIS[pid]['price'] * H()['resale'] + f * H()['sellBack'])


@action
def psell(p, st, m, out):
    pid, h = my_home(p, m)
    s.need(not (p.place or '').startswith('%s#%d' % (pid, p.uid)), 'Step outside first')
    s.need(not (p.room and any(o.place in ('%s#%d' % (pid, p.uid), '%s#%dg' % (pid, p.uid)) for o in p.room.players.values())), 'You still have guests inside')
    amt = resale(st, pid)
    st['properties'].remove(pid)
    st['homes'].pop(pid, None)
    st['furniture'].pop(pid, None)
    for c in st['vehicles']:
        if c.get('at') == pid:
            c.pop('at')
    if st.get('home') == pid:
        st['home'] = None
    st['bank'] += amt
    s.tx(st, amt, 'Sold property: ' + s.POIS[pid]['name'])
    out['amt'] = amt


def rent_of(st, pid):
    """A well furnished home brings up to a quarter more rent."""
    pr = s.POIS[pid]
    h = st.get('homes', {}).get(pid)
    extra = 0
    if h:
        worth = sum(H()['items'][i[0]][2] for i in h['it'] if i[0] in H()['items'] and i[1] is not None)
        extra = min(H()['rentBonus'], worth / pr['price'] * 2)
    return round(pr.get('rent', 0) * (1 + extra))


# guests ---------------------------------------------------------------------
def place(p, ins):
    """(building, place) of a player. Inside somebody's home the place also names the owner, so homes never mix."""
    if not isinstance(ins, str):
        return None, None
    if '#' in ins:
        pid, _, u = ins.partition('#')
        u = u[:-1] if u.endswith('g') else u  # the garage of the home
        if pid in s.POIS and s.POIS[pid]['type'] == 'property' and u.isdigit() and len(u) < 12:
            if int(u) == p.uid and pid in p.st['properties'] or time.time() - p.grants.get((pid, int(u)), 0) < 7200:
                return pid, ins
        return None, None
    return (ins, ins) if ins in s.POIS else (None, None)


def mate(p, uid):
    o = p.room.players.get(uid) if p.room else None
    s.need(o and o is not p, 'This player is not in your session')
    return o


def home_card(o, pid):
    import cars
    return {'prop': pid, 'owner': o.uid, 'ownerName': o.name, 'h': home_of(o.st, pid), 'cars': cars.garage_cars(o.st, pid)}


@action
def hwho(p, st, m, out):
    """Which players of this session own this address?"""
    pid = m.get('prop')
    s.need(pid in s.POIS, 'unknown home')
    out['list'] = [{'id': o.uid, 'name': o.name, 'lock': home_of(o.st, pid).get('lock', 1), 'in': o.place == '%s#%d' % (pid, o.uid)}
                   for o in (p.room.players.values() if p.room else []) if o is not p and pid in o.st['properties']][:12]


@action
def hring(p, st, m, out):
    """Ring the bell: an open door lets you in, otherwise the owner is asked."""
    o, pid = mate(p, m.get('to')), m.get('prop')
    s.need(pid in o.st['properties'], 'They do not live here')
    ex, ez = p.eff()
    s.need(s.dist(ex, ez, s.POIS[pid]['x'], s.POIS[pid]['z']) < 40, 'Go to the front door first')
    if not home_of(o.st, pid).get('lock', 1) or time.time() - p.invites.get((pid, o.uid), 0) < 1800:
        p.grants[(pid, o.uid)] = time.time()
        out['home'] = home_card(o, pid)
        return
    s.need(time.time() - p.rang.get(o.uid, 0) > 5, 'You just rang the bell')
    p.rang[o.uid] = time.time()
    o.knocks[p.uid] = (pid, time.time())
    o.ws.send({'t': 'ev', 'kind': 'knock', 'from': p.uid, 'name': p.name, 'prop': pid, 'place': s.POIS[pid]['name']})


@action
def hanswer(p, st, m, out):
    o = mate(p, m.get('to'))
    pid, t = p.knocks.pop(o.uid, (None, 0))
    s.need(pid and time.time() - t < 120 and pid in st['properties'], 'They already left')
    if m.get('ok'):
        o.grants[(pid, p.uid)] = time.time()
        o.ws.send({'t': 'ev', 'kind': 'homeOpen', 'from': p.uid, 'name': p.name, **home_card(p, pid)})
    else:
        o.ws.send({'t': 'ev', 'kind': 'homeNo', 'from': p.uid, 'name': p.name})


@action
def hinvite(p, st, m, out):
    o = mate(p, m.get('to'))
    pid, _ = my_home(p, m)
    o.invites[(pid, p.uid)] = time.time()
    o.ws.send({'t': 'ev', 'kind': 'homeInvite', 'from': p.uid, 'name': p.name, 'prop': pid, 'place': s.POIS[pid]['name']})


@action
def hvisit(p, st, m, out):
    """Accept an invitation."""
    o, pid = mate(p, m.get('to')), m.get('prop')
    s.need(pid in o.st['properties'] and time.time() - p.invites.get((pid, o.uid), 0) < 1800, 'The invitation expired')
    p.grants[(pid, o.uid)] = time.time()
    out['home'] = home_card(o, pid)


@action
def hbye(p, st, m, out):
    """Ask the guests to leave."""
    pid, _ = my_home(p, m)
    n = 0
    for o in p.room.players.values() if p.room else []:
        o.invites.pop((pid, p.uid), None)
        if o.grants.pop((pid, p.uid), None) and o.place in ('%s#%d' % (pid, p.uid), '%s#%dg' % (pid, p.uid)):
            n += 1
            o.ws.send({'t': 'ev', 'kind': 'homeBye', 'name': p.name, 'key': o.place})
    out['n'] = n
