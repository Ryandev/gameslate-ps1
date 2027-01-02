# Legend of Mana

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Legend of Mana](README.md) | `SLUS-01013.f8c50409` (attract) | 2D surfaces · per-room | pan/zoom, 2D rotate | player (heading+room), enemies (dots), NPCs (dots) | exits, items, auto-hide, wayfind, notes | counters+game icons; missions (main+collectibles) | ref (8), chips, wayfind UI |

**2 stars: 43%**

Map 12 of 29, Items 4 of 9, Missions 1 of 8, Manual 4 of 14, Chat 1 of 3

Not in this game: 3D tilt (Each place is one painting, seen from one side); Height shading (Each place is one painting, with its height painted in); Rivals and other players (Nobody races you)

<!-- mabel:game-support:end -->

## Builds & Asset Extraction

- **Supported Build (`SLUS-01013.f8c50409`)**: North American PlayStation release (`SLUS_010.13;1` boot executable, 194,560 bytes, EXE SHA-1 `d11dfdd5…`), with data-track SHA-1 `c1b536c99f0d390584eb30462a7e37f2bbef3902` from `mabel drive sha1` (`2026-12-13`), matched across all 17 runtime overlays of `celophi/lom-decomp` (`MIT License`, credited in `THIRD_PARTY_NOTICES.md`) and driven from power-on in BizHawk 2.9.1 by a boot recipe (`verification: attract_only`: no route run is recorded).
  - Decomp search (`2026-12-11`): matched `celophi/lom-decomp` (`MIT License`); excluded proprietary Sony Psy-Q SDK headers (`include/sdk/`) and library routines (`src/psyq/`).
- **Asset Extraction (`mabel extract-assets legend-of-mana`)**: Decompresses `BIN/WMAP.BIN` and `BIN/MENU.BIN` (`0x01` RLE/delta/LZ stream) and reads `WM/WMAP/WM1.TIM`, `WM/WMAP/WM2.TIM`, `SKCDPOSE.DAT`, `ANA/*/*.IMG`, and `MAP/MAP0..4/*.PRS` (`"SKmapDat"`) locally inside QuickJS to extract:
  - All **26 painted 8bpp Artifact icons**, all **8 Mana Spirit icons**, and **3 HUD tab icons** (`37` lossless WebP icons).
  - The **10 paintings** of Ref's Characters, from the pages of the game's own encyclopedia (`ANA/ZUKAN_P/Z03/JT*.DAT`, `portraits.ts`, LOM-06).
  - Official English quest titles for all **68 Teardrop Crystal Events** (`events` labels asset, `BIN/MENU.BIN` `0x1DF9C`), keeping zero copyrighted diary or quest prose in git.
  - Every room's painting (`scene-picture.ts`, LOM-14), from the map file's own texture, colour tables and tile grids.
  - Per-room North-up 2D walkmesh floorplans (`"SKmapDat"` ground floors, solid wall polygons, raised stairs/platforms), named doorway exit pins (`0x85` `change_scene` bytecode + `FieldMarkerDef` / `FieldLayoutRecord`), and treasure chest pins across all **27 Fa'Diel Lands**, plus the **World Map** of Fa'Diel, painting and grid (`WM/WMTIM/WMAPT*/WM_D*.PIM`, LOM-18).

## Map

