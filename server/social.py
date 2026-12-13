"""Messages between friends, groups, community events, bank transfers to friends and handshakes.

A chat has a name: 'd:3:7' is the private chat of players 3 and 7, 'g:<number>' is the chat of a group. Only friends can
write to each other, and only members can read a group. The last 100 messages of every chat are kept."""
import json, re
from life import LIFE, action, s

KEEP = 100
last_id = 0


def new_id():
    """Numbers that always grow, also after a restart."""
    global last_id
    last_id = max(last_id + 1, int(s.now() * 1000))
    return last_id


def friends(a, b):
    return bool(s.db.one("SELECT 1 FROM friends WHERE ((a=? AND b=?) OR (a=? AND b=?)) AND st='ok'", a, b, b, a))


def friend_ids(uid):
    return [r[0] for r in s.db.q("SELECT CASE WHEN a=? THEN b ELSE a END FROM friends WHERE (a=? OR b=?) AND st='ok'", uid, uid, uid)]


def direct(a, b):
    return 'd:%d:%d' % (min(a, b), max(a, b))


def members(gid, st='ok'):
    return [r[0] for r in s.db.q('SELECT uid FROM gmembers WHERE gid=? AND st=?', gid, st)]


def people(p, chat):
    """Who may read this chat. Fails when the player does not belong to it."""
    m = re.fullmatch(r'd:(\d{1,12}):(\d{1,12})', str(chat))
    if m:
        a, b = int(m[1]), int(m[2])
        s.need(p.uid in (a, b) and a < b and chat == direct(a, b), 'unknown chat')
        s.need(friends(a, b), 'You can only write to friends.')
        return [a, b]
    m = re.fullmatch(r'g:(\d{1,16})', str(chat))
    s.need(m, 'unknown chat')
    ids = members(int(m[1]))
    s.need(p.uid in ids, 'You are not in this group.')
    return ids


def tell(uid, msg):
    o = s.ONLINE.get(uid)
    if o:
        o.ws.send({'t': 'ev', **msg})


def seen(uid, chat):
    s.db.w('INSERT OR REPLACE INTO seen (uid, chat, t) VALUES (?,?,?)', uid, chat, new_id(), key='seen:%d:%s' % (uid, chat))


def store(chat, uid, text):
    i = new_id()
    s.db.w('INSERT INTO msgs (id, chat, uid, text) VALUES (?,?,?,?)', i, chat, uid, text)
    n = s.db.one('SELECT COUNT(*) FROM msgs WHERE chat=?', chat)[0]
    if n > KEEP + 20:
        old = s.db.one('SELECT id FROM msgs WHERE chat=? ORDER BY id DESC LIMIT 1 OFFSET ?', chat, KEEP - 1)[0]
        s.db.w('DELETE FROM msgs WHERE chat=? AND id<?', chat, old)
    return i


