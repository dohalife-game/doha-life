# Real places used by the game (latitude, longitude). Executed by build_map.py.
# Business names are fictional; landmark names and positions are real.
LM = [  # id, name, lat, lon, height for the photo target, osm ids whose plain footprint is replaced by a custom model
    ('stadium', 'Lusail Stadium', 25.42079, 51.49038, 35, [684022896]), ('grandmosque', 'Imam Abdul Wahhab Mosque', 25.31560, 51.50770, 20, []),
    ('spiral', 'Fanar Spiral Mosque', 25.28898, 51.53566, 22, [10664399]), ('souq', 'Souq Waqif', 25.28745, 51.53322, 5, []),
    ('amphitheatre', 'Katara Amphitheatre', 25.36016, 51.52646, 8, [10668598]), ('pigeon', 'Katara Pigeon Towers', 25.35917, 51.52505, 8, [769412271]),
    ('dohatower', 'Burj Doha', 25.32330, 51.53090, 110, []), ('mia', 'Museum of Islamic Art', 25.29554, 51.53940, 22, [10671567]),
    ('corniche', 'Corniche Dhow Harbour', 25.29300, 51.53560, 4, []), ('pearl', 'The Pearl, Porto Arabia', 25.36880, 51.54430, 5, []),
    ('dunes', 'Desert Dunes', 0, 0, 10, []), ('track', 'Lusail International Circuit', 25.48955, 51.45283, 4, []),
    ('aspire', 'Aspire Tower (The Torch)', 25.26252, 51.44475, 160, [770633250]), ('nmoq', 'National Museum of Qatar', 25.28791, 51.54920, 14, [680315530]),
    ('tornado', 'Tornado Tower', 25.31929, 51.52798, 100, [152653058]), ('kataratowers', 'Katara Towers', 25.38942, 51.53125, 100, [1033911105]),
    ('khalifa', 'Khalifa International Stadium', 25.26365, 51.44829, 30, [8677986]), ('sheraton', 'Sheraton Doha', 25.31920, 51.53688, 30, [156193169]),
    ('clock', 'Doha Clock Tower', 25.29005, 51.52898, 12, [769149389]), ('educity', 'Education City Mosque', 25.31740, 51.44683, 25, []),
]
POI = [  # id, type, name, arabic, lat, lon
    ('poi7', 'property', 'Al Dafna Villa', 'فيلا الدفنة', 25.3385, 51.5105), ('poi8', 'property', 'Al Waab Villa', 'فيلا الوعب', 25.2591, 51.4715),
    ('poi16', 'property', 'Al Rayyan Villa', 'فيلا الريان', 25.2960, 51.4560), ('poi25', 'property', 'Old Airport Villa', 'فيلا المطار القديم', 25.2490, 51.5545), ('poi31', 'property', 'West Bay Lagoon Villa', 'فيلا الخليج الغربي', 25.3640, 51.5200),
    ('poi62', 'property', 'Pearl Marina Apartment', 'شقة مارينا اللؤلؤة', 25.3700, 51.5480), ('poi63', 'property', 'West Bay Sky Apartment', 'شقة الخليج الغربي', 25.3271, 51.5362), ('poi64', 'property', 'Msheireb Studio Apartment', 'استوديو مشيرب', 25.2868, 51.5255),
    ('poi14', 'petrol', 'Sidra Fuel Mart', 'سدرة ماركت', 25.2697, 51.4774), ('poi20', 'petrol', 'Sidra Fuel Mart', 'سدرة ماركت', 25.2720, 51.5120), ('poi27', 'petrol', 'Sidra Fuel Mart', 'سدرة ماركت', 25.3400, 51.5060), ('poi36', 'petrol', 'Sidra Fuel Mart', 'سدرة ماركت', 25.1692, 51.6078), ('poi38', 'petrol', 'Sidra Fuel Mart', 'سدرة ماركت', 25.3950, 51.5050),
    ('poi24', 'mall', 'West Bay Grand Mall', 'الخليج الغربي مول', 25.32502, 51.53056), ('poi33', 'dealer', 'Falcon Motors Showroom', 'معرض فالكون موتورز', 25.2705, 51.4985), ('poi34', 'taxi', 'Rawa Taxi Depot', 'تاكسي رواء', 25.2805, 51.5400),
    ('poi35', 'hospital', 'Hamad General Hospital', 'مستشفى حمد العام', 25.29353, 51.50253),
    ('poi41', 'restaurant', 'Katara Seafood House', 'مطعم كتارا للمأكولات البحرية', 25.3606, 51.5262), ('poi42', 'restaurant', 'Al Bustan Restaurant', 'مطعم البستان', 25.2795, 51.5292), ('poi43', 'cafe', 'Karak Corner', 'كرك كورنر', 25.2838, 51.5278),
    ('poi44', 'bank', 'Pearl National Bank', 'بنك اللؤلؤ الوطني', 25.2846, 51.5388), ('poi45', 'grocery', 'Al Baraka Grocery', 'بقالة البركة', 25.2768, 51.5275), ('poi46', 'clothing', 'Al Fakhama Tailors', 'خياط الفخامة', 25.2828, 51.5342),
    ('poi47', 'jobs', 'Doha Jobs Center', 'مركز الدوحة للوظائف', 25.2802, 51.5240), ('poi48', 'realty', 'Doha Homes Realty', 'الدوحة للعقارات', 25.2835, 51.5240), ('poi49', 'charity', 'Al Khair Charity Center', 'مركز الخير الخيري', 25.2745, 51.5322),
    ('poi50', 'hotel', 'Al Bidda Grand Hotel', 'فندق البدع الكبير', 25.3225, 51.5278), ('poi51', 'bank', 'Pearl National Bank', 'بنك اللؤلؤ الوطني', 25.3208, 51.5262), ('poi52', 'restaurant', 'Corniche Grill', 'مشويات الكورنيش', 25.2900, 51.5262),
    ('poi53', 'office', 'Gulf Trading Offices', 'مكاتب الخليج التجارية', 25.3183, 51.5268), ('poi54', 'grocery', 'Lusail Fresh Market', 'سوق لوسيل الطازج', 25.3893, 51.5228), ('poi55', 'restaurant', 'Machboos House', 'بيت المجبوس', 25.2788, 51.5040),
    ('poi56', 'cafe', 'Dallah Coffee', 'قهوة الدلة', 25.3935, 51.5215), ('poi57', 'clothing', 'Abaya Elegance', 'أناقة العباية', 25.2728, 51.5200), ('poi58', 'office', 'Doha Logistics HQ', 'الدوحة للخدمات اللوجستية', 25.2100, 51.4500),
    ('poi59', 'grocery', 'Family Food Mart', 'فاميلي فود مارت', 25.1720, 51.6030), ('poi60', 'cafe', 'Pearl Café', 'مقهى اللؤلؤة', 25.3683, 51.5408), ('poi61', 'trader', 'Pearl Gold & Goods Market', 'سوق اللؤلؤة', 25.3728, 51.5440),
    ('poi65', 'trader', 'Spice Route Traders', 'طريق التوابل', 25.28790, 51.53270), ('poi66', 'restaurant', 'Souq Majlis Restaurant', 'مطعم مجلس السوق', 25.28730, 51.53200), ('poi67', 'cafe', 'Souq Karak Stand', 'كشك كرك السوق', 25.28690, 51.53300),
    ('poi68', 'clothing', 'Souq Thobe & Abaya', 'ثياب وعبايات السوق', 25.28650, 51.53360), ('poi69', 'hotel', 'Souq Boutique Hotel', 'فندق السوق', 25.28840, 51.53360), ('poi70', 'grocery', 'Dates & Honey House', 'بيت التمر والعسل', 25.28760, 51.53400),
]
MOSQUE_IDS = [0, 1, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 15, 17, 18, 19, 21, 22, 23, 26, 28, 29, 30, 32] + list(range(71, 130))
ROADPTS = {  # gates and meeting points, snapped to the nearest real road
    'spawnroad': (25.2898, 51.5338), 'cor0': (25.2868, 51.5490), 'cor1': (25.2905, 51.5385), 'cor2': (25.2925, 51.5270), 'cor3': (25.2985, 51.5190), 'cor4': (25.3085, 51.5175), 'cor5': (25.3165, 51.5265),
    'bus1': (25.2790, 51.5385), 'bus2': (25.2768, 51.5330), 'bus3': (25.2785, 51.5255), 'bus4': (25.2835, 51.5225), 'bus5': (25.2845, 51.5330),
    'city0': (25.2805, 51.5215), 'city1': (25.2795, 51.5300), 'city2': (25.2750, 51.5350), 'city3': (25.2700, 51.5310), 'city4': (25.2710, 51.5240), 'city5': (25.2755, 51.5210),
    'test1': (25.2785, 51.5225), 'test2': (25.2755, 51.5245), 'test3': (25.2740, 51.5290), 'test4': (25.2775, 51.5310), 'test5': (25.2805, 51.5265),
    'wb0': (25.3180, 51.5290), 'wb1': (25.3225, 51.5335), 'wb2': (25.3280, 51.5330), 'wb3': (25.3265, 51.5265), 'wb4': (25.3205, 51.5245),
    'pearlin': (25.3735, 51.5345), 'marina1': (25.3690, 51.5400), 'marina2': (25.3717, 51.5432), 'marina3': (25.3695, 51.5475), 'katroad': (25.3590, 51.5225), 'lus1': (25.3440, 51.5200), 'lus2': (25.3700, 51.5200), 'lus3': (25.3900, 51.5230), 'lus4': (25.4080, 51.5080), 'lusend': (25.4185, 51.4930),
    'waab': (25.2600, 51.4700), 'mallroad': (25.3262, 51.5318), 'miaroad': (25.2935, 51.5385), 'souqroad': (25.2862, 51.5318), 'showroad': (25.3610, 51.5240), 'aptroad': (25.3271, 51.5362),
    'trackin': (25.4860, 51.4570), 'rentdrop': (25.3712, 51.5385), 'jumpst': (25.2770, 51.5230),
}
FOOT = {'park': (25.3005, 51.5150), 'miapark': (25.2950, 51.5420), 'beach': (25.3600, 51.5288), 'spawn': (25.2921, 51.5325), 'souqc': (25.28745, 51.53322), 'msheireb': (25.2858, 51.5265), 'pearlwalk': (25.3700, 51.5455), 'katara': (25.3600, 51.5256), 'aspirepark': (25.2615, 51.4370), 'fanar': (25.28898, 51.53566)}
HID = [('Stadium Corner Garden', 25.4183, 51.4905), ('Hidden Park Bench', 25.3040, 51.5130), ('Old Souq Well', 25.2868, 51.5330), ('Katara Beach Shell', 25.3618, 51.5285), ('MIA Crescent View', 25.2962, 51.5430), ('Pearl Lighthouse Point', 25.3640, 51.5520), ('Bedouin Campfire', 0, 1), ('Bedouin Campfire', 0, 2)]
# mission id -> (location, where it must end, radius in metres)
MIS = {1: ('poi34', None, 0), 2: ('poi42', None, 0), 3: ('poi45', None, 0), 4: ('poi50', 'poi50', 80), 5: ('poi50', 'poi50', 260), 6: ('poi58', 'poi58', 260), 7: ('poi54', 'poi54', 80), 8: ('amphitheatre', 'pigeon', 160), 9: ('poi34', 'rentdrop', 120), 10: ('poi48', 'poi64', 120), 11: ('poi20', None, 0), 12: ('poi34', 'poi34', 320), 13: ('poi42', 'poi42', 80), 14: ('poi54', 'poi54', 260), 15: ('poi47', None, 0),
       16: ('poi49', None, 0), 17: ('msheireb', None, 0), 18: ('poi45', None, 0), 19: ('jumpst', None, 0), 20: ('park', None, 0), 21: ('souq', 'spiral', 80), 22: ('souqc', None, 0), 23: ('grandmosque', None, 0), 24: ('poi64', None, 0), 25: ('miapark', None, 0), 26: ('poi45', None, 0), 27: ('jumpst', None, 0), 28: ('poi46', 'poi49', 80), 29: ('amphitheatre', 'amphitheatre', 160), 30: ('poi49', 'poi49', 80),
       31: ('souq', 'poi65', 200), 32: ('pearl', 'marina2', 120), 33: ('dohatower', 'poi50', 120), 34: ('amphitheatre', 'pigeon', 120), 35: ('stadium', 'poi54', 120), 36: ('cor0', 'cor5', 200), 37: ('poi24', 'poi24', 120), 38: ('dunes', None, 0), 39: ('waab', None, 0), 40: (None, None, 0), 41: ('mia', 'mia', 160), 42: ('pearl', 'marina3', 140), 43: ('beach', 'beach', 120), 44: (None, None, 0), 45: ('souq', 'rentdrop', 200),
       46: ('poi33', None, 0), 47: ('city0', 'city5', 120), 48: ('poi24', 'mallroad', 260), 49: ('wb1', 'lusend', 250), 50: ('dunes', None, 0), 51: ('poi33', None, 0), 52: ('poi33', None, 0), 53: ('track', None, 0), 54: ('poi33', 'aptroad', 150), 55: ('souq', 'cor2', 200), 56: ('poi47', 'test5', 150), 57: ('poi33', None, 0), 58: ('souq', 'katroad', 200), 59: ('amphitheatre', 'showroad', 200), 60: ('cor1', 'cor4', 250),
       61: ('poi42', None, 0), 62: ('poi46', None, 0), 63: ('poi64', None, 0), 64: ('poi25', None, 0), 65: ('poi59', None, 0), 66: ('poi34', None, 0), 67: ('poi53', None, 0), 68: (None, None, 0), 69: (None, None, 0), 70: (None, None, 0), 71: ('poi44', None, 0), 72: ('poi63', None, 0), 73: ('poi33', None, 0), 74: ('poi65', None, 0), 75: (None, None, 0),
       76: (None, None, 0), 77: ('poi42', None, 0), 78: ('wb0', 'wb4', 250), 79: ('souq', 'cor2', 200), 80: ('poi49', 'poi49', 100), 81: ('amphitheatre', 'showroad', 200), 82: (None, None, 0), 83: ('lus1', 'lusend', 250), 84: (None, None, 0), 85: ('miapark', 'miapark', 160), 86: ('souq', 'souq', 200), 87: ('souq', 'spiral', 160), 88: ('souq', None, 0), 89: (None, None, 0), 90: (None, None, 0),
       91: ('poi47', None, 0), 92: (None, None, 0), 93: (None, None, 0), 94: (None, None, 0), 95: ('grandmosque', None, 0), 96: ('dunes', None, 0), 97: (None, None, 0), 98: (None, None, 0), 99: (None, None, 0), 100: (None, None, 0)}
