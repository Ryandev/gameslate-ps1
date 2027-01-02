# mabelguide-ps1

A [Mabel](https://www.npmjs.com/package/@mabelguide/sdk) plugin for PlayStation games in an
emulator (Beetle PSX / `mednafen_psx_hw`, SwanStation / DuckStation, PCSX-ReARMed). Each game's
folder under `plugin/<game-id>/` carries its own `README.md`, and its support record: a `support.json`
beside it (Castlevania), or YAML at the top of the README until the game moves over.

```bash
yarn install
yarn run check   # typecheck, lint:caps, tests (in the core's own sandbox), build, validate, support
yarn check-and-commit -m "type(scope): description" <path>...
```

Built against `@mabelguide/sdk` ^0.67.0, which is also its `minSdk`: an app with an older sdk doesn't take this version, for any of
its games. It says to update the app, and keeps the version it has.

Each game's registry entry (title, capabilities, location names, hints) is committed in
`plugin/registry/games/<game-id>/` (generated from `node tools/registry-specs.ts`) and ships in the
build; walkmesh floorplans and anything extracted from the game are built locally on the player's PC
from their own PlayStation disc dumps and never committed.

## Support Matrix

<!-- mabel:support-table:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Chrono Cross](plugin/chrono-cross/README.md) | `SLUS-01041.3d7086f2` (attract), `SLUS-01080.3d7086f2` (attract) | 2D surfaces · per-room | pan/zoom | player (heading+room), NPCs (dots) | exits, items, objectives, auto-hide, wayfind, notes | items (partial)+game icons; missions (main+side) | ref (6), chips, wayfind UI |
| [Vagrant Story](plugin/vagrant-story/README.md) | `SLUS-01040.130240e8` (TAS) | 2D surfaces · per-room | pan/zoom, 2D rotate | player (heading+room), enemies (dots), NPCs (dots) | exits, items, auto-hide, wayfind, notes | counters+game icons; missions (main+collectibles) | ref (6), chips, wayfind UI |
| [Legend of Mana](plugin/legend-of-mana/README.md) | `SLUS-01013.f8c50409` (attract) | 2D surfaces · per-room | pan/zoom, 2D rotate | player (heading+room), enemies (dots), NPCs (dots) | exits, items, auto-hide, wayfind, notes | counters+game icons; missions (main+collectibles) | ref (8), chips, wayfind UI |
| [Castlevania: Symphony of the Night](plugin/castlevania-sotn/README.md) | `SLUS-00067.f9c90ea5` (TAS) | 2D surfaces · per-mode | pan/zoom, 2D rotate | player (heading), enemies (tokens) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (full)+gear+game icons; missions (main+side+collectibles) | ref (13), timeline, chips, hints, wayfind UI |
| [Final Fantasy Tactics](plugin/final-fantasy-tactics/README.md) | `SCUS-94221.62bf6c0a` (attract) | 2D surfaces · per-room | pan/zoom, 2D rotate | player (heading+room), enemies (dots), NPCs (dots) | items, objectives, POIs, auto-hide, wayfind, notes | items (partial)+game icons; missions (main+side+collectibles) | ref (8), chips, wayfind UI |
| [Chrono Trigger](plugin/chrono-trigger/README.md) | `SLUS-01363.12d8bb23` (attract) | 2D surfaces · per-room | pan/zoom, 2D rotate | player (heading+room), enemies (dots), NPCs (dots) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (partial)+game icons; missions (main+side+collectibles) | ref (8), chips, wayfind UI |
| [Xenogears](plugin/xenogears/README.md) | `SLUS-00664.25adc86e` (attract), `SLUS-00669.f566b6af` (attract) | 2D surfaces · per-room | pan/zoom, 2D rotate | player (heading+room), NPCs (dots) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (partial)+game icons; missions (main+side+collectibles) | ref (8), chips, wayfind UI |
| [Final Fantasy VII](plugin/final-fantasy-vii/README.md) | `SCUS-94163.580ff3b7` (shared saves), `SCUS-94164.580ff3b7` (shared saves), `SCUS-94165.580ff3b7` (shared saves) | Textured 2D · per-room | pan/zoom | player (heading) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (full)+gear+game icons; missions (main+side+collectibles) | ref (16), chips, hints, wayfind UI |
| [Silent Hill](plugin/silent-hill/README.md) | `SLUS-00707.1c2b2258` (shared saves) | 3D mesh + 2D · multi-floor | pan/zoom, 2D rotate, 3D tilt | player (heading+room) | POIs, wayfind, notes | items (full)+gear; missions (main) | ref (4), chips, wayfind UI |
| [Resident Evil 2](plugin/resident-evil-2/README.md) | `SLUS-00421.d2ff1b37` (unit), `SLUS-00592.666d3824` (unit) | 2D surfaces · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, auto-hide, wayfind, notes | items (full)+gear+game icons; missions (main) | ref (8), chips, wayfind UI |
| [Final Fantasy IX](plugin/final-fantasy-ix/README.md) | `SLUS-01251.44df2df8` (shared saves), `SLUS-01295.44df2df8` (shared saves), `SLUS-01296.44df2df8` (unit), `SLUS-01297.44df2df8` (shared saves) | Textured 2D · per-room | pan/zoom | player (heading+room) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (full)+gear+game icons; missions (main+side+collectibles) | ref (3), chips, wayfind UI |
| [Metal Gear Solid](plugin/metal-gear-solid/README.md) | `SLUS-00594.b8fabd8e` (shared saves), `SLUS-00776.b8fabd8e` (shared saves) | Textured 2D · multi-floor | pan/zoom, 2D rotate | player (heading+room), enemies (dots) | exits, items, POIs, auto-hide, wayfind, notes | items (full)+gear+game icons; missions (main) | ref (3), chips, wayfind UI |
| [Resident Evil: Director’s Cut](plugin/resident-evil-1/README.md) | `SLUS-00747.437c968a` (unit) | 2D surfaces · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, auto-hide, wayfind, notes | items (full)+gear+game icons; missions (main) | ref (8), chips, wayfind UI |
| [Suikoden](plugin/suikoden/README.md) | `SLUS-00292.6050fac7` (shared saves) | Textured 2D · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, auto-hide, wayfind, notes | items (full)+gear; missions (main+side+collectibles) | ref (1), chips, wayfind UI |
| [Final Fantasy VIII](plugin/final-fantasy-viii/README.md) | `SLUS-00892.0c172592` (shared saves), `SLUS-00908.0c172592` (shared saves), `SLUS-00909.0c172592` (unit), `SLUS-00910.0c172592` (shared saves) | Textured 2D · per-room | pan/zoom | player (heading) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (full)+gear+game icons; missions (main+side+collectibles) | ref (9), chips, wayfind UI |
| [Spyro the Dragon](plugin/spyro-the-dragon/README.md) | `SCUS-94228.c56eb4ee` (shared saves) | 3D mesh + 2D · single | pan/zoom, 2D rotate, 3D tilt | player (heading+room), enemies (dots) | exits, items, objectives, POIs, auto-hide, wayfind, notes | counters; missions (main+side+collectibles) | ref (7), chips, wayfind UI |
| [Suikoden II](plugin/suikoden-ii/README.md) | `SLUS-00958.9eaa9ae8` (shared saves) | Textured 2D · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, auto-hide, wayfind, notes | —; missions (main+side+collectibles) | ref (1), chips, wayfind UI |
| [Final Fantasy IV](plugin/final-fantasy-iv/README.md) | `SLUS-01360.29b021c5` (shared saves) | Textured 2D · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (full)+gear; missions (main+side+collectibles) | ref (3), chips, wayfind UI |
| [Spyro 2: Ripto’s Rage!](plugin/spyro-2/README.md) | `SCUS-94425.cdc0917c` (shared saves) | Textured 2D · single | pan/zoom, 2D rotate | player (heading+room) | exits, items, POIs, auto-hide, wayfind, notes | counters; missions (main) | ref (3), timeline, chips, wayfind UI |
| [Legacy of Kain: Soul Reaver](plugin/soul-reaver/README.md) | `SLUS-00708.3773b4d3` (unit) | Textured 2D · single | pan/zoom, 2D rotate | player (heading+room) | items, objectives, POIs, auto-hide, wayfind, notes | counters; missions (main+collectibles) | ref (1), chips, wayfind UI |
| [Breath of Fire IV](plugin/breath-of-fire-iv/README.md) | `SLUS-01324.33c88cff` (shared saves) | Textured 2D · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (full)+gear+game icons; missions (main+side+collectibles) | ref (6), chips, hints, wayfind UI |

