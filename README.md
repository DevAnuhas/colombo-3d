# Colombo Theft Auto

An open-world game in your browser, set in the middle of Colombo. Drive anything you can get into, take jobs, and see how
far you get with the police behind you. The streets and buildings come from open map data, and there is nothing to install.

**[Play it at colombo-3d.vercel.app](https://colombo-3d.vercel.app)**, on a computer or a phone.

https://github.com/user-attachments/assets/05015a07-26fd-4a71-a2cc-4147d4558fa7

The map covers 9 x 10.5 km with about 120,000 buildings: Port City, Fort, Pettah, Galle Face, Slave Island, Beira Lake and the Lotus Tower in
the north, then Kollupitiya, Cinnamon Gardens, Borella and Rajagiriya, Bambalapitiya, Havelock Town, Narahenpita and Kirulapone,
down to Wellawatte, Dehiwala, Kohuwala and Nugegoda. Buses run on 27 real routes, with the number and both ends on the front.

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Drive or run | WASD or arrows | Stick, with Go and Brake while driving |
| Look around | Mouse | Swipe the picture |
| Get in or out, or take somebody's car | F | Enter / Exit |
| Handbrake / jump | Space | Drift / Jump |
| Sprint | Shift | Run |
| Punch or shoot / aim | Left / right mouse button | Punch or Shoot / Aim |
| Fists, pistol, swap / reload | 1, 2, Q or the wheel / R | Weapon |
| Use what the box at the top offers | E | Tap the box |
| Start or stop taking fares | T | Take fares |
| Look behind / camera distance | C / V | |
| Horn | H | Horn |
| Map / pause | M / Esc | Pause |
| Helicopter: up / down | Space / Shift | Up / Down |
| Helicopter: forward and back / turn | W, S / A, D | Stick |

Click the picture once if the mouse does not turn the camera. Sound, look speed, time of day and graphics are in the pause menu.

## How it plays

- **Jobs** start at the yellow markers. Tuk-tuk fares, a race down Galle Road, cars stolen to order, and a bag of cash in
  Pettah. Search the map for a place or street, click its name, or pick a job in the menu, and the minimap shows the way.
- **The police** only come when somebody saw what you did and got through on the phone, or when an officer saw it. One or
  two stars and they try to arrest you, from three up they shoot. Break out of their sight, keep out of the blue cones on
  the minimap, and the stars flash until they give up.
- **The weather changes.** The sun rises and sets once in about 20 minutes, clouds draw in, and the monsoon breaks: streets turn into
  mirrors, tyres hold less, people put up umbrellas or run. Puddles are the last to dry. Pick the time and the weather in the settings.
- **The streets are alive.** Buses pull in at the halts, where people get on and off. Carts sell kottu, isso vade and king coconuts:
  walk up and press E to buy, and it gives back health. Street dogs sleep on the pavement, chase tuk-tuks and come along for a
  while if you pat them. Crows take off when you come close, and kites fly over Galle Face Green until it rains or gets dark.
- **Helicopters** wait on seven pads, marked on the map; the nearest is on Galle Face Green. Let go of everything and it hovers. Land on
  open ground or on a roof to get out, and mind the edge.
- **Money** you carry is gone when you are wasted or busted. Pay it in at a cash machine to keep it. Mission pay goes straight
  to the bank.
- **People speak Sinhala**, aloud. Walk up to somebody and press E to talk, or listen: friends chat as they walk, and people alone
  phone their families and bosses. Nobody repeats a conversation before you have heard the others. Drivers, passengers, witnesses and the
  police all have something to say. Turn on captions in Sinhala, English or both in the settings.
- **Port City has parties.** Lagoon Nights is on the beach every evening from about six, unless it rains: progressive house, a light show that
  follows the music, and E to dance. Till Sunrise fills the lawn of Beach Park with hundreds of people for one DJ who plays all night. Stay a
  while and somebody tells you about a third one, in a shed with no sign. On a dance floor there is only the music.
  In the settings you can add music files of your own, a DJ set you bought for example: all parties play them, and lights and dancers find the
  beat. The files stay in the browser.
  The parties are invented; the grounds of Beach Park follow the [plan](https://odeysse.com/venue) of a festival that is really held there.
- Vehicles dent, smoke, burn and blow up. Drivers you hit get out, drive off, call the police or come after you.
- Money, ammunition, records and settings are saved in the browser.

## Run it locally

Needs Node 24 and pnpm. The map tiles are in the repo.

```sh
pnpm install
pnpm dev
```

| Command | What it does |
| --- | --- |
| `pnpm tiles` | Full data pipeline. Delete `data/` first to pull fresh sources |
| `pnpm build` | Type check, then a deployable `web/dist`: Node only, no Python |
| `pnpm check` | Type check |
| `pnpm verify [url] [drive\|phone\|rate]` | The world, headless, against a running server: streaming, traffic, collision, landmark streets, minimap, thumb controls, frame rate, console errors, screenshots in `tester/out/`. For real numbers point it at `pnpm build && pnpm preview`, not the dev server |
| `pnpm verify:game [url] [scene...]` | The game, headless, with real keys, clicks and touches: menus, driving, flying, weather, carts, dogs and buses, walking, talking and being talked past, crime, being busted and wasted, all four jobs, the phone layout at seven screen sizes, and `smooth`: no shader may be built after loading, whatever happens. Defaults to the production preview at port 4173 |
| `pnpm verify:sound [scene]` | Renders a drive in each vehicle, a street scene and a storm through the real mixer to `tester/out/sound-*.wav`. Listen to those after touching the sound |
| `pnpm voices [--list]` | Speaks the new and changed lines of `web/src/game/lines.ts` and `script.json` into `web/src/voices/` with Gemini text-to-speech. Needs ffmpeg and `GEMINI_API_KEY`; `BATCH=20` makes the most of the free tier. The cast is at the top of `pipeline/voices.mjs` |
| `pnpm sounds [take...]` | Downloads the recordings and cuts them again into `web/src/sounds/`, all of them or only the takes named. Needs ffmpeg. The table at the top of `pipeline/sounds.mjs` says where each one comes from |
| `pnpm record-trailer` | Films `?trailer=1` of a fresh build into `trailer.mp4`: 16 s, 1080p, under 20 MB, ready for X. Fails on any page error. Takes about two minutes and needs [ffmpeg](https://ffmpeg.org) |
| `pnpm soak [traffic\|suburbs\|drives\|bridges] [seed]` | No browser: five hours of traffic checked for overlaps, jams, red lights, one-way streets and buses off their route, 1,500 random drives checked for a wedged tuk-tuk, then every way over a raised bridge or flyover checked for bumps and obstacles. Takes a few minutes; run one part and seed per terminal to save time (traffic and suburbs have 4, 11 and 12, drives 1, 2 and 3) |

### Change the map

`pnpm tiles` rebuilds the map. It also needs [uv](https://docs.astral.sh/uv/) and
[osmium-tool](https://osmcode.org/osmium-tool/) (`brew install osmium-tool`). It downloads about 140 MB once and rewrites
`web/public/tiles`; the same sources give the same bytes, so commit whatever changed.

### Change a vehicle or a person

`pipeline/models/build.sh [name...]` rebuilds the models in `web/public/assets`. It needs [Blender](https://www.blender.org)
5 and ImageMagick (`brew install --cask blender`, `brew install imagemagick`). The
[asset guide](web/public/assets/README.md) says how they are put together, and covers drop-in landmarks and texture credits.

## Deploy

Import the repo on Vercel and deploy; there is nothing to configure. `vercel.json` sets the build and lets browsers keep
tiles and scripts for a year, which is safe because every tile address carries the data revision. The link preview
(`web/public/og.jpg`) takes its address from the production domain Vercel passes to the build. Any other static host
works too: serve `web/dist`.

## How it fits together

Static files only: an offline pipeline bakes OpenStreetMap and Overture Maps into 1512 binary tiles of 250 m, and a Three.js
app streams them.

- `pipeline/` runs in order: `fetch.sh`, `01_extract`, `02_streets`, `03_merge_buildings`, `04_heights`, `05_roads_water`, `06_street_life`, `07_outskirts`, `buses`, `08_tile`, `09_names`. To make the map larger, raise the grid in `common.py` and `08_tile.mjs` and the two boxes in `fetch.sh`.
- Coordinates are metres from 6.9270, 79.8450: x east, y up, z south.
- `02_streets.py` turns mapped ways into streets: one carriageway per street with rounded corners, traffic islands, roundabouts, lane markings, stop lines, crossings, lights and signs. One-way streets and banned turns come from OpenStreetMap, and traffic, police and job routes read the same graph.
- What the map lacks was measured on satellite images and sits in `pipeline/overrides/`: `roads.csv` (kerbs and lanes), `roundabouts.csv`, `islands.csv`, `lights.csv` (junctions with lights the map does not have), `flyovers.csv` (heights, and which side streets have to make room for a ramp), `bypasses.csv` (flyovers that OpenStreetMap does not have yet) and `joins.csv` (streets it joins in the wrong place). A row in the wrong place stops the build with a message.
- Buildings that reach into a carriageway are cut back to the pavement by `03_merge_buildings.py`.
- The timing of the lights is an estimate and lives in `web/src/street/lights.ts`.
- Flyovers are a second level above the flat city: `web/src/street/flyovers.ts` draws them and tells wheels, traffic and collision how high the deck is.
- Only about 2% of buildings have a mapped height. Most of the rest (84%) take theirs from Google Open Buildings 2.5D, which `pipeline/satellite.py` cuts out: on average 5 m off where the real height is known, against 11 m for a guess. What it does not see is a stable guess by neighbourhood. Correct a building by adding a row to `pipeline/overrides/heights.csv`.
- `09_names.py` collects what places and streets are called into `web/src/names.json`, which the big map, its search and the street name on screen read (`web/src/names.ts`, `web/src/ui/Labels.ts`). Correct, hide or promote a name with a row in `pipeline/overrides/names.csv`; one with coordinates adds a name.
- `pipeline/overrides/lawns.csv` lists open lawns that get no invented trees.
- Facade style, wall colour and roof are guessed by neighbourhood and building type; `pipeline/overrides/facades.csv` corrects single buildings.
- Landmarks and named towers are modelled in code from photos, on their mapped outlines. `pipeline/overrides/heroes.json` lists them: `parts` names the outlines a model reads, `replaces` hides mapped buildings the model already covers. The models are in `web/src/world/landmarks/` (`towers.ts` holds the ordinary high-rises), wall patterns in `web/src/kit/looks.ts`. Seema Malaka and the Red Mosque are in `web/src/world/heroes.ts` and `redMosque.ts`. The app stops at startup if the list names a tower nothing draws.
- Tiles carry footprints, heights and facade traits, not meshes. `web/src/kit/` extrudes them in a worker, with ledges, signs, awnings and rooftop plant for buildings close to the camera.
- Bridges over water get a deck, parapets and piers from `pipeline/bridges.py`. Everything is stored flat; one height map per tile (`rise`) says how far a deck and its approaches lift the ground, and the meshes, traffic, tuk-tuk and camera all read that same map.
- The size of the map is in `pipeline/common.py`, with the same area as two boxes in `fetch.sh` and as constants in `08_tile.mjs`.
- Beyond what you can drive in, `07_outskirts.py` adds a coarse city from the same map data, 1.5 km deep, so the world has no visible edge.
- The texture worker combines CC0 WebP scans and procedural layers into texture arrays. Windows and shop interiors are ray-cast in the facade shader.
- `web/src/street/` holds trees, lamps, bus halts and the traffic, which drives on the left along the mapped roads.
- Bus routes are rows in `pipeline/overrides/buses.csv`: number, both ends in English and Sinhala, who runs it (`sltb` red, `private` light blue, or `both`) and the junctions it passes, which are in `junctions.csv`. `buses.mjs` finds the way between them on the streets of the game, one-way streets and banned turns included, and says how long every route is.
- The names of the districts are in `web/src/places.ts`.
- What people shout is in `web/src/game/lines.ts` and what they talk about in `script.json`, each line in Sinhala and English. `conversations.ts` turns it into scenes: with the player, between two people, on the phone, or a goodbye, some only in the rain, at night, at a bus halt or at a cart. While the voices are on, only scenes that are recorded from beginning to end are played. `voices.ts` gives everybody a voice that fits their body, and names each recording after its words: a line without one shows as a caption, as all do when the sound or the voices are off. Recordings are fetched when somebody says them. `Talk.ts` decides who says what and when, and
  `web/src/ui/Speech.ts` draws the bubbles.
- `web/src/game/` is the game. `Sandbox.ts` holds it together and runs in fixed steps of 1/120 s; `Motors.ts` has every vehicle off the rails (yours, parked, police, and traffic somebody hit) with its driver, `Folk.ts` everybody on foot, `Police.ts` stars and patrols, `Helicopter.ts` flies, `Player.ts` and `Combat.ts` the fighting, `Jobs.ts` the four jobs, `Save.ts` what is kept in the browser. `Audio.ts` mixes the recordings in `web/src/sounds/`, which load after the first click or key, and `Engine.ts` runs an engine through its gears.
- `Motor.ts` is one vehicle off the rails and `Helicopter.ts` the one that leaves the ground; its model is built in code in `web/src/render/helicopter.ts`, and its pads are in `Spots.ts`. How high every roof is comes from `web/src/world/roofs.ts`: the worker draws the triangles of each tile's buildings into 2 m patches, which the helicopter, the camera and people on roofs read. From the air the streamer loads tiles further out (`aloft` in `web/src/quality.ts`).
- `web/src/world/weather.ts` has the path of the sun, the weather and `AIR`, the one block of numbers every shader reads them from. `render/Lighting.ts` turns it into light and takes a fresh picture of the sky for reflections when it has changed. `world/wet.glsl.ts` is what water does to ground and walls: wet streets use the mirror of the lake (`world/water.ts`), at street level. `render/Rain.ts` draws the drops.
- `web/src/game/StreetLife.ts` looks after what else goes on in a street, always around the player: `Halts.ts` (people at the bus halts; `Traffic.calling` has the buses that stand there with their doors open), `Stalls.ts` (food carts, with models in `render/carts.ts`), `Strays.ts` and `Crows.ts` (drawn by `render/Animals.ts`), and `Kites.ts`. Whoever has a place to stand is in `Folk` with the mood `post` and goes back there after a fright.
- `Party.ts` runs the three parties: when they are on, who dances where, and which bar of the set it is. At the festival most of the crowd are simple figures that the graphics card moves (`render/Throng.ts`); those close to the player are swapped for real people. `render/stage.ts` has the lights, which flash at most once per beat, `world/festival.ts` the grounds of Beach Park, and `world/portCity.ts` the stage on the beach, the shed, the Friendship Bridge, the marina and the beach clubs. Music of the player's own is kept by `Crate.ts` in IndexedDB, and `Beat.ts` listens for its beat. The sets are in `web/src/sets/` and stream only near a party. `pnpm sets` mixes them from the tracks in `pipeline/sets.json`; `sets.mjs` says how to put in a real DJ's recording.
- Ambient traffic follows its lanes (`web/src/street/Traffic.ts`) until something hits it or somebody takes it. Then `Motors.loosen` hands it over to the physics, with its driver.
- `web/src/ride/` is input, vehicle physics and collision. A vehicle is a capsule with tyres that hold a certain sideways force, more or less of it by `Handling.ts`.
- `web/src/ui/` draws the HUD, the minimap, the menus and the first loading screen (`Loader.ts`, whose markup is in `index.html` so it shows before any script). Both maps come from one drawing (`CityMap.ts`) of the street data the traffic uses and the walls of the tiles that have loaded.
- `assets/` has the logo (Archivo turned into outlines), the icon and the two loading pictures. Those are stills from the title camera, flattened and recoloured with ImageMagick, so the title can fade in on top of them.
- `web/src/render/` draws the vehicles and the people, instanced by model (`Vehicles.ts`, `People.ts`), HDR environments, two shadow cascades, lights and adaptive bloom. Touch devices start on Medium. `Graphics.warm()` builds every shader behind the loading screen, and every level draws through the same HDR pass: drawing straight to the screen would need another version of each shader, and building those mid-game froze slow phones for seconds. When frames are late, `Graphics.adapt()` finds out whether the processor or the graphics chip is behind, then thins traffic and people (`thrift` in `quality.ts`) or lowers the resolution.
- Who somebody is comes from their number (`wardrobe.ts`): look, clothes, height, gait. `Skeleton.ts` blends recorded motion on the CPU and bends arms and legs to reach handlebars, wheels and pegs (`seating.ts`); the graphics card reads the poses from a texture.
- `web/src/trailer/` is the filmed tour behind `?trailer=1`: four scripted shots in `shots.ts`, no controls. `window.__stepTrailer(frame, fps)` draws any one frame, always the same way, once `window.__trailerReady` is true.
- Buildings of 45 m or more live in `base.bin`, which is always loaded, so the skyline never pops. Each building is drawn from exactly one file.
- The tile layout is documented at the top of `pipeline/08_tile.mjs`.
- `window.sim` shows what is going on: mode, vehicle, position, money, stars, job, objective, route, vehicles, people, frame rate and streaming. Only `?test=1` can change it: that skips the title screen, saves nothing, and adds the game itself as `sim.game`, `teleport(x, z, heading)` and `look(from, to, fov)` to pin the camera. Call `look()` to resume following.

## Data

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL) and [Overture Maps Foundation](https://docs.overturemaps.org/attribution/),
including Google Open Buildings (CC BY 4.0) and Microsoft ML Buildings (ODbL), with heights from [Google Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal/) (CC BY 4.0). The credits
screen in the game says so and has the links. The licence asks for that, so it has to stay.

The vehicles build on models by Hariharan, Daniel Zhabotinsky, ProPolyModels, own.guest, idth006 and Silas6 (CC BY 4.0), the
people and their motion on work by Quaternius (CC0). The sounds are
recordings under CC0 and CC BY. The music at the parties is by Roa Music, Allerlei von Nicolai, Punch Deck, Surf House Productions,
Alexander Nakarada, Alwin Brauns, Beat Mekanik, LiQWYD and Admiral Bob (CC BY 3.0 and 4.0), changed and mixed into three sets. The typefaces are [Archivo](https://github.com/Omnibus-Type/Archivo) and [Noto Sans Sinhala](https://github.com/notofonts/sinhala) (OFL 1.1). [`credits.html`](web/public/credits.html) has the links; the app must keep linking to it.

Satellite images were only looked at to check and measure streets. No image or traced outline is in the repo.
