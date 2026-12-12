"""Converts raw OpenStreetMap extracts (Overpass JSON) into streamable city tiles for the game.

    python tools/build_map.py <folder with the osm json files>

Output: data/map/index.json, data/map/land.bin, data/map/over.json, data/map/t/<i>_<j>.json
To extend the city: download a larger area with the same file names and run this again.
Map data (c) OpenStreetMap contributors, Open Database License (ODbL).
"""
import json, math, re, sys, zlib
from collections import defaultdict
from pathlib import Path

SRC = Path(sys.argv[1]); ROOT = Path(__file__).resolve().parent.parent; OUT = ROOT / 'data' / 'map'
LAT0, LON0 = 25.2876, 51.5335           # game origin: Souq Waqif
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110800
TILE, CELL = 400, 10
S, W, N, E = 25.14, 51.36, 25.50, 51.66
def xy(lat, lon): return ((lon - LON0) * KX, (LAT0 - lat) * KZ)
X0, Z0 = xy(N, W); X1, Z1 = xy(S, E)
NX, NZ = int((X1 - X0) / CELL), int((Z1 - Z0) / CELL)
load = lambda n: json.loads((SRC / (n + '.json')).read_text(encoding='utf-8'))['elements']
def h01(*a): return (zlib.crc32(repr(a).encode()) & 0xffffff) / 0xffffff
def q(p): return [round(p[0] * 10), round(p[1] * 10)]
def flat(pts):  # delta-coded decimetres
    out, px, pz = [], 0, 0
    for p in pts:
        a = q(p); out += [a[0] - px, a[1] - pz]; px, pz = a
    return out
def area(p): return sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p))) / 2
def cent(p):
    a = area(p)
    if abs(a) < 1: return sum(v[0] for v in p) / len(p), sum(v[1] for v in p) / len(p)
    cx = cz = 0
    for i in range(len(p)):
        k = p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1]; cx += (p[i - 1][0] + p[i][0]) * k; cz += (p[i - 1][1] + p[i][1]) * k
    return cx / (6 * a), cz / (6 * a)
