---
gameId: chrono-cross
title: Chrono Cross
builds:
  - id: SLUS-01041.3d7086f2
    label: US Disc 1 (SLUS_010.41)
    verification: unit_only
  - id: SLUS-01080.3d7086f2
    label: US Disc 2 (SLUS_010.80)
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
    enemies: none
    npcs: dots
    rivalsOrPlayers: none
  pins:
    exits: true
    collectiblesOrItems: false
    objectives: false
    pointsOfInterest: true
    autoHideCollected: true
    customNotes: true
    wayfinding: false
panels:
  vitals: [hp, str, res, mag, mres, dex, agl, stars, gold, playtimeMs]
  inventory:
    items: full
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: false
    collectibles: false
  reference: [element_affinities, places]
  timelines: false
  ai:
    stateFacts: true
    chips: true
    curatedHints: false
    wayfindNudges: false
---

# Chrono Cross

## Builds & Asset Extraction

- **Supported Builds**:
  - `SLUS-01041.3d7086f2`: North American PlayStation Disc 1 (`SLUS_010.41;1`, 606,208 bytes).
  - `SLUS-01080.3d7086f2`: North American PlayStation Disc 2 (`SLUS_010.80;1`, 606,208 bytes — byte-identical executable and `.prg` overlays to Disc 1).
  - Decomp search (`2026-12-11`): inspected public Chrono Cross repositories (`OpenCross` is GPL-3.0 and `jdperos/chrono-cross-decomp` has no license); neither was imported or copied. Using a **two-agent clean room**, an isolated researcher agent inspected those repositories and retail `SLUS_010.41` / `SLUS_010.80` MIPS disassembly to write a zero-code, zero-pseudocode English prose format specification; the implementing agent read only that prose specification to write `sszl.ts`, `disc-fs.ts`, and `walkmesh.ts`. RAM addresses come from static disassembly/symbol facts and are **unverified in live gameplay** (`verification: unit_only`).
- **Asset Extraction (`gameslate extract-assets chrono-cross`)**: Reads the hidden Master LBA File Table (`LBA 24..35`) and Disc Identity sector (`LBA 37`), decompresses `sszl` LZSS streams, decodes all 45 painted character face portraits (records `50..93` and `99`) and all 56 Key Item painted illustrations (records `153..205` and `213..215`) from `.TIM` textures into `64x64` lossless WebP icons, builds top-down 2D walkmesh floorplans (`Subfiles 4..6`), doorway exit pins, World Map island/landmark pins (`Subfile 3` `0x62 + 0xE0` -> `Subfile 8` `UsaGlyphs` place names), and auto-hiding treasure chest pins (`Subfile 3` `0xBB` loot + `0x71/0x73` `scriptVars` bit, labelled locally from `SLUS_010.41` string tables `0/4/5`) across all 36 playable El Nido & Sea of Eden locations, and extracts the player's own `"stbl"` save-slot chapter labels from `menu/menutest.prd` (record `42`). Works with Disc 1, Disc 2, or both discs in the same folder.

## Map

