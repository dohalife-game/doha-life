"""Daily and weekly challenges, the weekly charity campaign and the dates of Ramadan and the Eids.

The texts and numbers come from data/life.json ("goals"), which the game reads too (js/goals.js, js/calendar.js).
A day is a real day in Doha (UTC+3) and a week starts on Sunday, so every player has the same challenges.
Progress is only counted here, from actions that the server has already checked and accepted.
"""
from life import LIFE, action, s

HELP = {'helping', 'elderly', 'kindness', 'neighbours', 'feeding', 'honesty', 'volunteering'}  # "help somebody"
WORK = {'fare', 'shift'}  # income that counts as earned by working


def C():
    return LIFE['goals']


def today():
    """Days since 1 January 1970 in Doha."""
    return int((s.now() + 3 * 3600) // 86400)


def week(d=None):
    return ((today() if d is None else d) + 4) // 7


def ramadan(d):
    return any(a <= d < b for a, b, _ in C()['hijri'].values())


def season(name, d=None):
    """Is it the right time for a mission of Eid or National Day?"""
    d = today() if d is None else d
    if name == 'eid':
        return any(b <= d < b + 3 or c <= d < c + 4 for _, b, c in C()['hijri'].values())
    if name == 'national':
        t = s.time.gmtime(d * 86400)
        return [t.tm_mon, t.tm_mday] == C()['national']
    return True


# ------------------------------------------------------------------ challenges
def picks(d):
    """Three daily and three weekly challenges; js/goals.js chooses in the same way."""
    D, W, w = C()['daily'], C()['weekly'], week(d)
    return [D[(d + k) % len(D)] for k in (0, 3, 7)], [W[(w + k) % len(W)] for k in (0, 3, 5)]


def roll(st):
    """The player's progress, emptied when a new day or week has begun."""
    g, d = st.get('goals'), today()
    if not isinstance(g, dict) or 'got' not in g:
        g = st['goals'] = {'d': d, 'w': week(d), 'p': {}, 'q': {}, 'got': []}
    if g['d'] != d:
        g['d'], g['p'] = d, {}
        g['got'] = [x for x in g['got'] if x[0] != 'd']
    if g['w'] != week(d):
        g['w'], g['q'], g['got'] = week(d), {}, []
    return g


def bump(st, key, n=1):
    g = roll(st)
    for part in ('p', 'q'):
        g[part][key] = g[part].get(key, 0) + int(n)


def deed(st, cat):
    """Called for every good deed (server.add_deed)."""
    if cat in ('mission', 'community', 'goal'):
        return
    bump(st, cat)
    if cat in HELP:
        bump(st, 'help')
    if cat not in s.QUIET_DEEDS:
        bump(st, 'deeds')


def pay(st, money, pts, text):
    if money:
        st['money'] += money
        st['stats']['earned'] += money
        s.tx(st, money, text)
    if pts:
        s.add_deed(st, pts, text, 'goal')


@action
def goalget(p, st, m, out):
    """Collect the reward of a finished challenge, or the thank-you of a finished campaign."""
    g, i = roll(st), m.get('id')
    s.need(isinstance(i, str), 'unknown challenge')
    s.need(i not in g['got'], 'you already have this reward')
    if i == 'w:camp':
        c = totals(p.uid)
        s.need(c['me'] > 0, 'you have not given to this campaign yet')
        s.need(c['sum'] >= C()['campGoal'], 'the goal is not reached yet')
        pay(st, 0, C()['campPts'], 'Helped to reach the goal: ' + camp()['t'])
        out.update(money=0, pts=C()['campPts'])
    else:
        day, wk = picks(g['d'])
        q = next((x for x in day + wk if x['id'] == i), None)
        s.need(q, 'this challenge is over')
        have = g['p' if q in day else 'q'].get(q['k'], 0)
        s.need(have >= q['n'], 'this challenge is not finished yet')
        pay(st, q.get('m', 0), q.get('h', 0), 'Challenge: ' + q['t'])
        out.update(money=q.get('m', 0), pts=q.get('h', 0))
    g['got'].append(i)


# ------------------------------------------------------------------ the charity campaign of the week
def camp(w=None):
    w = week() if w is None else w
    first = w * 7 - 4  # Sunday
    if any(ramadan(d) for d in range(first, first + 7)):
        return C()['campRamadan']
    L = C()['camps']
    return L[w % len(L)]


def totals(uid):
    w = week()
    tot, n = s.db.one('SELECT COALESCE(SUM(amt), 0), COUNT(*) FROM gives WHERE w=?', w)
    me = s.db.one('SELECT amt FROM gives WHERE w=? AND uid=?', w, uid)
    return {'w': w, 'id': camp(w)['id'], 'sum': tot, 'n': n, 'me': me[0] if me else 0}


@action
def campinfo(p, st, m, out):
    roll(st)
    out['camp'] = totals(p.uid)


@action
def campgive(p, st, m, out):
    """Give game money to the campaign. The total of all real players is kept in the database."""
    amt = s.as_int(m.get('amt'), 10, 1_000_000)
    s.need(st['money'] >= amt, 'not enough cash')
    c = totals(p.uid)
    pts = min(5000, int(min(amt * 0.8, 300 + amt * 0.09)))
    st['money'] -= amt
    S = st['stats']
    S['spent'] += amt
    S['charity'] += amt
    S['donations'] = S.get('donations', 0) + 1
    s.tx(st, -amt, 'Charity: ' + camp()['t'])
    s.add_deed(st, pts, 'Gave to the campaign: ' + camp()['t'], 'charity')
    bump(st, 'give', amt)
    s.db.w('INSERT OR REPLACE INTO gives (w, uid, amt) VALUES (?,?,?)', c['w'], p.uid, c['me'] + amt, key='give:%d:%d' % (c['w'], p.uid))
    out['pts'], out['camp'] = pts, totals(p.uid)
    for o in list(s.ONLINE.values()):
        if o is not p:
            o.ws.send({'t': 'ev', 'kind': 'camp', 'w': c['w'], 'sum': out['camp']['sum'], 'n': out['camp']['n']})
