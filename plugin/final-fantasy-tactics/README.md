---
gameId: final-fantasy-tactics
title: Final Fantasy Tactics
builds:
  - id: SCUS-94221.62bf6c0a
    label: US Disc (SCUS_942.21)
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
    enemies: dots
    npcs: dots
    rivalsOrPlayers: none
  pins:
    exits: true
    collectiblesOrItems: true
    objectives: true
    pointsOfInterest: true
    autoHideCollected: false
    customNotes: true
    wayfinding: true
panels:
  vitals: [hp, mp, ct, chapter, storyProgress, ramzaLevel, ramzaExp, ramzaBrave, ramzaFaith, pa, ma, speed, partySize, guestsInCompany, highestLevel, unlockedJobs, alliesDeployed, enemiesRemaining, zodiacStones, scripturesAndNovels, rareTreasures, unexploredLands, gil, injured, casualties, playtimeMs]
  inventory:
    items: partial
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: true
    collectibles: true
  reference: [job_unlock_tree, zodiac_compatibility, brave_faith_move_find, ivalice_gazetteer]
  timelines: false
  ai:
    stateFacts: true
    chips: true
    curatedHints: false
    wayfindNudges: true
---

# Final Fantasy Tactics

## Builds & Asset Extraction

- **Supported Build (`SCUS-94221.62bf6c0a`)**: North American PlayStation release (`SCUS_942.21;1`, 356,352 bytes, data track SHA-1 `2b5d4db3…`), verified from power-on in BizHawk 2.10 (`Nymashock`, `SCPH-5501` BIOS) (`verification: live_route`).
  - Decomp search (`2026-12-12`): found `adamrt/fft_decomp` (no open-source license); zero code or headers were copied, and every address, overlay magic word, binary table offset, and text/terrain layout was verified clean-room against retail `SCUS_942.21`, `OPEN/OPEN.BIN`, `BATTLE.BIN`, `WORLD/WLDCORE.BIN`, `WORLD/WORLD.BIN`, `WORLD/WLDPIC.BIN`, `EVENT/ITEM.BIN`, and `MAP/MAP*.GNS`.
- **Asset Extraction (`gameslate extract-assets final-fantasy-tactics`)**: Reads uncompressed PS1 TIMs, item tables, world route tables, and GNS tactical mesh resources directly inside QuickJS to extract:
  - **32 lossless WebP ROM icons**: all **13 Zodiac Stones**, **Germonik Scriptures**, and **4 Playable Sound Novels** from `WORLD/WLDPIC.BIN` 8bpp PS1 TIMs (`64x64`), plus **14 Legendary Weapons, Shields & Relics** (`Excalibur`, `Chaos Blade`, `Chirijiraden`, `Save the Queen`, `Nagrarock`, `Materia Blade`, `Ragnarok`, `Defender`, `Yoichi Bow`, `Blast Gun`, `Escutcheon II`, `Javelin II`, `Maximillian`, `Genji Armor`) from `EVENT/ITEM.BIN` + `SCUS_942.21` (`0x536B8`).
  - **The Full Ivalice World Map** (`ivalice-world-map`): all **43 World Map locations** and **48 multi-waypoint overland trade & travel routes** extracted from `WORLD/WLDCORE.BIN` (`0x2DDFC` & `0x2E008`).
  - **All 119 Tactical Battlefield Floorplans** (`MAP/MAP001..119.GNS` -> `.MESH` -> `map_terrain_resource_t`): elevation-shaded, surface-typed 2D isometric-grid tactical floorplans across every Castle, Town, Wilderness, Dungeon, and Deep Dungeon arena in Ivalice (handling `0x2E`, `0x2F`, and `0x30` primary mesh resource records).

## Map

