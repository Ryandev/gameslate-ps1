---
gameId: chrono-trigger
title: Chrono Trigger
builds:
  - id: SLUS-01363.12d8bb23
    label: US Disc (SLUS_013.63 / Final Fantasy Chronicles)
    verification: live_route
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
    enemies: none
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
  vitals: [hp, mp, level, pow, sta, spd, mag, mdef, gold, silverPoints, chapter, storyline, recruitedCount, keyItemsHeld, rocksHeld, techsLearned, chestsOpened, endgameQuestsDone, playtimeMs]
  inventory:
    items: partial
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: true
    collectibles: true
  reference: [mysterious_sealed_chests, rock_triple_techs, era_time_gates]
  timelines: false
  ai:
    stateFacts: true
    chips: true
    curatedHints: false
    wayfindNudges: true
---

# Chrono Trigger

## Builds & Asset Extraction

- **Supported Build (`SLUS-01363.12d8bb23`)**: North American PlayStation release (`Final Fantasy Chronicles — Chrono Trigger`, `SLUS_013.63;1`, 192,512 bytes, data track SHA-1 `d169c65f…`), verified from power-on in BizHawk 2.10 (`Nymashock`, `SCPH-5501` BIOS) (`verification: live_route`).
  - Decomp search (`2026-12-13`): no permissive or open-source Chrono Trigger PlayStation decompilation exists; every PS1 RAM address, non-contiguous 3-segment SNES WRAM translation (`0x80010000` `$7F`, `0x80020000` `$7E:2000..FFFF`, `0x8002E000` `$7E:0000..1FFF`), overlay ID tag (`0x8009FC00`), multi-chunk SNES-LZ stream, and RLE collision format was derived clean-room from `SLUS_013.63`, `GAME1/KOK.BIN`, `GAME1/KAZ.BIN`, `GAME1/K_NEW3.BIN`, `GAME1/KAZ_ROM.BIN`, `GAME2/MC_WRITE.BIN`, `ROM.BIN`, `DATA/SUBMAP.DAT`, and `IMAI/*.TIM`.
- **Asset Extraction (`gameslate extract-assets chrono-trigger`)**: Extracts all visual and structural assets locally inside QuickJS from the player's disc:
  - **19 lossless WebP ROM icons**: all **7 Playable Character Portraits** (`Crono`, `Marle`, `Lucca`, `Robo`, `Frog`, `Ayla`, `Magus`) from `IMAI/PICCHARA.BIN` 8bpp PS1 TIMs (`64x64`), plus **12 Equipment, Item & Magic Tech Type Icons** from `IMAI/FONT8.TIM` (`48x48`).
  - **26 Official Chapter Titles (`chapters` `labels` asset)**: extracted directly from `GAME2/MC_WRITE.BIN` (`0xD85C` pointer table) so mission titles use the player's own disc strings without committing game text.
  - **All 8 Era World Maps** (`1000-ad`, `600-ad`, `2300-ad`, `65000000-bc`, `12000-bc-dark-ages`, `12000-bc-zeal`, `1999-ad`, `12000-bc-antiquity`): `96 x 64` metatile (`1536 x 1024` px) continent, forest, mountain, and ocean vector maps extracted from `GAME1/KAZ_ROM.BIN` (`0x7FD00`..`0x7FF80`), pinned with every town, dome, castle, dungeon, and Time Gate entrance.
  - **All 496 Field, Town, Castle, Dome & Dungeon Room Floorplans** (`DATA/SUBMAP.DAT` `0x000..0x1EF`): multi-chunk SNES-LZ + 3-byte RLE tile collision grids cropped to each room's active header bounds (`GAME1/K_NEW3.BIN @ 0x1D000`), pinned with **all 249 auto-hiding Treasure Chests** (`collectedBy` bound to the 32-byte `chests` bitfield at `0x80010001..0x80010020`) and **all 814 Doorway / Stair / Overworld Exits** (`ROM.BIN @ 0x250000`).

## Map

