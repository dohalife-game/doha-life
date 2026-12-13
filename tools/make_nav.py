"""Makes data/map/nav.bin, the street network for the GPS, from the map tiles.  python tools/make_nav.py [map folder]

Layout (little endian): 'NAV1', uint32 nodes N, uint32 edges E, N x int16 x, N x int16 z (metres), N x uint8 number of edges
that start at the node; then for every edge, in the order of its first node: class | one-way << 3 | link << 4 | roundabout << 5
(1 byte), and as variable-length numbers: second node minus first node (zigzag), street name (index.json "names"), and how much
longer the street is than the straight line (decimetres). Run tools/pack_map.py afterwards."""
import json, math, struct, sys
from array import array
from pathlib import Path

M = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'data' / 'map'
ix = json.loads((M / 'index.json').read_text(encoding='utf-8'))
pos, out = {}, {}
for i, j in ix['tiles']:
    for e in json.loads((M / 't' / f'{i}_{j}.json').read_text()).get('e', []):
        a, b, c, _, _, f, n = e[:7]
        if c > 5:
            continue
        p, x, z, L = [], 0, 0, 0
        for k in range(7, len(e), 2):
            x += e[k]
            z += e[k + 1]
            if p:
                L += math.hypot(x - p[-1][0], z - p[-1][1])
            p.append((x, z))
        pos[a], pos[b] = p[0], p[-1]
        out.setdefault(a, []).append((b, c | (f & 1) << 3 | (f >> 1 & 1) << 4 | (f >> 3 & 1) << 5, n, L))
ids = sorted(pos)
new = {k: i for i, k in enumerate(ids)}  # tiles keep the old numbers; the GPS finds nodes by position
xs, zs, deg, body = array('h'), array('h'), bytearray(), bytearray()


def var(v):
    while v > 127:
        body.append(v & 127 | 128)
        v >>= 7
    body.append(v)


E = 0
for k in ids:
    x, z = pos[k]
    xs.append(round(x / 10))
    zs.append(round(z / 10))
    es = out.get(k, [])
    deg.append(len(es))
    for b, f, n, L in es:
        E += 1
        d = new[b] - new[k]
        body.append(f)
        var(d * 2 if d >= 0 else -d * 2 - 1)
        var(n)
        s = math.hypot((round(pos[b][0] / 10) - round(x / 10)) * 10, (round(pos[b][1] / 10) - round(z / 10)) * 10)
        var(max(0, round(L - s)))
data = b'NAV1' + struct.pack('<II', len(ids), E) + xs.tobytes() + zs.tobytes() + bytes(deg) + bytes(body)
(M / 'nav.bin').write_bytes(data)
print('nodes', len(ids), 'streets', E, 'KB', len(data) // 1024)