- **Geometry & Layers**: Per-arena tactical terrain grids (`per_room` keyed by `roomId = battleMapId` `1..119`) across all 43 battlefield locations (including multi-arena complexes like Orbonne Monastery `MAP056`/`060`/`061`/`062`/`063`, Lionel Castle, Riovanes Castle, Murond Death City, and all 10 Deep Dungeon floors), plus the dedicated `ivalice-world-map` overland route map whenever `WORLD/WLDCORE.BIN` is active.
- **Live Entities**: Ramza's (or active ally leader's) battlefield grid tile `(gridX, gridY)` and 4-way cardinal facing (`0: South -> 180°`, `1: West -> 270°`, `2: North -> 0°`, `3: East -> 90°`), live friendly & Guest units (`Agrias`, `Gafgarion`, `Delita`, `Mustadio`, `Orlandu`, etc.) as `npcs` dots with decoded name/job/HP, crystallized units & battle treasure chests, live hostile units as `enemies` dots with decoded name/job/HP, and live World Map cursor / travel interpolation coordinates on `WLDCORE.BIN`.
- **Pins**: Categorized Castle, Town, Story Site, Dungeon, and Wilderness pins across all 43 Ivalice nodes, corner orientation pins on tactical battle grids, custom notes, and walkthrough / item-guide wayfinding pins.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters**: Active Battle Leader HP/maxHP, MP/maxMP, Charge Time (`CT 0..100`), Physical Attack (`PA`), Magic Attack (`MA`), `Speed`, Allies Deployed, Hostiles Remaining, Chapter (`1..4`), Story Step (`0..53`), Ramza Level/EXP/Brave/Faith, Unlocked Generic Jobs (`2..20`), Company Roster size (`1..16`), Guests Joined (`0..4`), Highest Unit Level, Zodiac Stones (`0..13`), Scriptures & Sound Novels (`0..5`), Proposition Treasures (`0..27`), Unexplored Lands (`0..16`), Gil (`0x800577CC`), Total K.O.s, Casualties, and Play Time (`0x800459B8`).
- **Zodiac Stones, Chronicles & Legendary Arms**: All **13 Zodiac Stones**, **5 Brave Story Chronicles & Sound Novels** (`0x80057970` bitfield), and **14 Legendary Weapons/Shields/Armors** (scanned across both the 256-item stock `0x800596E0` and equipped slots on all 20 party/guest units and active battle units), each linked to `itemGuide` locations and map wayfinding.
- **Walkthrough, Missions & Collectibles**: 4-chapter `walkthrough` (Chapter 1 through Chapter 4, including Riovanes save warnings), 19 Main Story milestones + 6 Chapter 4 Side Quests (*Beowulf & Reis*, *Nelveska Temple*, *Cloud & Materia Blade*, *Deep Dungeon / Elidibs*, *16 Unexplored Lands*, *4 Sound Novels*), and 3 Collectible checklists.
- **Reference & AI**: 20-Job Ivalice career unlock tree with live `done` cross-off for Ramza's unlocked jobs, Zodiac Sign compatibility rules, Brave/Faith/Move-Find Item mechanics, 43-node Ivalice gazetteer, heraldic burgundy & Zodiac gold `psxTheme`, low-HP status strip, live state facts, and situational prompt chips.

## Limitations

- **Not tracked:** common shop consumables and standard store-bought weapons/armors outside the 14 Legendary Arms, 13 Zodiac Stones, and 5 Brave Story Chronicles/Novels are not shown in the Inventory slot grids.
- **Not shown:** buried *Move-Find Item* tile coordinates are not pinned individually on the 119 battlefield grids.
- **Can be wrong:** `WORLD/WLDCORE.BIN` World Map cursor/Formation submenu transitions, Chapter 4 sidequest bitfields, and Ramza 3-turn crystal Game Over (`0x190`/`0x194`) come from retail overlay disassembly and unit tests (`source.test.ts`), as the power-on New Game verification route covers boot, Title/Name/Birthday setup, Orbonne Chapel (`MAP062`), and the opening Orbonne Monastery Exterior tactical battle (`MAP056`).
- **Not supported:** Japanese (`SLPS-00770`) and PSP *War of the Lions* releases.

## Verification

