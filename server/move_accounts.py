"""Copy the player accounts from this computer to the online database, once, before players use the new address.

    python server/move_accounts.py

Asks for the database address and token; nothing is stored on this computer. Names, (scrambled) passwords,
progress, friends and partnerships are copied. The accounts here are only read, never changed.
"""
import getpass, os, sqlite3, sys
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

if __name__ == '__main__':
    db = Path(os.environ.get('DATA_DIR', Path(__file__).resolve().parent.parent / 'server_data')) / 'doha.db'
    if not db.is_file():
        sys.exit('No accounts found on this computer.')
    url = input('Database address (libsql://...): ').strip()
    token = getpass.getpass('Database token (stays invisible while you paste): ').strip()
    try:
        n = move(db, Cloud(url, token))
    except (CloudError, SqlError, ValueError) as e:
        sys.exit('Could not copy: %s' % e)
    print('Done and checked: %(users)d accounts, %(friends)d friendships, %(partners)d partnerships copied.' % n)
