---
gameId: final-fantasy-tactics
title: Final Fantasy Tactics
builds:
  - id: SCUS-94221.62bf6c0a
    label: US Disc (SCUS_942.21)
    verification: attract_only
map:
  status: done
  assetSource: local_rom
  geometry: vector_surfaces
  layers: per_room
  controls:
    panZoom: true
    rotate2d: true
    tilt3d: false
  player:
    position: true
    heading: true
    roomOrFloor: true
  actors:
    enemies: dots
    npcs: dots
    rivalsOrPlayers: none
  pins:
    exits: true
    collectiblesOrItems: true
    objectives: true
    pointsOfInterest: true
    autoHideCollected: true
    customNotes: true
    wayfinding: true
panels:
  vitals: [hp, mp, ct, chapter, storyProgress, ramzaLevel, ramzaExp, expToNext, expStep, ramzaBrave, ramzaFaith, pa, ma, speed, partySize, guestsInCompany, highestLevel, unlockedJobs, alliesDeployed, enemiesRemaining, zodiacStones, scripturesAndNovels, rareTreasures, unexploredLands, gil, injured, casualties, playtimeMs]
  inventory:
    items: partial
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: true
    collectibles: true
  reference: [job_unlock_tree, zodiac_compatibility, brave_faith_move_find, ivalice_gazetteer, backstory, story_so_far, people, how_to_play]
  timelines: false
  ai:
    stateFacts: true
    chips: true
    curatedHints: false
    wayfindNudges: true
---

# Final Fantasy Tactics

## Builds & Asset Extraction

- **Supported Build (`SCUS-94221.62bf6c0a`)**: North American PlayStation release (`SCUS_942.21;1` boot executable, 356,352 bytes, SHA-256 `287169026029ea8ff80b9d4e2bdfd8a401e828b7cf7544e0a22c19d41b6cc562`), with data-track SHA-1 `2b5d4db3229cdc7bbd0358b95fcba33dddae8bba` from `gameslate drive sha1` (`2026-12-13`), with addresses from `clang-18` MIPS32 LE probes of the decomp's headers (its build matches the disc, below) and a blind power-on boot recipe in BizHawk 2.10 (`Nymashock`, `SCPH-5501` BIOS) (`verification: attract_only`).
  - Decomp search (`2026-12-12`, updated `2026-12-23`): found `adamrt/fft_decomp` (unlicensed, of `SCUS-94221`). Built on `2026-12-23` (commit `647a495`) from the player's disc, its five program files come out byte for byte the disc's: `SCUS_942.21` (`287169026029ea8ff80b9d4e2bdfd8a401e828b7cf7544e0a22c19d41b6cc562`), `OPEN/OPEN.BIN` (`0b4c6568…`), `BATTLE.BIN` (`7af579c7…`), `WORLD/WLDCORE.BIN` (`e607cde2…`) and `WORLD/WORLD.BIN` (`795509be…`); the disc's hashes are held by `addresses.test.ts`. Zero code was copied or ported; only uncopyrightable PS1 RAM symbol addresses, script variable indices, struct `offsetof`/`sizeof` layouts (`tools/fft-addresses.json` `clang-18` MIPS32 LE probe), and retail binary formats were checked.