def overview(p):
    me, chats, groups = p.uid, [], []
    mark = dict(s.db.q('SELECT chat, t FROM seen WHERE uid=?', me))

    def chat(c, **kw):
        last = s.db.one('SELECT id, uid, text FROM msgs WHERE chat=? ORDER BY id DESC LIMIT 1', c)
        new = s.db.one('SELECT COUNT(*) FROM msgs WHERE chat=? AND id>? AND uid<>?', c, mark.get(c, 0), me)[0]
        chats.append({'c': c, 'new': new, 'last': {'t': last[0] // 1000, 'me': last[1] == me, 'x': last[2][:60]} if last else None, **kw})

    for f in friend_ids(me):
        chat(direct(me, f), id=f, name=s.name_of(f), on=f in s.ONLINE)
    for gid, st in s.db.q('SELECT gid, st FROM gmembers WHERE uid=?', me):
        g = s.db.one('SELECT name, owner, icon FROM groups WHERE id=?', gid)
        if not g:
            continue
        ids = members(gid)
        groups.append({'id': gid, 'name': g[0], 'owner': g[1], 'icon': g[2], 'st': st, 'n': len(ids),
                       'who': [{'id': u, 'name': s.name_of(u), 'on': u in s.ONLINE} for u in ids] if st == 'ok' else [], 'from': s.name_of(g[1])})
        if st == 'ok':
            chat('g:%d' % gid, g=gid, name=g[0], icon=g[2])
    return {'chats': chats, 'groups': groups, 'events': events(p)}


@action
def social(p, st, m, out):
    out.update(overview(p))


@action
def msgget(p, st, m, out):
    c = m.get('c')
    people(p, c)
    seen(p.uid, c)
    out['msgs'] = [{'i': i, 'u': u, 'n': s.name_of(u), 'x': x} for i, u, x in reversed(s.db.q('SELECT id, uid, text FROM msgs WHERE chat=? ORDER BY id DESC LIMIT 60', c))]


@action
def msgsend(p, st, m, out):
    c = direct(p.uid, m['to']) if isinstance(m.get('to'), int) else m.get('c')
    ids = people(p, c)
    text = s.clean_text(m.get('x', ''), 300)
    s.need(text, 'Write something first.')
    s.need(p.chat_bucket.take(), 'Not so fast. Wait a moment.')
    i = store(c, p.uid, text)
    seen(p.uid, c)
    out['m'] = {'i': i, 'u': p.uid, 'n': p.name, 'x': text}
    out['c'] = c
    g = s.db.one('SELECT name FROM groups WHERE id=?', int(c[2:])) if c[0] == 'g' else None
    for u in ids:
        if u != p.uid:
            tell(u, {'kind': 'msg', 'c': c, 'from': p.uid, 'name': p.name, 'g': g[0] if g else None, 'm': out['m']})


# ------------------------------------------------------------------ groups
def group(p, gid, own=False):
    s.need(isinstance(gid, int), 'unknown group')
    g = s.db.one('SELECT name, owner, icon FROM groups WHERE id=?', gid)
    s.need(g and (g[1] == p.uid if own else s.db.one('SELECT 1 FROM gmembers WHERE gid=? AND uid=?', gid, p.uid)), 'unknown group')
    return g


def refresh(gid):
    for u in members(gid):
        tell(u, {'kind': 'social'})


def ask(p, gid, name, ids):
    n = 0
    have = {r[0] for r in s.db.q('SELECT uid FROM gmembers WHERE gid=?', gid)}
    for u in ids if isinstance(ids, list) else []:
        if isinstance(u, int) and u not in have and friends(p.uid, u) and len(have) < LIFE['social']['members']:
            have.add(u)
            s.db.w("INSERT OR REPLACE INTO gmembers (gid, uid, st) VALUES (?,?,'inv')", gid, u)
            tell(u, {'kind': 'groupInvite', 'from': p.uid, 'name': p.name, 'g': gid, 'group': name})
            n += 1
    return n


@action
def groupnew(p, st, m, out):
    name = s.clean_text(m.get('name', ''), 24)
    s.need(len(name) > 1, 'Give the group a name.')
    s.need(s.db.one('SELECT COUNT(*) FROM groups WHERE owner=?', p.uid)[0] < LIFE['social']['groups'], 'You already lead %d groups.' % LIFE['social']['groups'])
    icon = m.get('icon') if m.get('icon') in LIFE['social']['icons'] else LIFE['social']['icons'][0]
    gid = new_id()
    s.db.w('INSERT INTO groups (id, name, owner, icon) VALUES (?,?,?,?)', gid, name, p.uid, icon)
    s.db.w("INSERT INTO gmembers (gid, uid, st) VALUES (?,?,'ok')", gid, p.uid)
    store('g:%d' % gid, p.uid, '👋 ' + p.name + ' made this group.')
    out['g'] = gid
    out['asked'] = ask(p, gid, name, m.get('ids'))


@action
def groupadd(p, st, m, out):
    g = group(p, m.get('g'))
    people(p, 'g:%d' % m['g'])
    out['asked'] = ask(p, m['g'], g[0], m.get('ids'))
    s.need(out['asked'], 'They are already invited.')


@action
def groupans(p, st, m, out):
    gid = m.get('g')
    g = group(p, gid)
    s.need(s.db.one("SELECT 1 FROM gmembers WHERE gid=? AND uid=? AND st='inv'", gid, p.uid), 'no invitation')
    if m.get('ok'):
        s.db.w("UPDATE gmembers SET st='ok' WHERE gid=? AND uid=?", gid, p.uid)
        store('g:%d' % gid, p.uid, '👋 ' + p.name + ' joined.')
        refresh(gid)
        out['name'] = g[0]
    else:
        s.db.w('DELETE FROM gmembers WHERE gid=? AND uid=?', gid, p.uid)


@action
def groupleave(p, st, m, out):
    """Leave a group; the leader can also remove somebody. An empty group disappears, a new leader is chosen."""
    gid, u = m.get('g'), m.get('id') or p.uid
    g = group(p, gid, own=u != p.uid)
    s.need(isinstance(u, int) and s.db.one('SELECT 1 FROM gmembers WHERE gid=? AND uid=?', gid, u), 'not in this group')
    s.db.w('DELETE FROM gmembers WHERE gid=? AND uid=?', gid, u)
    s.db.w('DELETE FROM seen WHERE uid=? AND chat=?', u, 'g:%d' % gid)
    rest = members(gid)
    if not rest:
        for sql in ('DELETE FROM groups WHERE id=?', 'DELETE FROM gmembers WHERE gid=?'):
            s.db.w(sql, gid)
        s.db.w('DELETE FROM msgs WHERE chat=?', 'g:%d' % gid)
        return
    store('g:%d' % gid, u, '👋 ' + s.name_of(u) + ' left the group.')
    if g[1] == u:
        s.db.w('UPDATE groups SET owner=? WHERE id=?', rest[0], gid)
    refresh(gid)
    if u != p.uid:
        tell(u, {'kind': 'social'})


# ------------------------------------------------------------------ community events
def may_see(p, e, f):
    return e['owner'] == p.uid or e['who'] == 'all' or e['who'] == 'friends' and e['owner'] in f or e['who'].startswith('g:') and p.uid in members(int(e['who'][2:]))


def load_event(i):
    r = s.db.one('SELECT id, owner, t, data FROM events WHERE id=?', i) if isinstance(i, int) else None
    s.need(r, 'This event is over.')
    return {**json.loads(r[3]), 'id': r[0], 'owner': r[1], 't': r[2]}


def events(p):
    K, out, f, t = LIFE['social'], [], set(friend_ids(p.uid)), s.now()
    for i, owner, at, data in s.db.q('SELECT id, owner, t, data FROM events ORDER BY t'):
        if at + K['open'] * 60 < t:
            for sql in ('DELETE FROM events WHERE id=?', 'DELETE FROM going WHERE eid=?'):
                s.db.w(sql, i)
            continue
        e = {**json.loads(data), 'id': i, 'owner': owner, 't': at}
        if may_see(p, e, f):
            g = s.db.q('SELECT uid, st FROM going WHERE eid=?', i)
            e.update(by=s.name_of(owner), going=[s.name_of(u) for u, _ in g][:30], me=next((x for u, x in g if u == p.uid), None), here=sum(x == 'here' for _, x in g))
            out.append(e)
    return out[:40]


def audience(p, e):
    if e['who'] == 'friends':
        return friend_ids(p.uid)
    if e['who'].startswith('g:'):
        return members(int(e['who'][2:]))
    return set(friend_ids(p.uid)) | set(p.room.players if p.room else [])


@action
def eventnew(p, st, m, out):
    K = LIFE['social']
    kind, who, mins = m.get('kind'), str(m.get('who')), m.get('mins')
    s.need(kind in K['events'], 'unknown event')
    s.need(who in ('all', 'friends') or re.fullmatch(r'g:\d{1,16}', who), 'Who is invited?')
    if who[0] == 'g':
        people(p, who)
    s.need(mins in K['when'], 'bad time')
    x, z = m.get('x'), m.get('z')
    s.need(all(isinstance(v, (int, float)) and abs(v) < 40000 for v in (x, z)), 'bad place')
    s.need(s.db.one('SELECT COUNT(*) FROM events WHERE owner=?', p.uid)[0] < K['mine'], 'You already plan %d events.' % K['mine'])
    e = {'kind': kind, 'name': s.clean_text(m.get('name') or K['events'][kind][1], 40), 'place': s.clean_text(m.get('place') or 'Doha', 40), 'x': round(x), 'z': round(z), 'who': who}
    i = new_id()
    s.db.w('INSERT INTO events (id, owner, t, data) VALUES (?,?,?,?)', i, p.uid, int(s.now() + mins * 60), json.dumps(e, ensure_ascii=False))
    s.db.w("INSERT INTO going (eid, uid, st) VALUES (?,?,'yes')", i, p.uid)
    out['id'] = i
    for u in audience(p, e):
        if u != p.uid:
            tell(u, {'kind': 'eventNew', 'from': p.uid, 'name': p.name, 'e': i, 'event': e['name'], 'place': e['place'], 'mins': mins})


@action
def eventgo(p, st, m, out):
    e = load_event(m.get('id'))
    s.need(may_see(p, e, friend_ids(p.uid)), 'This event is private.')
    if m.get('ok'):
        s.db.w("INSERT OR IGNORE INTO going (eid, uid, st) VALUES (?,?,'yes')", e['id'], p.uid)
        if e['owner'] != p.uid:
            tell(e['owner'], {'kind': 'eventYes', 'from': p.uid, 'name': p.name, 'event': e['name']})
    else:
        s.db.w('DELETE FROM going WHERE eid=? AND uid=?', e['id'], p.uid)


@action
def eventend(p, st, m, out):
    e = load_event(m.get('id'))
    s.need(e['owner'] == p.uid, 'This is not your event.')
    for (u,) in s.db.q('SELECT uid FROM going WHERE eid=? AND uid<>?', e['id'], p.uid):
        tell(u, {'kind': 'eventOff', 'name': p.name, 'event': e['name']})
    s.db.w('DELETE FROM events WHERE id=?', e['id'])
    s.db.w('DELETE FROM going WHERE eid=?', e['id'])


@action
def eventhere(p, st, m, out):
    """Arriving at an event. Meeting real people is rewarded once; the host gets a reward for every guest."""
    K, e, t = LIFE['social'], load_event(m.get('id')), s.now()
    s.need(may_see(p, e, friend_ids(p.uid)), 'This event is private.')
    s.need(e['t'] - K['early'] * 60 < t, 'The event has not started yet.')
    x, z = p.eff()
    s.need(s.dist(x, z, e['x'], e['z']) < K['near'], 'Go to %s first.' % e['place'])
    was = s.db.one('SELECT st FROM going WHERE eid=? AND uid=?', e['id'], p.uid)
    s.need(not was or was[0] != 'here', 'You are already here.')
    s.db.w("INSERT OR REPLACE INTO going (eid, uid, st) VALUES (?,?,'here')", e['id'], p.uid)
    others = [u for (u,) in s.db.q("SELECT uid FROM going WHERE eid=? AND uid<>? AND st='here'", e['id'], p.uid)]
    out['here'] = len(others) + 1

    def reward(who, u, text):
        if s.window_sum(who, 'event', 86400) < K['perDay']:
            s.window_sum(who, 'event', 86400, 1)
            s.add_deed(who, K['reward'], text, 'neighbours')
            who['stats']['events'] = who['stats'].get('events', 0) + 1
            return K['reward']
        return 0

    if others:
        out['pts'] = reward(st, p.uid, 'Community event: ' + e['name'])
    for u in others:
        o = s.ONLINE.get(u)
        if o:
            first = len(others) == 1  # the first person was alone until now
            pts = reward(o.st, u, 'Community event: ' + e['name']) if first or u == e['owner'] else 0
            o.dirty = True
            o.push()
            o.ws.send({'t': 'ev', 'kind': 'eventHere', 'name': p.name, 'event': e['name'], 'pts': pts})


# ------------------------------------------------------------------ bank transfer to a friend, handshake
@action
def transfer(p, st, m, out):
    K, to = LIFE['social'], m.get('to')
    s.need(isinstance(to, int) and to != p.uid and friends(p.uid, to), 'You can only send money to friends.')
    amt = s.as_int(m.get('amt'), 1, K['transfer'])
    s.need(st['bank'] >= amt, 'There is not enough money in your bank account.')
    s.need(s.window_sum(st, 'gift', 3600) + amt <= K['transfer'], 'You can send at most %s QAR in one hour.' % format(K['transfer'], ','))
    o = s.ONLINE.get(to)
    s.need(o, 'Your friend must be online to receive money.')
    s.window_sum(st, 'gift', 3600, amt)
    st['bank'] -= amt
    o.st['bank'] += amt
    s.tx(st, -amt, 'Transfer to ' + o.name)
    s.tx(o.st, amt, 'Transfer from ' + p.name)
    p.dirty = o.dirty = True
    o.push()
    o.ws.send({'t': 'ev', 'kind': 'transfer', 'from': p.uid, 'name': p.name, 'amt': amt})


@action
def shake(p, st, m, out):
    """Ask for a handshake (ok missing) or answer one."""
    o = p.room.players.get(m.get('to')) if p.room else None
    s.need(o and o is not p and s.dist(p.x, p.z, o.x, o.z) < 6 and o.place == p.place, 'Walk closer first.')
    if 'ok' not in m:
        o.shake = (p.uid, s.now())
        o.ws.send({'t': 'ev', 'kind': 'shake', 'from': p.uid, 'name': p.name})
        return
    s.need(getattr(p, 'shake', (0, 0))[0] == o.uid and s.now() - p.shake[1] < 40, 'Too late.')
    p.shake = (0, 0)
    if m.get('ok'):
        for a, b in ((p, o), (o, p)):
            a.ws.send({'t': 'ev', 'kind': 'shakeGo', 'with': b.uid, 'name': b.name})
            if s.window_sum(a.st, 'deed:greeting', 3600) < 40 and s.now() - a.helped.get('shake:%d' % b.uid, 0) > 600:
                a.helped['shake:%d' % b.uid] = s.now()
                s.window_sum(a.st, 'deed:greeting', 3600, 1)
                s.add_deed(a.st, 2, 'Shook hands with ' + b.name, 'greeting')
                a.dirty = True
                a.push()
    else:
        o.ws.send({'t': 'ev', 'kind': 'shakeNo', 'name': p.name})