TEXT = {'West Bay Grand Mall': ['Doha Grand Mall'], 'Msheireb Studio Apartment': ['Downtown Studio Apartment'], 'Burj Doha': ['Lattice Tower'], 'Fanar Spiral Mosque': ['Spiral Minaret'], 'Imam Abdul Wahhab Mosque': ['Grand Mosque of Doha', 'the Grand Mosque', 'Grand Mosque']}

def landmark_footprints(blds, near):
    ids = {i for l in LM for i in l[5]}
    skip = {k for k, b in enumerate(blds) if b[6] in ids}
    tall = [b for b in blds if 'burj doha' in b[5].lower() or 'doha tower' in b[5].lower()]
    global BURJ; BURJ = None
    for f in SRC.glob('bld_*.json'):  # Burj Doha is mapped as a building:part
        for e in json.loads(f.read_text(encoding='utf-8'))['elements']:
            if e['id'] == 153463305: BURJ = [cent(rings(e)[0])]
    print('burj doha at', BURJ)
    if BURJ: skip |= {k for k, b in enumerate(blds) if math.hypot(b[0][0] - BURJ[0][0], b[0][1] - BURJ[0][1]) < 24}
    return skip

def circuit():  # join the mapped pieces of Lusail International Circuit into one closed lap
    ws = {w['id']: (w['nodes'], [xy(g['lat'], g['lon']) for g in w['geometry']]) for w in minor if w['tags']['highway'] == 'raceway' and 'it' not in w['tags'].get('name', '').replace('Circuit', '') and w['tags'].get('name', '') != 'MotoGP Long Lap Penalty'}
    nodes, pts = map(list, ws.pop(152483595)); start = nodes[0]
    for _ in range(12):
        if nodes[-1] == start: break
        opt = [(len(n), k, n, p) for k, (n, p) in ws.items() if n[0] == nodes[-1] or n[-1] == nodes[-1]]
        if not opt: break
        _, k, n, p = max(opt); ws.pop(k)
        if n[0] != nodes[-1]: n, p = n[::-1], p[::-1]
        nodes += n[1:]; pts += p[1:]
    print('circuit pieces joined, gap m', round(math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1])))
    return pts + [pts[0]]

