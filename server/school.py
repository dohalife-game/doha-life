"""The school and voice chat.

School: real players choose to be a teacher or a student while they are inside the school. A teacher starts and ends a
class in a classroom, writes on its whiteboard and can mute students during the class. The doors of the school are
shared by everybody in a session. Each session (room) keeps its own school state; it is sent to everybody in it.
Lessons: every day the classrooms show one worksheet (data/lessons.json, chosen by the day in Qatar) and its lesson
slides (data/slides.json). A class keeps the day it started on, the page and the slide its teacher shows, so all its
students see the same. When the teacher has shown the last slide (or lets them), the class is 'done': the students can
write on their worksheets, and each one can hand it in once.

Voice chat: the sound goes straight from browser to browser (WebRTC). The server only passes the connection messages
between two players of the same session who both switched voice chat on, says who has voice chat on, and keeps the
reports players send about voice chat.
"""
import json
import os
import time

CLASSES = ('c1', 'c2', 'c3', 'c4')
DOORS = ('b', 'g', 'o', 'l', 'c1', 'c2', 'c3', 'c4')
WHY = ('words', 'noise', 'bully', 'other')
SCHOOLS = set()
REPORTS = []
FILE = None
# STUN finds the public address of each browser; a TURN server (optional, set TURN_URL, TURN_USER and TURN_PASS) carries
# the sound when two players' networks do not allow a direct connection.
ICE = [{'urls': ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']}]


def turn_urls(v):
    """TURN_URL is either full addresses separated by commas, or only a host name such as standard.relay.metered.ca:
    then the usual ports are used (80 and 443, over UDP and TCP, and TLS on 443 for strict networks)."""
    v = [u.strip() for u in (v or '').split(',') if u.strip()]
    if len(v) == 1 and ':' not in v[0]:
        h = v[0]
        return ['turn:%s:80' % h, 'turn:%s:80?transport=tcp' % h, 'turn:%s:443' % h, 'turns:%s:443?transport=tcp' % h]
    return v


if turn_urls(os.environ.get('TURN_URL')):
    ICE.append({'urls': turn_urls(os.environ.get('TURN_URL')),
                'username': os.environ.get('TURN_USER', '').strip(), 'credential': os.environ.get('TURN_PASS', '').strip()})


def today():
    """The day number in Qatar time (UTC+3): the lessons change at midnight in Doha."""
    return int((time.time() + 3 * 3600) // 86400)


def init(pois, data_dir):
    global FILE
    SCHOOLS.update(k for k, v in pois.items() if v.get('type') == 'school')
    FILE = os.path.join(data_dir, 'voice_reports.jsonl')
    try:
        with open(FILE, encoding='utf-8') as f:
            for line in f.readlines()[-300:]:
                try:
                    REPORTS.append(json.loads(line))
                except ValueError:
                    pass
    except OSError:
        pass


def state(r):
    if not hasattr(r, 'school'):
        r.school = {'roles': {}, 'classes': {}, 'doors': {}}
    return r.school


def payload(r):
    s = state(r)
    return {'t': 'school', 'roles': {str(k): v for k, v in s['roles'].items()}, 'classes': s['classes'], 'doors': s['doors'], 'day': today()}


def drop(p, r=None):
    """The player left the school or the session: no role any more, and their classes end. True if anything changed."""
    r = r or p.room
    s = getattr(r, 'school', None) if r else None
    if not s:
        return False
    changed = s['roles'].pop(p.uid, None) is not None
    for k in [k for k, c in s['classes'].items() if c['teacher'] == p.uid]:
        s['classes'].pop(k)
        changed = True
    return changed


def handle(p, m, clean_text):
    """A school request. Returns an error text, or None when it worked (then everybody in the session gets the new state)."""
    r = p.room
    if not r:
        return 'You are not in a session.'
    if p.inside not in SCHOOLS:
        return 'Go into the school first.'
    s, op, sid = state(r), m.get('op'), p.inside
    if op == 'role':
        role = m.get('role')
        if role not in ('teacher', 'student', ''):
            return 'bad request'
        if role != 'teacher':
            for k in [k for k, c in s['classes'].items() if c['teacher'] == p.uid]:
                s['classes'].pop(k)
        if role:
            s['roles'][p.uid] = role
        else:
            s['roles'].pop(p.uid, None)
    elif op == 'door':
        if m.get('d') not in DOORS:
            return 'bad request'
        s['doors'][sid + ':' + m['d']] = bool(m.get('open'))
    elif op == 'handin':
        c = m.get('c')
        if c not in CLASSES:
            return 'bad request'
        cl = s['classes'].get(sid + ':' + c)
        if not cl:
            return 'There is no class in this classroom now.'
        if cl['teacher'] == p.uid or not cl.get('done'):
            return 'bad request'
        h = cl.setdefault('handed', [])
        if any(q[0] == p.uid for q in h) or len(h) >= 60:
            return None
        h.append([p.uid, p.name])
    elif op in ('start', 'end', 'board', 'mute', 'page', 'slide'):
        c = m.get('c')
        if c not in CLASSES:
            return 'bad request'
        if s['roles'].get(p.uid) != 'teacher':
            return 'Only teachers can do this.'
        k = sid + ':' + c
        cl = s['classes'].get(k)
        if op == 'start':
            if cl and cl['teacher'] != p.uid:
                return '%s is teaching in this classroom.' % cl['name']
            for o in [o for o, q in s['classes'].items() if q['teacher'] == p.uid and o != k]:  # one class at a time
                s['classes'].pop(o)
            s['classes'][k] = {'teacher': p.uid, 'name': p.name, 'on': True, 'muted': [], 'board': cl['board'] if cl else '',
                               'lesson': cl.get('lesson', today()) if cl else today(), 'page': cl.get('page', 0) if cl else 0,
                               'slide': cl.get('slide', 0) if cl else 0, 'done': cl.get('done', False) if cl else False, 'handed': cl.get('handed', []) if cl else []}
        else:
            if not cl or cl['teacher'] != p.uid:
                return 'This is not your class.'
            if op == 'end':
                s['classes'].pop(k)
            elif op == 'board':
                cl['board'] = clean_text(m.get('text', ''), 160)
            elif op == 'page':
                pg = m.get('page')
                if not isinstance(pg, int) or isinstance(pg, bool) or not 0 <= pg < 300:
                    return 'bad request'
                cl['page'] = pg
            elif op == 'slide':
                sl = m.get('slide')
                if not isinstance(sl, int) or isinstance(sl, bool) or not 0 <= sl < 100:
                    return 'bad request'
                cl['slide'] = sl
                if m.get('done') is True:
                    cl['done'] = True
            else:
                who = m.get('who')
                who = who if isinstance(who, list) else [who]
                who = {u for u in who[:80] if isinstance(u, int) and u in r.players and u != p.uid}
                mu = set(cl['muted'])
                if m.get('on'):
                    mu |= who
                else:
                    mu -= who
                cl['muted'] = sorted(mu)
    else:
        return 'bad request'
    r.broadcast(payload(r))
    return None


# ---------- voice chat ----------
def voice(p, m):
    p.voice = [bool(m.get('on')), bool(m.get('mic')) and bool(m.get('on'))]
    if p.room:
        p.room.broadcast({'t': 'voice', 'id': p.uid, 'on': p.voice[0], 'mic': p.voice[1]}, skip=p)


def voices(r, me):
    return {'t': 'voices', 'list': [[o.uid, o.voice[0], o.voice[1]] for o in r.players.values() if o is not me and o.voice[0]]}


def rtc(p, m):
    """Pass a WebRTC connection message (offer, answer, network address) to another player of the same session."""
    o = p.room.players.get(m.get('to')) if p.room else None
    d = m.get('d')
    if not o or o is p or not p.voice[0] or not o.voice[0] or not isinstance(d, dict) or not p.rtc_bucket.take():
        return
    if len(json.dumps(d)) > 16000:
        return
    o.ws.send({'t': 'rtc', 'from': p.uid, 'd': d})


def report(p, m):
    o = p.room.players.get(m.get('who')) if p.room else None
    if not o or o is p:
        return 'That player is not in your session any more.'
    t = time.time()
    if t - p.last_report < 15:
        return 'Please wait a little before you send another report.'
    p.last_report = t
    rec = {'t': int(t), 'by': p.uid, 'byName': p.name, 'who': o.uid, 'name': o.name,
           'why': m.get('why') if m.get('why') in WHY else 'other', 'room': p.room.code}
    REPORTS.append(rec)
    del REPORTS[:-300]
    if FILE:
        try:
            with open(FILE, 'a', encoding='utf-8') as f:
                f.write(json.dumps(rec, ensure_ascii=False) + '\n')
        except OSError:
            pass
    return None
