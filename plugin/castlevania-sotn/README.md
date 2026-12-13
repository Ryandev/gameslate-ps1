---
gameId: castlevania-sotn
title: "Castlevania: Symphony of the Night"
builds:
  - id: SLUS-00067.f9c90ea5
    label: US Disc (SLUS_000.67)
    verification: tas_verified
map:
  status: done
  assetSource: local_rom
  geometry: vector_surfaces
  layers: mode_switched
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
  vitals: [hp, mp, hearts, level, str, con, int, lck, attRight, attLeft, def, familiarLevel, roomsExplored, mapCoveragePct, gold, kills, playtimeMs]
  inventory:
    items: full
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: true
    collectibles: true
  reference: [spells_commands, movement_gates, richter_moves, castle_zones_ref]
  timelines: false
  ai:
    stateFacts: true
    chips: true
    curatedHints: false
    wayfindNudges: true
---

# Castlevania: Symphony of the Night

## Builds & Asset Extraction

- **Supported Build (`SLUS-00067.f9c90ea5`)**: North American PlayStation release (`SLUS_000.67;1`, 563,200 bytes, SHA-1 `54828d4e…`), verified against TASVideos publication `6684M` (`despoa,forgonemoos-castlevaniasotn-richter_allbosses.bk2`) on BizHawk 2.10 (`Nymashock`, `SCPH-5501` BIOS) (`verification: tas_verified`).
  - Decomp search (`2026-12-12`): found `Xeeynamo/sotn-decomp` (`AGPL-3.0`); zero code was copied or ported, and only uncopyrightable PS1 RAM symbol addresses, struct `offsetof`/`sizeof` layouts (`tools/sotn-addresses.json` `clang-18` probe), and retail binary formats were checked.
- **Asset Extraction (`gameslate extract-assets castlevania-sotn`)**: Reads uncompressed binary tables and 4bpp graphics from `DRA.BIN`, `F_MAP.BIN`, `BIN/F_GAME.BIN`, and all `ST/<STAGE>/<STAGE>.BIN` overlays inside QuickJS to extract:
  - All **30 Relic icons**, all **9 Sub-Weapon HUD icons**, and **10 key progression & Alucard heirloom equipment icons** (`49` lossless `64x64` WebP icons).
  - Interconnected architectural 2D collision floorplans (`16x16` solid floors/walls/slopes, one-way platforms, water pools, spikes & mist grates) across all **32 playable Normal Castle, Inverted Castle, Warp, Nightmare, and Prologue zones**, paired with **Full `64x64` Normal Castle and Inverted Castle overview layers** from `F_MAP.BIN` in the same continuous Castle coordinate space.

## Map

- **Geometry & Layers**: Mode-switched two-layer Metroidvania maps (`mode_switched`): every Castle zone defaults to a high-detail interconnected Zone Architectural Floorplan (`ST/<STAGE>/<STAGE>.BIN` foreground collision tiles, Save Rooms in crimson, Warp Rooms in amber) and lets the player switch anytime to the full `64x64` Normal or Inverted Castle blueprint (`F_MAP.BIN`).
- **Live Entities**: Alucard's and Richter's continuous Castle pixel position (`g_Tilemap.left * 256 + g_PlayerX`, `g_Tilemap.top * 256 + g_PlayerY`), horizontal facing (`90°` East / `270°` West), active stage room index (`0..63`), live damageable enemies & bosses (`g_Entities[64..255]` labelled directly from `g_EnemyDefs` in RAM, e.g. `Warg`, `Bloody Zombie`, `Axe Knight`, `Spittle Bone`), and active item/pickup drops.
- **Pins**: Auto-hiding Relic pins (`collectedBy: { has: relicId }` with exact `objLayoutHorizontal` orb coordinates), auto-hiding Boss & Story event pins (`collectedBy: { flag: ta_<id> }`), Save Rooms, Warp Rooms, inter-zone exits (`DRA.BIN` `RoomTeleport[]`), custom notes, and walkthrough/item-guide wayfinding pins.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters**: Live HP/maxHP, MP/maxMP, Hearts/maxHearts, Level (`1..99`), EXP, Gold, effective `STR`/`CON`/`INT`/`LCK`, Right/Left Hand `ATT`, `DEF`, active Familiar Level, Rooms Explored (`0..1890`), Castle Coverage percentage (`0..200%`), Bosses Defeated, Total Kills, active room enemy count, and Play Time (`g_Status` @ `0x80097964`). Supports both `alucard` and `richter` playable variants.
- **Relics, Sub-Weapons & Key Gear**: All 28 obtainable Relics (`Form, Movement & Ability`, `Familiar Cards`, and `5 Relics of Vlad`), active Sub-Weapon (`pick: 'one'` across all 9 Sub-Weapons), and 10 key progression & heirloom items (`Gold Ring`, `Silver Ring`, `Holy Glasses`, `Spike Breaker`, `Alucard Sword`, `Alucard Shield`, `Alucard Mail`, `Dragon Helm`, `Twilight Cloak`, `Shield Rod`), each wired to tap-to-open `itemGuide` locations and map pins.
- **Walkthrough, Missions & Collectibles**: 5-chapter spoiler-light `walkthrough` from the prologue (Richter, 1792) through *Holy Glasses* and *Reverse Castle Center*, 22 Main Story & 6 Optional Boss missions tracked via `g_Settings.timeAttackRecords` (`0x8003CA28`), and 3 Collectible checklists (`28 Castle Relics`, `5 Relics of Vlad`, `8 Alucard Spells`).
- **Reference & AI**: Alucard Spells directional input table (`sequence` glyphs + MP cost + learned cross-off), Metroidvania Gate & Inverted Castle unlock guide, Richter secret movement inputs, nocturnal castle `psxTheme`, low-HP status strip, live state facts (including Bat/Wolf/Mist transformations and Poison/Curse/Stone ailments), and situational prompt chips.