- **Which room a scene is**: a map file holds up to four rooms, and the doors into a scene name its one (`0x85`'s `object_id`; no two doors differ). The build reads that from the land's own doors (LOM-09). Where no door leads to a scene, its code may say: `B042` is a version of the room `BF04`, and a Tower of Leires room carries its number.
- **The painting (LOM-14, LOM-16)**: each room is drawn as the game's field engine draws it when the scene opens (`celophi/lom-decomp`, `src/overlays/field/`): objects of 16 x 16 tiles, ordered by their depths, with the console's four ways of mixing colours. A layer that scrolls at its own pace has no one place in a room, so it is spread evenly over it. Every scene the build maps is drawn; **Drawn** switches to the outline.
- **The slant (LOM-15)**: a pixel of the painting is one unit of x across, and two of z or one of height up. The outline and pins are drawn on that slant, and a position's `z` carries its height (`z + 2 x height`, `lomPaintedZ`), as a map's affine has no height of its own; `y` is still the height itself. A chest or a doorway someone stands beside takes the height of the floor under it.
- **The World Map (LOM-18)**: as a game starts the player picks one of 19 x 19 parts of the world, each six cells a side, and the game keeps a paper for every pick. The papers are windows on one painting, 48 pixels to a cell, so the build joins them and the map is the whole world, north up and flat, where the game tilts the paper on its table. The player is on the cell under their pointer, in the part they picked (`world_map_cell`, `0x800430B8`); while the game itself moves the paper (a land being placed, the spirits' view) the arrow is away. The game stands the lands on the paper itself, so none is in the painting.
- **People out of the room (LOM-19)**: the game parks people it doesn't want in a scene far outside the room. Anyone past 64 pixels off the painting, by the size the game keeps of the room on screen (`FIELD_MAP_BOUNDS`, `0x801ED400`), has no dot.
- **A black screen (LOM-29)**: the game's own fade (`g_field_fade_current`, `0x800F2290`: red, green and blue, 256 each once a room is lit) is 0 in 85 of the 92 recorded frames that were black with nothing else to say so, and in none of 783 drawn ones; the other seven are a few frames into fading in, or in a dark scene. A menu leaves it at 0 too, so it counts only with no menu open.
- **Room names (LOM-17)**: the disc names no room, so `rooms.ts` says what a file's code plainly means ("Study", "Park") and gives the rest their land's name with a number ("Junkyard, 3").
- **Geometry & Layers**: Per-room North-up (`+Z` north, `+X` east) vector walkmesh floorplans (`per_room` keyed by `sceneId` `0..934`) across all 27 playable Lands, plus Fa'Diel's World Map when `WMAP.BIN` is active.
- **Not shaded by height:** most rooms are level.
- **Live Entities**: Hero's 24.8 fixed-point 3D position (`g_field_actors[0]`, `0x800FDF58`), 256-step clockwise compass facing (`direction`, `headingSign = 1`, `headingOffsetDeg = 0`), active `sceneId` room, live World Map `(col, row)` cursor on `WMAP.BIN`, plus whoever and whatever can be talked to or looked at in the room, unnamed ones as "Person or object" (LOM-28; never its chests, whose mark is the Map's pin: LOM-26) and, in a battle, its monsters (`g_field_actors[3..12]` + `g_field_object_states` decoded US RAM labels) as map dots.
- **Enemy health and bosses (LOM-12, LOM-13)**: each monster of a fight has a bar under its name on the Map, full until it's hurt, a boss too. The monsters are those of the group being fought (`g_field_active_group`), as the game's own HUD has it, and a boss is one the game gives its own boss panel (`hp_display` bit 31). Names are as the game writes them.
- **Pins**: Parallelogram and cave-fork doorway exits labelled with their target room, `"To Orchard"` behind the house, or `"To Fa'Diel World Map"`, treasure chest pins (`COMMON_CHEST_INITIALIZER`), ticked as the game opens the chest (LOM-07) and saying then what it gave, its item named from the player's disc (`BIN/MENU.BIN`, LOM-24), and custom player map notes.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters**: Hero live HP/maxHP (`FieldObjectState` live override in `FIELD.BIN`), Level (`1..99`), EXP, the EXP left to the next level and what the level takes in all (LOM-11), Special Technique (ST) gauge (`0..100%`), equipped Weapon Power (the weapon's own, `FieldItemRecord.derived.weapon.power`, not the hero record's copy, which a save can hold out of date: LOM-22), all 8 core stats (`Power`, `Skill`, `Defense`, `Magic`, `Constitution`, `Spirit`, `Charm`, `Luck`), active Story Partner and Pet/Golem companion HP/maxHP/Level, Lucre (`0x80043004`), learned Weapon Techniques & Abilities, Monster Corral pets (`0..5`), Workshop golems (`0..3`), total enemies defeated, and play time (`0x80043008`). The Cactus Diaries are not tracked yet ([Untracked](#untracked)).
- **Artifacts**: All 26 Land Make Artifacts tracked via `g_saved_game.layout.lands[0..33]` (`0x800432C8`, handling *Lucemia*'s cleared slot `33` and *The Underworld* / *The Flames* slot `23`), distinguishing unplaced Artifacts in the bag (`artifactsInBag`) from placed Lands (`landsPlaced`).
- **Events (68 Quests)**: All 68 Teardrop Crystal quests tracked via the 4-bit nibble array `words[8..23]` (`0x800430DC`), read as the game's own Event List marks them: going on (`2..7`, no mark), done (`8..14`, a circle) and failed (`15`, a cross). Missions lists the Events the game's list has, so none is named before the player has met it (LOM-20).
- **Reference & AI**: Land Make & 8 Mana Spirits guide, Fa'Diel Lands & Artifacts directory, status strip with low-HP warning tone, live state facts (including unplaced Artifacts in bag and placed Lands), and contextual prompt chips.
- **The manual (LOM-01 to LOM-04)**: after the pack's own sections, Ref reads like the game's manual: Backstory (the Mana Tree, the Artifacts, you; shown from the start), The Story So Far (the opening at Home from the start, then the Jumi, the four friends of Gato, the dragoons and the final story), Characters (Li'l Cactus and the nine party members the game's own manual introduces, shown from the start, each as who they are, no turn of their story) and How to Play (the PlayStation's buttons, Land Make, Mana, battles, Home). The arcs can be played in any order, so each is told once the Event it ends on is over, well or badly (36 the Jumi, 16 the friends of Gato, 43 the dragoons), and the final story once its own is (20), or in a save begun again after the ending. Until then each stays a "?" the player can reveal. The text is ours, from the US manual, Wikipedia (English, French, Japanese) and the Legend of Mana Miraheze wiki, three agreeing for every fact.

## Caveats

What ships with a known gap, a line each. [Limitations](#limitations) has the detail.

- **A golem as the companion:** its HP and level are read where a pet's are, and only a pet has been seen there on screen.

## What is missing, most useful first

What would help a player most, in that order. Nothing here is begun.

1. What to do in each Event, step by step, and where to go next.
2. Where each Event starts, with its place on the Map.
3. Every item carried: weapons, armour, produce and materials.
4. Names for the rooms in place of a number, on the list and on the doors.
5. Shops, places to save and the Lands placed, marked on the Map.
6. What Circle, Square and Triangle do.
7. The Weapon Techniques and abilities by name, with what each does and its button.
8. Lists of the diaries, abilities and pets still to find.
9. Where each Artifact comes from.
10. The enemies by kind, with what hurts each, and how to beat each boss.
11. The side stories told apart from the main one.
12. The people met later, in Characters.
13. Each part of the game’s own screens explained, in the manual.

## Limitations

- **Not tracked:** loose crafting materials, produce, seeds, and unequipped gear in the 100-slot equipment bag are not listed individually in the Inventory slot grid (the grid tracks all 26 Land Make Artifacts).
- **Not tracked:** the Cactus Diaries count: the pack reads it, but no run has opened the encyclopedia's own list to hold it against ([Untracked](#untracked)).
- **Not tracked:** the eight Mana Spirits have pictures on Reference but no read, so each reads as not tracked.
- **Not shown:** one of the two chests in Madora Beach's scene 65: an Event places it by the Event's own variable, and its script gives nothing and sets a flag the game clears on leaving the land, so a pin could never tick (LOM-08). Maps built before this version still have its pin.
- **Not shown:** what a chest holds, and its own mark on the Map (LOM-25), on maps built before this version: build them again from the cog.
- **Not shown:** the Lands placed on the World Map, which has the painting, the grid and the player; the Lands are listed under Ref.
- **Not shown:** the painted rooms, and room names in words, on maps built before this version: build them again from the cog. Until then the arrow's angle, and anything moving on raised ground, are for the new maps and look a little off on the old ones.
- **Not shown:** the painted World Map on maps built before this version: build them again from the cog. Until then the player's arrow is off the old grid.
- **Not shown:** the lands the player has placed, on the World Map: neither pins nor pictures. Lands Placed on Items lists them.
- **Not shown:** what a scene's script changes as it starts (a gate already opened, a part it hides or shows): the painting is the map file's own opening state. Things that move are still.
- **Not shown:** ticked chests, and the right floor plan in 191 rooms, on maps built before 0.4.39: build them again from the cog.
- **Not shown:** Events Completed, Cactus Diaries and Abilities Learned on Items open no checklist of what's left (design rule 12): the pack has no checklist for them yet (`plugin/live.test.ts` names them; the list only shrinks).
- **Not shown:** in How to Play, the moves on Circle, Square and Triangle (run, cancel, the World Map's travel and Mana view, the battle's power attack and abilities): the US manual's scan prints those buttons as signs no source pairs with a button, and only Cross is backed by our own runs (it confirms on every screen `verify/legend-of-mana-new-game.steps` drives). No picture in the manual's sections: the asset build draws Artifact, spirit and tab icons, not people.
- **Not shown:** the characters' pictures on maps and pictures built before 0.4.38: build them again from the cog.
- **Not shown:** an Enemies section: the sources name only a few of the series' monsters, and the game keeps no record of the ones met. The Story So Far tells an arc only once it has ended, as three sources don't agree on which Event opens the faerie and dragon arcs.
- **Can be wrong:** a strip the game's camera never reaches is left as the disc has it: black at the top of a few jungle rooms and the Bone Fortress' largest room, green sky in one of Lumina's alleys. A layer with its own pace sits where it does in play only while the camera is at that end of the room.
- **Can be wrong:** where the player is on raised ground: the height is the game's own by its code, but no recorded run has stood on any.
- **Can be wrong:** a duel or a fight you can't win is marked a boss too, where the game gives it its boss panel.
- **Can be wrong:** two rooms of the SS Buccaneer (scenes 515 and 529) are drawn as the first room of a map that holds more, and five others (205, 207, 615, 664 and 665) as the room their code says, as no door on the disc leads to any of them (LOM-09); none is known to be reachable.
- **Not supported:** Japanese (`SLPS-02170`) release.

## Verification

- **Verified (`2026-12-12`, `SLUS-01013.f8c50409`)**:
  - **BizHawk 2.9.1 (`Nymashock`, `SCPH-5501`, disc hash `F86DEDA2`, snapshot folder `SLUS-01013.f8c50409/aa5f9bdb6990-bizhawk-2.9.1-bios-0555c6fa-poke-1c64a02a`, whose `run.json` records `dataTrackSha1` `c1b536c99f0d390584eb30462a7e37f2bbef3902`, the pinned sha1; `verify/legend-of-mana-new-game-retroarch.json` is written but no run of it is recorded, so the build is `attract_only` until one is)**: driven from power-on via `verify/legend-of-mana-new-game.steps` + `verify/legend-of-mana-hud.pokes` across `CHECKPS.BIN` / `OPEN.STR` (`002551`, `loading`), `TITLE.BIN` (`003055`, `title`), `GNAME.BIN` (`004067`, `title`, wide-glyph `"YOU"` `[0xB9, 0xAF, 0xB5]`), 4-stage `WSEL.BIN` (`004771..005103`, `title`), `WMAP.BIN` Land Make (`006800 -> 006980`, `world-map` cursor `(3, 4) -> (4, 4)` via `g_wmap_view / 48` and Mailbox placement at cell `0x44`), `POST.STR` cinematic (`008850`, `cutscene`), Mana Tree prologue poem (`011561`, `scene 857`, hidden hero `presence = 0xFE -> position: null`), Home 2F bedroom (`015850 -> 015915 -> 015995`, `scene 19`, unpoked `HP 50/50, Lv 1, 0 Lucre`, South walk (`z` falling, `direction = 64 -> 180°`) and East walk (`x` rising, `direction = 0 -> 90°`), and `MENU.BIN` Status screen (`016360`, `paused` via `secondaryOverlay = 6` + `g_field_actor_heap != 0x80401800`, rendering `"YOU"`, `Level 1`, `HP 50`, `EXP 0 -> 10`, all 8 stats `5`, and poked `777 Lucre`).
  - **Disc extraction & `clang-18` struct probes**: tested `0x01` RLE/delta/LZ decompression, US dictionary + wide-glyph text decoding, all 37 WebP icons, all 68 Event titles, and all 27 Fa'Diel Land `"SKmapDat"` room walkmeshes, doorway exits, and chests against retail `Legend.of.Mana.English.bin` (`decompress.test.ts`, `map.test.ts`, `addresses.test.ts`).

- **Chest run (`2026-12-24`, `SLUS-01013.f8c50409`, `dataTrackSha1` `c1b536c99f0d390584eb30462a7e37f2bbef3902`)**: BizHawk 2.10 (`Nymashock`, `SCPH-5501`) from power-on, New Game, by `verify/legend-of-mana-chests.steps` + `.pokes`, followed blind (`59c8db3528e0-bizhawk-2.10-bios-0555c6fa-poke-185cfcd1`). A first run (`…-poke-e6946edc`) stopped on a black screen at the first poked door, whose sound bank was wrong; the doors' sound was put right and no predicted bit was changed. The pokes ask for rooms as a door does and stand the hero beside a chest; none writes the script variables. Each chest's bit was predicted from the disc, and as it opened that bit was the only one to change in the saved script variables (`words`, `0x800430BC`, 512 bytes).
  - Home (scene 18): `0xB00` (`016508` -> `016590`), "You get 100 Lucre!" and Lucre 0 to 100 (`016720`). Domina's inn (40): `0xBC9` (`017624` -> `017690`), "You get Bird Meat!" (`017820`).
  - The SS Buccaneer's cabin (523): its four chests, `0xBDD` (`018790`, "You get Fish Meat!" `018920`), `0xBDE` (`019190`), `0xBDF` (`019590`), `0xBE0` (`019990`). Mindas Ruins (406, the second room of its map): `0xB16` (`021090`).
  - Out to the World Map (`021720`) and into Home (`023600`): all seven bits stay set, and Home's chest is gone from its room (`024300`, `024990`).
  - From the disc and the decomp, not the run: of 169 chests, 168 (159 flags, as some rooms are on the disc twice) are placed only while their own flag, `0xB00` to `0xBE0`, is 0, and their script sets it as it gives the item; no other script writes one. Leaving for the World Map clears variables `0x00` to `0xFF` only.

- **Battle runs (`2026-12-25`)**: a memory card shared online ([MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs), `SLUS-01013-1.mcd`, uploaded to GameFAQs by DJ_Shang_Tsung), its first file loaded from power-on in BizHawk 2.10 (`Nymashock`, `SCPH-5501`) with presses written first and followed blind. `verify/legend-of-mana-golem.pokes` and `-road.pokes` ask for a room as a door does, and hold each run's presses; nothing in a battle is poked. The card and snapshots stay off the repo.

- **Shared saves (`2026-12-28`, `SLUS-01013.f8c50409`, `dataTrackSha1` `c1b536c99f0d390584eb30462a7e37f2bbef3902`)**: two memory cards shared online, each loaded from power-on in BizHawk 2.10 (`Nymashock`, `SCPH-5501`) with presses written first and followed blind (`verify/legend-of-mana-saves.pokes` holds them). Nothing the pack reads is poked. The cards and snapshots stay off the repo.
  - **106 hours in, nearly everything done**: the card of the battle runs, above, first file. `b0b2fe094be3-…-poke-7e8abcc9` (Status), `-666405ed` (Event List), `-e8f3d550` (skills), `-f80bf60f` (partner and pet), `-9539f82c` (rooms and World Map).
  - **11 hours in, before the ending**: `save-legend-of-mana-usa.zip` from [legendofmana.info](https://legendofmana.info/extras/), third file. `10c38da6d716-…`, the same runs but `-c997ee99` for the Event List.
  - **The ending behind it, begun again**: the first card's second file, started as a new world. `dc5212d1c28f-…-poke-2123c3ab`: Lv 86, 146297 EXP with 763 to go, 31089 Lucre and the eight stats as read, and an Event List of five, all with a circle (Events 60 to 64), as read.
  - What each showed is in the table below. An early save was looked for and none was found; the start of the game is the new-game run, above.

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals: Lucre (`0x80043004`) | attract (boot recipe, poked) | `2026-12-12`, BizHawk 2.9.1 (`verify/legend-of-mana-new-game.steps` + `verify/legend-of-mana-hud.pokes`, `aa5f9bdb6990-…-poke-1c64a02a`): unpoked `0` at `015850..015995`; poked `777` at `016005` rendered as `777 Lucre` on `MENU.BIN` Status screen at `016360` | `source.test.ts`, `addresses.test.ts` |
| Vitals: Hero Name (`"YOU"`), Level, Live HP / Max HP, EXP & 8 Core Stats (`Power..Luck`) | attract | `2026-12-12`, BizHawk `15850..15995` (`HP 50/50, Lv 1`) and `16360` `MENU.BIN` Status screen (`YOU`, `Level 1`, `HP 50`, `EXP 0 -> 10`, all 8 stats `5`, matching wide-glyph `GNAME.BIN` decode `[0xB9, 0xAF, 0xB5]`) | `source.test.ts`, `decompress.test.ts`, `addresses.test.ts` |
| EXP left to the next level (LOM-11) | attract (boot recipe, poked) | `2026-12-24`, `verify/legend-of-mana-new-game.steps` pressed in PCSX ReARMed (headless): the Status screen's `EXP 0 -> 10` at level 1, then, with the hero's level and EXP poked, `10 -> 50` at level 2, `300 -> 150` at 5, `190000 -> 1100` at 98 and `200000 -> 0` at 99. The game's own routine, run over a snapshot, gives the same end for every level | `source.test.ts` |
| Phase: `CHECKPS`/`OPEN.STR` (`loading`), `TITLE`/`GNAME`/pre-game `WSEL` (`title`), `POST.STR` (`cutscene`), `MENU.BIN` (`paused`) | attract | `2026-12-12`, BizHawk `2551` (`loading`), `3055..4771` (`title`, fixing `g_save_compatibility_tag == 7` staying set throughout real New Games), `8850` (`cutscene`), `15850` (`in_stage`), `16360` (`MENU.BIN` `0x80140000 == 6` overwriting `0x80158000` -> `paused`) | `source.test.ts` |
| World Map (`WMAP.BIN`): `6x6` Land Make cursor & Mailbox Artifact placement | attract | `2026-12-12`, BizHawk `6800 -> 6980 -> 8850`: `g_wmap_view / 48 + g_wmap_cursor` moves `(3, 4) -> (4, 4)` on `Right` press and places `artifact_mailbox` (`landsPlaced = 1`) at cell `0x44` | `source.test.ts`, `addresses.test.ts` |
| Opened chests tick their pins (LOM-07) | attract (boot recipe, poked) | `2026-12-24`: seven chests in four rooms, each opening on screen as its predicted bit sets, all seven kept through the World Map (Chest run, above) | `chests.test.ts` |
| What a chest holds (LOM-24) | attract (boot recipe, poked) | `2026-12-24`, the Chest run: in all seven chests the thing the disc says is the thing the game's own message names, one of them Lucre (`016720`, `017820`, `018920`, `019320`, `019720`, `020120`, `021220`), the message read letter by letter off the screen. The other chests from the disc only: each script hands over by one of the same two opcodes | `chests.test.ts`, `skmap.test.ts`, `treasure-pins.disc.test.ts` |
| Map: each room's own floor plan (LOM-09) | attract (boot recipe, poked) | `2026-12-24`: Mindas Ruins' scene 406, asked for as its doors do, runs as the second room of its map, the chest and hero where that plan has them (`021090`); the other rooms from the disc's doors only | `skmap.test.ts`, `chests.test.ts` |
| Location & Map: Home bedroom (`scene 19`), player position & North-up compass heading | attract | `2026-12-12`, BizHawk `15850 -> 15915` (`Down` walk `z` falling, `direction 64 -> 180° South`) and `15915 -> 15995` (`Right` walk `x` rising, `direction 0 -> 90° East`), matching `g_field_direction_offsets` (`0x800EB254`); hidden poem hero (`11561`, `presence 0xFE`) reports `position: null` | `map.test.ts`, `source.test.ts` |
| Map: all 27 Fa'Diel Land `"SKmapDat"` floorplans, doorway exits, chests & 37 icons | not checked | ROM extraction & QuickJS sandbox checks against `SLUS-01013.f8c50409` (`27` Lands + World Map + `37` WebP icons + `68` Event titles pass `AssetOutputSchema`) | `map.test.ts`, `decompress.test.ts`, `assets.sandbox.test.ts` |
| Ref: the characters' pictures (LOM-06) | not checked | On the disc, each picture's page is titled with its person's name; all 10 looked at beside their names, and in the app at phone and iPad size on a build from the disc. The encyclopedia itself not opened in a run yet | `portraits.test.ts` |
| Ref: the manual (Backstory, The Story So Far, Characters, How to Play) | written text | LOM-01 to LOM-04; each later part waits for the Event its tale ends on (LOM-02). Of the shared saves, one opens all three tales and the other the dragoons' alone | `manual.test.ts` |
| Map: the painted rooms, and the player and chests on them (LOM-14, LOM-15) | attract (boot recipe, poked) | `2026-12-25`: every recorded frame in which the game shows a room, eleven rooms: the painting is over 90% of the screen's pixels to a shade in nine, and over 78% in two with a crowd or a message box before them; a pixel's shift any way loses it; the player's and the chests' own sprites are where the map puts them. The other rooms from the disc only | `scene-screens.test.ts`, `scene-picture.test.ts` |
| Map: the painted World Map (LOM-18) | attract (boot recipe) | `2026-12-25`: the recorded World Map in two scrolls, before and after the Mailbox is placed: the painting laid on the game's own table is its paper, a pixel's shift any way or the next part of the world loses it, and Home stands on the cell the player's pointer is on. The game lights the table, so it is held by its shapes, not its shades. One part of the world was recorded; all the others are the same painting to the pixel on the disc | `world-map.test.ts` |
| Map: people parked outside the room (LOM-19) | attract (boot recipe, poked) | `2026-12-25`: over every recorded frame of a mapped room, the ones left out stand hundreds of pixels off (Home's Downstairs has two), and nobody else is off the painting at all | `parked.test.ts` |
| Battles: the monsters' dots and health, bosses (LOM-12, LOM-13) | shared saves (poked) | `2026-12-25`, battle runs above: the Machine Golem's HP falls `1620`, `1360`, `1100`, `840`, `580` as the game's own bar empties, marked only once its fight is on; on the Main Road a Rabite and two Stinger Bugs fall one after another and the battle ends. No other boss was seen | `battle.test.ts` |
| Events: done, going on and failed (LOM-20) | shared saves | `2026-12-28`, the game's Event List from top to bottom. 106 hours: 61 listed, 60 with a circle (stages `8` to `14`) and one with a cross (`15`). 11 hours: 30 listed, 27 with a circle and three with no mark (`2` and `3`); three more at stage `1` aren't listed. Until then the pack had done and failed the wrong way round | `source.test.ts`, `manual.test.ts` |
| Status page: Level, HP, EXP and what is left, the eight stats, Lucre, Play Time | shared saves | `2026-12-28`: every number the same in all three (Lv 86, 30 and 86; 2074, 760 and 763 EXP to go), Play Time in two | `source.test.ts` |
| Weapon Power (LOM-22) | shared saves | `2026-12-28`, the Equipment page: 98 and 102. The hero record's copy, read until then, says 26 for the second | `source.test.ts`, `addresses.test.ts` |
| Lands named once placed (LOM-23) | shared saves (state shown in the app) | `2026-12-28`: with 26 Lands placed, Ref named none but Home on a new device, until each Land's own Artifact counted | `manual.test.ts` |
| Partner, and pet or golem | shared saves | `2026-12-28`: the partner's page (Level 42, HP 426) and the pet's (Level 23, HP 336), and no partner's page in the save with none. In the Machine Golem fight (`2026-12-25`) the HUD's percentages (88, 79, 69 and 64 for the partner, 85 for the pet) are the HP read, cut to a whole number. A golem in the party wasn't seen | `source.test.ts` |
| ST gauge | shared save (poked) | `2026-12-25`, the Machine Golem fight: read as 13, 25, 38 and 50%, and the hero's bar on the HUD is 5, 9, 14 and 17 of its 34 pixels | `source.test.ts` |
| Weapon Techniques, Abilities Learned | shared saves | `2026-12-28`, the skill page's own lists: 6 and 21 in one save, 13 and 26 in the other | `source.test.ts` |
| Monster Corral Pets | shared save | `2026-12-28`: 3 read, with one following the hero and two in the corral | `source.test.ts` |
| Workshop Golems | shared saves (poked) | `2026-12-28`, the workshop at Home: three golems on the three stands in the save that reads 3, and none on them in the save that reads 0 | `source.test.ts` |
| Total Enemies Defeated | shared save (poked) | `2026-12-25`, the Main Road: 5196 to 5199 as three monsters fall, one at a time | `source.test.ts` |
| Lands Placed past the first | shared saves (poked) | `2026-12-28`: 26 and 22, the game's own count of placed lands in each save, with the World Map drawn full round Home. The Lands were not counted one by one on the World Map | `source.test.ts` |
| Chests already open in a save (LOM-07) | shared saves (poked) | `2026-12-28`, Lake Kilma's first area (scene 318): the chest stands in the save whose bit is 0 and is gone in the save whose bit is set | `chests.test.ts` |

### Untracked

`plugin/legend-of-mana/evidence.ts` lists these groups; `LOM_TRACKED` turns one on once its evidence is recorded here, in the same change (`source.test.ts` checks this table lists every group still off). Until then the state leaves the group's fields out. Each rests on a reading the decomp leaves open, so it needs a run: three snapshots whose screen shows the value, one of them a change (`.claude/rules/memory-offsets.md`).

| Group | Fields left out | Why | What would lift it |
|---|---|---|---|
| `diaries` | `cactusDiaries` | The decomp names the bits (ZUKAN's Cactus Diaries, entries 640 to 739 at encyclopedia bit 200 on), and the disc's display-order table lists 67 of them, one for each Event but the final story (LOM-21). The saves read 29 and 5, but no run has opened the list on screen | The encyclopedia's Cactus Diaries list opened in one of the shared saves, its entries counted |

**What a PC run would settle:**
- **Bosses**: fight a boss on the PC and hold the bar up against the game's own, one with a second form above all.
- **Cactus Diaries**: open the encyclopedia's Cactus Diaries at Home and count them.
