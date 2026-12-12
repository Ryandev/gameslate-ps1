---
gameId: vagrant-story
title: Vagrant Story
builds:
  - id: SLUS-01040.130240e8
    label: US Disc (SLUS_010.40, rood-reverse matching)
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
    pointsOfInterest: false
    autoHideCollected: true
    customNotes: true
    wayfinding: false
panels:
  vitals: [hp, mp, risk, str, int, agl, weaponDp, weaponPp, playtimeMs]
  inventory:
    items: full
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: false
    collectibles: false
  reference: [combat_mechanics, lea_monde_areas]
  timelines: false
  ai:
    stateFacts: true
    chips: true
    curatedHints: false
    wayfindNudges: false
---

# Vagrant Story

## Builds & Asset Extraction

- **Supported Build (`SLUS-01040.130240e8`)**: North American PlayStation release (`SLUS_010.40;1`, 337,920 bytes, SHA-1 `fababcfd…`), matched by `ser-pounce/rood-reverse` (`CC0-1.0 Universal`, credited in `THIRD_PARTY_NOTICES.md`). RAM offsets are taken from the decompilation and are **unverified in live gameplay** (`verification: unit_only`).
  - Decomp search (`2026-12-11`): matched `ser-pounce/rood-reverse` (`CC0-1.0 Universal`); excluded proprietary Psy-Q SDK headers (`include/psx/*`) and `lib*` directories.
- **Asset Extraction (`gameslate extract-assets vagrant-story`)**: Reads `vs_main_locationZoneMapIds` (`SLUS_010.40` offset `0x3F8CC`), `SMALL/SCEN001..030.ARM` (all 354 official English room titles), `MENU/MENU5.PRG` (`connectingMaps` & `doors` lock tables), `BATTLE/SYSTEM.DAT` + `MENU/MCDATA.BIN` (8 golden `16x16` -> `64x64` lossless WebP HUD/key/sigil icons), and `MAP/MAP000.MPD`..`MAP511.MPD` to build North-up top-down walkmesh floorplans (`collisionMapSection` + `tileMap`), named doorway & lock-requirement pins (`doorSection` `vs_Warp` + `sectionF` `points`), and auto-hiding treasure chest pins (`section13` keyed to `vs_main_stateFlags.chestsOpened`) across all 29 Lea Monde areas.

## Map

- **Geometry & Layers**: Per-room North-up (`+Z` north, `+X` east) walkable tile floorplans (`vector_surfaces`, `per_room` keyed by `mpdId` `0..511`) distinguishing lower floors, upper bridges/ledges, and walkable-perimeter walls, with pan/zoom and 2D rotation.
- **Live Entities**: Ashley Riot's 3D world position (`EntityBase + 0x1C..0x20`, `128` units/tile), 12-bit facing angle (`+0x26`, `headingSign = 1`, `headingOffsetDeg = 180`), active `mpdId` room, plus live undefeated room enemies and NPCs (`vs_battle_actors[1..15]`) as map dots.
- **Pins**: Room/area doorway warps labelled with their official destination room or connecting area and lock requirement (`Chamomile Sigil`, `Bronze Key`, `Rood Inverse`, `Latch`, `One-way`), treasure chests (`collectedBy: { flag: "chest_<idx>" }` auto-hidden once opened in RAM), and custom player map notes.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters**: Ashley's HP/maxHP, MP/maxMP, RISK (`0..100`), effective STR/INT/AGL, equipped weapon DP/maxDP and PP/maxPP, learned Grimoire Spells (`0..80`), Weapon Break Arts (`0..40`), and Chain/Defense Battle Abilities (`0..29`) from `vs_main_actions` (`0x8004B9DC`), Battle vs. Peace stance, active room foe count, rooms visited (`0..409`), chests opened, best chain streak, and play time (`0x80061074`).
- **Keys & Sigils**: All 8 Lea Monde Keys (`Bronze`..`Chest Key`, `0x80061918`) and all 24 Sigils (`Chamomile`..`Mandrake`, `0x80061920`).
- **Boss Missions**: 10 major Lea Monde boss milestones tracked via `vs_main_scoredata.enemyKillFlags` (`0x8005FF3C`).
- **Reference & AI**: RISK, Blade Type/Class/Affinity, and DP/PP combat guide, Lea Monde areas directory, status strip with high-RISK warning tone, live state facts, and contextual prompt chips.

## Limitations

- **Not tracked:** loose consumables, gems, and Workshop storage container contents are not shown in the Inventory slot grids (the grids track all 8 Keys and 24 Sigils).
- **Not tracked:** individual learned Grimoire spell, Break Art, and Chain/Defense Ability names are summarised as live learned counts (`spellsLearned`, `breakArtsLearned`, `battleAbilitiesLearned`) rather than listed in separate ability grids.
- **Not shown:** pushable puzzle cubes and Cloudstone platforms are not drawn on the static room floorplans.
- **Can be wrong:** RAM addresses and `enemyKillFlags` (`0x8005FF3C`) come from `rood-reverse` symbols/headers (`unit_only`) and have not yet been observed in a live emulator playthrough.
- **Not supported:** Japanese (`SLPS-02377`) and PAL (`SLES-02754` / `02755` / `02756`) releases.

## Verification

- **Unverified live (`unit_only`)**: RAM offsets come from `ser-pounce/rood-reverse` symbols and struct definitions, not yet observed in a running emulator session.
- Tested all 29 Lea Monde area floorplan, doorway, and chest extractions against retail `Vagrant.Story.English.bin` (`SLUS-01040.130240e8`, `map.test.ts`), checked North-up heading and coordinate transforms, and unit-tested phase/attract-demo gating (`vs_main_startState` `3` & `4`), live actors, RISK/DP/PP vitals, keys/sigils, and chest auto-hide flags (`source.test.ts`).

### Feature checks

| Feature | How checked | Result |
|---|---|---|
| Lea Monde `.MPD` map extraction | `map.test.ts` + QuickJS `extract-assets` on `SLUS-01040.130240e8` | 29/29 areas (all active `.MPD` rooms, doors, chests) pass `AssetOutputSchema` |
| North-up heading & affine math | `map.test.ts` testing North/East/South/West & diagonals | Matches `headingSign = 1, headingOffsetDeg = 180` across all bearings |
| Overlay & attract-demo gating | `source.test.ts` (`TITLE.PRG`, `BATTLE.PRG` + `startState` 3/4) | Attract cutscenes inside `BATTLE.PRG` cleanly report `title` / `menus` |
| Vitals, RISK, keys, sigils & chests | `source.test.ts` against `rood-reverse` struct offsets | HP/MP/RISK/DP/PP, 8 keys, 24 sigils, and 64 chest flags decode cleanly |