def simplify(p, tol=0.25, closed=True):
    out = []
    n = len(p)
    for i in range(n):
        if not closed and i in (0, n - 1): out.append(p[i]); continue
        a, b, c = p[i - 1], p[i], p[(i + 1) % n]; d = math.hypot(c[0] - a[0], c[1] - a[1]) or 1e-6
        if abs((c[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (c[1] - a[1])) / d > tol: out.append(b)
    return out if len(out) >= (3 if closed else 2) else p
def inside(p, x, z):
    r = False
    for i in range(len(p)):
        a, b = p[i - 1], p[i]
        if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]: r = not r
    return r
def name(t): return (t.get('name:en') or t.get('int_name') or t.get('name') or '').strip()
def rings(e):
    if e['type'] == 'way': return [[xy(g['lat'], g['lon']) for g in e.get('geometry', []) if g]]
    segs = [[(g['lat'], g['lon']) for g in m.get('geometry', []) if g] for m in e.get('members', []) if m['type'] == 'way' and m.get('role') in ('outer', '', 'outline')]
    segs = [s for s in segs if len(s) > 1]; out = []
    while segs:
        r = segs.pop()
        while r[0] != r[-1]:
            for i, s in enumerate(segs):
                if s[0] == r[-1]: r = r + s[1:]; segs.pop(i); break
                if s[-1] == r[-1]: r = r + s[::-1][1:]; segs.pop(i); break
            else: break
        out.append([xy(*g) for g in r])
    return out
tiles = defaultdict(lambda: {'e': [], 'm': [], 'b': [], 'a': [], 't': [], 's': [], 'c': [], 'u': []})
tkey = lambda x, z: (math.floor(x / TILE), math.floor(z / TILE))
inb = lambda x, z: X0 <= x <= X1 and Z0 <= z <= Z1

# ------------------------------------------------------------ land / sea mask
print('land mask', NX, NZ)
areas = load('area')
land = bytearray(b'\x02') * (NX * NZ)   # 0 sea, 1 land, 2 unknown
barrier = {}
def cellof(x, z): return int((x - X0) / CELL), int((z - Z0) / CELL)
for e in areas:
    if e['type'] != 'way' or e.get('tags', {}).get('natural') != 'coastline': continue
    g = [xy(p['lat'], p['lon']) for p in e['geometry'] if p]
    for a, b in zip(g, g[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, int(L / 2.5)); ux, uz = (b[0] - a[0]) / (L or 1), (b[1] - a[1]) / (L or 1)
        for k in range(n + 1):
            x, z = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n; i, j = cellof(x, z)
            # coastline direction: land on the left. With +z south, left of (ux,uz) is (uz,-ux)
            for di in (-1, 0, 1):
                for dj in (-1, 0, 1):
                    ii, jj = i + di, j + dj
                    if not (0 <= ii < NX and 0 <= jj < NZ): continue
                    cx, cz = X0 + (ii + .5) * CELL - x, Z0 + (jj + .5) * CELL - z; d = math.hypot(cx, cz); side = cx * uz - cz * ux
                    o = barrier.get((ii, jj))
                    if o is None or d < o[0]: barrier[(ii, jj)] = (d, 1 if side > 0 else 0)
for (i, j), (_, v) in barrier.items(): land[j * NX + i] = v
from collections import deque
dq = deque(j * NX + i for (i, j) in barrier)
while dq:
    k = dq.popleft(); v = land[k]; i = k % NX
    if i > 0 and land[k - 1] == 2: land[k - 1] = v; dq.append(k - 1)
    if i < NX - 1 and land[k + 1] == 2: land[k + 1] = v; dq.append(k + 1)
    if k >= NX and land[k - NX] == 2: land[k - NX] = v; dq.append(k - NX)
    if k < NX * (NZ - 1) and land[k + NX] == 2: land[k + NX] = v; dq.append(k + NX)
def fill(r, v):
    zs = [p[1] for p in r]
    for j in range(max(0, int((min(zs) - Z0) / CELL)), min(NZ, int((max(zs) - Z0) / CELL) + 1)):
        z = Z0 + (j + .5) * CELL; xs = sorted((b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(r, r[1:] + r[:1]) if (a[1] > z) != (b[1] > z))
        for a, b in zip(xs[::2], xs[1::2]):
            for i in range(max(0, int((a - X0) / CELL + .5)), min(NX, int((b - X0) / CELL + .5))): land[j * NX + i] = v
for e in areas:
    t = e.get('tags', {})
    if t.get('natural') == 'water' or t.get('leisure') == 'marina' and False:
        for r in rings(e):
            if len(r) > 3 and abs(area(r)) > 900: fill(r, 0)
island = lambda x, z: inb(x, z) and land[min(NZ - 1, int((z - Z0) / CELL)) * NX + min(NX - 1, int((x - X0) / CELL))] == 1
print('land share', round(land.count(1) / len(land), 3))

# ------------------------------------------------------------ roads -> graph edges
CLS = {'motorway': 0, 'trunk': 1, 'primary': 2, 'secondary': 3, 'tertiary': 4, 'unclassified': 5, 'residential': 5, 'living_street': 5, 'service': 6}
LANES = {0: 4, 1: 3, 2: 3, 3: 2, 4: 2, 5: 2, 6: 1}
roads = [w for w in load('roads') if w.get('geometry')]
minor = [w for w in load('minor') if w.get('geometry')]
use = defaultdict(int)
drv = []
for w in roads + [m for m in minor if m['tags'].get('highway') == 'service' and m['tags'].get('service') not in ('parking_aisle', 'drive-through')]:
    t = w['tags']
    if t.get('tunnel') == 'yes' or t.get('area') == 'yes' or t.get('access') == 'no' and t.get('highway') == 'service': continue
    drv.append(w)
    for k, n in enumerate(w['nodes']): use[n] += 2 if k in (0, len(w['nodes']) - 1) else 1
names, nidx = [''], {'': 0}
def nm(s):
    if s not in nidx: nidx[s] = len(names); names.append(s)
    return nidx[s]
nodeid, over, segs = {}, [], defaultdict(list)
def nid(n): return nodeid.setdefault(n, len(nodeid))
edges = []
for w in drv:
    t = w['tags']; hw = t['highway']; link = hw.endswith('_link'); c = CLS[hw.replace('_link', '')]
    one = 1 if t.get('oneway') in ('yes', '1', 'true') or t.get('junction') == 'roundabout' or hw.startswith('motorway') else 0
    try: ln = max(1, min(7, int(re.findall(r'\d+', t.get('lanes', ''))[0])))
    except IndexError: ln = (1 if c > 3 else 2) if link else LANES[c] if one or c > 4 else LANES[c] * 2 if c < 4 else 2
    if link and 'lanes' not in t: ln = 1 if one else 2
    wd = max(ln * 3.5 + (1.0 if c < 4 else 0.4), 4.2 if c == 6 else 5.5)
    if c == 5 and not one: wd = max(wd, 7.4)
    pts = [xy(g['lat'], g['lon']) for g in w['geometry']]; ids = w['nodes']
    if t.get('oneway') == '-1': pts, ids, one = pts[::-1], ids[::-1], 1
    br = 1 if t.get('bridge') else 0; rb = 1 if t.get('junction') == 'roundabout' else 0
    n_ = nm(name(t)) if c < 6 else 0; a = 0; L = 0
    for k in range(1, len(pts)):
        L += math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])
        if use[ids[k]] > 1 or k == len(pts) - 1 or L > 320:
            if L > 1.5 and ids[a] != ids[k]:
                edges.append((nid(ids[a]), nid(ids[k]), c, ln, wd, one, link, br, rb, n_, pts[a:k + 1], L))
            a, L = k, 0
deg = defaultdict(int)
for e in edges: deg[e[0]] += 1; deg[e[1]] += 1
npos = {}
for e in edges: npos[e[0]] = e[10][0]; npos[e[1]] = e[10][-1]
sig = [xy(n['lat'], n['lon']) for n in load('nodes') if n.get('tags', {}).get('highway') == 'traffic_signals']
sg = defaultdict(list)
for k, p in npos.items():
    if deg[k] >= 3: sg[tkey(*p)].append(k)
signodes = set()
for p in sig:
    i, j = tkey(*p); best = None
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for k in sg[(i + a, j + b)]:
                d = math.hypot(npos[k][0] - p[0], npos[k][1] - p[1])
                if d < 45 and (best is None or d < best[0]): best = (d, k)
    if best: signodes.add(best[1])
for k, e in enumerate(edges):
    a, b, c, ln, wd, one, link, br, rb, n_, pts, L = e; m = pts[len(pts) // 2] if len(pts) > 2 else ((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2)
    if not (inb(*pts[0]) and inb(*pts[-1])): continue
    f = one | link << 1 | br << 2 | rb << 3 | (a in signodes) << 4 | (b in signodes) << 5 | (deg[a] > 2) << 6 | (deg[b] > 2) << 7
    tiles[tkey(*m)]['e'].append([a, b, c, ln, round(wd * 10), f, n_] + flat(simplify(pts, 0.12, False)))
    if c <= 4 or (c == 5 and L > 60): over.append([c, round(wd)] + [round(v) for p in simplify(pts, 3 if c < 4 else 5, False) for v in p])
print('edges', len(edges), 'signals', len(signodes))
for w in minor:
    t = w['tags']; hw = t['highway']
    if hw == 'service' and w in () or hw == 'raceway' or t.get('tunnel') == 'yes': continue
    if hw == 'service' and t.get('service') != 'parking_aisle': continue
    pts = [xy(g['lat'], g['lon']) for g in w['geometry']]; k = {'service': 0, 'pedestrian': 1, 'footway': 2, 'path': 2, 'steps': 3, 'cycleway': 4}[hw]
    if not all(inb(*p) for p in pts): continue
    if t.get('area') == 'yes' and pts[0] == pts[-1] and len(pts) > 3:
        c = cent(pts[:-1]); tiles[tkey(*c)]['a'].append([3] + flat(simplify(pts[:-1], .3))); continue
    a = 0
    for i in range(1, len(pts)):
        if math.hypot(pts[i][0] - pts[a][0], pts[i][1] - pts[a][1]) > 180 or i == len(pts) - 1:
            m = pts[(a + i) // 2]; tiles[tkey(*m)]['m'].append([k] + flat(simplify(pts[a:i + 1], .2, False))); a = i
race = [[xy(g['lat'], g['lon']) for g in w['geometry']] for w in minor if w['tags']['highway'] == 'raceway']

# ------------------------------------------------------------ land use, parks, parking, water features
KIND = [('leisure', 'park', 0), ('leisure', 'garden', 0), ('landuse', 'grass', 0), ('landuse', 'recreation_ground', 0), ('landuse', 'forest', 0), ('landuse', 'meadow', 0), ('leisure', 'golf_course', 0), ('natural', 'wood', 0), ('leisure', 'playground', 5),
        ('amenity', 'parking', 1), ('leisure', 'pitch', 2), ('leisure', 'track', 5), ('aeroway', 'apron', 4), ('natural', 'beach', 6), ('leisure', 'swimming_pool', 7), ('landuse', 'construction', 8), ('natural', 'scrub', 9), ('landuse', 'farmland', 9)]
zones = []
for e in areas:
    t = e.get('tags', {})
    if t.get('aeroway') in ('runway', 'taxiway') and e['type'] == 'way':
        p = [xy(g['lat'], g['lon']) for g in e['geometry']]; wd = 60 if t['aeroway'] == 'runway' else 25
        for a, b in zip(p, p[1:]):
            n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 300))
            for k in range(n):
                s0 = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; s1 = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n]
                if inb(*s0): tiles[tkey(*s0)]['m'].append([5 if wd == 60 else 6] + flat([s0, s1]))
        continue
    if t.get('barrier') in ('wall', 'fence') and e['type'] == 'way':
        p = [xy(g['lat'], g['lon']) for g in e['geometry']]
        if all(inb(*v) for v in p) and len(p) > 1:
            for k in range(0, len(p) - 1, 12): s = p[k:k + 13]; tiles[tkey(*s[0])]['u'].append([0 if t['barrier'] == 'wall' else 1] + flat(s))
        continue
    if t.get('landuse') in ('industrial', 'residential', 'commercial', 'retail'):
        for r in rings(e):
            if len(r) > 3: xs = [p[0] for p in r]; zs = [p[1] for p in r]; zones.append((t['landuse'], min(xs), min(zs), max(xs), max(zs), r))
    k = next((v for a, b, v in KIND if t.get(a) == b), None)
    if k is None: continue
    for r in rings(e):
        if r[0] == r[-1]: r = r[:-1]
        if len(r) < 3 or abs(area(r)) < 12: continue
        r = simplify(r, .6 if abs(area(r)) > 4000 else .2); c = cent(r)
        if inb(*c): tiles[tkey(*c)]['a'].append([k] + flat(r))

