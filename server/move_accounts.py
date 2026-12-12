"""Copy the player accounts from this computer to the online database, once, before players use the new address.

    python server/move_accounts.py

Asks for the database address and token; nothing is stored on this computer. Names, (scrambled) passwords,
progress, friends and partnerships are copied. The accounts here are only read, never changed.
"""
import getpass, os, re, sqlite3, subprocess, sys
from pathlib import Path
from cloud import Cloud, CloudError, SqlError

TABLES = [('users', 'id, name, pw, salt, created, state'), ('friends', 'a, b, st'), ('partners', 'biz, owner, uid')]

def move(source, cloud):
    src = sqlite3.connect('file:%s?mode=ro' % Path(source).as_posix(), uri=True)
    try:
        cloud.setup()
        if cloud.run([('SELECT COUNT(*) FROM users', ())])[0][0][0][0]:
            raise SystemExit('The online database already has accounts in it. Nothing was copied.')
        src.execute('BEGIN')  # one consistent moment, also while the game is running
        counts = {}
        for table, cols in TABLES:
            rows = src.execute('SELECT %s FROM %s' % (cols, table)).fetchall()
            sql = 'INSERT INTO %s (%s) VALUES (%s)' % (table, cols, ','.join('?' * len(cols.split(','))))
            for i in range(0, len(rows), 40):
                cloud.run([(sql, r) for r in rows[i:i + 40]], tries=1)
            back = cloud.run([('SELECT %s FROM %s' % (cols, table), ())])[0][0]
            if sorted(back, key=repr) != sorted(rows, key=repr):
                raise SystemExit('Check failed for "%s": the online copy differs.' % table)
            counts[table] = len(rows)
        return counts
    finally:
        src.close()

def find_key(text):
    """The key inside pasted or copied text, also when it was pasted twice or has stray characters around it."""
    m = re.search(r'eyJ[\w-]+?\.[\w-]+?\.[\w-]{20,}?(?=eyJ|[^\w-]|$)', text or '', re.ASCII)
    return m.group() if m else None

def clipboard():
    r = subprocess.run(['powershell', '-NoProfile', '-Command', 'Get-Clipboard -Raw'], capture_output=True, text=True, errors='replace')
    return r.stdout

def ask_key():
    if os.name == 'nt':
        input('Copy the NEW secret key in Turso with its copy button. Then click here and only press Enter (do not paste): ')
        return find_key(clipboard())
    return find_key(getpass.getpass('Database token (stays invisible while you paste): '))

def main():
    db = Path(os.environ.get('DATA_DIR', Path(__file__).resolve().parent.parent / 'server_data')) / 'doha.db'
    if not db.is_file():
        sys.exit('No accounts found on this computer.')
    url = sys.argv[1] if len(sys.argv) > 1 else input('Database address (libsql://...): ').strip()
    while True:
        key = ask_key()
        if not key:
            print('  The last thing you copied is not a key. Copy it in Turso and try again.\n')
            continue
        print('  Key found. Copying the accounts...')
        try:
            n = move(db, Cloud(url, key, lambda *a: None))
        except CloudError as e:
            print('  Turso did not accept this key or could not be reached (%s). Make a new key and try again.\n' % e)
            continue
        except (SqlError, ValueError) as e:
            sys.exit('Could not copy: %s' % e)
        print('Done and checked: %(users)d accounts, %(friends)d friendships, %(partners)d partnerships copied.' % n)
        return

if __name__ == '__main__':
    main()
