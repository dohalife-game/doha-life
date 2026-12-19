# Doha Life: audit, engine decision and plan

Last updated: 19 December 2026. This file is the list of what is finished and what is not. It is updated after every milestone.

## 1. What the game is built on

| Part | What it is |
|---|---|
| 3D engine | three.js 0.170 in the web browser (WebGL 2). Post effects: ambient occlusion, bloom, sun rays, colour grading, anti-aliasing |
| Game code | 71 JavaScript files, about 1.4 MB |
| Server | Python, about 230 KB. Accounts are kept in a Turso database. Hosted free on Render |
| Map | Real Doha from OpenStreetMap: 4,691 tiles of 400 m (about 30 × 40 km, 35 MB). It has real roads, junctions, traffic lights, building outlines (with heights where they are mapped), the coastline and the airport runways |
| 3D models and textures | **All made by code.** The project has no 3D model files and no photo textures (only 4 small icons) |

## 2. Audit: what works and what is weak

I checked this in the running game: 12 districts at street level, 5 from the air, 15 outfits in 10 poses, and the code of every system.

| Requirement | Status | Notes |
|---|---|---|
| Walk, run, jump, interact | Works | |
| Enter and exit vehicles | Works | |
| Driving | Works, but simple | Arcade physics plus real dents. No suspension or tyre model yet |
| Buy, own, customise and store vehicles | Works | Dealer, papers, fuel, wear, repairs, insurance, workshops, home garages, selling |
| Enter buildings | Works | Shops, restaurants, cafés, banks, mosques, homes, hotel, offices, mall, car showroom, hospital, school |
| Buy, rent and customise houses | Works | Furniture can be bought, moved, rotated and sold; walls and floors can be changed |
| Jobs and earning money | Works | 19 job missions, among them taxi and delivery |
| Own and run businesses | Works | Goods, prices, staff, till, upgrades, campaigns, reviews |
| Pedestrians | Works | A cast of people with names, jobs and daily plans who walk real streets, pray on time and react to the weather and to you |
| Smartphone | Works | |
| Free roam | Works | |
| 100 missions | 112 written | 7 groups: jobs 19, good deeds 17, explore 16, vehicles 15, business 16, multiplayer 16, special 13. The server checks the same list. **I have not replayed all 112 in this audit** (milestone 6) |
| Save and load | Works | On the server, per account |
| Character creator | Works, could be more detailed | Face, hair, beard, body, thobe styles, ghutra, abaya, modern clothes, shoes, watches, glasses. Clothes were checked in every pose this week |
| Real multiplayer | Works | Accounts, shared link, see each other, drive together, rooms, friends, text chat |
| Proximity voice chat | Works | Louder when closer, comes from the speaker's side, mute and report |
| Qatar identity | Works | Prayer times, mosques, Ramadan and Eid, QAR, Hasanat, school, hospital, charity |
| Day, night and weather | Works | Clear, haze, cloud, fog, rain, thunderstorms, sandstorms |
| **Realistic people** | **Weak** | Built from shapes by code; the animations are code-made, not motion-captured |
| **Realistic cars** | **Weak to fair** | Smooth code-made bodies, cabins and dents, but no real modelled detail |
| **Realistic materials** | **Weak** | Textures are painted by code. No photo textures for asphalt, sand, stone or plaster |
| **Buildings** | **Fair** | Real outlines and heights, but until now every district used the same 7 styles (fixed in part by milestone 1) |
| Lusail | Weak → fair | Looked emptier than the real city: some towers had no height or a guessed one (fixed for the checked towers by milestone 1b) |
| Hamad International Airport | Weak → fair | The terminal was a flat box with no planes (milestone 1b: wave roof, glass concourses, real gates, jet bridges, 54 planes, control tower) |
| Lighting | Fair | Sun, shadows, reflections, ambient occlusion, sun rays. No real global illumination (WebGL cannot do it at full city scale) |

## 3. Should the game move to Unreal Engine 5?

**My recommendation: no, not now. Keep the browser engine and replace the code-made art with real art, district by district.**

1. **The gap to GTA V is mostly art, not engine.** GTA V first came out in 2013 on consoles with 512 MB of memory. A modern computer's browser is stronger than that. What GTA V had was about 1,000 people making models, textures and animations for about 5 years. Unreal Engine 5 does not make those for you.
2. **Moving means starting again.** All 71 code files (accounts, missions, phone, school, hospital, prayer times, the multiplayer server) would have to be rewritten in C++ and Blueprints. You asked me not to restart the project.
3. **Players would lose the link.** A UE5 game is a download of many gigabytes that needs a strong graphics card. It would not run on phones, Chromebooks or school computers. Phase 6 asks for joining by a shared link.
4. **Hosting would cost money.** UE5 multiplayer servers need paid machines; the free Render plan cannot run them.
5. **Most UE5 work is done by hand in its editor.** It needs an Epic account (yours), a download of about 100 GB and Visual Studio. Placing, art and animation are done with the mouse in the editor. I can write code for it, but I cannot build a UE5 world from here.

**What the browser can still reach:** real 3D models, photo textures, motion-captured animations and better lighting, all streamed by district. A realistic target is the look of a good 2013–2016 console open world in the main districts. Matching GTA V everywhere is not realistic for any engine without a large art team.

**When UE5 would make sense:** if you get a team of 3D artists and animators, and a budget for servers. Then the design, the data files (missions, catalogue, lessons, life), the map tool and the server rules can be kept, and only the game client rebuilt in UE5.

## 4. Plan

