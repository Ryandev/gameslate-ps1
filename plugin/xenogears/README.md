---
gameId: xenogears
title: Xenogears
builds:
  - id: SLUS-00664.25adc86e
    label: US Disc 1 (SLUS_006.64)
    verification: attract_only
  - id: SLUS-00669.f566b6af
    label: US Disc 2 (SLUS_006.69)
    verification: unit_only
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
    objectives: false
    pointsOfInterest: true
    autoHideCollected: true
    customNotes: true
    wayfinding: true
panels:
  vitals: [hp, ep, level, atk, def, agi, eth, ethDef, gearHp, gearFuel, gold, disc, chapter, storyProgress, heroesRecruited, gearsUnlocked, keyItemsHeld, rareEquipHeld, deathblowsLearned, playtimeMs]
  inventory:
    items: partial
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: true
    collectibles: true
  reference: [deathblow_system, gear_tuning, anima_omnigears, missables_checklist, backstory, story_so_far, people, how_to_play]
  timelines: false
  ai:
    stateFacts: true
    chips: true
    curatedHints: false
    wayfindNudges: true
---

# Xenogears

## Builds & Asset Extraction

- **Supported Builds (`SLUS-00664.25adc86e` & `SLUS-00669.f566b6af`)**: North American 2-disc PlayStation release. Both executables share a unified PS1 KSEG0 RAM layout across `0x80018080..0x801FFFFF`, differing only in their boot FAT cache and `discNumber` (`u16` at `0x8001807C`).
  - `SLUS-00664.25adc86e` (US Disc 1): data-track SHA-1 `12db8ccb93516c391630f046a143762337cc21f4` from `gameslate drive sha1` (`2026-12-13`).
  - `SLUS-00669.f566b6af` (US Disc 2): data-track SHA-1 `0a4c56e6c64db11f8eada43545c2af08e948665c` from `gameslate drive sha1` (`2026-12-13`).
  - Struct, LZSS, hidden `LBA 0x18 / 0x28` filesystem, and 3D walkmesh/worldmap formats were derived from `yaz0r/Noah` (MIT License, `Copyright (c) 2024 Noah authors`, listed in `THIRD_PARTY_NOTICES.md`) and verified against retail `SLUS_006.64`, `SLUS_006.69`, and `field.ovl`. Non-MIT debug room strings (`fieldNames.cpp`) were excluded.
- **Asset Extraction (`gameslate extract-assets xenogears`)**: Extracts all visual and structural assets locally inside QuickJS from Disc 1 alone, Disc 2 alone, or both discs together:
  - **28 lossless WebP ROM icons**: all **11 `48x48` 8bpp Character Status Portraits** (`Dir 0x10 File 1 sub[4]`, including Sword Citan & Adult Emeralda), **11 `24x24` 8bpp Mini-Portraits** (`sub[1][18..28]`), **4 Menu & Zohar Emblem TIMs** (`sub[1][0,1,2,31]`), and **2 Field Compass Ring/Rose TIMs** (`Dir 4 File 167`).
  - **68 Scenario Chapter Titles (`chapters` `labels` asset)**: decoded locally on the player's PC from `Dir 0x11 File 1`'s `354` Full-Width Shift-JIS save-block chapter strings (committed fallback titles are numbered `Chapter 1`..`Chapter 68`).
  - **World of Xenogears Map (`ignis-world-map`)**: `104 x 96` radar terrain contours (`Dir 0x24 File 46 sub[6]`) projected into `[wx, 0, -wz]` (`32768 x 32768` world units) and pinned with named towns, sanctuaries, dungeons, Anima Relics, and Deus across all 9 World Map progression configurations (`Dir 0x24 Files 44..132`).
  - **All 729 Playable 3D Field Walkmesh Floorplans (`Dir 4`, `0..729` minus `490` Title Screen)**: decompressed `sWalkMeshBundle` walkable/jump-ledge triangle meshes and boundary wall edges across 31 regional locations, pinned with **doorway & World Map exits** (`fieldTriggerData` quads + `OP 0x98/0x47/0x12/0x56`), **75 Memory Cube Save Points** (`OPX 0x99 0x01` + `OPX 0x55/0x57`), and **auto-hiding Treasure Chests** (`OP 0x8C/0x8F` labeled dynamically from `Dir 0x11 File 5` item tables, with `collectedBy` bound to `flagSets.fieldVars` via `OP 0x3A`, `OP 0xFB`, `OPX 0x0A`, and `act[0]` macro chest slots).