# ------------------------------------------------------------ trees
for n in load('nodes'):
    t = n.get('tags', {}); x, z = xy(n['lat'], n['lon'])
    if not inb(x, z): continue
    if t.get('natural') == 'tree':
        s = (t.get('species', '') + t.get('genus', '') + t.get('leaf_type', '') + t.get('species:en', '')).lower()
        tiles[tkey(x, z)]['t'].append([0 if 'phoenix' in s or 'palm' in s or h01(n['id']) < .62 else 1] + q((x, z)))
    elif t.get('highway') == 'bus_stop': tiles[tkey(x, z)]['s'].append(q((x, z)))
    elif t.get('highway') == 'crossing': tiles[tkey(x, z)]['c'].append(q((x, z)))

# ------------------------------------------------------------ buildings
TYPE = {'house': 1, 'villa': 1, 'detached': 1, 'residential': 1, 'semidetached_house': 1, 'terrace': 1, 'bungalow': 1, 'apartments': 2, 'dormitory': 2, 'office': 3, 'commercial': 3, 'retail': 4, 'supermarket': 4, 'mall': 4, 'kiosk': 4, 'mosque': 5, 'religious': 5,
        'industrial': 6, 'warehouse': 6, 'hangar': 6, 'service': 6, 'shed': 6, 'garage': 6, 'garages': 6, 'school': 7, 'university': 7, 'college': 7, 'hospital': 7, 'public': 7, 'government': 7, 'civic': 7, 'kindergarten': 7, 'hotel': 8, 'stadium': 9, 'roof': 10, 'carport': 10, 'grandstand': 9}