## Limitations

- **Not tracked:** common consumable food/potions and non-key weapons/armors outside the 10 progression rings, glasses, and Alucard heirlooms are not shown as individual Inventory grid slots.
- **Not shown:** individual Life Max-Up and Heart Max-Up vessel rooms are not pinned separately on the zone maps (Relics, Bosses, Save Rooms, Warp Rooms, and Zone Exits are pinned).
- **Can be wrong:** Alucard-only RPG counters (`MP`, `Level`, `STR`/`CON`/`INT`/`LCK`, `Relics`, `Spells`, `Gold Ring`/`Silver Ring`/`Holy Glasses`) come from `clang-18` struct layout probes (`addresses.test.ts`), retail `DRA.BIN` checks, and unit tests because TASVideos `6684M` is a Richter Belmont all-bosses run.
- **Not supported:** Japanese (`SLPM-86023`), European PAL (`SLES-00524`), and Sega Saturn releases.

## Verification

- **Verified (`2026-12-12`, `SLUS-00067.f9c90ea5`)**:
  - **BizHawk 2.10 TAS Replay (`6684M`, `despoa,forgonemoos-castlevaniasotn-richter_allbosses.bk2`, `Nymashock`, `SCPH-5501`, disc SHA-1 `E3396BC5`)**: replayed 18,000 frames across PS1 BIOS/Konami boot (`000400`, `loading`), `ST/SEL` File Select (`002000`, `title`), Castle Entrance Warg hall (`002800..003600`, `in_stage`, `castle-entrance`, `HP 50/50`, `30 Hearts`, live `Warg` enemy dots), Alchemy Laboratory (`005000..007000`, `alchemy-laboratory`, `37 Hearts` matching HUD, `90°` East Blade Dash facing live `Axe knight` and `Spittle bone`), Marble Gallery (`009500`, `marble-gallery`, `99 Hearts`, `Holy Water`), Olrox's Quarters outer roof (`012000..015000`, `olroxs-quarters`, `66 Hearts` and `Holy Water` matching HUD, `270°` West), and Royal Chapel bell-tower stairs (`018000`, `royal-chapel`, `83 Hearts`, `144` rooms explored).
  - **Disc extraction & `clang-18` MIPS32 struct probes**: verified all 26 global symbol addresses and 33 struct field offsets/sizes (`PlayerStatus = 0x334`, `Entity = 0xBC`, `Tilemap = 0x54`, `Equipment = 0x34`, `Accessory = 0x20`, `RelicDesc = 0x10`), all 30 `DRA.BIN` Relic definitions, all 49 WebP icons, both `64x64` Castle overviews, and all 32 Zone architectural floorplans (`addresses.test.ts`, `map.test.ts`).

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals & Sub-Weapon: HP / Max HP, Hearts (`30 -> 37 -> 99 -> 66 -> 83`), Rooms Explored (`5 -> 144`) & Holy Water | TAS | `2026-12-12`, BizHawk 2.10 `6684M`: `007000` HUD green `37` Hearts & full HP bar (`50/50`); `015000` HUD `66` Hearts + Holy Water flask (`subwpn_holy_water`); `018000` `83` Hearts & `144` rooms | `source.test.ts`, `addresses.test.ts` |
| Phase & Variant: BIOS boot (`loading`), File Select (`title`), Richter gameplay (`in_stage`, `variant: richter`) & attract demo filter | TAS | `2026-12-12`, BizHawk 2.10 `6684M`: `000400` (`loading` before `g_api.equipDefs` init), `002000` (`ST/SEL` Memory Card check -> `title`), `002800..018000` (`in_stage`, `variant: richter`) | `source.test.ts` |
| Location, Map Coordinates, Facing & Live Enemy Dots (`Warg`, `Bloody zombie`, `Axe knight`) | TAS | `2026-12-12`, BizHawk 2.10 `6684M`: `002800` `castle-entrance` (`Warg`), `005000..007000` `alchemy-laboratory` (`90°` East facing `Axe knight` & `Spittle bone` via `0xFF`-terminated `g_EnemyDefs` decode), `009500` `marble-gallery`, `015000` `olroxs-quarters` (`270°` West), `018000` `royal-chapel` | `source.test.ts`, `map.test.ts` |
| Map & Icons: all 32 Zone collision floorplans, Normal & Inverted `64x64` overviews, auto-hide pins & 49 ROM icons | not checked | ROM extraction & QuickJS sandbox checks against `SLUS-00067.f9c90ea5` (`32` zones + `2` castle overviews + `49` lossless WebP icons pass `isValidAssetOutput`) | `map.test.ts`, `assets.sandbox.test.ts` |
| Alucard RPG Stats, Relics (`0..29`), Spells (`0..7`), Key Rings/Heirlooms & Subscreen Pause/Map phases | not checked | `clang-18` MIPS32 struct probes (`tools/sotn-addresses.json`), retail `DRA.BIN` item/relic table verification, and synthetic RAM unit tests (`6684M` plays Richter mode) | `addresses.test.ts`, `source.test.ts` |

**What a PC run would settle:**
- **Alucard Relics, Spells & Pause/Map screens**: start an Alucard save on the PC, collect *Cube of Zoe*, open the `START` Equip/Relics menu and `SELECT` Castle Map screen, and confirm `paused` / `inMapScreen` and Relic auto-hide pins update live.
- **Inverted Castle transition**: enter an Inverted Castle save (`g_StageId >= 0x20`) on the PC and verify live player projection across both the Inverted Zone architecture layer and the `64x64` Inverted Castle overview layer.