## Map

- **Geometry & Layers**: Per-room 2D vector floorplans (`per_room` keyed by `roomId = fieldMapNumber` `0..729`) plus the full-world `ignis-world-map`, oriented North-up (`+X` East, `+Z` North).
- **Live Entities**: Controlled 3D Field actor position (`sFieldScriptEntity + 0x20..0x28`, `vx >> 16`) and 4096-step 2D sprite facing yaw (`sFieldScriptEntity + 0x108`: `3072: North -> 0°`, `0: East -> 90°`, `1024: South -> 180°`, `2048: West -> 270°`), live visible 2D party companion & NPC sprites (`(eFlags & 0x60) === 0x40 && (scriptFlags4 & 0x800) === 0`) as `npcs` dots, and live World Map foot/Gear/Yggdrasil radar coordinates (`0x8009D55C..0x8009D564`).
- **Pins**: Auto-hiding treasure chest pins, Memory Cube save-point pins, inter-room and World Map doorway exit pins, custom notes, and cross-location wayfinding links.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters** (read by the decoder but shipped untracked until their runs: Verification, "Untracked"): Active Party Leader Level, HP/maxHP, EP/maxEP, Attack, Defense, Agility, Ether, Ether Defense, Lead Gear HP/maxHP & Fuel/maxFuel (automatically promoted into the status strip when mounted in a Gear!), Gold (`0x8006EF58`), Disc (`1..2`), Scenario Progress (`0..353`) & Chapter (`1..68`), Recruited Heroes (`1..9`), Hangar Gears & Omnigears (`0..15`), Key Items Held (`0..33`), Signature Accessories & Ultimate Gear Parts (`0..16`), Total Deathblows Learned, and Play Time (`0x80059370..0x80059484`).
- **Heroes, Gears, Key Items & Parts** (untracked likewise): All **9 Playable Heroes** (`0x8006F364`), **15 Playable Gears & Omnigears** (`Weltall`, `Weltall-2`, `Vierge`, `Heimdal`, `Brigandier`, `Renmazuo`, `Stier`, `Giant Chu-Chu`, `Seibzehn`, `Crescens`, `El-Andvari`, `El-Fenrir`, `El-Renmazuo`, `El-Stier`, `Xenogears` gated by `partyFrameMask` `0x8006F366`), **33 Key Items** (`0x4C..0x6C`), and **16 Signature Accessories & Gear Parts** (`Speed Shoes`, `EtherDoubler`, `Jr. Dolls`, `Mermaid Ring`, `Combo Star`, `MomentoChain`, `Frame HP90`, `DeathBlower 1–3`, `GNRS50`, `X Charger`).
- **Walkthrough, Missions & Reference**: 6-act `walkthrough` covering Disc 1 & Disc 2, all 68 Main Story chapters + 6 major Side Quests, 4 Collectible checklists (each row named for the thing alone, with its Where, Needs and Reward on their own lines, the same as its item details), and 4 Reference sections (*Deathblow Hidden Proficiency & AP Banking*, *Gear Fuel & EtherDoubler Scaling*, *Anima Relics & Omnigears*, *Missables & Badges*), styled in a Zohar amethyst-violet & dark Solaris cockpit `psxTheme`.
- **The manual (Ref, XG-01 to XG-05)**: after the pack's own sections, Ref reads like the game's manual (`manual.ts`, text in `manual-text.ts`): Backstory (who you play, the war on Ignas, Lahan), shown from the start; The Story So Far, Disc 1 in eleven parts, each opening at the first chapter after everything it tells (the scenario value the Missions read, grouped into the disc's 68 chapters); Characters, Fei and Citan from the start, then each person once the chapter after their first scene is reached; How to Play, the PlayStation's buttons, fighting on foot and in Gears (AP, Deathblows and Combos, fuel, Attack Level, Charge and the Booster), Ether, Chi and Arcane, getting around and saving. The scenario value is untracked, so the story's parts and the later people wait for the player's Reveal until a run lifts the `story` group. Who Fei, Elly, Grahf and Wiseman were before, what Citan does for Solaris and what Id is stay out of every string the pack draws (XG-05). The text is ours, from the US manual, BradyGames' guide and the English and Japanese Wikipedia, two agreeing for every fact.

## Limitations

- **Not tracked:** standard shop consumables (`Aquasol`, `Rosesol`, `Omegasol`) and common store-bought weapons/armors are omitted from the Inventory slot grids (though every chest carrying them still renders its decoded item name on the room floorplan).
- **Not tracked:** until a run backs them, every counter, the inventory, the field variables and most flags (the table under Verification). The decoder reads them (from `yaz0r/Noah` and the overlay disassembly, which are leads, not sources), but the state leaves them out, so the app shows them as not tracked rather than as 0 or missing.
- **Not shown:** Deathblows Learned on Items open no checklist of what's left (design rule 12): the learned bits are a lead no run has shown, so the count itself is untracked and a list would tick from a guess (`plugin/live.test.ts` names it; the list only shrinks). A decomp could settle it: Verification, "Untracked".
- **Not shown:** Gears, key items, accessories and Gear parts have no picture: the asset code builds no Gear or item picture from the disc, so their slots and rows show the app's "?" frame rather than a pilot's portrait or a menu emblem standing in (one thing, one picture).
- **Not shown:** 29 heroes', Gears' and items' Where lines (Emeralda, El-Andvari, Xenogears, 11 key items, 15 of the 16 accessories and Gear parts) are left out: they hedged between places ("A / B", "late-game") and no guide source in this repo says which.
- **Not shown:** Xenogears triggers random turn-based encounters on Field walkmeshes and the World Map rather than spawning visible roaming enemy sprites on the field (`actors.enemies: none`).
- **Not shown:** Disc 2's story: The Story So Far stops at the escape from Solaris. Disc 2 has never been booted in a run, and its story is the game's twists; a later change can add its parts on the same chapter gates.
- **Not shown:** How to Play leaves out two battle buttons only the US manual names: the strong blow (Square, 2 AP) and ending a turn to bank AP (Circle). Neither BradyGames' guide nor our boot recipe gives Square's AP cost or Circle's turn-ending, so the two are left for a second source.
- **Not supported:** Japanese (`SLPS-01160` / `SLPS-01161`) and Square Millennium Collection (`SLPM-86613` / `SLPM-86614`) pressings.

## Verification

- **Verified (`2026-12-13`, `SLUS-00664.25adc86e`, `verification: attract_only`)**:
  - The run's `run.json` records `dataTrackSha1` `12db8ccb93516c391630f046a143762337cc21f4`, the pinned Disc 1 sha1 (every run folder of this build on the dev machine records the same).
  - **No TASVideos movie exists for Xenogears**, and no live PC `verify/*.json` route has run yet (`attract_only` under the PS1 verification rubric). Live PS1 RAM evidence comes from a **self-contained blind power-on boot recipe** (`verify/xenogears-new-game.steps` + `verify/xenogears-hud.pokes` replayed on an idle BizHawk 2.10 `Nymashock` `.bk2` with US BIOS `SCPH-5501`, BizHawk disc hash `7B3D34BE`, snapshot folder `SLUS-00664.25adc86e/9eb880b97e3a-bizhawk-2.10-bios-0555c6fa-poke-3a10cf27`):
    - `000120`, `000600`: SCPH-5501 BIOS & `SLUS_006.64` pre-overlay startup (`phase: 'loading'`, `locationId: 'menus'`).
    - `003400`, `003850`: Title Screen & Title Menu with Continue cursor (`fieldMapNumber == 490` -> `phase: 'title'`, `locationId: 'menus'`).
    - `004800`, `005743`, `009500`, `025000`: Opening Eldridge STR FMV (`movie.ovl == 8`) & Ignas War / Lahan prologue cinematics (`g_menuDisabled == 1` -> `phase: 'cutscene'`).
    - `018503`: Scripted Weltall prologue Gear battle (`battle.ovl == 6` -> `phase: 'in_stage'`, `flags.inBattle: true`).
    - `025450`, `025580`, `025680`, `025950`: Free 3D walkmesh movement across Fei's Painting Studio (`Field 14`, `lahan-village`, `phase: 'in_stage'`, Dan `npc_10` shown), with Fei walking east, then turning through three headings and back west (all 4 points verified inside Field 14's extracted walkmesh triangles and matching the on-screen compass).
    - `026750`, `026850`: In-game PS1 Main Menu (`Square` -> `inMenuCleared == 0 && menuOverlayGuard != 0` -> `phase: 'paused'`), where `screen.png` visibly renders `LV 1 Fei`, poked `HP 35/50`, `EP 10/10`, poked `7777 G`, and `000:07:07` -> `000:07:09` Play Time.
  - **Disc extraction & binary verification**: verified both retail US Disc 1 (`SLUS-00664.25adc86e`) and US Disc 2 (`SLUS-00669.f566b6af`) resident headers, 68 chapter runs, item tables, 28 lossless WebP ROM icons, World Map radar terrain & entrances, and 729 Field walkmesh floorplans (`addresses.test.ts`, `map.test.ts`).

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals & Play Time: Leader Name (`0x8006D634`), Level, HP/maxHP, EP/maxEP (`0x8006D8A0`), Gold (`0x8006EF58`) & Play Time (`0x80059370..0x80059484`) | attract | `2026-12-13`, BizHawk 2.10 blind boot recipe (`9eb880b97e3a-…-poke-3a10cf27`): unpoked `LV 1 Fei HP 50/50 EP 10/10`, `100 G` in `025450..026300`; poked `HP 35/50` and `7777 G` + live clock `000:07:07` -> `000:07:09` rendered on screen in `026750/screen.png` & `026850/screen.png`. Two screens, one character: shipped untracked (`vitals`, `gold`, `playtime`, Untracked below) | `source.test.ts`, `addresses.test.ts` |
| Phase: BIOS/boot (`loading`), Title Screen & Title Menu (`field == 490` -> `title`), STR FMV & Field prologue (`cutscene`), Battle (`in_stage` + `inBattle`), 3D Field (`in_stage`), Main Menu (`paused`) | attract | `2026-12-13`, BizHawk 2.10 blind boot recipe across `000120..000600` (`loading`), `003400..003850` (`title`), `004800..005743` & `025000` (`cutscene`), `018503` (`battle.ovl == 6`), `025450..026300` (`field.ovl == 4` -> `in_stage`), and `026750..026850` (`paused`) | `source.test.ts` |
| 3D Field Coordinates, Heading & Actors: `sFieldScriptEntity` 16.16 fixed-point player position, `+0x108` 2D sprite compass heading & visible 2D NPC sprite filtering | attract | `2026-12-13`, BizHawk 2.10 in Fei's Studio (`Field 14`, `025450..025950`): Fei walking east, then back west, turning through four headings, inside Field 14's walkmesh with Dan `npc_10` shown while excluding hidden party slots `act[2..8]` | `source.test.ts`, `map.test.ts` |
| Ref: the manual (Backstory, The Story So Far, Characters, How to Play) | written text | XG-01 to XG-05; each story part and later person opens at a chapter of the scenario value (untracked, so they wait for the Reveal); the chapters' order and first values from the disc's save-block titles; the buttons read by eye from the US manual's control pages, each with BradyGames' guide or the boot recipe | `manual.test.ts` |
| Map, Chapter Labels & Icons: World Map, 31 Field regions (`729` rooms, `75` Memory Cubes, doorway exits & auto-hiding chests), 68 Chapter labels & 28 WebP icons | not checked | ROM extraction & QuickJS sandbox checks against retail US CD1 (`SLUS-00664.25adc86e`) & US CD2 (`SLUS-00669.f566b6af`) (`34` assets pass `isValidAssetOutput`) | `map.test.ts`, `addresses.test.ts`, `assets.sandbox.test.ts` |
| Key Items (`0x8006F65A`), `fieldVars` chest bitfield (`0x8006EF64` / `0x800C3A68`), World Map radar (`0x8009D55C`), Gear hangar `partyFrameMask`, Omnigears & Battle Party Wipe (`0x800C48EA == 0x81`) | not checked | `yaz0r/Noah` MIT struct offsets + retail `SLUS_006.64` / `field.ovl` / `worldmap.ovl` / `battle.ovl` disassembly and synthetic RAM unit tests (Main Menu run stays on top-level Status screen rather than opening Items submenu or World Map). Shipped untracked (Untracked below) | `addresses.test.ts`, `source.test.ts` |