DIST = [  # lat, lon, radius, min floors, max floors for large footprints without mapped heights
    (25.3225, 51.5300, 1500, 14, 42), (25.3935, 51.5165, 1500, 10, 30), (25.4130, 51.5030, 1700, 6, 16), (25.3690, 51.5490, 900, 14, 24), (25.3760, 51.5420, 1200, 5, 12), (25.2865, 51.5260, 500, 5, 9),
    (25.2800, 51.5050, 1700, 4, 11), (25.2740, 51.5330, 1500, 3, 8), (25.2560, 51.5500, 1800, 3, 6), (25.2850, 51.5335, 330, 1, 2), (25.3600, 51.5260, 450, 1, 3), (25.1720, 51.6030, 1900, 2, 4)]
DIST = [(*xy(a, b), r, lo, hi) for a, b, r, lo, hi in DIST]
worship = [(xy(*( (p['lat'], p['lon']) if 'lat' in p else (p['center']['lat'], p['center']['lon']) )), p['tags']) for p in load('poi') if p['tags'].get('amenity') == 'place_of_worship' and p['tags'].get('religion', 'muslim') == 'muslim']
blds, seen, real = [], set(), 0
for f in sorted(SRC.glob('bld_*.json')):
    for e in json.loads(f.read_text(encoding='utf-8'))['elements']:
        t = e.get('tags', {}); key = (e['type'], e['id'])
        if key in seen or 'building' not in t or t['building'] in ('no', 'ruins', 'wall'): continue
        seen.add(key)
        for r in rings(e):
            if len(r) > 1 and r[0] == r[-1]: r = r[:-1]
            if len(r) < 3: continue
            A = area(r)
            if abs(A) < 9: continue
            if A < 0: r = r[::-1]
            A = abs(A); r = simplify(r, .18); c = cent(r)
            if not inb(*c): continue
            ty = TYPE.get(t['building'], 0); h = 0
            if t.get('amenity') == 'place_of_worship' or t.get('building') == 'mosque': ty = 5
            elif t.get('shop') == 'mall': ty = 4
            elif t.get('tourism') == 'hotel': ty = 8
            elif t.get('amenity') in ('school', 'hospital', 'university', 'clinic', 'college'): ty = 7
            try: h = float(re.findall(r'[\d.]+', t.get('height', ''))[0])
            except (IndexError, ValueError): pass
            if not h and t.get('building:levels'):
                try: h = float(re.findall(r'[\d.]+', t['building:levels'])[0]) * 3.6 + 1.5
                except (IndexError, ValueError): pass
            if 2 < h < 400: real += 1
            else: h = 0
            blds.append([c, A, ty, h, r, name(t), e['id']])
