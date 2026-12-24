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
    enemies: tokens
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
  vitals: [hp, mp, hearts, level, str, con, int, lck, attRight, attLeft, def, familiarLevel, roomsExplored, mapCoverage, gold, kills, playtimeMs]
  inventory:
    items: full
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: true
    collectibles: true
  reference: [spells_commands, movement_gates, second_castle, endings, librarian, richter_moves, backstory, story_so_far, people, how_to_play, enemies]
  timelines: false
  ai:
    stateFacts: true
    chips: true
    curatedHints: true
    wayfindNudges: true
---

# Castlevania: Symphony of the Night

## Builds & Asset Extraction

- **Supported Build (`SLUS-00067.f9c90ea5`)**: North American PlayStation release (`SLUS_000.67;1` boot executable, 563,200 bytes, EXE SHA-1 `54828d4e44ea9575f2a0917ff63def42a304abff`), with data-track SHA-1 `f967119e006695a59a6442237f9fc7c7811cf7bf` from `gameslate drive sha1` (`2026-12-13`), verified against TASVideos publication `6684M` (`despoa,forgonemoos-castlevaniasotn-richter_allbosses.bk2`) on BizHawk 2.10 (`Nymashock`, `SCPH-5501` BIOS) (`verification: tas_verified`).
  - Decomp search (`2026-12-12`): found `Xeeynamo/sotn-decomp` (`AGPL-3.0`), whose `us` target checksums (`config/check.us.sha`) for `SLUS_000.67` (`54828d4e44ea9575f2a0917ff63def42a304abff`, CRC-32 `f9c90ea5`) and `DRA.BIN` (`2eac5f7162e77416166c2511c787995488f01c37`) match the pinned US disc's files (`addresses.test.ts`). That compares the decomp's targets with the disc; no build of the decomp was recorded, so its symbols are leads until a run's screens back them. Zero code was copied or ported; only uncopyrightable PS1 RAM symbol addresses, struct `offsetof`/`sizeof` layouts (`tools/sotn-addresses.json` `clang-18` MIPS32 LE probe), and retail binary formats were checked.
- **Asset Extraction (`gameslate extract-assets castlevania-sotn`)**: Reads uncompressed binary tables and 4bpp graphics from `DRA.BIN`, `F_MAP.BIN`, `BIN/F_GAME.BIN`, and all `ST/<STAGE>/<STAGE>.BIN` overlays inside QuickJS to extract:
  - All **30 Relic icons**, all **9 Sub-Weapon HUD icons**, **10 key progression & Alucard heirloom equipment icons**, and the icon of every other piece Alucard can carry (SOTN-47), each by the `icon` and `iconPalette` of its own `Equipment` or `Accessory` def (lossless `64x64` WebP icons).
  - The **title screen's logo** for the header (`theme.logo`, SOTN-35): the four 8-bit pages `title.c` draws at x 0x300 of the player's `BIN/F_TITLE0.BIN`, in the colours at (0x200, 0xF0), clear where the colour is 0x0000, cut to its drawn pixels (lossless WebP).
  - Interconnected architectural 2D collision floorplans (`16x16` solid floors/walls/slopes, one-way platforms, water pools, spikes & mist grates) across all **32 playable Normal Castle, Inverted Castle, Warp, Nightmare, and Prologue zones**, paired with **Full `64x64` Normal Castle and Inverted Castle overview layers** from `F_MAP.BIN` in the same continuous Castle coordinate space. Each castle's overview is built once, in its own asset, and every zone's castle layer draws it (MAP-21, sdk 0.7.3: the core writes a zone once its castle's drawing is written; a core older than that fails those zones, and 0.4.3, before each zone built its own copy, built 4 of 34 assets; SOTN-13).
  - **Enemy cards** (`notes/enemies.json`, the catalogue's `actorNotes`): each named enemy's HP, level, attack, defense, EXP, the elements it's weak to, resists, is immune to and absorbs, and the equipment it drops, read from `g_EnemyDefs` in the player's `DRA.BIN` by the decomp's `EnemyDef` layout (SOTN-16), and the game's own Enemy List: its 146 entries in order, from the table at 0xE90 in `ST/LIB/LIB.BIN`, each with its own card (SOTN-23). Nothing of it is committed.
  - **Room items** (`notes/pickups.json`, the Items in Rooms checklist): each item the stages leave lying in a room or in a breakable, named from the stage's `PrizeDrops` and `DRA.BIN`, and every Max-Up's and item's place, for the zone maps' pins (SOTN-25). Nothing of it is committed.
  - **Characters' portraits** (SOTN-46): the picture the game's dialogue box draws of each of Ref's Characters, a 48 x 72 8-bit page in a stage that tells their scene (Alucard and the Master Librarian from `ST/LIB/LIB.BIN`, Richter and Dracula from the prologue's `ST/ST0/ST0.BIN`, Death from `ST/NO3/NO3.BIN`, Maria from `ST/DAI/DAI.BIN`, Lisa from `ST/DRE/DRE.BIN`, Shaft from `ST/RCEN/RCEN.BIN`), at the offsets sotn-decomp's `config/assets.us.yaml` gives, in the colour table the stage's `cutscene.c` draws that speaker in, its colours where the stage's palette definition (the overlay header's `cluts`) copies them; lossless WebP at twice the page's size. Nothing of it is committed.
  - **The Librarian's shop** (`notes/shop.json`): his stock table from `ST/LIB/LIB.BIN` (0x134C), each row named from `DRA.BIN` and priced as the game prices it (SOTN-28). Nothing of it is committed.
  - **Rooms** (`notes/rooms.json`, the Rooms checklist): every cell of both castles' maps (`F_MAP.BIN`, 945 a castle, 1,890 in all), under the zone whose stage rooms cover it, with its Rooms Not Explored pin (SOTN-22); each row is its cell on both maps, so Map Options' "Areas not explored" marks the cells not yet entered and a row or a zone's heading opens the map on them (SOTN-34). Nothing of it is committed.

