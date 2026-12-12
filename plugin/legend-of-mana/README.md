---
gameId: legend-of-mana
title: Legend of Mana
builds:
  - id: SLUS-01013.f8c50409
    label: US Disc (SLUS_010.13, lom-decomp matching)
    verification: unit_only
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

- **Supported Build (`SLUS-01013.f8c50409`)**: North American PlayStation release (`SLUS_010.13;1`, 194,560 bytes, SHA-1 `d11dfdd5…`), matched across all 17 runtime overlays of `celophi/lom-decomp` (`MIT License`, credited in `THIRD_PARTY_NOTICES.md`). RAM offsets are taken from the decompilation and are **unverified in live gameplay** (`verification: unit_only`).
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
- **Can be wrong:** RAM addresses and struct offsets come from `celophi/lom-decomp` symbols/headers (`unit_only`) and have not yet been observed in a live emulator playthrough.
- **Not supported:** Japanese (`SLPS-02170`) release.

## Verification

- **Unverified live (`unit_only`)**: RAM offsets come from `celophi/lom-decomp` symbols and struct definitions, not yet observed in a running emulator session.
- Tested `0x01` RLE/delta/LZ stream decompression, US dictionary text decoding, all 37 WebP icons, all 68 Event titles, and all 27 Fa'Diel Land `"SKmapDat"` room walkmeshes, doorway exits, and chests against retail `Legend.of.Mana.English.bin` (`SLUS-01013.f8c50409`, `decompress.test.ts`, `map.test.ts`), and unit-tested phase gating (`CHECKPS.BIN`, `OPEN.STR` attract FMV `gameState == 8`, `TITLE.BIN`, `CLOAD.BIN`, while preserving `gameState == 9` Home opening and `gameState == 7` post-load `FIELD.BIN` sessions), live actors, Artifacts, and 68 Events (`source.test.ts`).

### Feature checks

| Feature | How checked | Result |
|---|---|---|
| `SKmapDat` & icon extraction | `map.test.ts` + QuickJS `extract-assets` on `SLUS-01013.f8c50409` | All 27 Lands + World Map + 37 icons + 68 Event labels pass `AssetOutputSchema` |
| North-up heading & affine math | `map.test.ts` testing all 8 compass bearings (`direction` `0..255`) | Matches `headingSign = 1, headingOffsetDeg = 0` across all bearings |
| Phase & attract-FMV gating | `source.test.ts` (`OPEN.STR` `8`, `TITLE` `16`, `POST.STR`->`FIELD` `9`, `CLOAD`->`FIELD` `7`) | `OPEN.STR` & Title gated; `gameState` `9` & `7` `FIELD.BIN` gameplay preserved |
| Party vitals, 26 Artifacts & 68 Events | `source.test.ts` against `lom-decomp` `SavedGameLayout` & `FIELD` offsets | Hero/Partner/Pet HP, 8 stats, Lucre, 26 Artifacts, and 68 Events decode cleanly |
