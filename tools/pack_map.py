"""Packs data/map into one file that players keep on their device for playing without internet.

Run after every change of the map: python tools/pack_map.py
Writes data/map/offline-<fingerprint>.bin (length of the list, the list {file: [start, size]}, then every file
gzipped on its own so the game can read one street tile without unpacking the rest) and data/map/offline.json.
"""
import gzip, hashlib, json, struct, sys
from pathlib import Path

MAP = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'data' / 'map'

def map_files(folder):
    return {f.relative_to(folder).as_posix(): f for f in sorted(folder.rglob('*')) if f.is_file() and not f.name.startswith('offline')}

def main():
    files, blobs, index, at = map_files(MAP), [], {}, 0
    for name, f in files.items():
        z = gzip.compress(f.read_bytes(), 9, mtime=0)
        index[name] = [at, len(z)]; blobs.append(z); at += len(z)
    head = json.dumps(index, separators=(',', ':')).encode()
    data = struct.pack('<I', len(head)) + head + b''.join(blobs)
    sha = hashlib.sha256(data).hexdigest()
    for old in MAP.glob('offline-*.bin'): old.unlink()
    (MAP / f'offline-{sha[:8]}.bin').write_bytes(data)
    (MAP / 'offline.json').write_text(json.dumps({'file': f'offline-{sha[:8]}.bin', 'size': len(data), 'sha': sha, 'files': len(files)}))
    print(len(files), 'files packed,', round(len(data) / 1e6, 1), 'MB')

if __name__ == '__main__':
    main()
