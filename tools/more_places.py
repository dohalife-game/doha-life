"""Adds homes, shops, fuel stations, workshops and malls at real buildings of the packed map (data/map/t/*.json).

Run from the folder that holds data/:  python tools/more_places.py
It writes the list "more" in data/catalog.json, which the game and the server both read. Business names are fictional;
positions are real buildings in the named districts. Existing places keep their ids and positions.
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAP = ROOT / 'data' / 'map'
IX = json.loads((MAP / 'index.json').read_text(encoding='utf-8'))
KX, KZ, LA, LO = IX['kx'], IX['kz'], IX['lat0'], IX['lon0']
TILES = {}

# id, type, kind, name, arabic, lat, lon, price, rent per day
HOMES = [
    ('h1', 'apartment', 'Al Sadd Apartment', 'شقة السد', 25.2815, 51.5010, 165000, 660),
    ('h2', 'apartment', 'Lusail Marina Apartment', 'شقة مارينا لوسيل', 25.3925, 51.5255, 540000, 2160),
    ('h3', 'apartment', 'Najma Family Apartment', 'شقة نجمة العائلية', 25.2705, 51.5420, 145000, 580),
    ('h4', 'penthouse', 'West Bay Penthouse', 'بنتهاوس الخليج الغربي', 25.3232, 51.5322, 3200000, 9600),
    ('h5', 'penthouse', 'Porto Arabia Penthouse', 'بنتهاوس بورتو أرابيا', 25.3712, 51.5468, 2600000, 7800),
    ('h6', 'penthouse', 'Lusail Skyline Penthouse', 'بنتهاوس لوسيل', 25.3895, 51.5270, 2100000, 6300),
    ('h7', 'villa', 'Al Markhiya Qatari Villa', 'فيلا المرخية', 25.3360, 51.4960, 690000, 2760),
    ('h8', 'beach', 'West Bay Lagoon Beach House', 'بيت الشاطئ - الخليج الغربي', 25.3745, 51.5180, 1450000, 5100),
    ('h9', 'beach', 'Al Wakra Beach House', 'بيت شاطئ الوكرة', 25.1765, 51.6110, 780000, 2900),
    ('h10', 'beach', 'Pearl Beach House', 'بيت شاطئ اللؤلؤة', 25.3765, 51.5500, 1850000, 6200),
    ('h11', 'modern', 'Lusail Fox Hills Modern House', 'بيت فوكس هيلز العصري', 25.4080, 51.5080, 1150000, 4300),
    ('h12', 'modern', 'Abu Hamour Modern House', 'بيت بوهامور العصري', 25.2390, 51.4960, 620000, 2480),
    ('h13', 'modern', 'Al Gharrafa Modern House', 'بيت الغرافة العصري', 25.3330, 51.4560, 740000, 2900),
    ('h14', 'mansion', 'Legtaifiya Mansion', 'قصر لقطيفية', 25.3570, 51.5160, 5200000, 14500),
    ('h15', 'mansion', 'Al Rayyan Mansion', 'قصر الريان', 25.3050, 51.4420, 3900000, 11800),
    ('h16', 'mansion', 'Al Waab Mansion', 'قصر الوعب', 25.2560, 51.4600, 4400000, 12800),
]
NEAR = [  # type, name, arabic, lat, lon, smallest building
    ('cafe', 'Qahwa House', 'بيت القهوة', 25.2858, 51.5262), ('restaurant', 'Msheireb Kitchen', 'مطبخ مشيرب', 25.2862, 51.5275), ('cafe', 'Saffron Karak', 'كرك الزعفران', 25.2800, 51.5025),
    ('restaurant', 'Al Sadd Grill House', 'مشويات السد', 25.2830, 51.4985), ('grocery', 'Al Sadd Food Store', 'أغذية السد', 25.2790, 51.4990), ('clothing', 'Al Sadd Thobes', 'أثواب السد', 25.2822, 51.5040),
    ('cafe', 'Najma Tea Room', 'شاي نجمة', 25.2712, 51.5405), ('restaurant', 'Najma Biryani', 'برياني نجمة', 25.2725, 51.5435), ('grocery', 'Najma Mini Mart', 'ميني مارت نجمة', 25.2690, 51.5400),
    ('restaurant', 'Corniche Family Restaurant', 'مطعم عائلات الكورنيش', 25.2890, 51.5275), ('cafe', 'Towers Café', 'مقهى الأبراج', 25.3225, 51.5300), ('restaurant', 'West Bay Lunch House', 'مطعم الخليج الغربي', 25.3245, 51.5315),
    ('grocery', 'West Bay Express', 'اكسبرس الخليج', 25.3215, 51.5285), ('cafe', 'Marina Roasters', 'محمصة المارينا', 25.3698, 51.5455), ('restaurant', 'Porto Fish Table', 'مائدة السمك', 25.3705, 51.5440),
    ('clothing', 'Pearl Boutique', 'بوتيك اللؤلؤة', 25.3720, 51.5450), ('cafe', 'Lusail Corner Café', 'ركن لوسيل', 25.3915, 51.5240), ('restaurant', 'Lusail Garden Restaurant', 'مطعم حديقة لوسيل', 25.3905, 51.5255),
    ('cafe', 'Al Waab Coffee', 'قهوة الوعب', 25.2595, 51.4740), ('restaurant', 'Al Waab Mandi', 'مندي الوعب', 25.2580, 51.4760), ('grocery', 'Al Waab Market', 'سوق الوعب', 25.2610, 51.4700),
    ('cafe', 'Rayyan Dallah', 'دلة الريان', 25.2960, 51.4600), ('restaurant', 'Rayyan Harees House', 'بيت الهريس', 25.2975, 51.4575), ('grocery', 'Rayyan Family Store', 'بقالة الريان', 25.2945, 51.4560),
    ('cafe', 'Hilal Karak', 'كرك الهلال', 25.2605, 51.5440), ('restaurant', 'Airport Road Grill', 'مشويات المطار', 25.2560, 51.5530), ('grocery', 'Airport Road Grocery', 'بقالة المطار', 25.2540, 51.5560),
    ('cafe', 'Wakra Souq Café', 'مقهى سوق الوكرة', 25.1720, 51.6090), ('restaurant', 'Wakra Fish House', 'بيت السمك - الوكرة', 25.1705, 51.6095), ('clothing', 'Wakra Abayas', 'عبايات الوكرة', 25.1735, 51.6070),
    ('restaurant', 'Gharrafa Family Grill', 'مشويات الغرافة', 25.3350, 51.4580), ('cafe', 'Gharrafa Gahwa', 'قهوة الغرافة', 25.3340, 51.4600), ('bank', 'Pearl National Bank', 'بنك اللؤلؤ الوطني', 25.2820, 51.5005),
    ('bank', 'Pearl National Bank', 'بنك اللؤلؤ الوطني', 25.3700, 51.5425), ('bank', 'Pearl National Bank', 'بنك اللؤلؤ الوطني', 25.2600, 51.4725), ('office', 'Al Dafna Business Centre', 'مركز أعمال الدفنة', 25.3205, 51.5295),
    ('office', 'Msheireb Offices', 'مكاتب مشيرب', 25.2850, 51.5250), ('office', 'Lusail Business Hub', 'مركز أعمال لوسيل', 25.3890, 51.5250), ('jobs', 'Doha Jobs Center (West Bay)', 'مركز الدوحة للوظائف', 25.3195, 51.5275),
    ('charity', 'Al Khair Charity (Al Waab)', 'الخير الخيري - الوعب', 25.2620, 51.4745), ('hospital', 'Al Wakra Clinic', 'عيادة الوكرة', 25.1750, 51.6020),
]
CARS = [
    ('dealer', 'Lusail Auto Gallery', 'معرض لوسيل للسيارات', 25.3960, 51.5200, 500), ('workshop', 'Oryx Auto Care', 'أوريكس للعناية بالسيارات', 25.2690, 51.5060, 120), ('workshop', 'Salwa Road Garage', 'كراج طريق سلوى', 25.2480, 51.4650, 120),
    ('workshop', 'Pearl Car Studio', 'ستوديو سيارات اللؤلؤة', 25.3640, 51.5330, 120), ('workshop', 'Wakra Motor Works', 'ورشة الوكرة', 25.1690, 51.6030, 120),
]
MALLS = [  # id, name, arabic, x, z: the centre of one of the large shop buildings of the packed map (fictional names)
    ('m1', 'Aspire Park Mall', 'مول أسباير بارك', -9108, 3045), ('m2', 'Lusail Boulevard Mall', 'مول بوليفارد لوسيل', -1300, -12914),
    ('m3', 'Duhail Grand Mall', 'مول الدحيل الكبير', -9325, -10898), ('m4', 'Gharrafa Mall', 'مول الغرافة', -6756, -5218),
    ('m5', 'Nuaija Mall', 'مول النعيجة', -2697, 6035), ('m6', 'Old Airport Mall', 'مول المطار القديم', 2585, 3069),
    ('m7', 'Al Wukair Mall', 'مول الوكير', 3429, 12376),
]
SCHOOLS = [  # id, name, arabic, x, z: the centre of a school building of the packed map (fictional name)
    ('sc1', 'Doha Life School', 'مدرسة دوحة لايف', -1880, 2278),
]
BIZ = {  # existing places that can now be bought: id -> [price, usual profit per day]
    'poi33': [900000, 16000], 'poi50': [1300000, 21000], 'poi69': [650000, 11500], 'poi48': [360000, 6800], 'poi67': [45000, 1250], 'poi68': [85000, 2200], 'poi70': [80000, 2100],
}


def xy(la, lo):
    return (lo - LO) * KX, (LA - la) * KZ


def tile(i, j):
    k = '%d_%d' % (i, j)
    if k not in TILES:
        p = MAP / 't' / (k + '.json')
        TILES[k] = json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}
    return TILES[k]


def line(a, s):
    o, x, z = [], 0, 0
    for k in range(s, len(a) - 1, 2):
        x += a[k]
        z += a[k + 1]
        o.append((x / 10, z / 10))
    return o


def around(x, z, what, r=1):
    i, j = math.floor(x / 400), math.floor(z / 400)
    for a in range(i - r, i + r + 1):
        for b in range(j - r, j + r + 1):
            yield from tile(a, b).get(what, [])


def area(p):
    return abs(sum(p[k - 1][0] * p[k][1] - p[k][0] * p[k - 1][1] for k in range(len(p)))) / 2


def inside(p, x, z):
    r = False
    for k in range(len(p)):
        (ax, az), (bx, bz) = p[k - 1], p[k]
        if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax:
            r = not r
    return r


def seg(p, x, z):
    best = (9e9, 0, 0)
    for (ax, az), (bx, bz) in zip(p, p[1:]):
        dx, dz = bx - ax, bz - az
        t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz or 1)))
        d = math.hypot(ax + dx * t - x, az + dz * t - z)
        if d < best[0]:
            best = (d, math.atan2(dx, dz), t)
    return best


LAND = (MAP / 'land.bin').read_bytes()


def land(x, z):
    i, j = int((x - IX['x0']) / 10), int((z - IX['z0']) / 10)
    k = j * IX['nx'] + i
    return 0 <= i < IX['nx'] and 0 <= j < IX['nz'] and LAND[k >> 3] >> (k & 7) & 1


def door(r, blds, roads):
    """The wall that faces the closest street with a free spot in front of it."""
    best = None
    for k in range(len(r)):
        a, b = r[k - 1], r[k]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 4:
            continue
        mx, mz, nx, nz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[1] - a[1]) / L, -(b[0] - a[0]) / L
        if inside(r, mx + nx * .5, mz + nz * .5):
            nx, nz = -nx, -nz
        px, pz = mx + nx * 1.6, mz + nz * 1.6
        if not land(px, pz) or any(inside(q, mx + nx * s, mz + nz * s) for q in blds if q is not r for s in (1.6, 3, 4.5)):
            continue
        d = min(((seg(p, px, pz)[0] - w / 2, c) for p, w, c in roads), default=(99, 9))
        if d[0] < .4:
            continue
        score = d[0] - min(L, 14) * .8
        if best is None or score < best[0]:
            best = (score, px, pz, math.atan2(nx, nz), L, d[0])
    return best


USED = [(p['x'], p['z']) for p in IX['pois']]


def pick(x, z, ok, score=lambda a, h, d: d, far=26):
    blds = [(b, line(b, 3)) for b in around(x, z, 'b')]
    roads = [(line(e, 7), e[4] / 10, e[2]) for e in around(x, z, 'e') if e[2] < 6]
    polys = [p for b, p in blds if len(p) > 2]
    cand = []
    for b, p in blds:
        if len(p) < 3:
            continue
        cx, cz = sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)
        a, h = area(p), b[1] / 10
        if ok(b[0], a, h):
            cand.append((score(a, h, math.hypot(cx - x, cz - z)), p, h))
    cand.sort(key=lambda c: c[0])
    for _, p, h in cand[:60]:
        d = door(p, polys, roads)
        if d and d[5] < 60 and all(math.hypot(d[1] - u[0], d[2] - u[1]) > far for u in USED):
            USED.append((d[1], d[2]))
            return dict(x=round(d[1], 1), z=round(d[2], 1), rot=round(d[3], 3), w=round(d[4], 1), h=round(h, 1))
    return None


FUEL = [  # district, lat, lon
    ('Corniche', 25.2960, 51.5150), ('Old Airport', 25.2545, 51.5500), ('Al Waab', 25.2600, 51.4680), ('Al Gharrafa', 25.3330, 51.4620), ('Lusail', 25.3960, 51.5180),
    ('Pearl gate', 25.3700, 51.5290), ('Abu Hamour', 25.2400, 51.5000), ('Al Wakra', 25.1780, 51.6000), ('Education City', 25.3120, 51.4400), ('Industrial Area', 25.1980, 51.4400), ('West Bay', 25.3270, 51.5180),
]


def plot(x, z, L=26, D=15):
    """A free rectangle beside a main road: centre, direction of the road, size."""
    best = None
    blds = [line(b, 3) for b in around(x, z, 'b', 2)]
    bb = [(min(q[0] for q in p), min(q[1] for q in p), max(q[0] for q in p), max(q[1] for q in p), p) for p in blds if len(p) > 2]
    roads = [(line(e, 7), e[4] / 10, e[2], e[5]) for e in around(x, z, 'e', 2)]
    rb = [(min(q[0] for q in p), min(q[1] for q in p), max(q[0] for q in p), max(q[1] for q in p), p, w) for p, w, c, f in roads]
    bad = [line(a, 1) for a in around(x, z, 'a', 2) if a[0] in (0, 2, 5, 7)] + [line(a, 1) for a in around(x, z, 'a', 2) if a[0] == 6 and False]
    walls = [line(u, 1) for u in around(x, z, 'u', 2)]
    trees = [(t[1] / 10 + (i + .5) * 400, t[2] / 10 + (j + .5) * 400) for i in range(math.floor(x / 400) - 2, math.floor(x / 400) + 3) for j in range(math.floor(z / 400) - 2, math.floor(z / 400) + 3) for t in tile(i, j).get('t', [])]

    def free(px, pz, own):
        if not land(px, pz) or any(b[0] - 1 < px < b[2] + 1 and b[1] - 1 < pz < b[3] + 1 and inside(b[4], px, pz) for b in bb):
            return False
        for b in rb:
            m = b[5] / 2 + (2.6 if b[4] is own else 1.2)
            if b[0] - m < px < b[2] + m and b[1] - m < pz < b[3] + m and seg(b[4], px, pz)[0] < m:
                return False
        return not any(inside(p, px, pz) for p in bad if len(p) > 2) and not any(seg(w, px, pz)[0] < 1.5 for w in walls) and not any(math.hypot(t[0] - px, t[1] - pz) < 2 for t in trees)

    for p, w, c, f in roads:
        if not 2 <= c <= 4 or f & 14:  # not on links, bridges or roundabouts
            continue
        for (ax, az), (bx, bz) in zip(p, p[1:]):
            l = math.hypot(bx - ax, bz - az)
            if l < L + 8:
                continue
            dx, dz = (bx - ax) / l, (bz - az) / l
            s = L / 2 + 4
            while s < l - L / 2 - 4:
                for side in ((1,) if f & 1 else (1, -1)):
                    nx, nz = -dz * side, dx * side
                    o = w / 2 + 3 + D / 2
                    cx, cz = ax + dx * s + nx * o, az + dz * s + nz * o
                    d = math.hypot(cx - x, cz - z)
                    if d < 650 and (best is None or d < best[0]) and all(math.hypot(cx - u[0], cz - u[1]) > 25 for u in USED) and all(free(cx + dx * a + nx * b, cz + dz * a + nz * b, p) for a in (-13, -9, -4.5, 0, 4.5, 9, 13) for b in (-7.5, -4, 0, 4, 7.5)):
                        best = (d, cx, cz, math.atan2(-nx, -nz))
                s += 7
    if not best:
        return None
    USED.append((best[1], best[2]))
    return dict(x=round(best[1], 1), z=round(best[2], 1), rot=round(best[3], 3), w=L, h=5)


def main():
    out = []
    rules = {
        'apartment': (lambda t, a, h: t in (0, 2, 3, 8) and a > 150 and h > 9, None),
        'penthouse': (lambda t, a, h: t != 5 and a > 250 and h > 45, lambda a, h, d: d - h * 2),
        'villa': (lambda t, a, h: t in (0, 1) and 180 < a < 900 and h < 13, None),
        'beach': (lambda t, a, h: t in (0, 1, 2) and 120 < a < 900 and h < 15, None),
        'modern': (lambda t, a, h: t in (0, 1) and 150 < a < 700 and h < 14, None),
        'mansion': (lambda t, a, h: t in (0, 1) and a > 420 and h < 16, lambda a, h, d: d - min(a, 1600) * .25),
    }
    for pid, kind, name, ar, la, lo, price, rent in HOMES:
        x, z = xy(la, lo)
        ok, sc = rules[kind]
        p = pick(x, z, ok, sc) if sc else pick(x, z, ok)
        if not p:
            print('no building for', name)
            continue
        out.append(dict(id=pid, type='property', name=name, ar=ar, **p, kind=kind, price=price, rent=rent))
    for n, (typ, name, ar, la, lo) in enumerate(NEAR):
        p = pick(*xy(la, lo), lambda t, a, h: t not in (5, 10, 1) and a > 60 and h > 3)
        if not p:
            print('no building for', name)
            continue
        out.append(dict(id='s%d' % (n + 1), type=typ, name=name, ar=ar, **p))
    for n, (typ, name, ar, la, lo, amin) in enumerate(CARS):
        p = pick(*xy(la, lo), lambda t, a, h, amin=amin: t not in (5, 10) and a > amin and h < 25)
        if not p:
            print('no building for', name)
            continue
        out.append(dict(id='c%d' % (n + 1), type=typ, name=name, ar=ar, **p))
    # fuel stations: a free plot beside a main road, one next to every station shop and more across the city
    spots = [(p['x'], p['z'], p['name']) for p in IX['pois'] if p['type'] == 'petrol'] + [(*xy(la, lo), n) for n, la, lo in FUEL]
    for n, (x, z, name) in enumerate(spots):
        p = plot(x, z)
        if not p:
            print('no free plot for', name)
            continue
        out.append(dict(id='f%d' % (n + 1), type='fuel', name='Sidra Fuel', ar='محطة سدرة', **p))
    # malls: the door of a big shop building, on the wall that faces a street
    for pid, name, ar, x, z in MALLS:
        p = pick(x, z, lambda t, a, h: t == 4 and a > 6000, far=40)
        if not p:
            print('no building for', name)
            continue
        out.append(dict(id=pid, type='mall', name=name, ar=ar, **p, market='pearl'))
    # the school: the door of a school building, on the wall that faces a street
    for pid, name, ar, x, z in SCHOOLS:
        p = pick(x, z, lambda t, a, h: t == 7 and a > 1500, far=40)
        if not p:
            print('no building for', name)
            continue
        out.append(dict(id=pid, type='school', name=name, ar=ar, **p))
    return out


if __name__ == '__main__':
    r = main()
    cp = ROOT / 'data' / 'catalog.json'
    cat = json.loads(cp.read_text(encoding='utf-8'))
    cat['more'] = r
    for q in cat['pois']:
        if q[0] in BIZ:
            e = q[5] if len(q) > 5 else {}
            e['biz'] = BIZ[q[0]]
            q[5:] = [e]
    txt = json.dumps({k: v for k, v in cat.items() if k not in ('pois', 'more', 'landmarks', 'hidden')}, ensure_ascii=False, indent=1)[:-2]
    for k in ('pois', 'landmarks', 'hidden', 'more'):
        txt += ',\n "%s": [\n  %s\n ]' % (k, ',\n  '.join(json.dumps(v, ensure_ascii=False) for v in cat[k]))
    cp.write_text(txt + '\n}\n', encoding='utf-8', newline='\n')
    for p in r:
        print(p['id'], p['type'], p.get('kind', ''), p['name'], p['x'], p['z'], 'h', p['h'], 'w', p['w'])