- **Asset Extraction (`gameslate extract-assets final-fantasy-tactics`)**: Reads uncompressed PS1 TIMs, item tables, world route tables, and GNS tactical mesh resources directly inside QuickJS to extract:
  - **32 lossless WebP ROM icons**: all **13 Zodiac Stones**, **Germonik Scriptures**, and **4 Playable Sound Novels** from `WORLD/WLDPIC.BIN` 8bpp PS1 TIMs (`64x64`), plus **14 Legendary Weapons, Shields & Relics** (`Excalibur`, `Chaos Blade`, `Save the Queen`, `Ragnarok`, `Materia Blade`, `Nagrarock`, `Chirijiraden`, `Masamune`, `Faith Rod`, `Perseus Bow`, `Javelin II`, `Escutcheon II`, `Genji Armor`, `Chantage`) from `EVENT/ITEM.BIN` + `SCUS_942.21` (`0x536B8`).
  - **22 character portraits** for Ref's Characters (`portraits`): `32x48` 4bpp faces from `EVENT/WLDFACE.BIN`, one for each person listed (FFT-16).
  - **The Full Ivalice World Map** (`ivalice-world-map`): all **43 World Map locations** and **48 multi-waypoint overland trade & travel routes** extracted locally from `WORLD/WLDCORE.BIN` (`0x2DDFC` & `0x2E008`, with zero committed coordinates).
  - **115 battlefield floorplans** (`MAP/MAP001..115.GNS` -> the mesh of the layout it starts with, FFT-20 -> `map_terrain_resource_t`): each tile's one or two levels with their heights and slopes, across every Castle, Town, Wilderness, Dungeon and Deep Dungeon arena. Maps 116 to 119 are left out: the disc's table of 682 scenes (`EVENT/ATTACK.OUT`) names none of them.
  - **105 battlefield pictures and the World Map's parchment** (FFT-18, FFT-22): 1000x1000 lossy WebP, from each battlefield's textured mesh and light, and from `WORLD/WLDTEX.TM2`. The mesh's layout is read from the decomp's names for its loader, no code used; the disc test holds it against the tiles.

## Map