- **Verified (`2026-12-13`, `SCUS-94221.62bf6c0a`)**:
  - **BizHawk 2.10 (`Nymashock`, `SCPH-5501`, disc hash `71E001DD`)**: driven from power-on via `verify/final-fantasy-tactics-new-game.steps` + `verify/final-fantasy-tactics-hud.pokes` across BIOS / CD boot (`001400`, `loading`), `OPEN/OPEN.BIN` Title / Alazlam Prologue / Name Entry (`021375`, `"Ramza"` confirmed via `END`) / Birthday (`022007`, `January 1`) / Opening Credits (`003200..031000`, `title`), and `BATTLE.BIN` Orbonne Monastery Chapel (`036500..040800`, `orbonne-monastery`, `MAP062` `14x10`, decoding Ramza `HP 51/51` on its tile facing `90°` East, 5 allied/guest units `Ovelia`, `Simon`, `Agrias`, `Gafgarion`, `Rad`, and 2 South-facing `180°` hostile Knights, with unpoked `2000` Gil), plus poked `7777` Gil (`0x800577CC`) and `stone_aries` + `treasure_germonik` (`0x80057974 = 0x09`) at `041600`.
  - **Disc extraction & binary verification**: verified all overlay magic signatures, all 43 `WLDCORE.BIN` Ivalice coordinates and 48 overland routes, all 119 `MAP/MAP*.GNS` tactical terrain grids, and all 32 lossless WebP ROM icons (`addresses.test.ts`, `map.test.ts`).

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals & Collectibles: Gil (`0x800577CC`), Aries Zodiac Stone & Germonik Scriptures (`0x80057974`) | TAS (poked) | `2026-12-13`, BizHawk 2.10 (`verify/final-fantasy-tactics-new-game.steps` + `verify/final-fantasy-tactics-hud.pokes`): unpoked `2000` initial Gil & `0` Zodiac Stones at `36500..40800`; poked `7777` Gil + `0x09` at `0x80057974` (`stone_aries`, `treasure_germonik`) decoded at `41600` | `source.test.ts`, `addresses.test.ts` |
| Phase: BIOS/CD boot (`loading`), `OPEN.BIN` Title / Prologue / Name (`"Ramza"`) & Birthday setup (`title`), `BATTLE.BIN` Orbonne (`cutscene`) | attract | `2026-12-13`, BizHawk 2.10 `1400` (`loading`), `3200..31000` (`OPEN.BIN` `0x8006F278` -> `title`, Name Entry `"Ramza"` at `21375`, Birthday `January 1` at `22007`), and `36500..41600` (`BATTLE.BIN` `0x80068888`, `battleState == 52` -> `cutscene` on `MAP062`) | `source.test.ts` |
| Tactical Battlefield Units: Ramza, Guest & Hostile grid positions, decoded names, HP & cardinal facing (`g_battle_units` @ `0x801908CC`) | attract | `2026-12-13`, BizHawk 2.10 `36500..41600` (`orbonne-monastery`, `MAP062` `14x10`): Ramza `HP 51/51` on its tile (`90°` East), Guests `Ovelia 42/42`, `Simon 31/31`, `Agrias 63/63`, `Gafgarion 66/66`, `Rad 43/43`, and 2 hostile Knights at `(5, 0)` & `(6, 0)` (`180°` South) | `source.test.ts`, `map.test.ts` |
| Map & Icons: Ivalice World Map (`43` nodes, `48` routes), all `119` GNS tactical terrain grids & `32` WebP ROM icons | not checked | ROM extraction & QuickJS sandbox checks against `SCUS-94221.62bf6c0a` (`44` locations, `119` terrain layers, `32` lossless WebP icons pass `isValidAssetOutput`) | `map.test.ts`, `addresses.test.ts`, `assets.sandbox.test.ts` |
| World Map (`WLDCORE.BIN`), Formation/Shop submenus, Deployment & Game Over flags | not checked | Retail `WLDCORE.BIN` / `WORLD.BIN` / `BATTLE.BIN` binary verification and synthetic RAM unit tests (power-on route stops in Orbonne Monastery prologue before Chapter 1 Gariland World Map) | `addresses.test.ts`, `source.test.ts` |

**What a PC run would settle:**
- **Chapter 1 Ivalice World Map & Formation/Shop submenus**: clear Gariland Magic City on the PC to enter `WLDCORE.BIN`, move across Mandalia Plains to Igros Castle, open Formation and Outfitters, and confirm World Map cursor interpolation and `paused` submenu transitions live.
- **Deployment screen & Chapter progression**: start a Chapter 1 battle with manual unit placement on the PC and confirm `onDeployment` (`paused`) transitions cleanly into `in_stage` when combat begins.