### Untracked

`plugin/xenogears/evidence.ts` lists these groups; `XG_TRACKED` turns one on once its evidence is recorded here, in the same change (`source.test.ts` checks this table lists every group still off). Until then the state leaves the group's fields out. The route: three snapshots whose screen shows the value, one of them a change, and a stride on two instances (`.claude/rules/memory-offsets.md`). Whether a BizHawk boot recipe with pokes counts as a PS1 run is with the maintainer; the runs below are named by what they must show, not by their type.

Decomp search (2026-12-23): `brianblakely/xenogears-ex-machina` (MIT, commit `0bec0a5`) says every program image of both US discs rebuilds byte for byte. It hasn't been built here, so it is a lead until a recorded build matches the discs (`.claude/rules/memory-offsets.md`, "The decomp route"). It names the Deathblow screen's bits: the first 16-bit word of each character's 0x20-byte skill record, thirteen rows, the top bit first, as the decoder reads them. `ladysilverberg/xenogears-decomp` asks that LLMs not use its work: leave it alone.

| Group | Fields left out | Why | What would lift it |
|---|---|---|---|
| `vitals` | `hp`, `maxHp`, `ep`, `maxEp`, `level`, `atk`, `def`, `agi`, `eth`, `ethDef`; companion names and HP on the map | Only two screens show them (`026750`, `026850`), and only Fei's record, so the `0xA4` character stride rests on one instance | A third menu screen with a change (an HP loss or a level up), and a second character's Status screen (Elly, or Citan after he joins) |
| `gold` | `gold` | Two menu screens (`026750` poked `7777 G`, `026850`) | A third screen with a change: a shop purchase or a chest with money |
| `playtime` | `playtimeMs` | Two menu screens (`000:07:07`, `000:07:09`) | A third menu screen at a later time |
| `story` | `storyProgress`, `chapter`, and with them the manual’s story parts and the people met on the way (they wait for the Reveal) | Never shown on screen | Snapshots across three chapter title cards, the value stepping at each |
| `party` | `heroesRecruited`, the heroes in the inventory, `citanSwordUnlocked`, `emeraldaAdultUnlocked`, which leader the vitals are for | The roster bits and active party never changed on screen | A party change on screen (Citan joining, or the party reordered in the menu) across three snapshots |
| `gears` | `gearsUnlocked`, Gears in the inventory, `gearHp`, `gearMaxHp`, `gearFuel`, `gearMaxFuel`, `onGear` | Never on screen (the run's one Gear battle is scripted, no Gear status read) | A Gear battle and the Gear status menu, Fuel shown changing, and a second Gear for the `0xA4` Gear stride |
| `keyItems` | `keyItemsHeld`, key items in the inventory, `hasAllBadges`, `hasSteppingStones`, `hasThreeBooks` | The Items submenu was never opened | The Items submenu before and after a key item is picked up |
| `rareEquip` | `rareEquipHeld`, accessories and Gear parts in the inventory | Never on screen | The Accessories and Gear Parts menus, one changing |
| `deathblows` | `deathblowsLearned` | Never on screen | The Deathblow list before and after one is learned; or a recorded build of the decomp above, with the roster bits (`party`) from it too |
| `fieldVars` | `flagSets.fieldVars` (chest and event flags; chest pins stop hiding themselves) | Never tied to a screen | Three chests opened on screen (Mountain Path's two Aquasols and the Bird Egg), each byte watched as its chest opens |
| `worldMap` | the World Map position and heading, `onYggdrasil`, `yggdrasilFlying`, the saved-slot location | Never visited; the heading is the saved slot's, not live | A walk on the Ignas World Map with X, Z and heading all updating live against the radar, then the Gear and Yggdrasil modes |
| `arena` | `inBattlingArena` | The Battling arena overlay was never loaded | Three Battling arena snapshots |
| `partyWipe` | `gameOver` (a wipe stays a battle) | Never seen | A lost battle reaching the Game Over screen |
| `disc` | `disc` | Disc 2 (`0a4c56e6…`) was never booted, and the word never changed | A `drive attract` run on Disc 2 (pending) beside the Disc 1 runs |

The World Map's location (`World of Xenogears`) rests on Noah's overlay id `5`, from the same table whose `4`, `6` and `8` the run confirmed.

**What a PC run would settle:**
- **Stepping onto the Ignas World Map (`worldmap.ovl`) & Mountain Path Chest Auto-Hide**: walk Fei out of Lahan Village onto the Ignas World Map (`0x8006FAF0 == 5`) and into Mountain Path (`Field 15`) on the PC, opening both `Aquasol` chests and the cliffside `Bird Egg` to watch their floorplan pins auto-hide live.
- **Gear Combat (`Weltall`) & Disc 2 Omnigear Hangar**: play through the Attack on Lahan Gear battle and load a Disc 2 save on the PC to confirm live Gear HP/Fuel status-strip switching and Yggdrasil flight tracking.
