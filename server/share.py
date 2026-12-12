"""Start the game and open a temporary public link (Cloudflare quick tunnel, no account needed).

    python server/share.py      Ctrl+C closes the link and the server.

The game is reachable only while this is running, and the link is different every time.
"""
import os, re, shutil, subprocess, sys, time, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
PORT = os.environ.get('PORT', '8765')

def find_cloudflared():
    for p in (shutil.which('cloudflared'), r'C:\Program Files (x86)\cloudflared\cloudflared.exe', r'C:\Program Files\cloudflared\cloudflared.exe'):
        if p and Path(p).exists():
            return p
    sys.exit('cloudflared is not installed. Run:  winget install Cloudflare.cloudflared')

def main():
    exe = find_cloudflared()
    # the server still listens on this computer only; the tunnel is the single way in
    game = subprocess.Popen([sys.executable, str(HERE / 'server.py')], env={**os.environ, 'HOST': '127.0.0.1', 'PORT': PORT, 'TRUST_PROXY': '1'})
    tunnel = None
    try:
        for _ in range(40):
            if game.poll() is not None:
                sys.exit('The game server could not start. Is it already running in another window?')
            try:
                urllib.request.urlopen('http://127.0.0.1:%s/api/health' % PORT, timeout=2).read()
                break
            except OSError:
                time.sleep(0.25)
        tunnel = subprocess.Popen([exe, 'tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + PORT],
                                  stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace')
        shown = False
        for line in tunnel.stdout:
            m = re.search(r'https://[a-z0-9-]+\.trycloudflare\.com', line)
            if m and not shown:
                shown = True
                print('\n  PUBLIC GAME LINK:  %s\n  Keep this window open. Ctrl+C closes the link.\n' % m.group(0), flush=True)
            elif ' ERR ' in line:
                print(line.rstrip(), flush=True)
        print('The public link closed.')
    except KeyboardInterrupt:
        print('Closing...')
    finally:
        for p in (tunnel, game):
            if p and p.poll() is None:
                p.terminate()

if __name__ == '__main__':
    main()
