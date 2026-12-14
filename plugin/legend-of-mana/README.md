---
gameId: legend-of-mana
title: Legend of Mana
builds:
  - id: SLUS-01013.f8c50409
    label: US Disc (SLUS_010.13, lom-decomp matching)
    verification: attract_only
map:
  status: partial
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
    objectives: false
    pointsOfInterest: true
    autoHideCollected: false
    customNotes: true
    wayfinding: false
panels:
  vitals: [hp, level, stGauge, weaponPower, power, skill, defense, magic, con, spirit, charm, luck, playtimeMs]
  inventory:
    items: partial
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: false
    collectibles: false
  reference: [land_make_and_mana, fadiel_lands, all_locations]
  timelines: false
  ai:
    stateFacts: true
    chips: true
    curatedHints: false
    wayfindNudges: false
---

# Legend of Mana

## Builds & Asset Extraction

- **Supported Build (`SLUS-01013.f8c50409`)**: North American PlayStation release (`SLUS_010.13;1` boot executable, 194,560 bytes, EXE SHA-1 `d11dfdd5…`), with data-track SHA-1 `c1b536c99f0d390584eb30462a7e37f2bbef3902` from `gameslate drive sha1` (`2026-12-13`), matched across all 17 runtime overlays of `celophi/lom-decomp` (`MIT License`, credited in `THIRD_PARTY_NOTICES.md`) and driven from power-on in BizHawk 2.9.1 by a boot recipe (`verification: attract_only`: no route run is recorded).
  - Decomp search (`2026-12-11`): matched `celophi/lom-decomp` (`MIT License`); excluded proprietary Sony Psy-Q SDK headers (`include/sdk/`) and library routines (`src/psyq/`).
- **Asset Extraction (`gameslate extract-assets legend-of-mana`)**: Decompresses `BIN/WMAP.BIN` and `BIN/MENU.BIN` (`0x01` RLE/delta/LZ stream) and reads `WM/WMAP/WM1.TIM`, `WM/WMAP/WM2.TIM`, `SKCDPOSE.DAT`, `ANA/*/*.IMG`, and `MAP/MAP0..4/*.PRS` (`"SKmapDat"`) locally inside QuickJS to extract:
  - All **26 painted 8bpp Artifact icons**, all **8 Mana Spirit icons**, and **3 HUD tab icons** (`37` lossless WebP icons).
  - Official English quest titles for all **68 Teardrop Crystal Events** (`events` labels asset, `BIN/MENU.BIN` `0x1DF9C`), keeping zero copyrighted diary or quest prose in git.
  - Per-room North-up 2D walkmesh floorplans (`"SKmapDat"` ground floors, solid wall polygons, raised stairs/platforms), named doorway exit pins (`0x85` `change_scene` bytecode + `FieldMarkerDef` / `FieldLayoutRecord`), and treasure chest pins across all **27 Fa'Diel Lands**, plus the **`6x6` Fa'Diel Land Make World Map** grid.

## Map