def make_index(blds, near, mosques, edges, island, race):
    road = defaultdict(list)
    for e in edges:
        for a, b in zip(e[10], e[10][1:]): road[tkey((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)].append((a, b, e))
    def snap(x, z, maxc=5, rad=1, minc=0, pen=None):
        i, j = tkey(x, z); best = None
        for di in range(-rad, rad + 1):
            for dj in range(-rad, rad + 1):
                for a, b, e in road[(i + di, j + dj)]:
                    if e[2] > maxc or e[2] < minc or e[7]: continue
                    L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2
                    if L2 < 1: continue
                    t = max(0, min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L2)); px, pz = a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]); d = math.hypot(px - x, pz - z) + (pen.get(e[2], 0) if pen else 0)
                    if best is None or d < best[0]: best = (d, px, pz, math.atan2(b[0] - a[0], b[1] - a[1]), e)
        return best
    R1 = lambda v: round(v, 1)
    def dry(x, z):  # nearest open land: not water, not inside a building, not on a road
        for r in range(0, 400, 8):
            for a in range(0, 360, 30):
                px, pz = x + math.cos(math.radians(a)) * r, z + math.sin(math.radians(a)) * r
                if all(island(px + u, pz + v) for u, v in ((0, 0), (9, 0), (-9, 0), (0, 9), (0, -9))) and not any(inside(blds[q][4], px, pz) for q in near(px, pz, 0)):
                    s = snap(px, pz, 6, 0)
                    if not s or s[0] > s[4][4] / 2 + 1: return px, pz
        return x, z
    used, pois, at, lms = set(), [], {}, []
    def door(k):  # the wall of building k that faces the closest street, and a free spot in front of it
        r = blds[k][4]; best = None; c = blds[k][0]
        for i in range(len(r)):
            a, b = r[i - 1], r[i]; L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < 4: continue
            mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; nx, nz = (b[1] - a[1]) / L, -(b[0] - a[0]) / L
            if inside(r, mx + nx * .5, mz + nz * .5): nx, nz = -nx, -nz
            px, pz = mx + nx * 1.6, mz + nz * 1.6
            if not island(px, pz) or any(inside(blds[q][4], mx + nx * s, mz + nz * s) for q in near(mx, mz, 0) if q != k for s in (1.6, 3, 4.5)): continue
            s = snap(px, pz, 6)
            if s and s[0] < s[4][4] / 2 + .4: continue
            d = (s[0] if s else 500) - min(L, 14) * .8
            if best is None or d < best[0]: best = (d, px, pz, math.atan2(nx, nz), L, mx, mz)
        return best
    old = json.loads((ROOT / 'data' / 'catalog.json').read_text(encoding='utf-8')); extra = {p[0]: (p[5] if len(p) > 5 else {}) for p in old['pois']}
    def add(pid, typ, nme, ar, x, z, amin=70, only=None, rad=1):
        cand = sorted((math.hypot(blds[k][0][0] - x, blds[k][0][1] - z) + (200 if blds[k][2] == 5 and typ != 'mosque' else 0) + (60 if blds[k][2] == 10 else 0), k) for k in near(x, z, rad) if k not in used and blds[k][1] >= amin and (only is None or k == only))
        for _, k in cand[:40]:
            d = door(k)
            if d: break
        else: print('  no building for', pid, nme); return
        used.add(k); pois.append(dict(id=pid, type=typ, name=nme, ar=ar, x=R1(d[1]), z=R1(d[2]), rot=round(d[3], 3), w=R1(d[4]), h=R1(blds[k][3]), **({k2: v for k2, v in extra.get(pid, {}).items() if typ != 'mosque'}))); at[pid] = dict(x=R1(d[1]), z=R1(d[2]))
    for pid, typ, nme, ar, la, lo in POI:
        add(pid, typ, nme, ar, *xy(la, lo), {'mall': 2500, 'dealer': 700, 'hospital': 1500, 'hotel': 250, 'office': 300}.get(typ, 60))
    # mosques: named real ones, spread over the city
    key = {'poi37': xy(25.3156, 51.5077), 'poi39': xy(25.35931, 51.52481), 'poi40': xy(25.3594, 51.5272)}
    for pid, (x, z) in key.items():
        m = min(((math.hypot(blds[k][0][0] - x, blds[k][0][1] - z), k, n, a) for k, n, a in mosques if k not in used), default=None)
        if m: add(pid, 'mosque', {'poi37': 'Imam Abdul Wahhab Mosque', 'poi39': 'Katara Mosque', 'poi40': 'Katara Golden Mosque'}[pid], m[3] or 'مسجد', *blds[m[1]][0], only=m[1], amin=0); print('  ', pid, 'distance', round(m[0]), m[2])
    pool = [m for m in mosques if m[0] not in used and blds[m[0]][1] > 120]; chosen = []
    cen = [xy(25.2850, 51.5300), xy(25.2600, 51.4700), xy(25.3300, 51.5100), xy(25.1700, 51.6020)]
    while pool and len(chosen) < len(MOSQUE_IDS):
        m = max(pool, key=lambda m: min([math.hypot(blds[m[0]][0][0] - blds[c[0]][0][0], blds[m[0]][0][1] - blds[c[0]][0][1]) for c in chosen] + [9e9]) - 0.35 * min(math.hypot(blds[m[0]][0][0] - c[0], blds[m[0]][0][1] - c[1]) for c in cen)); pool.remove(m); chosen.append(m)
    for i, m in zip(MOSQUE_IDS, chosen): add('poi%d' % i, 'mosque', (m[1] or 'Masjid')[:44], m[2][:44] or 'مسجد', *blds[m[0]][0], only=m[0], amin=0)
    # open desert: the emptiest 1.8 km square in the west and north-west
    dens = defaultdict(int)
    for e in edges: dens[tkey(*e[10][0])] += 1
    for b in blds: dens[tkey(*b[0])] += 1
    best = None
    for i in range(math.floor(X0 / TILE) + 3, math.floor(X1 / TILE) - 3):
        for j in range(math.floor(Z0 / TILE) + 3, math.floor(Z1 / TILE) - 3):
            if not all(island(*((i + a) * TILE, (j + b) * TILE)) for a in (-2, 0, 3) for b in (-2, 0, 3)): continue
            s = sum(dens[(i + a, j + b)] for a in range(-2, 3) for b in range(-2, 3)) * 1e6 + math.hypot(i * TILE, j * TILE)
            if best is None or s < best[0]: best = (s, (i + .5) * TILE, (j + .5) * TILE)
    dx, dz = best[1], best[2]; print('dunes at', dx, dz, 'objects inside', best[0] // 1e6)
    for lid, nme, la, lo, h, _ in LM:
        x, z = (dx, dz) if lid == 'dunes' else xy(la, lo)
        if lid == 'dohatower' and BURJ: x, z = BURJ[0]
        if lid == 'grandmosque': k = min(range(len(blds)), key=lambda k: math.hypot(blds[k][0][0] - at['poi37']['x'], blds[k][0][1] - at['poi37']['z'])); x, z = blds[k][0]
        lms.append(dict(id=lid, name=nme, x=R1(x), y=h, z=R1(z))); at[lid] = dict(x=R1(x), z=R1(z))
    for k, (la, lo) in FOOT.items(): x, z = dry(*xy(la, lo)); at[k] = dict(x=R1(x), z=R1(z)); (island(x, z) or print('  foot point in the sea:', k))
    for k, (la, lo) in ROADPTS.items():
        s = snap(*xy(la, lo), 6, 1, 0, {5: 0 if k.startswith(('test', 'waab')) else 70, 6: 200})
        if not s or s[0] > 260: print('  road point far from a road:', k, s and round(s[0]))
        at[k] = dict(x=R1(s[1]), z=R1(s[2]), h=round(s[3], 3))
    def curb(name, x, z):  # parallel parking bay on the right-hand side of a real street
        s = snap(x, z, 6, 1, 4, {6: 60}) or snap(x, z, 5, 2); h, w = s[3], s[4][4]; fx, fz = math.sin(h), math.cos(h); at[name] = dict(x=R1(s[1] - fz * (w / 2 - 1.4)), z=R1(s[2] + fx * (w / 2 - 1.4)), h=round(h, 3))
    for n, p, o in (('bayH1', 'poi50', 25), ('bayH2', 'poi50', 70), ('bayM1', 'poi24', 60), ('bayM2', 'poi24', 120), ('bayK', 'showroad', 0)): curb(n, at[p]['x'] + o, at[p]['z'] + o * .6)
    for k, o in (('des1', (-600, 300)), ('des2', (-250, -450)), ('des3', (500, -100)), ('des4', (150, 550)), ('camp1', (-350, 350)), ('camp2', (420, -420))): at[k] = dict(x=dx + o[0], z=dz + o[1])
    hid = [[n, R1(dx + (-336 if lo == 1 else 434)), R1(dz + (364 if lo == 1 else -406))] if la == 0 else [n, *map(R1, dry(*xy(la, lo)))] for n, la, lo in HID]
    litter = []
    for k, n, r in (('park', 22, 160), ('miapark', 14, 90), ('beach', 12, 60), ('aspirepark', 14, 140), ('spawn', 8, 60)):
        for i in range(n * 3):
            x, z = at[k]['x'] + (h01(k, i) - .5) * 2 * r, at[k]['z'] + (h01(k, i, 1) - .5) * 2 * r; s = snap(x, z, 6)
            if island(x, z) and (not s or s[0] > 12) and not any(inside(blds[q][4], x, z) for q in near(x, z, 0)): litter.append([R1(x), R1(z)]); n -= 1
            if n <= 0: break
    circ = circuit() if race else None
    _ = lambda: max(race, key=lambda r: sum(math.hypot(a[0] - b[0], a[1] - b[1]) for a, b in zip(r, r[1:])) if r[0] == r[-1] else 0, default=None) if race else None
    print('circuit length m', round(sum(math.hypot(a[0] - b[0], a[1] - b[1]) for a, b in zip(circ, circ[1:]))) if circ else None)
    cat = {p['id']: p for p in pois}
    old['pois'] = [[p['id'], p['type'], p['name'], p['x'], p['z']] + ([extra[p['id']]] if extra.get(p['id']) and p['type'] != 'mosque' else []) for p in pois]
    old['landmarks'] = [[l['id'], l['name'], l['x'], l['z']] for l in lms]; old['hidden'] = hid
    (ROOT / 'data' / 'catalog.json').write_text(json.dumps(old, ensure_ascii=False, indent=1), encoding='utf-8')
    mf = ROOT / 'data' / 'missions.json'; ms = json.loads(mf.read_text(encoding='utf-8')); nameof = {**{l['id']: l['name'] for l in lms}, **{p['id']: p['name'] for p in pois}}
    for m in ms['list']:
        a, b, r = MIS[m['id']]
        for new, olds in TEXT.items():
            for o in olds: m['title'], m['desc'] = m['title'].replace(o, new), m['desc'].replace(o, new)
        lbl = m['loc'][0]
        for new, olds in TEXT.items():
            for o in olds: lbl = lbl.replace(o, new)
        if a: m['loc'] = [nameof.get(a, lbl), at[a]['x'], at[a]['z']]
        else: m['loc'] = [lbl, 0, 0]
        if b: m['end'] = [at[b]['x'], at[b]['z'], r]
        else: m.pop('end', None)
    mf.write_text(json.dumps(ms, ensure_ascii=False, indent=1), encoding='utf-8')
    labels = []
    for p in load('poi'):
        t = p['tags']; c = p if 'lat' in p else p.get('center')
        if not c: continue
        x, z = xy(c['lat'], c['lon']); k = t.get('place')
        if inb(x, z) and k in ('city', 'town', 'suburb', 'neighbourhood', 'district', 'quarter', 'island', 'locality') and name(t): labels.append([name(t)[:28], round(x), round(z), {'city': 0, 'town': 0, 'district': 1, 'suburb': 1, 'quarter': 1, 'island': 1}.get(k, 2)])
    print('pois', len(pois), 'mosques', sum(p['type'] == 'mosque' for p in pois), 'labels', len(labels))
    return dict(landmarks=lms, pois=pois, at=at, hidden=hid, litter=litter, dunes=[dx, dz, 900], track=[q for p in (circ or []) for q in (R1(p[0]), R1(p[1]))], labels=labels)