- **Geometry & Layers**: Per-room 2D vector collision floorplans (`per_room` keyed by `roomId = mapId` `0x000..0x1EF`) across 38 Field locations plus 8 full-era `1536 x 1024` Overworld maps (`0x1F0..0x1F7`), unified in pixel-exact `[pixelX, 0, -pixelY]` coordinates.
- **Live Entities**: Controlled party leader sub-tile pixel coordinates (`0x8002F800` / `0x8002F880` `8.8` fixed-point tiles on Field maps; `0x8002E283` / `0x8002E285` on Era Overworlds) and 4-way cardinal facing (`0: North -> 0°`, `3: East -> 90°`, `1: South -> 180°`, `2: West -> 270°`), live trailing party companions (`PC2`, `PC3`) with decoded custom names and HP, visible Field NPCs/actors as `npcs` dots, and the parked **Epoch (Wings of Time)** (`0x8002E298..0x8002E29E`) on whichever Era World Map it is stationed.
- **Pins**: Auto-hiding treasure chest pins (`249` chests labeled with decoded item names or Gold amounts), clickable inter-location doorway/Overworld exit pins (`814` exits), story objective pins (*Telepod Exhibit*, *End of Time Pillars*, *Mother Brain*, *Ozzie's Fort*), custom notes, and wayfinding links.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters** (read by the decoder but shipped untracked until their runs: Verification, "Untracked"): Active Party Leader Level, HP/maxHP, MP/maxMP, effective Power/Stamina/Speed/Magic/Magic Defense (with gear bonuses), Gold (`0x80020C53`), Millennial Fair Silver Points (`0x8001005F`), Chapter (`1..26`), Storyline Step (`0x80010000`), Recruited Time Travelers (`1..7`), Key Items Held, Elemental Rocks Held (`0..5`), Total Single/Double/Triple Techs Learned (`0..116`), Treasure Chests Opened (`0..249`), Endgame Side Quests Completed (`0..8`), and Play Time (`0x8002E400..0x8002E404`).
- **Time Travelers, Key Items & Rocks**: All **7 Playable Heroes** (`0x800209AF`), **23 Key Items & Legendary Relics** (`Pendant`, `Gate Key`, `C. Trigger`, `Clone`, `Bent Sword`, `Bent Hilt`, `Dreamstone`, `Hero Medal`, `Masamune`, `Masamune II`, `Ruby Knife`, `Toma's Pop`, `PrismShard`, `Moon Stone`, `Sun Stone`, `Rainbow`, `Seed`, `Bike Key`, `Race Log`, `Jerky`, `Tools`, `Yakra Key`), and **5 Triple-Tech Elemental Rocks** (`Black`, `Blue`, `Silver`, `White`, `Gold Rock`) scanned across both the 256-slot inventory (`0x80020400`) and equipped character slots.
- **Walkthrough, Missions & Collectibles**: 5-act `walkthrough` (from Leene Square to the endgame and Lavos), 26 Main Story chapters + 8 Gaspar endgame side quests (`0x8001003A..0x800101ED`), and 3 Collectible checklists.
- **Reference & AI**: Mysterious Sealed Chests `600 A.D. -> 1000 A.D.` double-loot upgrade guide, Elemental Rock Triple Tech combinations, all 8 Era Time Gate routes, flame-vermilion & copper-parchment `psxTheme`, low-HP status strip, live state facts, and era-aware prompt chips.

## Limitations

- **Not tracked:** standard shop consumables (`Tonic`, `Heal`, `Revive`, `Shelter`) and non-relic store-bought weapons/armors are not listed individually in the Inventory slot grids.
- **Not shown:** sealed Mysterious Chests (which are Event-Script objects rather than entries in the 249-chest tile table) are documented in the Reference guide rather than auto-hidden via `0x80010001..0x80010020`; Field actors share `npcs` dots without separating hostile encounter sprites from townsfolk.
- **Can be wrong:** late-game endgame quest completion bits (`0x8001003A..0x800101ED`), Epoch parked Overworld marker (`0x8002E298..0x8002E29E`), and Mode-7 Game Over sub-modes (`mode7 == 7 | 8`) come from retail `KOK.BIN` / `KAZ.BIN` / `MINIGAME.BIN` disassembly and unit tests (`source.test.ts`), as the power-on verification route covers 1000 A.D. opening exploration.
- **Not supported:** Japanese (`SLPM-86332`) PS1 pressing.

## Verification

- **Verified (`2026-12-13`, `SLUS-01363.12d8bb23`)**:
  - **BizHawk 2.10 (`Nymashock`, `SCPH-5501`, disc hash `2043840D`)**: driven from power-on via `verify/chrono-trigger-new-game.steps` + `verify/chrono-trigger-hud.pokes` across SCPH-5501 BIOS / `SLUS_013.63` pre-overlay boot (`000121..001200`, `loading`), Opening Anime FMV (`001950`, `MOVIE.BIN`) / Pendulum Title (`002121`, `MINIGAME.BIN` `mode7 == 2`) / File Select (`002950`, `MC_READ.BIN`) / Battle Mode & `"Crono"` Name Entry (`004250`, `MENU.BIN` `mapId == 0`) (`title`), 1000 A.D. Overworld (`005400`, `KAZ.BIN` `0x1F0`, `1000-ad`), Crono's Bedroom (`011120..011310`, `KOK.BIN` `0x002` walking South `180°` -> West `270°` -> South `180°` -> East `90°` down the stairs), Crono's House 1F (`012450`, `KOK.BIN` `0x001` with Mom & Cat NPC actor dots, unpoked `HP 70/70`, `400 G`), poked HUD state (`012560`, `HP 55/70`, `7777 G`, `120` Silver Points, `Pendant` + `C. Trigger` + `Gold Rock`, `Chest #0` bit `0x01`), and in-game Party Menu (`012950`, `GAME1/MENU.BIN` `masterMode == 1` -> `paused`).
  - **Disc extraction & binary verification**: verified `SLUS_013.63` header & resident signature, `GAME1/K_NEW3.BIN` 244 item & 117 tech names + 249 chests, `GAME2/MC_WRITE.BIN` 26 chapter titles, all 8 `GAME1/KAZ_ROM.BIN` Era Overworlds, all 496 `DATA/SUBMAP.DAT` room floorplans, and all 19 lossless WebP ROM icons (`addresses.test.ts`, `map.test.ts`).

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals & Relics: Leader HP/MP/Lv, Gold (`0x80020C53`), Silver Points (`0x8001005F`), Key Items/Rocks (`0x80020400`) & Chest bitfield (`0x80010001`) | TAS (poked) | `2026-12-13`, BizHawk 2.10 (`verify/chrono-trigger-new-game.steps` + `verify/chrono-trigger-hud.pokes`): unpoked Crono `Lv 1 HP 70/70 MP 8/8`, `400 G`, `0` chests at `5400..12450`; poked `HP 55/70`, `7777 G`, `120` Silver Points, `Pendant` (`0xD6`), `C. Trigger` (`0xD9`), `Gold Rock` (`0xB2`) & `Chest #0` (`0x01`) decoded at `12560` & `12950` | `source.test.ts`, `addresses.test.ts` |
| Phase: BIOS/boot (`loading`), `OP.STR` / Pendulum Title / File Select / Name Entry (`title`), Field & Overworld (`in_stage`), Party Menu (`paused`) | attract | `2026-12-13`, BizHawk 2.10 `121..1200` (`loading`), `1950..4250` (`0x0A` / `0x09` / `0x0C` / `0x08` `mapId == 0` -> `title`), `5400` (`0x06` `KAZ.BIN` -> `in_stage`), `11120..12560` (`0x04` `KOK.BIN` -> `in_stage`), and `12950` (`0x08` `MENU.BIN` `master == 1` -> `paused`) | `source.test.ts` |
| Field & Overworld Coordinates: `KOK.BIN` 32-slot `8.8` sub-tile player & NPC positions/facing + `KAZ.BIN` 1000 A.D. Overworld pixel tracking | attract | `2026-12-13`, BizHawk 2.10 `5400` (`1000-ad` `0x1F0`), `11120..11310` (`cronos-house` `0x002` Bedroom: south, west, south, east, position and heading following), and `12450` (`0x001` 1F, facing east, + Mom/Cat NPC dots) | `source.test.ts`, `map.test.ts` |
| Map, Chapter Labels & Icons: 8 Era Overworlds, 38 Field locations (`496` rooms, `249` chests, `814` exits), 26 Chapter labels & 19 WebP icons | not checked | ROM extraction & QuickJS sandbox checks against `SLUS-01363.12d8bb23` (`48` assets pass `isValidAssetOutput`) | `map.test.ts`, `addresses.test.ts`, `assets.sandbox.test.ts` |
| Endgame endgame quest bits, parked Epoch marker & Mode-7 Game Over (`mode7 == 7 \| 8`) | not checked | Retail `KOK.BIN` / `KAZ.BIN` / `MINIGAME.BIN` disassembly and synthetic RAM unit tests | `addresses.test.ts`, `source.test.ts` |

**What a PC run would settle:**
- **Time Gate transition (`WARP.BIN`), Active Battle (`BTL.BIN`), and Sealed Chests**: step onto Lucca's Telepod at Leene Square on the PC to cross through `WARP.BIN` into 600 A.D. Truce Canyon (`0x070`), fight an Imp battle (`0x8009FC00 == 0x07`), and open Truce Canyon's `Tonic` and `PowerGlove` chests to watch their floorplan pins auto-hide live.
- **Epoch flight & endgame side quests**: load a late-game save on the PC to confirm the parked Epoch actor dot across Era Overworlds and Gaspar's endgame sidequest checkmarks.
