---
gameId: chrono-trigger
title: Chrono Trigger
builds:
  - id: SLUS-01363.12d8bb23
    label: US Disc (SLUS_013.63 / Final Fantasy Chronicles)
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
  reference: [mysterious_sealed_chests, rock_triple_techs, era_time_gates, backstory, story_so_far, people, how_to_play]
  timelines: false
  ai:
    stateFacts: true
    chips: true
    curatedHints: false
    wayfindNudges: true
---

# Chrono Trigger

## Builds & Asset Extraction

- **Supported Build (`SLUS-01363.12d8bb23`)**: North American PlayStation release (`Final Fantasy Chronicles — Chrono Trigger`, `SLUS_013.63;1` boot executable, 192,512 bytes), with data-track SHA-1 `d169c65f4d2ed543ac9bcb961e429c04a2674f28` from `gameslate drive sha1` (`2026-12-13`), verified from power-on in BizHawk 2.10 (`Nymashock`, `SCPH-5501` BIOS) (`verification: attract_only`).
  - Decomp search (`2026-12-13`): no permissive or open-source Chrono Trigger PlayStation decompilation exists; every PS1 RAM address, non-contiguous 3-segment SNES WRAM translation (`0x80010000` `$7F`, `0x80020000` `$7E:2000..FFFF`, `0x8002E000` `$7E:0000..1FFF`), overlay ID tag (`0x8009FC00`), multi-chunk SNES-LZ stream, and RLE collision format was derived clean-room from `SLUS_013.63`, `GAME1/KOK.BIN`, `GAME1/KAZ.BIN`, `GAME1/K_NEW3.BIN`, `GAME1/KAZ_ROM.BIN`, `GAME2/MC_WRITE.BIN`, `ROM.BIN`, `DATA/SUBMAP.DAT`, and `IMAI/*.TIM`.
- **Asset Extraction (`gameslate extract-assets chrono-trigger`)**: Extracts all visual and structural assets locally inside QuickJS from the player's disc:
  - **19 lossless WebP ROM icons**: all **7 Playable Character Portraits** (`Crono`, `Marle`, `Lucca`, `Robo`, `Frog`, `Ayla`, `Magus`) from `IMAI/PICCHARA.BIN` 8bpp PS1 TIMs (`64x64`), plus **12 Equipment, Item & Magic Tech Type Icons** from `IMAI/FONT8.TIM` (`48x48`).
  - **26 Official Chapter Titles (`chapters` `labels` asset)**: extracted directly from `GAME2/MC_WRITE.BIN` (`0xD85C` pointer table) so mission titles use the player's own disc strings without committing game text.
  - **All 8 Era World Maps** (`1000-ad`, `600-ad`, `2300-ad`, `65000000-bc`, `12000-bc-dark-ages`, `12000-bc-zeal`, `1999-ad`, `12000-bc-antiquity`): `96 x 64` metatile (`1536 x 1024` px) continent, forest, mountain, and ocean vector maps extracted from `GAME1/KAZ_ROM.BIN` (`0x7FD00`..`0x7FF80`), pinned with every town, dome, castle, dungeon, and Time Gate entrance.
  - **All 496 Field, Town, Castle, Dome & Dungeon Room Floorplans** (`DATA/SUBMAP.DAT` `0x000..0x1EF`): multi-chunk SNES-LZ + 3-byte RLE tile collision grids cropped to each room's active header bounds (`GAME1/K_NEW3.BIN @ 0x1D000`), pinned with **all 249 auto-hiding Treasure Chests** (`collectedBy` bound to the 32-byte `chests` bitfield at `0x80010001..0x80010020`) and **all 814 Doorway / Stair / Overworld Exits** (`ROM.BIN @ 0x250000`).

## Map