- **Geometry & Layers**: Per-arena tactical terrain grids (`per_room` keyed by `roomId = battleMapId` `1..115`) across all 43 battlefield locations (including multi-arena complexes like Orbonne Monastery `MAP056`/`060`/`061`/`062`/`063`, Lionel Castle, Riovanes Castle, Murond Death City, and all 10 Deep Dungeon floors), plus the dedicated `ivalice-world-map` overland route map whenever `WORLD/WLDCORE.BIN` is active.
- **Drawn (FFT-18 to FFT-22)**: the Map opens on the game's own ground, seen from straight above in clear day, with the outline a tap away. A roof over tiles units can stand on is cut away, water stays, the black round a room is clear, and a soft shadow lies under every drop. The World Map opens on the game's parchment; its roads are the outline's. The Deep Dungeon has the outline only.
- **Shaded by height (HEIGHT-01, HEIGHT-02, FFT-23):** the app shades the outline by its height relative to the player: theirs is always the same mid grey, higher ground is lighter, lower ground darker. The heights are the tiles' own, slopes included; units stand at the height the game shows for their tile (`g_map_tile_data` @ `0x8018F8CC`). A line marks each drop of a step or more, heavier from four; the app's Hybrid draws these and not the tile grid, which is a fill for that reason.
- **Building it**: maps built before 0.4.50 show only the old outline: build them again from the cog. Outlines come first, then the pictures. On the dev laptop with two builders and other work running, the whole build took 5 to 7 minutes, against 9 s for the outlines alone before; it fills 11 MB (2.5 MB before) and used no more memory (under 0.9 GB).
- **Live Entities**: the player's marker, on their own unit whose turn it is (the one under the game's `AT` mark), Auto-Battle included, and otherwise on Ramza (FFT-10), at its battlefield grid tile `(gridX, gridY)` and 4-way cardinal facing (`0: South -> 180°`, `1: West -> 270°`, `2: North -> 0°`, `3: East -> 90°`), live friendly & Guest units (`Agrias`, `Gafgarion`, `Delita`, `Mustadio`, `Orlandu`, etc.) as `npcs` dots with decoded name/job/HP, crystallized units & battle treasure chests, and live hostile units as `enemies` dots with decoded name/job/HP. On the World Map (FFT-14) the arrow is the game's own marker: the place it stands at or how far it has walked along the road, facing the way it walks, and down the map at rest.
- **Pins**: Categorized Castle, Town, Story Site, Dungeon, and Wilderness pins across all 43 Ivalice nodes (built locally from `WLDCORE.BIN`), the hidden items buried on the battlefields (FFT-11 to FFT-13: read from `BATTLE.BIN` on the player's disc, what each holds kept back until it is found or revealed, ticked by the save's own bits), custom notes, and walkthrough / item-guide wayfinding pins.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters** (the battle units' values are seen on screen; the company's and the Brave Story lists' ship untested, [Caveats](#caveats); the campaign counters are read but left out: Verification, "Untracked"): Active Battle Leader HP/maxHP, MP/maxMP, Charge Time (`CT 0..100`), Physical Attack (`PA`), Magic Attack (`MA`), `Speed`, Allies Deployed, Hostiles Remaining, Chapter (`1..4`), Story Step (`0..53`), Ramza Level/EXP/Brave/Faith, the EXP he still needs for the next level out of the 100 every level takes (FFT-17), Ramza's unlocked jobs (`2..19`: the game bars men from Dancer), Company Roster size (`1..16`), Guests with You (`0..4`), Highest Unit Level, Zodiac Stones (`0..13`), Scriptures & Sound Novels (`0..5`), Proposition Treasures (`0..27`), Unexplored Lands (`0..16`), Gil (`0x800577CC`), Total K.O.s, Casualties, and Play Time (`0x800459B8`).
- **Zodiac Stones, Chronicles & Legendary Arms**: All **13 Zodiac Stones**, **5 Brave Story Chronicles & Sound Novels** (`0x80057970` bitfield), and **14 Legendary Weapons/Shields/Armors** (scanned across both the 256-item stock `0x800596E0` and equipped slots on all 20 party/guest units and active battle units), each linked to `itemGuide` locations and map wayfinding.
- **What's left (FFT-06 to FFT-08)**: Ramza Unlocked Jobs, Proposition Treasures and Unexplored Lands each open a checklist ticked by the save's own bits: every job with the levels it needs, and the 27 treasures and 16 lands bar jobs turn up, named from the player's disc (`EVENT/WORLD.LZW`, `checklists.ts`, `notes/checklists.json`).
- **Walkthrough, Missions & Collectibles**: 4-chapter `walkthrough` (Chapter 1 through Chapter 4, including Riovanes save warnings), 19 Main Story milestones + 6 Chapter 4 Side Quests (*Beowulf & Reis*, *Nelveska Temple*, *Cloud & Materia Blade*, *Deep Dungeon / Elidibs*, *16 Unexplored Lands*, *4 Sound Novels*), and 6 Collectible checklists. Each row is named for the thing alone, with its Where, Needs and Reward on their own lines, the same as its item details (`docs/specs/facts.md`).
- **Reference & AI**: 20-Job Ivalice career unlock tree with live `done` cross-off for Ramza's unlocked jobs, Zodiac Sign compatibility rules, Brave/Faith/Move-Find Item mechanics, 43-node Ivalice gazetteer, heraldic burgundy & Zodiac gold `psxTheme`, low-HP status strip, live state facts, and situational prompt chips.
- **The manual (Ref, FFT-01 to FFT-05)**: after the pack's own sections, Ref reads like the game's manual (`manual.ts`, text in `manual-text.ts`): Backstory (who you lead, the two dukes and the throne, House Beoulve), shown from the start; The Story So Far, Chapters 1 to 3 in seven parts, each opening at the Missions' story-value milestone after the last battle it tells, a chapter's last part at the next chapter's first value; Characters, those the US manual and the opening battle introduce and the Beoulves from the start, then each person once the milestone after their first scene is reached; How to Play: the buttons, the battlefield, turns and CT, jobs and JP, ability slots, Brave and Faith, signs, a fallen unit's count, the World Map and saving. The story value is in the untracked `campaign` group, so the story's parts and the later people wait for the player's Reveal until a run lifts it. No string the pack draws tells Chapter 4's turns or the ending, and nothing outside the manual tells a turn the manual opens later (FFT-05). The text is ours, from the US manual, Prima's and Sybex's guides and the English and Japanese Wikipedia, two agreeing for every fact.

## Caveats

What ships with a known gap, in a line each. [Limitations](#limitations) has the detail.

- **The Brave Story’s lists** (untested): Zodiac Stones, Scriptures & Novels, Proposition Treasures and Unexplored Lands, and their checklists, come from the bits the game's own code sets and lists; no run has shown one found.
- **Legendary Arms** (untested): an arm in the stock or worn by the company counts as owned; no run has shown the Outfitter's list beside it.
- **The company and Ramza’s record** (untested): roster size, guests, highest level and Ramza Unlocked Jobs read as a new game's should (a company of one, two jobs), but no run has shown the Formation screen.

## Limitations

- **Not tracked:** common shop consumables and standard store-bought weapons/armors outside the 14 Legendary Arms, 13 Zodiac Stones, and 5 Brave Story Chronicles/Novels are not shown in the Inventory slot grids.
- **Not tracked:** until a run backs them, the campaign counters (Gil, chapter, story step, play time, K.O.s and casualties) and the deployment and game-over flags (the Untracked table under Verification).
- **Not shown:** the JP to the next job level: the Formation screen shows it, and no run has seen that screen to check a read against.
- **Not shown:** who has joined as a guest over the story: the game keeps only the guests with you now, so Guests with You is a count and opens no list.
- **Not shown:** which bar job gives which treasure or land: the game picks one you lack at random each time such a job succeeds, so every row says the same.
- **Not shown:** the names of jobs, treasures and lands not found yet, at the default spoiler level: each is a "?" until it's yours (gameslate#256); Ref's job tree names every job.
- **Not shown:** the ground under a bridge, a walkway or an upper floor: where a tile has two levels a unit can stand on, the picture and the outline's fill show the upper one, and a unit on the lower one is drawn over it.
- **Not shown:** other layouts, weather and night: the Map draws each battlefield as it starts, on a clear day. In about twenty of them an event can change the ground (a gate opens, a floor goes), and the Map doesn't follow.
- **Not shown:** pictures of the Deep Dungeon's floors: the game keeps them dark until crystals light them.
- **Not shown:** a wall seen from above is only its top, and pictures leave out what the game draws apart from the ground: units, crystals, chests and the water's movement.
- **Not shown:** hidden items on maps built before 0.4.34: build the game's maps again from the cog to get them.
- **Not shown:** Characters' portraits on maps and pictures built before 0.4.37: build them again from the cog to get them. Miluda has no face of her own on the disc, so hers is the lady Knight the game draws her as.
- **Not shown:** Chapter 4's story: The Story So Far stops at Riovanes Castle. Chapter 4 is the game's twists and its ending, and its story values (42 to 53, 99) rest on the decomp's leads alone; a later change can add its parts on the same gates.
- **Not shown:** How to Play names only three buttons (Circle, Cross, Start), the ones a second source (Sybex's guide or our boot recipe) uses for the same act; the rest of the US manual's controls page (the menu, the camera and map turns, zoom, the unit colours, help) has no second source yet.
- **Can be wrong:** the World Map's parchment carries the game's own invented lettering, as the game shows it from the start. The large words, the nations', can be nearly made out; the small ones couldn't be read.
- **Can be wrong:** before a battle starts the app shows only "loading": the deployment screen rests on the decomp's addresses alone and stays out until a run backs it.
- **Can be wrong:** the story values each battle sets are the Missions' milestones, from the decomp's leads and a mod's notes (`ivalice-remixed`), never seen step in a run of the US disc; every part opens at least one milestone after what it tells, so a value set early can only hold a part back.
- **Not supported:** Japanese (`SLPS-00770`) and PSP *War of the Lions* releases.

## Verification

- **Verified (`2026-12-14`, `SCUS-94221.62bf6c0a`)**:
  - The run's `run.json` records `dataTrackSha1` `2b5d4db3229cdc7bbd0358b95fcba33dddae8bba`, the pinned sha1.
  - **Blind power-on boot recipe in BizHawk 2.10 (`Nymashock`, `SCPH-5501`, BizHawk disc hash `71E001DD`, snapshot folder `SCUS-94221.62bf6c0a/95eb915be413-bizhawk-2.10-bios-0555c6fa-poke-6f1a0a56`)**: driven blind from power-on via `verify/final-fantasy-tactics-new-game.steps` across BIOS / CD boot (`001400`, `loading`), `OPEN/OPEN.BIN` Title (`003200`) / Name Entry `"Ramza"` (`021200`, `title`), `BATTLE.BIN` Orbonne Monastery Chapel (`038000`, `cutscene` on `MAP062`, Ramza `Lv 1, Exp 16, HP 51/51, MP 15/15` on its tile facing `90°` East, 5 allied/guest units `Ovelia`, `Simon`, `Agrias`, `Gafgarion`, `Rad`, and 2 hostile Knights), Orbonne Monastery Exterior pre-battle (`041500`, `cutscene` on `MAP056`), live tactical combat (`045871` -> `047500`, `in_stage` on `MAP056`, Gafgarion casting `Night Sword` reducing Enemy Archer HP `57/57 -> 15/57`, and Ramza's active turn HUD showing `Lv.09, Exp.68, HP 155/155, MP 025/025, CT 100/100, Brave 45, Faith 74` on its tile facing `180°` South), and Ramza's full Status Screen (`048000`, `paused` via `g_menu_status_screen_selected`, showing `Speed 06, AT 06, MA 04, Mythril Sword`).
  - **Decomp probes & disc extraction (`tools/fft-addresses.json`)**: the decomp's build of `SCUS_942.21` and all 4 overlays (`OPEN.BIN`, `BATTLE.BIN`, `WLDCORE.BIN`, `WORLD.BIN`) is byte-identical to the disc's (`2026-12-23`, commit `647a495`), all 34 global symbol addresses, all 13 script-variable / packed-bitfield offsets, all 43 `party_unit_t` (`0x100`) and `battle_unit_t` (`0x1C0`) `clang-18` MIPS32 LE field offsets, all 43 `WLDCORE.BIN` Ivalice nodes and 48 overland routes, all 115 `MAP/MAP*.GNS` tactical terrain grids, and all 32 lossless WebP ROM icons (`addresses.test.ts`, `map.test.ts`).

- **World Map run (`2026-12-24`, `SCUS-94221.62bf6c0a`, `dataTrackSha1` `2b5d4db3229cdc7bbd0358b95fcba33dddae8bba`)**: BizHawk 2.10 (`Nymashock`, `SCPH-5501`) from power-on by `verify/final-fantasy-tactics-world-map.steps` + `.pokes` (`48aed07bf7e0-bizhawk-2.10-bios-0555c6fa-poke-e2bd0da2`), followed blind. The title's Tutorial loads the World Map program with no battle played, and one poke, to the program's flags while it loads, turns that into the plain map with every road open. The marker, its place and its angle are never written.
  - The marker walks from Lesalia down to Goland (`004146` -> `004432`), up again (`004484` -> `004718`), left from Goland to Zeklaus (`007986` -> `008220`) and right again (`008272` -> `008506`). At every stop the game names the place whose pin the state stands on, and between them the state keeps to the disc's road and faces the way the marker goes on screen.
  - The map and a town's own menu read as playing; the menu (`004782`), Formation (`005210`), the shop (`006200`) and the bar (`006986`) as paused. Until this run the pack read a Formation byte that is set from the start, so the map itself would have read as paused.
  - Not in the run: the map as a played save opens it, a random battle's start, the Fur Shop, the Soldier Office, the Brave Story, and the moments the map shows a message, a new road or a new place, which read as playing by the decomp's names for them.

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Phase: BIOS/CD boot (`loading`), `OPEN.BIN` Title / Name Entry (`title`), `BATTLE.BIN` Chapel (`cutscene`), Exterior combat (`in_stage`) & Status Screen (`paused`) | attract (boot recipe) | `2026-12-14`, blind boot recipe `SCUS-94221.62bf6c0a/95eb915be413-bizhawk-2.10-bios-0555c6fa-poke-6f1a0a56`: `001400` (`loading`), `003200` & `021200` (`title`), `038000` (`MAP062` `cutscene`), `045871` & `047500` (`MAP056` `in_stage`), `048000` (`MAP056` Status Screen `paused` via `g_menu_status_screen_selected`) | `source.test.ts`, `addresses.test.ts` |
| Tactical Battlefield Vitals & Units: Leader `HP`/`MP`/`CT`/`Lv`/`Exp`/`Brave`/`Faith`/`PA`/`MA`/`Speed`, Ally & Enemy grid positions, facing & combat damage (`g_battle_units` @ `0x801908CC`) | attract (boot recipe) | `2026-12-14`, `SCUS-94221.62bf6c0a/95eb915be413-bizhawk-2.10-bios-0555c6fa-poke-6f1a0a56`: `038000` (`MAP062`, Ramza `Lv 1, HP 51/51, MP 15/15` facing `90°` East, 5 Guests, 2 Knights) -> `045871` (`MAP056`, Ramza `Lv 9, HP 155/155, CT 90` facing `180°` South, Enemy Archer `57/57`) -> `047500` (HUD `Lv.09 Exp.68 HP 155/155 MP 025/025 CT 100/100 Brave 45 Faith 74`, Archer `15/57`) -> `048000` (Status `Speed 06, AT 06, MA 04`) | `source.test.ts`, `addresses.test.ts`, `map.test.ts` |
| EXP to the next level (FFT-17) | attract (boot recipe, poked) | `2026-12-24`, `verify/final-fantasy-tactics-new-game.steps` pressed in PCSX ReARMed (headless), four runs with a guest's EXP poked before the game has them act for `7`: from `93` they reach the next level with `0`, from `92` they stay at `99`, from `97` they reach it with `0` too (what's over is lost), and at level 99 nothing moves. The decomp has one rule for every unit (`battle_unit_try_level_up`) | `source.test.ts` |
| The marker on the player's unit whose turn it is (`has_turn`, `team_flags` & `0x08`) | attract (boot recipe) | `2026-12-14`, `SCUS-94221.62bf6c0a/95eb915be413-bizhawk-2.10-bios-0555c6fa-poke-6f1a0a56`: Gafgarion, a guest the game plays, has the turn at `045781` and the marker stays on Ramza; at `047500` Ramza stands under the `AT` mark with his turn's menu open and has it. No run reaches the turn of another unit the player commands; that case is the decomp's `UNIT_TEAM_FLAG_PLAYER_CONTROLLED` and a hand-made battle | `source.test.ts` |
| Hidden items: the tiles, what they hold, and the save's found bits (`g_item_location_flags` @ `0x80059414`) | attract (boot recipe) | `2026-12-24`, `verify/final-fantasy-tactics-move-find.steps` in BizHawk 2.10, data-track SHA-1 `2b5d4db3229cdc7bbd0358b95fcba33dddae8bba`. With `final-fantasy-tactics-move-find.pokes` (Ramza is given Move-Find Item, and one of the battle's tiles is set; the found bits are never written), `SCUS-94221.62bf6c0a/95eb915be413-bizhawk-2.10-bios-0555c6fa-poke-acc6437e`: `047500` nothing found, `048161` he has moved onto the tile and the bit is clear, `048200` the game's message names a Potion, the bit is set and the stock has one more. With `final-fantasy-tactics-move-find-odd.pokes`, which numbers the battle as an odd map, `SCUS-94221.62bf6c0a/95eb915be413-bizhawk-2.10-bios-0555c6fa-poke-09c70613`: `048161` clear, `048200` found, in the other half of the byte, where the pack looks. From the disc: every tile lies on its battlefield, and the item names sit at the 14 arms' own ids | `hidden-items.test.ts`, `source.test.ts` |
| Ref: the manual (Backstory, The Story So Far, Characters, How to Play) | written text | FFT-01 to FFT-05; each story part and later person opens at a story value (untracked, so they wait for the Reveal), at the Missions' milestone after what it tells; the buttons read by eye from the US manual's controls page, each with Sybex's guide or the boot recipe | `manual.test.ts` |
| Ref: Characters' portraits (FFT-16) | not checked | Each portrait is pixel for pixel the one on the battle sheet of the number the disc's name list gives that person, and Miluda's the lady Knight's her units are; every picture looked at beside its name and in the app at phone and iPad size on a build from the disc. No run's screen compared yet | `portraits.test.ts` |
| Map & Icons: Ivalice World Map (`43` nodes, `48` routes), all `115` GNS tactical terrain grids & `32` WebP ROM icons | not checked | ROM extraction & QuickJS sandbox checks against `SCUS-94221.62bf6c0a` (`44` locations, `115` terrain layers, `32` lossless WebP icons pass `isValidAssetOutput`) | `map.test.ts`, `addresses.test.ts`, `assets.sandbox.test.ts` |
| Map: heights (FFT-23), and the battlefield as it starts (FFT-20) | attract (boot recipe) | `2026-12-14` run, all 176 samples of both battlefields (`MAP062`, `MAP056`): the tiles in memory (`g_map_tile_data`) are the disc's, Ramza and every unit stand on a drawn floor, and at `047500` the height the screen gives his tile is the one the pack reads. No run shows a battle whose ground an event changes, or a unit on an upper level (a hand-made battle) | `height-live.test.ts`, `painted.disc.test.ts`, `source.test.ts` |
| Map: the battlefields drawn with the game's ground (FFT-18, FFT-19, FFT-21) | not checked | From the disc: all but a couple of the sloped tiles whose drawn top has the tile's four corners slope as the game's own tile record says; every picture looked at. No screen of the run was compared with a picture | `painted.disc.test.ts`, `painted.test.ts` |
| Zodiac Stones, Scriptures & Novels, Proposition Treasures, Unexplored Lands, Legendary Arms, the company, Ramza's jobs, and their checklists (untested) | not checked | `2026-12-23`: the matched decomp names every bit, the code that sets it and the Brave Story screen that lists it; across every battle snapshot of the `2026-12-14` run they read as a new game (a company of one, Squire and Chemist, no treasure or land). From the disc: the names at each index, the 14 arms' item ids, each job's levels (`g_job_unlock_requirements`), and 31 bar jobs that find treasure and 16 a land, one for each to find | `checklists.test.ts`, `source.test.ts`, `addresses.test.ts` |
| The World Map: the player's place and facing (FFT-14), its menus and shops as paused (FFT-15) | attract (boot recipe, poked) | `2026-12-24`: four ways walked between three places the game names, then the menu, Formation, a shop and a bar (World Map run, above) | `world-map-run.test.ts`, `source.test.ts`, `addresses.test.ts` |
| Campaign Script Variables (`Gil`, `Story Step`), Deployment & Game Over flags | not checked | `clang-18` MIPS32 LE decomp probes (`tools/fft-addresses.json` against `adamrt/fft_decomp`'s headers) and synthetic RAM unit tests. Shipped untracked (Untracked below) | `addresses.test.ts`, `source.test.ts` |

### Untracked

`plugin/final-fantasy-tactics/evidence.ts` lists these groups; `FFT_TRACKED` turns one on once its evidence is recorded here, in the same change (`source.test.ts` checks this table lists every group still off). Their addresses come from the decomp, whose build now matches the disc's; what each still waits for is in its row. What a run's screens have shown: the phase, the location, the battle units (Ramza's HP, MP, CT, level, Exp, Brave, Faith, PA, MA, Speed, the allies and enemies with their positions), across `038000..048000`, and the World Map, in its own run.

| Group | Fields left out | Why | What would lift it |
|---|---|---|---|
| `campaign` | `chapter`, `storyProgress`, `gil`, `injured`, `casualties`, `playtimeMs`, and with them the manual’s story parts and the people met on the way (they wait for the Reveal) | The chapter is worked out from the story step by a mod's notes, not named by the decomp, and the manual's parts open on it; the plain counts ship with it | The World Map's War Funds and the Brave Story's date across three snapshots, one after a purchase |
| `deployment` | `onDeployment` and the deployment screen's `paused` phase (before a battle starts reads as loading) | The run's battles started without a deployment screen | A battle with manual placement across three snapshots |
| `gameOver` | `gameOver` (a lost battle stays a cutscene) | Never seen | A lost battle reaching the Game Over screen |

**What a PC run would settle:**
- **The World Map of a played save**: open it on the PC, see the arrow at the place the game names, open the Brave Story (paused), and check War Funds (`Gil`) and a Zodiac Stone's tick.
- **Deployment screen & Chapter progression**: start a Chapter 1 battle with manual unit placement on the PC and confirm `onDeployment` (`paused`) transitions cleanly into `in_stage` when combat begins.
