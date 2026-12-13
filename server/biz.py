"""Rules of businesses: goods, prices, customers, staff, the till, upgrades, campaigns, serving customers, selling the shop.

Sales are worked out from the time that passed (one real second is one game minute), so nothing has to run in the
background. The numbers come from data/life.json ("biz"); the normal daily profit of a shop comes from the catalogue.
What a shop remembers (in bizData): level, staff (number), crew, st (stock), pr (prices in %), ca (part customers),
t (worked out until), till, rep (stars), auto, up, promo, hist, cand (people looking for a job), sv (own serving).
"""
import math, random, secrets, time
from life import LIFE, action, cash_out, num, s

DAY = 1440


def C():
    return LIFE['biz']


def base(pid):
    return s.POIS[pid]['biz'][1]


def kind(pid):
    q = s.POIS[pid]
    t = q.get('bizType') or q['type']
    return C()['kinds']['grocery' if t == 'supermarket' else t if t in C()['kinds'] else 'trader']


def units(pid, i):
    """Pieces sold on a normal day."""
    line = kind(pid)['l'][i]
    return base(pid) * line[4] / (line[3] - line[2])


def cap(pid, d, i):
    return max(3, math.ceil(units(pid, i) * C()['cap'] * (1 + s.BIZ['levelBonus'] * (d['level'] - 1))))


def cost(pid, d, i, auto=False):
    """What one piece costs the shop."""
    line = kind(pid)['l'][i]
    margin = line[3] - line[2]
    return line[2] - (C()['gear'] * margin if d['up'].get('gear') else 0) + (C()['fee'] * margin if auto and not role(d, 2) else 0)


def price(pid, d, i):
    return max(1, round(kind(pid)['l'][i][3] * d['pr'][i] / 100))


def role(d, r):
    """Best skill among the employees with this job (0 = nobody)."""
    return max([c['k'] for c in d['crew'] if c['r'] == r] or [0])


def person(pid, r=None):
    k = random.choice([1, 2, 2, 3, 3, 3, 4, 4, 5])
    return {'n': random.choice(C()['names']), 'r': random.randrange(4) if r is None else r, 'k': k, 'w': round(base(pid) * C()['wage'] * (0.7 + 0.1 * k))}


def fill_in(st, pid):
    """Adds what a new shop, or a shop of an older save, does not have yet."""
    d = st['bizData'].setdefault(pid, {'staff': 0, 'level': 1})
    d.setdefault('staff', 0)
    d.setdefault('level', 1)
    if 'st' not in d:
        n = len(kind(pid)['l'])
        d.update(up={}, crew=[person(pid, i % 3) for i in range(d['staff'])], pr=[100] * n, ca=[0] * n, till=0, rep=3.8, auto=1, t=int(s.now()), hist=[], promo=0, cand=[], ct=0, sv=0)
        d['st'] = [math.ceil(cap(pid, d, i) / 2) for i in range(n)]
    return d


def growth(d):
    """Customers compared with a normal day."""
    k, t = C(), s.now()
    g = 1 + s.BIZ['levelBonus'] * (d['level'] - 1)
    g *= 1 + sum(k['staff'] * (0.7 + 0.1 * c['k']) for c in d['crew'])
    g *= 1 + sum(v for u, v in k['grow'].items() if d['up'].get(u))
    if d['promo'] > t:
        g *= 1 + k['promo']['g']
    return g * (0.62 + 0.1 * d['rep'])


def demand(pid, d, i):
    """Customers react to the price; with a small margin they react more."""
    line = kind(pid)['l'][i]
    return min(3, (d['pr'][i] / 100) ** (-0.9 / (1 - line[2] / line[3])))