## Map

- **Geometry & Layers**: Mode-switched two-layer Metroidvania maps (`mode_switched`): every Castle zone defaults to its **Local map**, a high-detail interconnected floorplan (`ST/<STAGE>/<STAGE>.BIN` foreground collision tiles, Save Rooms in crimson, Warp Rooms in amber), and lets the player switch anytime to the **Whole map**, the full `64x64` Normal or Inverted Castle blueprint (`F_MAP.BIN`; "Whole map (Inverted Castle)" in the second castle), with each zone's name written over it as text, the core's place names, never a pin folded into a count (SOTN-20, SOTN-21, MAP-31). Every zone's Whole map layer has the castle's id, so the castle's one drawing and one picture serve them all (SOTN-18).
- **Rendered rooms**: each zone's layer also has a picture of its rooms as the game draws them, built from the player's disc (`render.ts`): every room's background and foreground tiles from its stage's `ST/<STAGE>/<STAGE>.BIN` layouts (`LayerDef`, `TileDefinition`), their pixels and colour tables read where the CD loader puts `F_<STAGE>.BIN` and `BIN/F_GAME.BIN` in video memory, laid on the castle's pixel grid and framed as the zone's floorplan, so pins and the player line up. Among the tiles stands what the game places there as objects (`objects.ts`, SOTN-51): back walls such as the Alchemy Laboratory's red lattice, doors, torches and candles, busts, tables, water, gears, lifts and platforms. Each kind draws itself with code of its own, so the build runs the disc's own code for it (`SLUS_000.67`, `DRA.BIN` and the stage's overlay, on a small PlayStation processor, geometry unit and rasteriser of ours: `../psx-cpu.ts`, `../psx-gte.ts`, `../psx-gpu.ts`), a room at a time as a first visit finds it, and reads back the drawing commands. It never touches a running game. An object that can't be drawn is left out and named in the note beside the picture (SOTN-53). The map's switch picks it over the line plan; below spoiler level 3 the core shows it only inside the rooms the game has marked entered (MAP-27). The inverted castle's stages are their own files, already turned over, and are drawn the same way. A room's foreground lies at its layout's own cells (`LayerDef.rect`, which the game takes as the room's), for its walls on the line plan as for the picture: in the two castle entrances' first rooms the layout starts a cell in. At most 3072 px a side, one picture pixel a castle pixel where that fits. Each castle's Whole map has one picture too, every zone of that castle drawn into the castle's frame (3072 px, 0.7 MB, about a castle cell every 48 px), built by an asset of its own; rooms that reach past the game's map (the Outer Wall's outside, the road up to the Castle Entrance) are cut at its edge (SOTN-18). On a first build a map shows as its line plan first: each picture is a part of its own, and a castle's takes up to two minutes to draw (SOTN-50).
- **Live Entities**: Alucard's and Richter's continuous Castle pixel position (`g_Tilemap.left * 256 + g_PlayerX`, `g_Tilemap.top * 256 + g_PlayerY`), horizontal facing (`90°` East / `270°` West), active stage room index (`0..63`), live damageable enemies & bosses (`g_Entities[64..255]` labelled directly from `g_EnemyDefs` in RAM, e.g. `Warg`, `Bloody Zombie`, `Axe Knight`, `Spittle Bone`), and active item/pickup drops.
- **Explored cells (sdk 0.7.0)**: below spoiler level 3, a zone's rooms and the whole castle's cells are drawn once the game's own map memory marks them entered (the low bit of the cell's pair in `g_CastleMap`; the bought map's bit doesn't count), as an outline at level 2 and not at all at level 1. Passages between stages, which the game's map doesn't count, are always drawn, and so is everything while the map memory isn't read (SOTN-15).
- **People (SOTN-19)**: NPC pins, under Map Options' NPCs switch, on their zone's Local map (not the Whole map, where several would stand on a zone's name): the Librarian (where `LIB`'s layout puts his chair, `EntityLibrarianChair`), the Ferryman at both landings of each lake (`NO4`'s `EntityFerrymanController`, its params telling the lakes apart), and Maria at each of her scenes (`NZ0`'s and `CEN`'s `EntityCutscene`, `DAI`'s `EntityCutsceneDialogue`, the Hippogryph's room from `BOSS/BO5`, and the Marble Gallery's clock room from `BOSS/MAR`). Castle Center's header has no layout table pointer; its table is read where the US build's splat config puts it (`0x1EC`). Each is named once met (`MET_LIBRARIAN`, `MET_FERRYMAN_1`/`_2`, `MET_MARIA_IN_NZ0`/`_DAI`/`_CEN`, `MET_MARIA_AFTER_HIPPOGRYPH`; the clock room, which sets no castle flag, by the time-attack record its scene writes, `TIMEATTACK_EVENT_FIRST_MARIA_MEET`: on the shared saves it is 0 on the 3% file and set from the 15% one on, with the scene's own `g_Settings` bit 0x80 beside it), the Librarian and the Ferryman also once their room is on the game's map. A person the disc places more or fewer times than the pack expects, or outside their zone's rooms, fails the asset. Once named, the Librarian's and Maria's pins show their face (SOTN-48): a 48 x 48 square of their dialogue portrait, from its eleventh row down (the Librarian's hat cut, his eyes and beard kept), built with the portraits; the Ferryman, who has no portrait, keeps the map's person icon.
- **Max-Ups and items (SOTN-25)**: a pin for every Life Max-Up, Heart Max-Up and item the game keeps a bit for (`g_CastleFlags[0x100..0x15F]`, a stage's `HEART_DROP_CASTLE_FLAG` plus the pickup's index), under Map Options' Max-Ups and Items switches, on its zone's Local map: where the stage's layout places the pickup (`EntityPersistentItemDrop`), or the urn, jug, bust, coffin, table, container or breakable wall that drops it, each read by its stage's own rule from the decomp. Every pickup the game keeps a bit for has a pin, those that the Catacombs' and the Castle Keep's breakable walls turn into and the Alchemy Laboratory's flame tables drop included, in both castles (each lies mirrored in the other castle, as the disc test checks). Ticked off by its bit, hidden by Collected pins. The Nightmare and Castle Entrance (`NO3`, `NP3`) share their bits, so a pickup both place is one pin.
- **Pins**: Auto-hiding static Relic Orb pins (`collectedBy: { has: relicId }` placed strictly from on-disc `ST/<STAGE>/<STAGE>.BIN` `objLayoutHorizontal` `LayoutEntity` coordinates, with zero committed coordinates), Save Rooms, Warp Rooms, inter-zone exits (`DRA.BIN` `RoomTeleport[]`), custom notes, and walkthrough/item-guide wayfinding pins.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters**: Live HP/maxHP, MP/maxMP, Hearts/maxHearts, Level (`1..99`), EXP, Gold, effective `STR`/`CON`/`INT`/`LCK`, Right/Left Hand `ATT`, `DEF`, active Familiar Level, Rooms Explored (`0..1890`), Castle Coverage percentage (the game's own tenths, truncated as it does, `0..200.6`: a `percent` counter with `decimals: 1`), Bosses Defeated, Total Kills, active room enemy count, and Play Time (`g_Status` @ `0x80097964`). Supports both `alucard` and `richter` playable variants.
- **Relics, Sub-Weapons & Key Gear**: All 28 obtainable Relics (`Form, Movement & Ability`, `Familiar Cards`, and the second castle's, shown once it opens), active Sub-Weapon (`pick: 'one'` across all 9 Sub-Weapons), and 10 key progression & heirloom items (`Gold Ring`, `Silver Ring`, `Holy Glasses`, `Spike Breaker`, `Alucard Sword`, `Alucard Shield`, `Alucard Mail`, `Dragon Helm`, `Twilight Cloak`, `Shield Rod`), each wired to tap-to-open `itemGuide` locations and map pins.
- **What Alucard carries (SOTN-47)**: every other piece of `g_EquipDefs` and `g_AccessoryDefs` (244), a card each in nine lists as the def's `itemCategory` or `equipType` sorts it (weapons, shields, potions and usable items, food, thrown items and bombs, head, body, cloaks, accessories), drawn only while he owns one, with its picture and how many he owns (`g_Status.equipHandCount` and `equipBodyCount`, one more for each hand or slot wearing it, a two-handed weapon once for both hands, as `menu.c`'s equip code fills them); the key gear's slots show their counts too. The pieces are counts, not items to find: the game keeps no record of having had one, so one he doesn't own has no card, isn't "not found", and its name isn't held back elsewhere (a pickup pin, an enemy's drop). Names are the disc's, pinned by a disc-gated test (`equipment.test.ts`). In Richter's game nothing is carried (every frame of the `6684M` TAS).
- **Walkthrough, Missions & Collectibles**: 15-chapter, 61-step `walkthrough` (`guide/walkthrough.ts`) of both castles for a player after every relic, each step ticked by the game's own record (a relic or ring held, a time-attack clear, a castle flag), every relic with its step, the first castle's optional finds a chapter after the rings, a chapter taken in any order open until all of it is done, the second castle's chapters kept back until it opens, and first-castle chapter titles naming places, not bosses or twists (SOTN-30). Every relic and key gear's Where line starts at its zone, checked against two guides and the disc's relic orbs (SOTN-31), 22 Main Story & 6 Optional Boss missions tracked via `g_Settings.timeAttackRecords` (`0x8003CA28`), and 3 Collectible checklists (`21 Castle Relics`, the second castle's `7`, shown once it opens, and `8 Alucard Spells`). A mission shows once its zone's name card has (Hide quests not reached yet), and the bosses beaten list the game's own clear times. Each row is named for the thing alone, with its Where, Needs and Reward on their own lines, the same as its item details (`docs/specs/facts.md`); a spell's row is named for the spell, its input drawn once, as glyphs, in Reference. Missions are named for the boss or the event, with the zone as their place.
- **Rooms left (design rule 12)**: Rooms Explored, Rooms Explored Here and Castle Coverage open the rooms not yet explored, grouped by zone and named by their column and row on the castle grid (the game names no room), each opening the map on its cell, a zone's heading saying how many are left there and opening the map on them; Map Options' "Areas not explored" marks each cell not yet entered on the Local map and the Whole map (SOTN-34). A room is named once its zone is reached (a zone with no name card: once one of its rooms is entered); below spoiler level 3 the rest is one count. The second castle's rooms join the list when it opens (SOTN-22). Every other count toward a whole opens its checklist: Relics, the second castle's relics and Vlad's, and Spells.
- **The Librarian's shop (SOTN-28)**: Librarian's Stock counts how far his stock has grown (the shop's own rule in `st/lib/e_shop.c`, 0 to 8) and opens what he sells now, each with its price, ticked once owned (held and worn pieces count). Rows he'll stock later aren't listed. Named once he's met.
- **Bosses met (SOTN-27)**: each boss mission has a "Fight started" step, struck through once the game marks the fight begun (`g_Settings.D_8003CB00`), so a boss you've fought and not beaten shows it.
- **Familiars (SOTN-26)**: each familiar's level and EXP as its Familiars screen shows them (`g_Status.statsFamiliars`, the EXP `exp % 100`, toward the next level), each once its card is held; the active familiar's level stays in Vitals.
- **Max-Ups and items (SOTN-25)**: Life Max-Ups and Heart Max-Ups count the bits set against the castle's own (17 and 16 in the first castle, 32 and 33 once the second opens) and open the Max-Ups checklist; Items Found counts the room items the same way and opens the ones left. A row is named once its zone is reached; the second castle's join when it opens.
- **Enemies (Ref)**: the Master Librarian's Enemy List, in its order, each entry opening its card (HP, the game's numbers, what hurts it, what it drops). Below spoiler level 3 an entry is named once the game's list names it, by its bit in `g_CastleFlags[0x190..0x1A2]`, and the heading counts the list's entries named (SOTN-23). Each entry shows the picture the game's own list draws of it, small before its name and above its card, and a live enemy's card shows the first entry's of its name (SOTN-24): the page `LoadMonsterLibrarianPreview` loads from the player's `BIN/MONSTER.BIN` (96 x 112, 15-bit colour), its black surround made clear and cut away, all 146 drawn, about 140 KB in all.
- **The manual (Ref, SOTN-42 to SOTN-45)**: after the pack's own sections, Ref reads like the game's manual (`manual.ts`, text in `manual-text.ts`); Enemies, the disc's own list, comes after it. Backstory (the castle, the missing hunter, who you play). The Story So Far: the prologue and Alucard's arrival from the start, then each part once the save holds the record of its scene (Maria's clock-room meeting `ta_26`, the Colosseum's pair `ta_4`, the Succubus `ta_9`, the Holy Glasses `ta_24`, the second castle opening, a Relic of Vlad held); the centre of the second castle and the final battle, whose own records no save has shown set, also wait for all five Relics of Vlad. Characters: the US manual's six (Alucard, Richter, Maria, the Master Librarian, Dracula, Lisa) and Death, from the start, and Shaft once the second castle opens. Each shows the portrait the game's dialogue box draws of them (SOTN-46), as the entry's own picture, so Shaft's is kept back with his entry. How to Play: the default buttons, each form and the double jump once its relic is found, hearts, relics, spells, levels and the map.
- **Hearts (SOTN-39)**: the Hearts counter shows the heart the HUD draws beside its count, cut from the HUD frame's texture (`DrawHud`'s sprite 3, tpage `0x1F`) in the player's `BIN/F_GAME.BIN`: the frame's one red patch and its dark outline.
- **Enemies on the map (SOTN-38)**: a live enemy is drawn as its Enemy List picture rather than a dot: the first entry of each name files its picture under the name's actor key, the key the map takes a dot's token from, so every enemy of that name shows it. A name no list entry has (a boss's part, Dracula's forms the list doesn't keep) stays a dot.
- **Rare drops seen (SOTN-37)**: an enemy's card, on Ref's Enemies or on its dots, ticks its rare drop once the game records it fell for you (`g_CastleFlags[0x1B0..0x1C2]`, one bit an Enemy List entry, the bit the Librarian reads before he names a rare drop); the game keeps no record of the pickup itself. The uncommon drop has no record, so it has no tick, nor has a rare drop that is also the enemy's uncommon one, and a drop not seen has no mark. A name the list gives several entries (two Mermen) ticks only on Ref, each entry by its own bit.
- **Reference & AI**: Alucard Spells directional input table (`sequence` glyphs, with a held button or the form a spell needs on its Needs line, + learned cross-off via `g_Status.spellsLearnt`), what each relic opens in the order the castle asks, the second castle (kept back until it opens: the Vlad relics' bonuses and the clock room), the five endings with Maria's map figure from the game's own room count, and the Master Librarian (`guide/reference.ts`, SOTN-32), a chip per chapter while it's open (SOTN-33), Richter secret movement inputs, nocturnal castle `psxTheme`, low-HP status strip, live state facts (including Bat/Wolf/Mist transformations and Poison/Curse/Stone ailments), and situational prompt chips.
- **How to fight the bosses (SOTN-71)**: each boss of the first castle has a Tip on its Enemy List card and its live card (`tactics.ts`): what it does, how to avoid it, when to strike. The Werewolf's is on its list card only, since the second castle has another enemy of that name. The second castle's bosses and ordinary enemies have none yet.
- **Directions held to the disc (SOTN-70, SOTN-72)**: the first castle's steps were checked room by room against the stages' own layouts; `guide/route.test.ts` holds the ones naming a lever, switch or hidden way, and each save room a boss's step pins.

## Caveats

What ships before a screen has shown it. Seven shared saves have shown Alucard's values on the
game's own screens ([Feature checks](#feature-checks)); these are what they couldn't show.
[Limitations](#limitations) has the detail.

- **The last boss's record (untested):** no save had Shaft and Dracula's time-attack record set,
  so its mission tick and clear time come from `g_Settings.timeAttackRecords` at the index the
  other 27 records bore out, not from a screen.
- **Story flags changing (untested):** every save's `g_CastleFlags` read as its card holds them,
  and each fits its screens (the Holy Glasses save has met Maria and not opened the second castle;
  the second-castle saves stand in it), but no run has seen one change while playing.
- **Map memory against the game's map (untested):** `g_CastleMap` read as each card holds it, and
  its entered cells count exactly the rooms explored, but Rooms Explored Here, the relic pins'
  names and the Rooms Not Explored pins haven't been held up against the game's map screen cell by
  cell, and no run has seen a cell change. The map's explored cells (SOTN-15) read the same bits.
- **The Enemy List's bits (untested):** not yet checked on screen: the decomp sets an entry's bit when the
  player's hit lands on that enemy (`st/collision.h`, `HitDetection`), before the kill; the shared
  saves' bit counts (3 at 3%, 142 at 192%) fit, but no run has opened the Librarian's list
  beside the app.
- **Rare drops seen (untested):** the tick means the rare item fell, not that it was picked up:
  the decomp sets the bit the frame after the drop lands (`st/e_collect.h`, step 1) and the
  pickup records nothing, so a rare drop left on the floor or blinked out still ticks, as the
  Librarian then names it. No run has opened his list beside the app's ticks.
- **The rooms list against the game's map (untested):** every entered bit the shared saves hold
  is a row of the list, and the list has 1,890 rows, the game's highest count, but no run has
  held a zone's rows up against the map screen. Each castle's map draws 945 cells, but the first
  castle's count is out of 942 (the game's percentage divisor, `src/save_mgr.h`), so a player at
  942 of 942 may still see three rooms left, in the list and as "Areas not explored" marks on the map.
  The decomp names no excluded cells, and the hidden-on-map flag isn't it: a layer flagged
  `LAYOUT_RECT_PARAMS_HIDEONMAP` clears `g_canRevealMap` (`src/dra/4CE2C.c`), so its cells never
  count (`func_800F2014`, `src/dra/5087C.c`), but on the disc every such room (the Castle
  Entrance's and the Center's hidden rooms, the nightmare) lies off both castles' drawn maps
  (`rooms.test.ts`). Fan sources give the first castle 942 rooms and the second 948, which sum to
  the list's 1,890; so three cells the first castle's map draws are likely never entered, and
  the second castle counts three its map doesn't draw. The shared saves leave the same five
  first-castle cells unentered, the 208% glitched one too: three in the Castle Entrance (one of
  them a save room) and two in the Colosseum. Naming the three needs a 200.6% save or run, which
  none of them is.
- **Characters' portraits (untested):** each was built from the US disc and looked at
  (2026-12-22): every face reads as its person. The decomp names the colour tables of Alucard,
  the Librarian, Maria, Lisa and Shaft; for Richter, Dracula and Death, which share their stage
  with another speaker under unnamed tables, each was drawn in both and the other flecks the
  face with stray colours (`portraits.test.ts` pins the pictures looked at). No run has shown a dialogue box
  beside them (the `6684M` TAS is Richter's game, which skips the scenes, and the shared saves
  open no scene), so none has been held up against the game's own screen. The map's faces are squares of the same pictures, looked at in the round token on 2026-12-23.
- **Enemy cards (untested):** read from `DRA.BIN` by the decomp's `EnemyDef` layout, whose name
  field already labels the live enemy dots; no run has held the cards' numbers up against the
  game's own Library enemy list.
- **The Librarian's shop (untested):** the stock rule is the decomp's, and the shared saves'
  owned counts read as the cards hold them, but no run has opened his shop beside the list.
- **Bosses met but not beaten (untested):** every shared save's bits match its beaten bosses
  exactly, so none has shown a fight begun and lost; that the bit is set as the fight starts is
  the decomp's word (`nz0/bossfight.c` and the rest), not a run's.
- **Familiar EXP (untested):** each familiar's EXP is `exp % 100`, as the decomp's Familiars
  screen draws it (`dra/menu.c`), but no save's EXP has been held up against that screen yet;
  the levels have.
- **What he carries (untested):** the counts are `g_Status.equipHandCount` and `equipBodyCount` at the decomp's offsets, the bytes the Librarian's shop ticks already read, and the key rings in them matched the shared saves' Equip screens; no save or run has held the cards' counts up against the Equip screen's lists. While the bag isn't read (a menu, a cutscene, the game-over screen) the lists are left out, as they are when he owns nothing.
- **Max-Up and item pins (untested):** every pickup bit the shared saves hold is one the pack
  lists, and the disc places every Max-Up, but no run has stood at a pin to see the item there,
  or watched its bit set as it's taken.

## Limitations

- **Not shown:** a piece Alucard once had and has used, sold or thrown away: the game keeps only how many he owns now, so the Inventory's lists of what he carries (SOTN-47) hold only what he owns now.
- **Not shown:** a Max-Up a boss drops (a `BOSS/` overlay's) isn't one the castle flags count, so it isn't listed.
- **Not shown:** the two relics no stage places have no pin: the Jewel of Open (the Librarian sells it) and the Ring of Vlad (Darkwing Bat's reward, the orb its fight spawns in `st/rnz1/bossfight.c`). Every other relic in play is pinned from the disc: Relic Orbs from each room's entity list, including the stages whose header leaves the list's pointer NULL (Clock Tower's Fire of Bat, the Abandoned Mine's Demon Card, the Reverse Caverns' Force of Echo), and the Alchemy Laboratory's two glass cases (Bat Card, Skill of Wolf), read through the case's own relic table (SOTN-36).
- **Not shown:** an enemy's prize drops (hearts, gold, sub-weapons: drop ids below `0x80`), which the game names nowhere, and any drop's chance, which the game works out from the player's luck and the Ring of Arcana at each kill (`func_800FF494`). A name several table rows share (a boss's parts, a palette swap) keeps only the facts all its rows agree on.
- **Not shown:** in the rendered rooms, enemies, bosses, people, relics and pickups (the pins say those), a hidden stair, lift or switch, and what the game fixes to the screen instead of the room: the Royal Chapel's and Outer Wall's skies, the Castle Entrance's lightning and the trees that pass in front of its road (SOTN-52). A screen's worth of an effect stops 12 rows short of the next in a tall room (the Underground Caverns' waterfall), which leaves a thin dark line. A background that scrolls slower than the room in play is laid from the room's corner and repeated, not where any one camera would show it.
- **Not shown:** Death, Richter and the bosses are met as fights, not people, and aren't NPC pins.
- **Not shown:** in Richter's game, the five events the game marks as ones he can't play (Minotaur & Werewolf, Succubus, Death, the Keep's throne room, Maria's first meeting): as his game starts it sets their time-attack records to his clock then (`dra/5F60C.c`; set on every Richter frame of the `6684M` TAS), which aren't read as clears. Their missions are hidden in his game, Bosses Defeated leaves them out and they have no clear time (SOTN-41).
- **Not shown:** in How to Play, the sub-weapon's button pair (Up with an attack button): only the US manual and one guide give it, short of three sources. Nor the reset to the title screen, or Richter's buttons in the prologue (the manual alone).
- **Can be wrong:** the rendered rooms' objects are proved against the game's own screen only in the Alchemy Laboratory, Marble Gallery and Olrox's Quarters, where the `6684M` TAS run has a snapshot in play. The Royal Chapel's snapshot shows mostly sky, which isn't drawn, so it proves little; the other stages' objects come from the same code but haven't been compared.
- **Can be wrong:** a piece held or worn counts on its card, so while one is equipped the count is one more than the Equip screen's list shows for the bag.
- **Can be wrong:** Maria in the Alchemy Laboratory is named once the game marks her met there (`MET_MARIA_IN_NZ0`), but the game also sets that mark in her scene after the Hippogryph (`boss/bo5`), which drops the laboratory's: a player who beats the Hippogryph first sees her named there for a scene that won't play. The two can't be told apart from the flags.
- **Can be wrong:** a boss's "Fight started" step comes from a record the game keeps for the whole session, not the file: loading a save adds its bosses to those already marked since power-on, so after playing one file, another loaded without a reset shows the first one's fights as started. For Minotaur & Werewolf, Cerberus and Galamoth the code that marks the fight isn't decompiled yet; the shared saves mark each alongside its win, not before it.
- **Can be wrong:** the last boss's record, a story flag or map cell as it changes in play, and the map memory against the game's own map ([Caveats](#caveats)): the shared saves show each at load, not as it changes.
- **Can be wrong:** for the moment after an emulator reset before the BIOS loads its own code over the game's words, an emulator that leaves RAM as it was reads the last frame played again; from the BIOS boot to the title screen it reads as the title (SOTN-40).
- **Can be wrong:** in Richter's game the walkthrough, which is Alucard's, isn't hidden; and the game marks every relic found for Richter, so no relic orb appears: the relics read as held, as the game holds them, and their pins stay hidden.
- **Can be wrong:** in Richter's game The Story So Far's throne-room and remains parts, Shaft in Characters, and How to Play's double jump and three forms open from his start, as the game marks the second castle open and every relic held for him.
- **Not supported:** Japanese (`SLPM-86023`), European PAL (`SLES-00524`), and Sega Saturn releases.


## Verification

- **Verified (`2026-12-12`, `SLUS-00067.f9c90ea5`)**:
  - **BizHawk 2.10 TAS Replay (`6684M`, `despoa,forgonemoos-castlevaniasotn-richter_allbosses.bk2`, snapshot folder `SLUS-00067.f9c90ea5/6555d12e0ae2-bizhawk-2.10-bios-0555c6fa`, whose `run.json` records `dataTrackSha1` `f967119e006695a59a6442237f9fc7c7811cf7bf`, the pinned sha1)**: movie `Header.txt` specifies `emuVersion Version 2.10`, `Core Nymashock`, BizHawk disc hash `SHA1 E3396BC5`, and `PSX_Firmware_U 0555C6FAE8906F3F09BAF5988F00E55F88E9F30B` (`SCPH-5501`, matching `PSX_BIOS` directly with zero BIOS mismatch). Replayed in sync across frames `0..18,000`: PS1 BIOS boot (`000400`, `title` since SOTN-40), the boot executable loading `DRA.BIN` (`001200`, `title`), `ST/SEL` File Select (`002000`, `title`), Castle Entrance Warg hall (`002800..003600`, `in_stage`, `castle-entrance`, `HP 50/50`, `30 Hearts`, live `Warg` enemy dots), Alchemy Laboratory (`005000..007000`, `alchemy-laboratory`, `37 Hearts` matching HUD, `90°` East Blade Dash facing live `Axe Knight` and `Spittle Bone`), Marble Gallery (`009500`, `marble-gallery`, `99 Hearts`, `Holy Water`), Olrox's Quarters outer roof (`012000..015000`, `olroxs-quarters`, `66 Hearts` and `Holy Water` matching HUD, `270°` West), and Royal Chapel bell-tower stairs (`018000`, `royal-chapel`, `83 Hearts`, `144` rooms explored).
  - **Disc extraction & `clang-18` MIPS32 struct probes**: the disc's `SLUS_000.67` (`54828d4e44ea9575f2a0917ff63def42a304abff`) and `DRA.BIN` (`2eac5f7162e77416166c2511c787995488f01c37`) hashes match `Xeeynamo/sotn-decomp`'s target checksums (`config/check.us.sha`; no build recorded), all 29 global symbols + `D_800973EC` / `D_800974A4` / `D_801375BC` (unnamed in the decomp: its declarations' comments call the first two the menu-shown flag and map open, and the menu code sets the first; the third holds the room load definition). The pause menu's code sets the first (`menu.c`), and START and SELECT set the second for Richter's pause and for the map alike (`5087C.c`), so the map screen is read from `Engine_Map` alone (the shared saves' menus bear it out, [Feature checks](#feature-checks)), and all 40 struct field offsets/sizes (`GameApi = 0x140`, `PlayerStatus = 0x334`, `Entity = 0xBC`, `PlayerState = 0x3D0`, `Tilemap = 0x54`, `Equipment = 0x34`, `Accessory = 0x20`, `RelicDesc = 0x10`, `EnemyDef = 0x28`), plus all 30 `DRA.BIN` Relic definitions, all 49 WebP icons, both `64x64` Castle overviews, and all 32 zones' Local map floorplans (`addresses.test.ts`, `map.test.ts`).

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals & Sub-Weapon: HP / Max HP, Hearts (`30 -> 37 -> 99 -> 66 -> 83`), Rooms Explored (`5 -> 144`) & Holy Water | TAS | `2026-12-12`, BizHawk 2.10 `6684M`: `007000` HUD green `37` Hearts & full HP bar (`50/50`); `015000` HUD `66` Hearts + Holy Water flask (`subwpn_holy_water`); `018000` `83` Hearts & `144` rooms | `source.test.ts`, `addresses.test.ts` |
| Phase & Variant: BIOS boot and the intro movie (`title`, SOTN-40), File Select (`title`), Richter gameplay (`in_stage`, `variant: richter`) & attract demo filter | TAS | `2026-12-12`, BizHawk 2.10 `6684M`: `000400` and `001200` (`title` before `g_api.equipDefs` init; `loading` until SOTN-40, 2026-12-20), `002000` (`ST/SEL` Memory Card check -> `title`), `002800..018000` (`in_stage`, `variant: richter`) | `source.test.ts` |
| Richter's game: the records his start sets aren't clears (SOTN-41) | TAS | `2026-12-20`, BizHawk 2.10 `6684M`: every Richter frame `002800..018000` holds a record at events 4, 9, 12, 14 and 26; Bosses Defeated reads 0 at `002800` (4 before SOTN-41) and 3 at `018000` (Slogra and Gaibon, Hippogryph, Olrox) | `source.test.ts` |
| Location, Map Coordinates, Facing & Live Enemy Dots (`Warg`, `Bloody zombie`, `Axe knight`) | TAS | `2026-12-12`, BizHawk 2.10 `6684M`: `002800` `castle-entrance` (`Warg`), `005000..007000` `alchemy-laboratory` (`90°` East facing `Axe knight` & `Spittle bone` via `0xFF`-terminated `g_EnemyDefs` decode), `009500` `marble-gallery`, `015000` `olroxs-quarters` (`270°` West), `018000` `royal-chapel` | `source.test.ts`, `map.test.ts` |
| Enemy List pictures (SOTN-24) | TAS | `2026-12-17`, the 146 pictures built from `SLUS-00067.f9c90ea5`'s `BIN/MONSTER.BIN` (at the decomp's `OFF_BIN_MONSTER`, checked by the test), each named by its list entry: Warg (`003600`), Blood Skeleton (`005000`), Axe Knight (`007000`) and Bone Halberd (`018000`) of the `6684M` TAS drawn as those frames show them | `pictures.test.ts`, `enemies.test.ts` |
| Map & Icons: all 32 Zone collision floorplans, Normal & Inverted `64x64` overviews, auto-hide pins & 49 ROM icons | not checked | ROM extraction & QuickJS sandbox checks against `SLUS-00067.f9c90ea5` (`32` zones, both castles' overviews, `49` lossless WebP icons and the enemy cards, all listed assets together, pass the sdk's `builtAssetProblems`: every output one the core takes, every layer's floorplan built by some asset); `2026-12-17` the core's `extract-assets castlevania-sotn` (`de17333`) built all 36 assets; later that day, with the rendered rooms, it built all 36 again, with 32 room pictures (largest 0.7 MB), and an Alchemy Laboratory room, cropped to the camera of the `6684M` TAS's frame `007000`, matched that screen's stone, girders and ledges tile for tile, all but the red lattice behind them (an object); later still it built all 36 with both castles' Whole map pictures (0.69 MB each, 3072 px) and every person on the disc, each inside their zone's rooms | `map.test.ts`, `assets.sandbox.test.ts` |
| Alucard's stats: HP, MP, Hearts, Level, EXP, Gold, STR/CON/INT/LCK (base plus gear), ATT both hands, DEF, Rooms, Kills, Play Time | shared saves | `2026-12-16`, BizHawk 2.10, the US disc, each save's Status screen: 3% ([https://fantasyanime.com/valhalla/castlevaniasotn/saves/csotnsave01-Alch_Laboratory.zip](https://fantasyanime.com/valhalla/castlevaniasotn/saves/csotnsave01-Alch_Laboratory.zip)) L2, CON 6, 30 rooms, 12 kills, 0:08:11; 15% (`csotnsave03-Long_Library.zip`) L11, 148 rooms; 44% (`csotnsave08-Long_Library2.zip`) CON 18+4, INT 15+4, LCK 19-1; 97% (`csotnsave14-Second_Castle.zip`) L27, 922 rooms, 5:25:17; 169% (`csotnsave16-Second_Castle3.zip`) STR 31+24, 1597 rooms; 192% ([retromaggedon.com](https://retromaggedon.com/wp-content/uploads/2021/11/CastlevaniaSoTNSaves.zip)) L51, 233798 EXP, 9:54:02 | `save-runs.test.ts`, `source.test.ts` |
| A save edited past the game's limits, shown as the game holds it (SOTN-06) | shared saves | `2026-12-17`, the 208% save's Status screen ([gamebanana.com](https://gamebanana.com/dl/1599157)): ROOMS 1960, CON 999+19, INT 999+30, LCK 999+5, read as 1960 rooms, 208.0%, CON 1018, INT 1029, LCK 1004 | `save-runs.test.ts`, `source.test.ts` |
| Castle Coverage: the game's tenths, cut not rounded | shared saves | `2026-12-16`: the 3% save's File Select shows 3.1% for 30 rooms; the saves' own card titles 97% (922 rooms) and 169% (1597) | `story.test.ts`, `save-runs.test.ts` |
| Relics found and their ON/OFF (Inventory grids, Castle Relics, Relics of Vlad) | shared saves | `2026-12-16`, Relics screens: the 97% save's 21 relics; the 169% save's five Relics of Vlad; the 192% save without the Sword Card, Bat, Ghost and Faerie Cards OFF and the rest ON; the 15% save's Cube of Zoe ON | `save-runs.test.ts` |
| Alucard's spells, by the decomp's `SpellIds` bits | shared saves | `2026-12-16`, Special Moves list: the 192% save (bits 0, 1, 2, 5) lists Hellfire, Summon Spirit, Soul Steal and Dark Metamorphosis; the 97% and 169% saves (bits 0, 1, 2) Dark Metamorphosis, Hellfire, Summon Spirit | `source.test.ts` |
| Rings, Holy Glasses and heirlooms (the key gear grid) | shared saves | `2026-12-16`, Equip screen and its lists: Holy Glasses and Spike Breaker worn, both rings in Other (97%); Alucard Sword and Mail, Dragon Helm, Twilight Cloak (169%); Shield Rod held (192%); Alucard Shield in the hand list of a 208% save from [gamebanana.com](https://gamebanana.com/dl/1599157) | `save-runs.test.ts` |
| Familiar level | shared saves | `2026-12-16`, Familiars screen: Sword LEVEL 10 (97%), 28 (169%); Demon 56 (192%); every familiar's LEVEL read as the save holds it; EXP (`exp % 100`, SOTN-26) not yet held up against the screen | `save-runs.test.ts` |
| Boss records: mission ticks, Bosses Defeated and the clear times | shared saves | `2026-12-16`, the 192% save's Time Attack screen: all 27 entries' names and times match the records at the pack's indices 0..26 | `save-runs.test.ts` |
| Pause and map screens for Alucard: `paused` in each menu, `inMapScreen` on the map, `in_stage` once closed | shared saves | `2026-12-16`, every save: Status, Equip, Relics, System, Spells and Familiars screens, the SELECT map, then play | `save-runs.test.ts` |
| Story flags and map memory at load | shared saves | `2026-12-16`: every snapshot's `g_CastleFlags` and `g_CastleMap` equal the card's `SaveData.castleFlags` and `castleMap`; the entered cells count the rooms explored | `save-runs.test.ts` |

**How the saves ran:** each card loads through `verify/castlevania-sotn-load-save.steps` in an
idle movie whose SaveRAM is the card, and `verify/castlevania-sotn-pause-screens.steps` opens the
screens. `SOTN_SAVE_RUNS` names the folder of runs `save-runs.test.ts` decodes (`.env.local.example`).

**What a PC run would settle:**
- **Story flags and map cells changing**: play past a story event and into a new room, and confirm the flag, Rooms Explored Here and the map pins move with the game's own map.
- **Inverted Castle transition**: enter an Inverted Castle save (`g_StageId >= 0x20`) on the PC and verify live player projection across both an Inverted zone's Local map and the Whole map (Inverted Castle).
- **People**: meet the Librarian, a Ferryman and Maria in play, and confirm each pin is named once the scene ends, and stands where the game shows them.