- **Geometry & Layers**: Per-room walkable triangle floorplans (`vector_surfaces`, `per_room` keyed by `g_loaded_room_id` at `0x8007E6A8`) with shaded conditional bridge/gate surfaces (`0x00600000` attribute masks) and outer walkable-perimeter walls, plus pan/zoom and 2D rotation.
- **Live Entities**: Controlled character 3D world position (`+0x3E/+0x42/+0x46`), 12-bit facing angle (`+0xFA`, mapped via `headingSign = -1`, `headingOffsetDeg = 270`), active room ID, and visible room NPCs (`(flags38 & 0x4030) == 0`, excluding active party entities).
- **Pins**: Scripted zone-polled and entity-collision doorway warps (`0x5A` `SET_NEXT_ROOM` and `0xDC` `MAP_JUMP_DC`), World Map island & dungeon nodes (`Arni Village`, `Termina`, `Cape Howl`, `Fort Dragonia`, `Chronopolis`, etc.), 160+ treasure chest POI pins that auto-hide as soon as their persistent `scriptVars` bit flips in live Field RAM (`0x800E57A0` / `0x80070ED8`), and custom player map notes.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters**: Active party leader and allies' HP/maxHP, Strength, Resilience, Magic, Magic Defense, Accuracy %, Evade %, Star Level (`0x80071C74`), unspent Summon Stars (`0x80071C76`), Gold (`0x800719A8`), play time (`0x8006B488` VSync counter, sampled with `seqlockSample`), active disc (`0x8006B47A`), and live combatant HP override during `battle.prg` encounters (`0x800DB078`).
- **Inventory & Roster**: All 56 used Key Items (`0x800712D8` 64-bit bitmask), all 11 stackable Consumable Elements (`Medicine`..`Nostrum`, summing unallocated stock `0x80071760` and equipped character Element Grid nibbles `0x80071F3C`), all 22 Smithing Materials (`0x800712E0`), all 45 playable characters (`0x800719A0` bitmask, distinguishing Serge vs. Lynx via `StatRec[0].model_id == 49`), and equipped leader weapon/armor names (`SLUS_010.41` Table `0`).
- **Story Chapters**: 27 main story milestones driven by `SCENARIO` (`u16` at `0x80070ED8`), overlaid locally with the disc's `"stbl"` save-chapter titles when assets are extracted.
- **Reference & AI**: Element color opposition, Field Effect, and Stamina guide, El Nido locations directory, status strip, live state facts, and contextual prompt chips.

## Limitations

- **Not tracked:** non-consumable combat Elements (`AquaBeam`, `Fireball`, Techs) equipped on character Element Grids are not listed individually in the Inventory grids.
- **Not tracked:** sidequests and optional character recruitment branches do not have dedicated side-mission checklists; recruitment is reflected once a character joins the roster bitmask.
- **Not shown:** unboxed field pickup sparkles (e.g., Komodo Scales or loose bone pickups that do not use the `0xBB` chest opener) are not pinned on room floorplans.
- **Not shown:** battle enemies are reported as live combat counters and status-strip facts rather than 2D map dots, because battles run in separate 3D battle stages (`battle.prg`).
- **Can be wrong:** RAM addresses come from static `SLUS_010.41` / `field.prg` disassembly (`unit_only`) and have not yet been verified in a live play session; Disc 2 (`SLUS-01080.3d7086f2`) has likewise not been driven past the Disc 2 start prompt.
- **Not supported:** Japanese (`SLPS-02364` / `SLPM-87395`) and demo (`SCUS-94640`) releases.

## Verification

- **Unverified live (`unit_only`)**: RAM offsets come from static `SLUS_010.41` / `field.prg` disassembly (with `PLAYTIME_FRAMES` `0x8006B488` and `TARGET_ROOM_ID` `0x8007E6E8` observed across attract-demo frames) and have not yet been verified in an interactive playthrough.
- Tested `sszl` decompression against synthetic bit-packed streams and retail Disc 1 room packages (`sszl.test.ts`; setting `CC_SSZL_ORACLE=/path/to/decompressor` optionally runs an external `<in> <out>` command-line decompressor for differential testing), tested all 36 location maps and `"stbl"` chapter labels across US Disc 1 and Disc 2 (`map.test.ts`), and checked character, key item, consumable, material, and equipment names against `SLUS_010.41` embedded string tables (`source.test.ts`).

### Feature checks

| Feature | How checked | Result |
|---|---|---|
| Disc 1 & Disc 2 map & icon extraction | `map.test.ts` against `SLUS-01041.3d7086f2` & `SLUS-01080.3d7086f2` | 36/36 locations, 101 WebP icons, chest & World Map pins, and `"stbl"` labels pass `AssetOutputSchema` |
| Heading & coordinate transform | `map.test.ts` walking `(-cos θ, +sin θ)` through `affineOf` | Matches `headingSign = -1, headingOffsetDeg = 270` across all quadrants |
| String tables & catalogue IDs | `source.test.ts` against `SLUS_010.41` `0x8005783C` | All 45 characters, 56 key items, 11 consumables, 22 materials, and gear match |
| Phase & attract-demo gating | `source.test.ts` synthetic console snapshots | BIOS, Title, and `dem_01..12` attract demos omit save inventory & progress |