def restock(st, pid, d, i, n, auto=False, till_only=False):
    """Orders up to n pieces, paid from the till, then from the owner. Returns the pieces that arrived."""
    n = min(n, cap(pid, d, i) - d['st'][i])
    c = cost(pid, d, i, auto)
    can = d['till'] + (0 if till_only else max(0, st['money']) + max(0, st['bank']))
    n = int(min(n, can // c)) if c > 0 else n
    if n < 1:
        return 0
    bill = math.ceil(n * c)
    if bill > can:
        n, bill = n - 1, math.ceil((n - 1) * c)
        if n < 1:
            return 0
    own = min(d['till'], bill)
    d['till'] -= own
    if bill > own:
        s.pay_from_funds(st, bill - own)
        s.tx(st, -(bill - own), 'Goods for ' + s.POIS[pid]['name'])
    d['st'][i] += n
    return n


def settle(st, pid):
    """Works out sales, wages, deliveries and reviews since the last time."""
    d = fill_in(st, pid)
    t = s.now()
    days = min((t - d['t']) / DAY, C()['away'][1 if role(d, 3) else 0])
    if days < 0.002:
        return d
    d['t'] = round(t, 1)
    line = kind(pid)['l']
    wages = sum(c['w'] for c in d['crew'])
    rev = win = n_all = 0
    left = days
    while left > 1e-6:
        dt = min(0.2, left)
        left -= dt
        g, lost, want_all = growth(d), 0, 0
        for i in range(len(line)):
            want = units(pid, i) * g * demand(pid, d, i) * dt * random.uniform(0.85, 1.15) + d['ca'][i]
            whole = int(want) if want > 0 else 0
            d['ca'][i] = round(want - whole, 3)
            n = min(whole, d['st'][i])
            lost += (whole - n) * line[i][3]
            want_all += whole * line[i][3]
            d['st'][i] -= n
            r = n * price(pid, d, i)
            d['till'] += r
            rev += r
            win += r - n * cost(pid, d, i)
            n_all += n
            if d['auto'] and d['st'][i] < cap(pid, d, i) * 0.35:
                restock(st, pid, d, i, math.ceil(cap(pid, d, i) * 0.7) - d['st'][i], True)
        w = wages * dt
        win -= w
        d['till'] = round(max(0, d['till'] - w), 2)
        # reviews drift to what the shop deserves: fair prices, skilled staff, full shelves
        avg = sum(d['pr'][i] * line[i][4] for i in range(len(line))) / 100
        aim = 4.1 - 3.5 * (avg - 1) + 0.12 * role(d, 1) + (0.3 if d['up'].get('decor') else 0) - 2.5 * (lost / want_all if want_all else 0)
        d['rep'] = round(d['rep'] + (max(1, min(5, aim)) - d['rep']) * (1 - math.exp(-0.5 * dt)), 3)
    today = int(t // DAY)
    h = d['hist']
    if not h or h[0][0] != today:
        h.insert(0, [today, 0, 0, 0])
        del h[7:]
    h[0] = [today, round(h[0][1] + rev), round(h[0][2] + win), h[0][3] + n_all]
    return d


def mine(p, m):
    pid = m.get('prop')
    s.need(isinstance(pid, str) and pid in p.st['businesses'] and pid in s.POIS, 'This is not your business')
    return pid, settle(p.st, pid)


def collect(st, pid, d):
    amt = int(d['till'])
    d['till'] = round(d['till'] - amt, 2)
    st['bank'] += amt
    return amt


def daily(st):
    """Midnight: the till of every shop goes to the bank."""
    return sum(collect(st, b, settle(st, b)) for b in st['businesses'] if b in s.POIS)


def resale(pid, d):
    b, k = s.POIS[pid]['biz'][0], C()
    grown = sum(int(b * s.BIZ['expandFactor'] * q) for q in range(1, d['level']))
    ups = sum(b * k['up'][u]['c'] for u in d['up'] if u in k['up'])
    goods = sum(d['st'][i] * kind(pid)['l'][i][2] for i in range(len(d['st'])))
    return int(b * k['sell'] + (grown + ups + goods) * k['sellUp'])


def shared(p, pid):
    return s.db.q('SELECT uid FROM partners WHERE owner=? AND biz=?', p.uid, pid)


@action
def bget(p, st, m, out):
    """Open the books: your own shop, or the one you are a partner of."""
    pid = m.get('prop')
    if isinstance(pid, str) and pid in st['businesses'] and pid in s.POIS:
        d = settle(st, pid)
        if s.now() - d['ct'] > 600 or not d['cand']:
            d['cand'], d['ct'] = [person(pid) for _ in range(4)], int(s.now())
        out['worth'] = resale(pid, d)
        return
    own = s.db.one('SELECT owner FROM partners WHERE uid=? AND biz=?', p.uid, pid) if isinstance(pid, str) else None
    s.need(own, 'This is not your business')
    o = s.ONLINE.get(own[0])
    d = settle(o.st, pid) if o else s.load_user(own[0])[2]['bizData'].get(pid, {})
    out['d'] = {k: d.get(k) for k in ('level', 'staff', 'crew', 'st', 'pr', 'rep', 'up', 'hist', 'till', 'promo', 'auto')}


@action
def bprice(p, st, m, out):
    pid, d = mine(p, m)
    i, (lo, hi, _) = s.as_int(m.get('i'), 0, len(d['pr']) - 1), C()['price']
    d['pr'][i] = s.as_int(m.get('pct'), lo, hi)


@action
def border(p, st, m, out):
    """Order goods: one line, or everything that is missing."""
    pid, d = mine(p, m)
    lines = range(len(d['st'])) if m.get('i') == 'all' else [s.as_int(m.get('i'), 0, len(d['st']) - 1)]
    before, n = d['till'] + st['money'] + st['bank'], 0
    s.need(any(d['st'][i] < cap(pid, d, i) for i in lines), 'The stock room is full')
    for i in lines:
        n += restock(st, pid, d, i, s.as_int(m['n'], 1, 10 ** 6) if m.get('n') is not None else 10 ** 6)
    s.need(n, 'Not enough money for this order')
    out.update(n=n, amt=round(before - d['till'] - st['money'] - st['bank']))


@action
def bauto(p, st, m, out):
    mine(p, m)[1]['auto'] = 1 if m.get('on') else 0


@action
def bhire(p, st, m, out):
    pid, d = mine(p, m)
    s.need(d['staff'] < s.BIZ['maxStaff'], 'Your team is complete')
    k = s.as_int(m.get('k'), 0, 3)
    s.need(k < len(d['cand']), 'This person found another job')
    cash_out(st, s.BIZ['hire'], 'Hired staff')
    c = d['cand'].pop(k)
    d['crew'].append(c)
    d['staff'] = len(d['crew'])
    out['who'] = c


@action
def bfire(p, st, m, out):
    """Let somebody go, with three days of wages."""
    pid, d = mine(p, m)
    k = s.as_int(m.get('k'), 0, max(0, len(d['crew']) - 1))
    s.need(d['crew'], 'Nobody works here')
    amt = d['crew'][k]['w'] * C()['sever']
    cash_out(st, amt, 'End-of-service pay')
    out.update(who=d['crew'].pop(k), amt=amt)
    d['staff'] = len(d['crew'])


@action
def bup(p, st, m, out):
    pid, d = mine(p, m)
    u = m.get('what')
    s.need(isinstance(u, str) and u in C()['up'] and not d['up'].get(u), 'Already installed')
    amt = int(s.POIS[pid]['biz'][0] * C()['up'][u]['c'])
    cash_out(st, amt, C()['up'][u]['n'])
    d['up'][u] = 1
    out['amt'] = amt


@action
def bpromo(p, st, m, out):
    pid, d = mine(p, m)
    s.need(d['promo'] < s.now(), 'A campaign is running already')
    amt = int(base(pid) * C()['promo']['c'])
    cash_out(st, amt, 'Advertising')
    d['promo'] = int(s.now() + C()['promo']['d'] * DAY)
    out['amt'] = amt


@action
def bcollect(p, st, m, out):
    pid, d = mine(p, m)
    amt = collect(st, pid, d)
    s.need(amt, 'The till is empty')
    st['stats']['earned'] += amt
    s.tx(st, amt, 'Till of ' + s.POIS[pid]['name'])
    out['amt'] = amt


@action
def bserve(p, st, m, out):
    """Serve a customer at the counter: the owner, a partner, or a friend while the owner or a partner is in the shop."""
    pid = p.inside
    s.need(pid in s.POIS and s.POIS[pid].get('biz'), 'Go to the shop first')
    here = [o for o in (p.room.players.values() if p.room else [p]) if o.inside == pid]
    own = st if pid in st['businesses'] else None
    if own is None:  # somebody else's shop
        rows = {r[0] for r in s.db.q('SELECT owner FROM partners WHERE uid=? AND biz=?', p.uid, pid)}
        o = next((o for o in s.ONLINE.values() if pid in o.st['businesses'] and (o.uid in rows or o in here)), None)
        s.need(o, 'The owner is not here')
        own = o.st
        o.dirty = True
    t = s.now()
    k = C()['serve']
    s.need(t - p.served >= k['gap'], 'One customer after the other')
    p.served = t
    d = settle(own, pid)
    i = s.as_int(m.get('i'), 0, len(d['st']) - 1)
    if not m.get('ok'):  # wrong order or waited too long
        d['rep'] = round(max(1, d['rep'] - 0.02), 3)
        return
    s.need(d['st'][i] > 0, 'Out of stock')
    b, q = base(pid), num(m.get('q', 0), 0, 1)
    d['st'][i] -= 1
    pr = price(pid, d, i)
    d['till'] += pr
    d['rep'] = round(min(5, d['rep'] + 0.01 * q), 3)
    # extra customers up to a limit; after that these are people who would have come anyway
    win = kind(pid)['l'][i][3] - kind(pid)['l'][i][2]
    room = min(b * k['part'] * 0.4 + win, d.get('sr', 0) + (t - d['sv'] if d['sv'] else DAY) / DAY * b * k['part'])
    d['sv'] = round(t, 1)
    if room >= win:
        room -= win
    else:
        d['ca'][i] -= 1
    d['sr'] = round(room, 1)
    tip = min(pr * k['tip'], b * k['tipMax'] + 2) * q * (k['team'] if len(here) > 1 else 1)
    tip = max(1, round(tip)) if q > 0.15 else 0
    st['money'] += tip
    st['stats']['earned'] += tip
    st['stats']['served'] = st['stats'].get('served', 0) + 1
    out.update(tip=tip, price=pr, left=d['st'][i], team=len(here) > 1)


@action
def bsell(p, st, m, out):
    pid, d = mine(p, m)
    s.need(not shared(p, pid), 'You share this business with a partner, so it cannot be sold')
    amt = resale(pid, d) + int(d['till'])
    st['businesses'].remove(pid)
    st['bizData'].pop(pid, None)
    st['bank'] += amt
    s.tx(st, amt, 'Sold business: ' + s.POIS[pid]['name'])
    out['amt'] = amt