<!-- mabel:support-table:end -->

## Themes

Every game sets four seed colours from its own screens (`psxTheme({...})` in `pack.ts`);
`plugin/psx-theme.ts` derives surfaces, borders and page lettering, and `plugin/psx-theme.test.ts`
holds every text pair to WCAG 4.5:1 contrast on a dark base.

## Maps & Local Extraction

Map floorplans and location manifests are extracted on the player's PC from their own PlayStation
disc images (`.bin`/`.cue` or `.iso`, via the cog's Build button or
`mabel extract-assets <game-id>`) inside Mabel's QuickJS asset sandbox. Nothing derived from
a disc is committed to this repository.

In Vagrant Story, Symphony of the Night, Legend of Mana, Final Fantasy Tactics and Xenogears a build
makes the map of the place the player is in first, then the other maps, then the pictures and lists:
each map part names its places in `locations`, which the core orders by (sdk 0.23.0;
`plugin/map-first.test.ts`). Symphony of the Night's maps come as line plans first, each picture in
a part of its own, and Vagrant Story's and Xenogears' as outlines first, their rooms' pictures in
parts of eight. Final Fantasy Tactics' outlines come first too, then their pictures in parts of four
(FFT-24). The other two games' builds are over in seconds.

A change to what a game's maps or pictures hold is said at the release (`--maps ps1/<game>=changed`), which raises that
game's `mapsSince`: without it, a player who built them before is never told to build again.

