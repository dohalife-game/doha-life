# Doha Life

Browser game (Three.js) plus one Python server for accounts, live multiplayer and saved progress.
The server needs Python 3.9+ and no extra packages.

## Run on this computer

    python server/server.py

Open http://localhost:8765. Only this computer can connect unless `HOST=0.0.0.0` is set.

## Temporary public link from this computer

    python server/share.py

Prints a public https link (needs `cloudflared`). It works while the window stays open and changes every time.

## Put it online for free

The computer at home can then be off. Three free accounts are used:

- **GitHub** holds these files. They are public. `.gitignore` only lets game files through, never accounts.
- **Turso** keeps the player accounts (free hosting erases its own disk on every restart).
- **Render** runs the game. `render.yaml` has the settings; it asks for `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.

The city map is downloaded from the public GitHub copy through jsDelivr, with a second jsDelivr address and the game server as fallbacks. `js/boot.js` does the same for the 3D engine. This saves Render's monthly traffic.
Copy the accounts from this computer once, before players use the new address: `python server/move_accounts.py`.

Limits of the free plan: the game sleeps after 15 minutes without players and needs about a minute to wake up, and stops for the rest of the month if the traffic allowance is used up. After a sudden crash up to about 30 seconds of progress can be lost; normal restarts save everyone first.

Any other host that runs a Docker container works too, with HTTPS, WebSockets, exactly one instance and either a disk at `/data` or the Turso settings.

## App and playing without internet

The game can be installed from the title screen (**Install app**) on Windows, Mac, Android and iPhone. The installed app saves the whole game on the device the first time it is opened with internet (about 12 MB). In a normal browser tab the button **Play without internet** does the same.

Without internet the offline game works: the whole city, cars, shops, jobs, prayer and the single-player missions. It has its own save on that device. It is separate from the online account on purpose: the server cannot check what was earned offline, so offline money could be faked.

How it works: `js/sw.js` keeps the game files and the 3D engine, `js/offline.js` keeps the map as one packed file. The server lists every file with a fingerprint in `/sw.js`, so devices fetch changed files by themselves the next time the game is opened with internet. Nothing has to be numbered by hand. Only after changing the map run `python tools/pack_map.py`.

## Languages
Every player chooses Arabic, English, French or Urdu on the title screen or in the phone under Settings. The choice is kept on the device; without a choice the language of the browser decides. Arabic and Urdu are shown from right to left.
The game is written in English. `js/i18n.js` replaces the texts on the page with the translations in `data/lang-ar.json`, `data/lang-fr.json` and `data/lang-ur.json` (English text: translation, `{}` stands for a part that changes). `data/lang-names.json` holds the Arabic names of streets and districts. A text without a translation is shown in English. For one more language add a file and one line in `LANGS`. Names and messages of players are never translated.
## Invite friends

In the game press `O`, then Copy link. The link opens your session; friends create an account and join.

## Forgotten passwords

Every player gets a recovery code when the account is made (older accounts: Settings > Recovery code). On the log-in page **Forgot your password?** takes the username, that code and a new password. A code works once; a new one is shown afterwards. Only a fingerprint of each code is stored.

If a player has lost both the password and the code, and you are sure who is asking, the owner of the game can make a code that works once within 3 days. Open the database in Turso, choose the SQL console and run this with your own code (8 or more letters and numbers) and the player's username:

    INSERT OR REPLACE INTO recovery (uid, h, t) SELECT id, 'once:' || 'PUT-A-CODE-HERE', unixepoch() FROM users WHERE name = 'PLAYER';

## Update the game later

The admin: set the environment variable `ADMIN` to the name of one existing game account (in Render: Environment). Only that account sees the Admin app in the phone, and the server checks every request. Without the variable nobody is admin. Never write the name in these files, they are public.
Managers: in the Admin app under Managers the admin gives single players a few rights (send players out, messages to their session, time and weather, go to players, super speed, close an account for one day). Each right can be switched off, the admin sees what managers did, and managers can do nothing to the admin or to each other. The rules are in `server/admin.py`.

Change the files, then push to GitHub and choose Manual Deploy > Deploy latest commit in Render (it does not update by itself). Players are reconnected within seconds and keep their progress. Player data is kept.
After changing the server run `python server/test_server.py` and `python server/test_cloud.py`.

## The map

The city is real: roads, junctions, traffic signals, building footprints, parks, trees and the coastline come from OpenStreetMap (© OpenStreetMap contributors, Open Database License). Keep the attribution on the title screen and the map. Heights are used where they are mapped (about 6,200 buildings) and estimated elsewhere.

`data/map` is generated by `python tools/build_map.py <folder>`, where the folder holds the raw Overpass extracts (`roads.json`, `minor.json`, `nodes.json`, `poi.json`, `area.json`, `bld_*.json`). To extend the city, extract a larger area, change `S, W, N, E` at the top of the script and run it again, then run `python tools/pack_map.py`. Shops, homes, landmarks and mission places are listed with latitude and longitude in `tools/places.py`.

## Back up

Copy `doha.db` from the data folder while the server is stopped.

## Files

| Path | Purpose |
| --- | --- |
| `server/server.py` | Web pages, accounts, sessions, rule checks, SQLite storage |
| `server/cloud.py` | Online copy of the accounts database |
| `data/missions.json` | The 112 missions: text, rewards, requirements, special days |
| `data/catalog.json` | Prices and locations |
| `js/quests.js` | Mission gameplay steps |
| `js/calendar.js` | The real date in Doha: prayer times, Islamic date, Ramadan, Eid, National Day |
| `js/goals.js`, `server/goals.py` | Daily and weekly challenges, charity campaign of the week |
| `js/admin.js`, `server/admin.py` | Admin menu of one account: powers, money, travel, time and weather, other players; managers with fewer rights |
| `js/festival.js` | Iftar tent, iftar cannon, fireworks |
| `js/net.js` | Multiplayer client |
| `js/i18n.js`, `data/lang-*.json` | Languages and translations |
| `js/world.js` | Streams and builds the city tiles |
| `js/landmarks.js` | Custom landmark models |
| `js/airport.js` | Hamad International: control tower, jet bridges at the real gates, parked planes (fictional airline) |
| `js/airmap.js` | Doha's airports on the phone map: runways, taxiways, aprons, terminal buildings |
| `js/character.js`, `js/studio.js` | Character model and character studio |
| `js/carbody.js`, `js/cabin.js` | Car bodies and interiors |
| `js/facades.js`, `js/citymat.js`, `js/streets.js` | Building fronts, surfaces, street furniture |
| `js/sky.js` | Sky, sun, weather, shadows |
| `js/account.js` | Recovery code windows |
| `js/sw.js`, `js/offline.js` | Installed app, playing without internet, updates |
| `tools/` | Map converter |