| Milestone | What | Needs from you |
|---|---|---|
| **1. Real districts, part 1** | Each district gets its real architecture (details below) | Nothing. **Done 19 Dec 2026** |
| **1b. Real districts, part 2** | Hamad International Airport: terminal, control tower and parked planes of a fictional airline. Lusail's missing towers, from a hand-checked list of real buildings and heights | Nothing. **Done 19 Dec 2026** |
| 2. Real assets | Load real 3D model files (glTF) and compressed photo textures. First: free CC0 photo textures for asphalt, pavement, sand, stone and plaster, then plants and street furniture | **Your OK for each download.** I will list each file, where it comes from and its size first |
| 3. Real people | Realistic rigged human models and motion-captured walking, running and sitting. Free realistic humans are rare, so each licence has to be checked | Your OK for downloads |
| 4. Real cars | Modelled car bodies and interiors, without real brand logos, plus driving physics with suspension, weight transfer and tyre grip | Your OK for downloads |
| 5. Lighting | Move three.js to its WebGPU renderer: sharp shadows further away and many more night lights | Nothing |
| 6. Gameplay check | Replay all 112 missions and fix any that break. Test co-op missions and voice chat with two players | Nothing |

## 5. Milestone 1: real districts (done)

Before this, every district had the same beige blocks. Now buildings take the style of the real district they stand in:

- **The Pearl (Porto Arabia):** Mediterranean fronts in cream and sand, with arched French windows, open louvred shutters, iron balconies and a white cornice on every floor.
- **Qanat Quartier:** the same Venetian style in its real bright colours (apricot, terracotta, yellow), only on its low buildings by the canals. The towers around it stay cream.
- **Msheireb:** the new Qatari style, with pale sandstone panels, tall narrow windows set deep between stone fins, carved geometric screens and no wall air conditioners.
- **West Bay and Lusail:** towers are now mostly glass curtain walls; a few are white stone.
- **Katara:** arched sandstone fronts, and old mud-plaster style for low buildings.
- **Education City:** white modern stone and glass.
- **Shops** in the Pearl, Msheireb, West Bay and Lusail have dark fronts with gold letters and their own fictional names. Everywhere else keeps the neighbourhood shops.
- The new fronts are only drawn when a player first comes near those districts, so the game does not use more memory elsewhere.

Tested: street level and from the air in each district, before and after; High and Low graphics; no errors; frame rate unchanged; the 20 server tests pass.

Not done yet: Al Sadd and Aspire (they keep the general Doha style). Lusail and the airport: see milestone 1b.

## 6. Milestone 1b: the airport and Lusail (done)

**Hamad International Airport**

- **Main terminal:** glass walls from the ground up to a stainless steel roof of five waves, which reaches out over the kerb on the landside on white columns. The real roof is described as wave-like stainless steel over glass walls (sources: HOK, Airport Technology). The outline is the real one from OpenStreetMap; the exact roof heights are not published, so the waves go from about 16 to 25 m.
- **Concourses A to E** and the Emiri terminal have full-height glass walls between white steel columns. They had been drawn as mosques, because the map tool turns any building with a prayer room inside into a mosque; that is fixed for the airport.
- **Jet bridges:** 61, at the real gates. In OpenStreetMap they are drawn as thin spikes of the concourse outlines, which the game had shown as 15 m tall walls. Those spikes are now cut off and each bridge is built: a round tower at the wall, a tunnel with a strip of windows, a leg on wheels and a cab. You can walk under them.
- **Planes:** 54 long-haul twin jets (62 m long, 60 m across the wings) parked nose-in at the bridges, with the front left door at the bridge's cab. A stand is only used where the whole plane fits on the apron without touching a building or another plane. They are in the colours of a fictional home airline, **Sadu Airways / طيران السدو**: white body, teal tail and engines with two gold bands. You can walk under the belly and wings; the engines and wheels block you.
- **On the phone map and GPS** (added after the milestone): the City map and the full-screen map draw the runways, taxiways, aprons and terminal buildings of Hamad and of the old airport at every zoom (before, the map tiles showed them only close up), with the name Hamad International Airport. GPS search finds it ("airport", "hamad airport": search now matches every word, in any order), and it is the area name there. On foot the GPS finds no way, because only expressways go there; it used to stay that way even after you got in a car, and now it looks again.
- **Control tower:** at its real place, about 85 m tall, as the sources give it: a shaft with a crescent-shaped plan, a round glazed control room and a mast. The exact shape of the real shaft could not be checked against photos, so it is a careful approximation.

**Lusail** (heights from Wikipedia's list of the tallest buildings in Qatar, checked against OpenStreetMap)

- **Marina Twin Towers:** 150 m each (the map had 117 m). The 51 m block the map had over the whole plot is now a 12 m podium.
- **Rosewood Doha:** its two towers, 168 m and 157 m, are mapped in OpenStreetMap as building parts, which the map tool leaves out. They are now built from those outlines, on the real 15 m podium.
- **The E18hteen** (163 m) and **Burj Damac Sea View** (150 m): only the whole plot is mapped (the map had them at 51 m and 10 m). They are now a 12 m podium with a tower over the middle of the plot. The height and place are real; the tower's outline is a simplification.
- The far skyline uses the same heights.
- Lusail Plaza Towers 1 to 4 (301 m and 215 m), Manarat and the Katara Towers were already right and are unchanged.

Tested: from the air and at ground level at the terminal, the concourses, a gate and the tower, by day and by night; walking under and into a plane; the heights of every changed Lusail tower read back from the running game; High graphics 48 fps and Low 57 fps at a gate; no errors; the 20 server tests pass.

Not done yet: curved roofs on the concourses (they are flat), apron floodlights at night, the inside of the terminal, moving planes, and the Lusail towers that only appear in less reliable lists (they keep the map's height).