Optional real-disc tests run when the corresponding disc path is set:

```sh
CC_CD1_ROM="/path/to/Chrono.Cross.CD1.English.bin" yarn test
CC_CD2_ROM="/path/to/Chrono.Cross.CD2.English.bin" yarn test
VS_ROM="/path/to/Vagrant.Story.English.bin" yarn test
LOM_ROM="/path/to/Legend.of.Mana.English.bin" yarn test
```

## Licence

Copyright (C) 2026 Ryan Powell. This plugin is free software under the GNU General Public License,
version 3 or later (`LICENSE`), and comes with no warranty, to the extent the law allows. Releases up
to 0.4.68 stay under the MIT licence they came with. Mabel itself is under the same licence, with
an added permission that lets a plugin carry any licence
([PLUGIN-EXCEPTION.md](https://github.com/mabelguide/mabelguide/blob/main/PLUGIN-EXCEPTION.md)). Other
people's work keeps its own licence (`THIRD_PARTY_NOTICES.md`).

## Disclaimer

Mabel is an unofficial, free, open source project. It is not made, endorsed or sponsored by, or
affiliated with, any game's publisher or developer, or any console maker. Game and console names
are trademarks of their owners and are used only to say what Mabel works with. This repository
contains no games, ROMs, or artwork or audio copied from them: maps and pictures are built on your
own PC from your own copy of the game.

If you hold rights in something you think this repository contains, please
[open an issue](https://github.com/mabelguide/mabelguide-ps1/issues/new) saying what and where, and
it will be looked at promptly.