print('buildings', len(blds), 'with mapped height', real)
bg = defaultdict(list)
for k, b in enumerate(blds): bg[tkey(*b[0])].append(k)
def near(x, z, rad=1):
    i, j = tkey(x, z)
    return [k for a in range(-rad, rad + 1) for b in range(-rad, rad + 1) for k in bg[(i + a, j + b)]]
mosques = []
for (x, z), t in worship:
    best = None
    for k in near(x, z):
        b = blds[k]
        if b[1] < 60: continue
        if inside(b[4], x, z): best = (0, k); break
        d = math.hypot(b[0][0] - x, b[0][1] - z)
        if d < 45 and (best is None or d < best[0]): best = (d, k)
    if best: blds[best[1]][2] = 5; mosques.append((best[1], name(t), t.get('name:ar') or t.get('name') or ''))
zg = defaultdict(list)
for zn in zones:
    for i in range(math.floor(zn[1] / TILE), math.floor(zn[3] / TILE) + 1):
        for j in range(math.floor(zn[2] / TILE), math.floor(zn[4] / TILE) + 1): zg[(i, j)].append(zn)
for b in blds:
    c, A, ty, h, r, n_, oid = b; rnd = h01(oid)
    if ty == 0:
        z = next((v[0] for v in zg[tkey(*c)] if v[1] <= c[0] <= v[3] and v[2] <= c[1] <= v[4] and inside(v[5], *c)), None)
        ty = 6 if z == 'industrial' else 1 if (z == 'residential' or z is None) and 70 < A < 750 else 4 if z == 'retail' else 3 if z == 'commercial' else 2 if A >= 750 else 6 if A < 45 else 1
    if not h:
        d = next((v for v in DIST if math.hypot(c[0] - v[0], c[1] - v[1]) < v[2]), None)
        if ty == 5: h = 7 + min(5, A / 250)
        elif ty in (6, 10): h = 3.2 if A < 60 else 4.5 if ty == 10 else 5.5 + rnd * 4
        elif d and A > 330: h = (d[3] + (d[4] - d[3]) * rnd ** 1.6 * min(1, A / 1300 + .35)) * 3.6 + 2
        elif d and d[4] < 4: h = (d[3] + round(rnd * (d[4] - d[3]))) * 3.4 + .8
        elif ty == 1 or A < 330: h = 3.8 if A < 60 else 8.2 + rnd * 1.8 if rnd > .12 else 12
        elif ty in (4, 7): h = 8 + rnd * 7
        else: h = (2 + int(rnd * 4)) * 3.6 + 1.5
    b[2], b[3] = ty, h