- **Geometry & Layers**: Per-room 2D vector collision floorplans (`per_room` keyed by `roomId = mapId` `0x000..0x1EF`) across 38 Field locations plus 8 full-era `1536 x 1024` Overworld maps (`0x1F0..0x1F7`), unified in pixel-exact `[pixelX, 0, -pixelY]` coordinates.
- **Live Entities**: Controlled party leader sub-tile pixel coordinates (`0x8002F800` / `0x8002F880` `8.8` fixed-point tiles on Field maps; `0x8002E283` / `0x8002E285` on Era Overworlds) and 4-way cardinal facing (`0: North -> 0°`, `3: East -> 90°`, `1: South -> 180°`, `2: West -> 270°`), live trailing party companions (`PC2`, `PC3`) with decoded custom names and HP, visible Field NPCs/actors as `npcs` dots, and the parked **Epoch (Wings of Time)** (`0x8002E298..0x8002E29E`) on whichever Era World Map it is stationed.
- **Pins**: Auto-hiding treasure chest pins (`249` chests labeled with decoded item names or Gold amounts), clickable inter-location doorway/Overworld exit pins (`814` exits), story objective pins (*Telepod Exhibit*, *End of Time Pillars*, *Mother Brain*, *Ozzie's Fort*; we chose their rooms by hand, and each pin sits at the centre of its room's floorplan as the player's disc builds it, so no game coordinate is committed), custom notes, and wayfinding links.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters** (read by the decoder but shipped untracked until their runs: Verification, "Untracked"): Active Party Leader Level, HP/maxHP, MP/maxMP, effective Power/Stamina/Speed/Magic/Magic Defense (with gear bonuses), Gold (`0x80020C53`), Millennial Fair Silver Points (`0x8001005F`), Chapter (`1..26`), Storyline Step (`0x80010000`), Recruited Time Travelers (`1..7`), Key Items Held, Elemental Rocks Held (`0..5`), Total Single/Double/Triple Techs Learned (`0..116`), Treasure Chests Opened (`0..249`), Endgame Side Quests Completed (`0..8`), and Play Time (`0x8002E400..0x8002E404`).
- **Time Travelers, Key Items & Rocks** (untracked likewise): All **7 Playable Heroes** (`0x800209AF`), **22 Key Items & Legendary Relics** (`Pendant`, `Gate Key`, `C. Trigger`, `Clone`, `Bent Sword`, `Bent Hilt`, `Dreamstone`, `Hero Medal`, `Masamune`, `Masamune II`, `Ruby Knife`, `Toma's Pop`, `PrismShard`, `Moon Stone`, `Sun Stone`, `Rainbow`, `Seed`, `Bike Key`, `Race Log`, `Jerky`, `Tools`, `Yakra Key`), and **5 Triple-Tech Elemental Rocks** (`Black`, `Blue`, `Silver`, `White`, `Gold Rock`) scanned across both the 256-slot inventory (`0x80020400`) and equipped character slots. The Masamune is one item, held as the reforged key item (`0x52`) or as Frog's sword (`0x3D`). Each item shows the type glyph the game's own menu draws before its name (byte 0 of its `GAME1/K_NEW3.BIN` name: `0xD8` items, key items included; `0x29` accessories, the rocks among them; `0x24` Frog's swords; `0x20` Crono's), checked against the disc in `addresses.test.ts`.
- **Walkthrough, Missions & Collectibles**: 5-act `walkthrough` (from Leene Square to the endgame and Lavos), 26 Main Story chapters + 8 Gaspar endgame side quests (`0x8001003A..0x800101ED`, each with its place and what it gives), and 3 Collectible checklists. A Time Traveler's details are titled by name, with the era and element on their own rows. Each row is named for the thing alone, with its Where, Needs and Reward on their own lines, the same as its item details (`docs/specs/facts.md`).
- **The manual (Ref, CT-01 to CT-05)**: after the pack's own sections, Ref reads like the game's manual (`manual.ts`, text in `manual-text.ts`): Backstory (the Millennial Fair, Lucca's telepod, who you play), shown from the start; The Story So Far, the opening at the Fair from the start, then each part from the first save chapter (`0x80010061`) that comes after everything it tells; Characters, Crono, Marle and Lucca from the start, then Frog, Robo, Ayla and Magus each once the save holds them and the chapter they join in has come; How to Play, the PlayStation's buttons, Active Time Battle, Techs and Combos, magic, time travel, the party, saving and New Game +. The chapter byte and the inventory are untracked ([Untracked](#untracked)), so each later part and each companion stays a "?" until the player reveals it, and opens by itself once a run lifts the `story` (and, for the companions, `party` and `items`) groups. Crono's fate at the Ocean Palace, Magus's identity and what Lavos is are told only in their parts; the rest of the pack's text keeps them back too (CT-05). The text is ours, from the US SNES and PlayStation manuals, BradyGames' PlayStation guide, the Nintendo Player's Guide, Wikipedia and the Chrono Compendium, three agreeing for every fact, and only the original story (nothing from the Nintendo DS release's additions).
- **Reference & AI**: Mysterious Sealed Chests `600 A.D. -> 1000 A.D.` double-loot upgrade guide, Elemental Rock Triple Techs (each titled by its name, with its rock and its three heroes on the Needs line), all 8 Era Time Gate routes, flame-vermilion & copper-parchment `psxTheme`, low-HP status strip, live state facts, and era-aware prompt chips.

## Limitations

- **Not tracked:** standard shop consumables (`Tonic`, `Heal`, `Revive`, `Shelter`) and non-relic store-bought weapons/armors are not listed individually in the Inventory slot grids.
- **Not tracked:** until a run backs them, every counter, the inventory, the chest bitfield, the Overworld position, the field NPC and companion dots and most flags (the Untracked table under Verification). The decoder reads them (clean-room disassembly: leads, not sources), but the state leaves them out, so the app shows them as not tracked rather than as 0 or missing.
- **Not shown:** Techs Learned, Treasure Chests Opened and Endgame Quests on Items open no checklist of what's left (design rule 12): no decomp exists (Decomp search (2026-12-23): GitHub, none for the PlayStation game) and no run has shown their bits, so the counts themselves are untracked and a list would tick from a guess (`plugin/live.test.ts` names them; the list only shrinks). The Untracked table says what run would lift each.
- **Not shown:** sealed Mysterious Chests (which are Event-Script objects rather than entries in the 249-chest tile table) are documented in the Reference guide rather than auto-hidden via `0x80010001..0x80010020`; Field actors share `npcs` dots without separating hostile encounter sprites from townsfolk.
- **Not shown:** in How to Play, Circle (cancel, and dash while held): only the US manual's Basic Controls page names it, read by eye, with no second source; Cross, Triangle and Square each have one. No Enemies section in the manual: the pack keeps no record of a boss met or beaten, so a boss's entry could only wait on the next chapter, which is unproven too.
- **Not supported:** Japanese (`SLPM-86332`) PS1 pressing.

## Verification

- **Verified (`2026-12-14`, `SLUS-01363.12d8bb23`, `verification: attract_only`)**:
  - The run's `run.json` records `dataTrackSha1` `d169c65f4d2ed543ac9bcb961e429c04a2674f28`, the pinned sha1.
  - **No TASVideos movie exists for PlayStation Chrono Trigger**, and no live PC `verify/*.json` route has run yet (`attract_only` under the PS1 verification rubric). Live PS1 RAM evidence comes from a **self-contained blind power-on boot recipe** (`verify/chrono-trigger-new-game.steps` + `verify/chrono-trigger-hud.pokes` replayed on an idle BizHawk 2.10 `Nymashock` `.bk2` with US BIOS `SCPH-5501`, BizHawk disc hash `2043840D`, snapshot folder `SLUS-01363.12d8bb23/e305a123db3f-bizhawk-2.10-bios-0555c6fa-poke-e514f262`):
    - `000031`, `000121`, `000500`: SCPH-5501 BIOS & `SLUS_013.63` pre-overlay boot (`phase: 'loading'`, `locationId: 'menus'`).
    - `002001`, `002121`, `002400`, `003200`, `004311`: Opening Anime FMV (`MOVIE.BIN`), Pendulum Title (`MINIGAME.BIN` `mode7 == 2`), File Select (`MC_READ.BIN`), and Battle Mode / `"Crono"` Name Entry (`MENU.BIN` `mapId == 0`) (`phase: 'title'`, `locationId: 'menus'`).
    - `005900`: 1000 A.D. Overworld (`KAZ.BIN` `0x1F0`, `locationId: '1000-ad'`, `phase: 'in_stage'`).
    - `011120`, `011189`, `011220`, `011310`: Crono's Bedroom (`KOK.BIN` `0x002`, `locationId: 'cronos-house'`), walking south, west, south, then east down the stairs, the position moving the way he walks and the heading following.
    - `012450`, `012560`: Crono's House 1F (`KOK.BIN` `0x001` with Mom & Cat NPC actor dots; unpoked `HP 70/70`, `400 G` at `012450`, then poked at `012500`).
    - `013350`, `013800`: In-game Party Menu (`GAME1/MENU.BIN` `masterMode == 1` -> `phase: 'paused'`), where `013350/screen.png` visibly renders `Crono LV 1`, poked `HP 55/70`, `MP 8/8`, `SPD 13`, `MGC 5`, `STAM 8`, `M DEF 2`, `TIME 00:02`, and poked `7777G`, and `013800/screen.png` opens the `ITEM` submenu visibly listing poked `Pendant : 1`, `C. Trigger : 1`, and `Gold Rock : 1`.
  - **Disc extraction & binary verification**: verified `SLUS_013.63` header & resident signature, `GAME1/K_NEW3.BIN` 244 item & 117 tech names + 249 chests, `GAME2/MC_WRITE.BIN` 26 chapter titles, all 8 `GAME1/KAZ_ROM.BIN` Era Overworlds, all 496 `DATA/SUBMAP.DAT` room floorplans, and all 19 lossless WebP ROM icons (`addresses.test.ts`, `map.test.ts`).

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals & Relics: Leader HP/MP/Lv, Stats, Play Time (`0x8002E400..0x8002E404`), Gold (`0x80020C53`) & Key Items/Rocks (`0x80020400`) | attract (boot recipe, poked) | `2026-12-14`, BizHawk 2.10 (`SLUS-01363.12d8bb23/e305a123db3f-…-poke-e514f262`): unpoked Crono `Lv 1 HP 70/70 MP 8/8`, `400 G` at `005900..012450`; poked `HP 55/70` and `7777G` + `TIME 00:02` rendered on `013350/screen.png`, and poked `Pendant` (`0xD6`), `C. Trigger` (`0xD9`) & `Gold Rock` (`0xB2`) rendered in the `ITEM` menu on `013800/screen.png`. One screen each: shipped untracked (`vitals`, `gold`, `playtime`, `items`, Untracked below) | `source.test.ts`, `addresses.test.ts` |
| Phase: BIOS/boot (`loading`), `OP.STR` / Pendulum Title / File Select / Name Entry (`title`), Field & Overworld (`in_stage`), Party & Item Menus (`paused`) | attract (boot recipe) | `2026-12-14`, BizHawk 2.10 `000031..000500` (`loading`), `002001..004311` (`0x0A` / `0x09` / `0x0C` / `0x08` `mapId == 0` -> `title`), `005900` (`0x06` `KAZ.BIN` -> `in_stage`), `011120..012560` (`0x04` `KOK.BIN` -> `in_stage`), and `013350..013800` (`0x08` `MENU.BIN` `master == 1` -> `paused`) | `source.test.ts` |
| Field & Overworld Coordinates: `KOK.BIN` 64-slot `8.8` sub-tile player & NPC positions/facing + `KAZ.BIN` 1000 A.D. Overworld pixel tracking | attract (boot recipe) | `2026-12-14`, BizHawk 2.10 `005900` (`1000-ad` `0x1F0`), `011120..011310` (`cronos-house` `0x002` Bedroom: south, west, south, east, position and heading following), and `012450` (`0x001` 1F, facing east, + Mom/Cat NPC dots). The Overworld position (one snapshot) and the NPC dots (two) ship untracked | `source.test.ts`, `map.test.ts` |
| Map, Chapter Labels & Icons: 8 Era Overworlds, 38 Field locations (`496` rooms, `249` chests, `814` exits), 26 Chapter labels & 19 WebP icons | not checked | ROM extraction & QuickJS sandbox checks against `SLUS-01363.12d8bb23` (`48` assets pass `isValidAssetOutput`) | `map.test.ts`, `addresses.test.ts`, `assets.sandbox.test.ts` |
| Chest bitfield (`0x80010001`), Silver Points (`0x8001005F`), endgame side-quest bits, parked Epoch marker & Mode-7 Game Over (`mode7 == 7 \| 8`) | not checked | Retail `KOK.BIN` / `KAZ.BIN` / `MINIGAME.BIN` disassembly and synthetic RAM unit tests. Shipped untracked (Untracked below) | `addresses.test.ts`, `source.test.ts` |
| Ref: the manual (Backstory, The Story So Far, Characters, How to Play) | written text | CT-01 to CT-05; the story's later parts and the companions wait on the chapter byte and the inventory (unread, so they stay back until revealed); the buttons read by eye from the US PlayStation manual's page | `manual.test.ts` |

### Untracked

`plugin/chrono-trigger/evidence.ts` lists these groups; `CT_TRACKED` turns one on once its evidence is recorded here, in the same change (`source.test.ts` checks this table lists every group still off). Until then the state leaves the group's fields out. The route: three snapshots whose screen shows the value, one of them a change, and a stride on two instances (`.claude/rules/memory-offsets.md`). Whether a BizHawk boot recipe with pokes counts as a PS1 run is with the maintainer; the runs below are named by what they must show, not by their type. What stays tracked: the phase (without the game over), the location, and the lead's field position and facing (`011120..011310`, `012450`).

| Group | Fields left out | Why | What would lift it |
|---|---|---|---|
| `vitals` | `hp`, `maxHp`, `mp`, `maxMp`, `level`, `pow`, `sta`, `spd`, `mag`, `mdef`; companion HP on the map | One screen (`013350`), one character, so the `0x50` stats stride rests on one instance | Two more Party-menu screens, one after an HP change or level up, and a second character's stats (Marle after she joins) |
| `gold` | `gold` | One screen (`013350`) | Two more screens, one after a purchase |
| `playtime` | `playtimeMs` | One screen (`013350`) | Two more menu screens at later times |
| `items` | `keyItemsHeld`, `rocksHeld`, key items and rocks in the inventory | One ITEM screen (`013800`) | Two more ITEM screens, one after a key item is picked up (the Pendant at the Fair) |
| `party` | `recruitedCount`, the heroes in the inventory, which leader the vitals are for, companion dots' identity | The party slots and recruited mask never changed on screen | Marle joining and Lucca joining, each across a menu screen |
| `story` | `storyline`, `chapter`, `endgameUnlocked` (so Ref's Story So Far, past the opening, and its companions wait for the Reveal) | Never on screen | Three chapter title cards (a save's chapter shows on the load screen), the bytes stepping at each |
| `silverPoints` | `silverPoints` | Never on screen | The Fair's Silver Point counter shown changing across three snapshots |
| `quests` | the eight `quest*` flags, `endgameQuestsDone` | Never on screen | A late save: each side quest's checkmark at Gaspar against its bit |
| `chests` | `flagSets.chests`, `chestsOpened` (chest pins stop hiding themselves) | No chest opened in the run | Three chests opened on screen (Truce Canyon's), each bit watched |
| `techs` | `techsLearned` | Never on screen | The Techs menu before and after a tech is learned |
| `epoch` | `epochUnlocked`, `epochFlying`, the parked Epoch dot | Never reached | A late save with the Epoch parked on two Overworlds |
| `overworld` | the Overworld position | One Overworld snapshot (`005900`) | A walk on an Overworld across three snapshots |
| `fieldActors` | field NPC and companion dots | Two snapshots (`012450`, `012560`) | A third snapshot with the dots moving (a party member following) |
| `battle` | `inBattle` | No battle in the run | A battle (Truce Canyon's Imps) across three snapshots |
| `warp` | `inTimeWarp` | Never reached | The Telepod's warp at the Fair |
| `gameOver` | `gameOver` (a wipe stays in play) | Never seen | A lost battle reaching the Game Over screen |

**What a PC run would settle:**
- **Time Gate transition (`WARP.BIN`), Active Battle (`BTL.BIN`), and Sealed Chests**: step onto Lucca's Telepod at Leene Square on the PC to cross through `WARP.BIN` into 600 A.D. Truce Canyon (`0x070`), fight an Imp battle (`0x8009FC00 == 0x07`), and open Truce Canyon's `Tonic` and `PowerGlove` chests to watch their floorplan pins auto-hide live.
- **Epoch flight & endgame side quests**: load a late-game save on the PC to confirm the parked Epoch actor dot across Era Overworlds and Gaspar's endgame sidequest checkmarks.