- **Geometry & Layers**: Per-room North-up (`+Z` north, `+X` east) vector walkmesh floorplans (`per_room` keyed by `sceneId` `0..934`) across all 27 playable Lands, plus a dedicated `6x6` Land Make grid when `WMAP.BIN` is active.
- **Live Entities**: Hero's 24.8 fixed-point 3D position (`g_field_actors[0]`, `0x800FDF58`), 256-step clockwise compass facing (`direction`, `headingSign = 1`, `headingOffsetDeg = 0`), active `sceneId` room, live World Map `(col, row)` cursor on `WMAP.BIN`, plus live room NPCs/chests and real-time combat monsters/bosses (`g_field_actors[3..12]` + `g_field_object_states` decoded US RAM labels) as map dots.
- **Pins**: Parallelogram and cave-fork doorway exits labelled with their target room, neighboring Fa'Diel Land, or `"To Fa'Diel World Map"`, treasure chest pins (`COMMON_CHEST_INITIALIZER`), World Map corner markers, and custom player map notes.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters**: Hero live HP/maxHP (`FieldObjectState` live override in `FIELD.BIN`), Level (`1..99`), EXP, Special Technique (ST) gauge (`0..100%`), equipped Weapon Power, all 8 core stats (`Power`, `Skill`, `Defense`, `Magic`, `Constitution`, `Spirit`, `Charm`, `Luck`), active Story Partner and Pet/Golem companion HP/maxHP/Level, target combat enemy HP/maxHP, Lucre (`0x80043004`), learned Weapon Techniques & Abilities, Monster Corral pets (`0..5`), Workshop golems (`0..3`), Cactus Diaries (`0..70`), and play time (`0x80043008`).
- **Artifacts**: All 26 Land Make Artifacts tracked via `g_saved_game.layout.lands[0..33]` (`0x800432C8`, handling *Lucemia*'s cleared slot `33` and *The Underworld* / *The Flames* slot `23`), distinguishing unplaced Artifacts in the bag (`artifactsInBag`) from placed Lands (`landsPlaced`).
- **Events (68 Quests)**: All 68 Teardrop Crystal quests tracked via the 4-bit nibble array `words[8..23]` (`0x800430DC`), reporting active (`2..7`), missed/failed (`8..14`), and completed (`15`) quests.
- **Reference & AI**: Land Make & 8 Mana Spirits guide, Fa'Diel Lands & Artifacts directory, status strip with low-HP warning tone, live state facts (including unplaced Artifacts in bag and placed Lands), and contextual prompt chips.

## Limitations

- **Not tracked:** loose crafting materials, produce, seeds, and unequipped gear in the 100-slot equipment bag are not listed individually in the Inventory slot grid (the grid tracks all 26 Land Make Artifacts).
- **Not tracked:** static room treasure chest pins do not auto-hide after opening because chest persistence is stored inside per-scene dynamic script variables rather than a single global chest bitfield.
- **Can be wrong:** real-time combat monster dots/HP (`g_field_actors[3..12]`), Story Partner and Pet/Golem companion slots (`characters[1..2]`), Teardrop Crystal quest nibble transitions (`0x800430DC`), and multi-Artifact Land Make placements come from `celophi/lom-decomp` `clang-18` struct probes (`addresses.test.ts`) and unit tests, not yet observed in a mid-game save or live PC playthrough.
- **Not supported:** Japanese (`SLPS-02170`) release.

## Verification

- **Verified (`2026-12-12`, `SLUS-01013.f8c50409`)**:
  - **BizHawk 2.9.1 (`Nymashock`, `SCPH-5501`, disc hash `F86DEDA2`, snapshot folder `SLUS-01013.f8c50409/aa5f9bdb6990-bizhawk-2.9.1-bios-0555c6fa-poke-1c64a02a`, whose `run.json` records `dataTrackSha1` `c1b536c99f0d390584eb30462a7e37f2bbef3902`, the pinned sha1; `verify/legend-of-mana-new-game-retroarch.json` is written but no run of it is recorded, so the build is `attract_only` until one is)**: driven from power-on via `verify/legend-of-mana-new-game.steps` + `verify/legend-of-mana-hud.pokes` across `CHECKPS.BIN` / `OPEN.STR` (`002551`, `loading`), `TITLE.BIN` (`003055`, `title`), `GNAME.BIN` (`004067`, `title`, wide-glyph `"YOU"` `[0xB9, 0xAF, 0xB5]`), 4-stage `WSEL.BIN` (`004771..005103`, `title`), `WMAP.BIN` Land Make (`006800 -> 006980`, `world-map` cursor `(3, 4) -> (4, 4)` via `g_wmap_view / 48` and Mailbox placement at cell `0x44`), `POST.STR` cinematic (`008850`, `cutscene`), Mana Tree prologue poem (`011561`, `scene 857`, hidden hero `presence = 0xFE -> position: null`), Home 2F bedroom (`015850 -> 015915 -> 015995`, `scene 19`, unpoked `HP 50/50, Lv 1, 0 Lucre`, South walk (`z` falling, `direction = 64 -> 180°`) and East walk (`x` rising, `direction = 0 -> 90°`), and `MENU.BIN` Status screen (`016360`, `paused` via `secondaryOverlay = 6` + `g_field_actor_heap != 0x80401800`, rendering `"YOU"`, `Level 1`, `HP 50`, `EXP 0 -> 10`, all 8 stats `5`, and poked `777 Lucre`).
  - **Disc extraction & `clang-18` struct probes**: tested `0x01` RLE/delta/LZ decompression, US dictionary + wide-glyph text decoding, all 37 WebP icons, all 68 Event titles, and all 27 Fa'Diel Land `"SKmapDat"` room walkmeshes, doorway exits, and chests against retail `Legend.of.Mana.English.bin` (`decompress.test.ts`, `map.test.ts`, `addresses.test.ts`).

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals: Lucre (`0x80043004`) | attract (boot recipe, poked) | `2026-12-12`, BizHawk 2.9.1 (`verify/legend-of-mana-new-game.steps` + `verify/legend-of-mana-hud.pokes`, `aa5f9bdb6990-…-poke-1c64a02a`): unpoked `0` at `015850..015995`; poked `777` at `016005` rendered as `777 Lucre` on `MENU.BIN` Status screen at `016360` | `source.test.ts`, `addresses.test.ts` |
| Vitals: Hero Name (`"YOU"`), Level, Live HP / Max HP, EXP & 8 Core Stats (`Power..Luck`) | attract | `2026-12-12`, BizHawk `15850..15995` (`HP 50/50, Lv 1`) and `16360` `MENU.BIN` Status screen (`YOU`, `Level 1`, `HP 50`, `EXP 0 -> 10`, all 8 stats `5`, matching wide-glyph `GNAME.BIN` decode `[0xB9, 0xAF, 0xB5]`) | `source.test.ts`, `decompress.test.ts`, `addresses.test.ts` |
| Phase: `CHECKPS`/`OPEN.STR` (`loading`), `TITLE`/`GNAME`/pre-game `WSEL` (`title`), `POST.STR` (`cutscene`), `MENU.BIN` (`paused`) | attract | `2026-12-12`, BizHawk `2551` (`loading`), `3055..4771` (`title`, fixing `g_save_compatibility_tag == 7` staying set throughout real New Games), `8850` (`cutscene`), `15850` (`in_stage`), `16360` (`MENU.BIN` `0x80140000 == 6` overwriting `0x80158000` -> `paused`) | `source.test.ts` |
| World Map (`WMAP.BIN`): `6x6` Land Make cursor & Mailbox Artifact placement | attract | `2026-12-12`, BizHawk `6800 -> 6980 -> 8850`: `g_wmap_view / 48 + g_wmap_cursor` moves `(3, 4) -> (4, 4)` on `Right` press and places `artifact_mailbox` (`landsPlaced = 1`) at cell `0x44` | `source.test.ts`, `addresses.test.ts` |
| Location & Map: Home bedroom (`scene 19`), player position & North-up compass heading | attract | `2026-12-12`, BizHawk `15850 -> 15915` (`Down` walk `z` falling, `direction 64 -> 180° South`) and `15915 -> 15995` (`Right` walk `x` rising, `direction 0 -> 90° East`), matching `g_field_direction_offsets` (`0x800EB254`); hidden poem hero (`11561`, `presence 0xFE`) reports `position: null` | `map.test.ts`, `source.test.ts` |
| Map: all 27 Fa'Diel Land `"SKmapDat"` floorplans, doorway exits, chests & 37 icons | not checked | ROM extraction & QuickJS sandbox checks against `SLUS-01013.f8c50409` (`27` Lands + World Map + `37` WebP icons + `68` Event titles pass `AssetOutputSchema`) | `map.test.ts`, `decompress.test.ts`, `assets.sandbox.test.ts` |
| Battle, Companions & 68 Events: combat monster dots/HP, Partner/Pet slots & quest nibbles | not checked | `celophi/lom-decomp` `clang-18` struct/symbol probes (`tools/lom-addresses.json`) and synthetic RAM unit tests only (New Game route stops in Home before first battle/quest) | `addresses.test.ts`, `source.test.ts` |

**What a PC run would settle:**
- **Real-time combat HP & monster map dots**: enter Mekiv Caverns or Luon Highway on the PC, take a hit and strike a Rabite/boss, and confirm Hero live HP (`0x80105AE4`), ST gauge, and enemy map dots/HP update in real time.
- **Story Partner & Pet/Golem companion slots (`characters[1..2]`)**: recruit Niccolo or Elazul and hatch a Monster Egg on the PC to confirm partner/pet vitals appear in the panel.
- **Teardrop Crystal Events (`0x800430DC`)**: trigger and complete an opening Domina or Mekiv Caverns Event on the PC and verify the mission transitions from active (`2..7`) to completed (`15`).