# ------------------------------------------------------------ places used by the game (real coordinates)
exec((Path(__file__).parent / 'places.py').read_text(encoding='utf-8'))
skip = landmark_footprints(blds, near)
for k, b in enumerate(blds):
    if k in skip: continue
    c, A, ty, h, r, n_, oid = b
    tiles[tkey(*c)]['b'].append([ty, round(h * 10), int(h01(oid, 1) * 255)] + flat(r))
sky = [[round(b[3]), round(b[0][0]), round(b[0][1]), round(math.sqrt(b[1])), k % 7] for k, b in enumerate(blds) if b[3] > 30 and k not in skip]
index = make_index(blds, near, mosques, edges, island, race)
index.update(tile=TILE, cell=CELL, x0=X0, z0=Z0, nx=NX, nz=NZ, x1=X1, z1=Z1, lat0=LAT0, lon0=LON0, kx=KX, kz=KZ, names=names, sky=sky, attribution='Map data © OpenStreetMap contributors (ODbL)')

(OUT / 't').mkdir(parents=True, exist_ok=True)
for f in (OUT / 't').glob('*.json'): f.unlink()
have, size = [], 0
for (i, j), t in tiles.items():
    t = {k: v for k, v in t.items() if v}
    s = json.dumps(t, separators=(',', ':')); size += len(s); (OUT / 't' / f'{i}_{j}.json').write_text(s); have.append([i, j])
index['tiles'] = have
bits = bytearray((NX * NZ + 7) // 8)
for k, v in enumerate(land):
    if v == 1: bits[k >> 3] |= 1 << (k & 7)
(OUT / 'land.bin').write_bytes(bits)
(OUT / 'over.json').write_text(json.dumps(over, separators=(',', ':')))
(OUT / 'index.json').write_text(json.dumps(index, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
print('tiles', len(have), 'size MB', round(size / 1e6, 1), 'index KB', (OUT / 'index.json').stat().st_size // 1024, 'overview KB', (OUT / 'over.json').stat().st_size // 1024)
