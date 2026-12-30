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
  vitals: [hp, mp, level, expToNext, expStep, pow, sta, spd, mag, mdef, gold, silverPoints, chapter, storyline, recruitedCount, keyItemsHeld, rocksHeld, techsLearned, chestsOpened, endgameQuestsDone, playtimeMs]
  inventory:
    items: partial
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: true
    collectibles: true
  reference: [mysterious_sealed_chests, rock_triple_techs, era_time_gates, backstory, story_so_far, people, how_to_play, enemies]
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
  - Rooms' names (`2026-12-25`, CT-17): which room is which, from Data Crystal's list of the game's locations (GFDL), read for the facts; a title is the game's own name for a place, or says what the room is or looks like (`rooms.ts`), each checked against the doors on the disc and the room as drawn. It put right many rooms named by guess before, and the two last worlds, which were the wrong way round (`0x1F6` is the Last Village's, `0x1F7` 1999 A.D.'s).
  - Bosses (`2026-12-25`): which kinds are bosses, from Data Crystal's list of enemy ids (GFDL) and Wikibooks' walkthrough (CC BY-SA); ids only, no text, each checked against the name the disc gives it.
- **Asset Extraction (`gameslate extract-assets chrono-trigger`)**: Extracts all visual and structural assets locally inside QuickJS from the player's disc:
  - **7 lossless WebP ROM icons**: the **Playable Character Portraits** (`Crono`, `Marle`, `Lucca`, `Robo`, `Frog`, `Ayla`, `Magus`) from `IMAI/PICCHARA.BIN` 8bpp PS1 TIMs (`64x64`).
  - **26 Official Chapter Titles (`chapters` `labels` asset)**: extracted directly from `GAME2/MC_WRITE.BIN` (`0xD85C` pointer table) so mission titles use the player's own disc strings without committing game text.
  - **All 8 Era World Maps** (`1000-ad`, `600-ad`, `2300-ad`, `65000000-bc`, `12000-bc-dark-ages`, `12000-bc-zeal`, `1999-ad`, `12000-bc-antiquity`): `96 x 64` metatile (`1536 x 1024` px) continent, forest, mountain, and ocean vector maps extracted from `GAME1/KAZ_ROM.BIN` (`0x7FD00`..`0x7FF80`), pinned with every town, dome, castle, dungeon, and Time Gate entrance.
  - **All 496 Field, Town, Castle, Dome & Dungeon Room Floorplans** (`DATA/SUBMAP.DAT` `0x000..0x1EF`): multi-chunk SNES-LZ + 3-byte RLE tile collision grids (a wall is a block whose shape is one, or whose third byte names no level to stand at, but not one that byte marks as stopping nobody: CT-34) cropped to each room's active header bounds (`GAME1/K_NEW3.BIN @ 0x1D000`), pinned with **all 248 auto-hiding Treasure Chests** (`collectedBy` bound to the 32-byte `chests` bitfield at `0x80010001..0x80010020`) and **all 814 Doorway / Stair / Overworld Exits** (`ROM.BIN @ 0x250000`).
  - **476 rooms and all 8 worlds drawn** (CT-14 to CT-16): lossless WebP pictures of each as the game paints it (`tiles.ts`, `room-tiles.ts`, `world-tiles.ts`, `render.ts`), in parts of their own after every plan. A room's tiles, 16x16 blocks and three layers come from its `DATA/SUBMAP.DAT` package and its colours from `GAME1/K_NEW3.BIN @ 0x1F4C0`; a world's from `GAME1/KAZ_ROM.BIN`. The formats were read off the disc, with the public Super Nintendo hardware notes for how layers go over each other.

## Map

- **Drawn (CT-14 to CT-16)**: the first look at every room and world, with the outline as the other choice, on the same square to the pixel, so pins and dots are where the outline has them. While a room is still being read in, after a load or through a door, the Map names no new place (CT-33). Mist, clouds and skies that drift are left out where they'd hide the ground (`ctRoomRules`, and a list of 14 rooms found by looking); tiles that move are at their first frame. Small rooms are enlarged by whole pixels.

- **Geometry & Layers**: Per-room 2D vector collision floorplans (`per_room` keyed by `roomId = mapId` `0x000..0x1EF`) across 41 Field places plus 8 full-era `1536 x 1024` Overworld maps (`0x1F0..0x1F7`), unified in pixel-exact `[pixelX, 0, -pixelY]` coordinates.
- **Live Entities**: Controlled party leader sub-tile pixel coordinates (`0x8002F800` / `0x8002F880` `8.8` fixed-point tiles on Field maps, the leader's object named by `0x8002E197`; `0x8002E283` / `0x8002E285` on Era Overworlds) and 4-way cardinal facing (`0: North -> 0°`, `3: East -> 90°`, `1: South -> 180°`, `2: West -> 270°`; on an Overworld from the leader's own object, or the Epoch's while flying, CT-08), live trailing party companions (`PC2`, `PC3`) with decoded custom names and HP, visible Field objects as `npcs` dots by kind (a foe, a waiting friend by name, else "Person or object", CT-09), and the parked **Epoch (Wings of Time)** (`0x8002E290..0x8002E29F`) on whichever Era World Map it is stationed.
- **Battles (CT-12, CT-13)**: a battle is fought where the party stands, so the Map stays with it: the party's dots, and each foe's by the name the game's own window gives it, a bar under one that's hurt and a boss's along the top. The battle keeps its own eleven records (HP and MP, `0x80023E2D`), kinds (`0x80028EFF`) and places on the screen (`0x8002FD0C`, `0x8002FD23`); the camera, from the copy of the field's memory the game puts aside meanwhile, turns those into the room's pixels. A hero who falls stays (`0x80028F0A` keeps who began it). While a battle loads and as it ends, everyone's place is the one the copy holds.
- **Places (CT-17)**: 40 places a player walks, by era, and Story Scenes, which holds the 63 rooms only the story shows (a new game's first moments, flashbacks, the endings), named by number so they tell nothing, and the 36 blank stand-ins (Unused Room). No pin leads from a place into one of those.
- **Pins**: Auto-hiding treasure chest pins (`248` chests, each called "Treasure chest", its item or Gold on the card once it's opened: CT-19), clickable inter-location doorway/Overworld exit pins (from the disc's `814` exits), story objective pins (*Telepod Exhibit*, *End of Time Pillars*, *Mother Brain*, *Ozzie's Fort*; we chose their rooms by hand, and each pin sits at the centre of its room's floorplan as the player's disc builds it, so no game coordinate is committed), custom notes, and wayfinding links.
- **Sealed chests and things on the ground (CT-18)**: `20` sealed-chest pins (`17` chests, three of which serve both ages from one room) and `34` for things on the ground, found by reading each room's own script (`scripts.ts`): an object that looks like one, or lies there with nothing drawn, whose set-up asks about a flag that examining it sets as it gives an item. The scripts are in `ROM.BIN`, by a table at `0x36A000` and the number in the room's header (bytes 8 and 9); the format and each instruction's length were read off the game's own interpreter. Ticked from the 512 bytes of flags at `0x80010000`. The game keeps the room's script at `0x80012000`, and an object's number is its slot, so the dot of one with a pin is left out by the same reading. What one holds waits as a chest's does; a sealed chest's card keeps the line on how its pair works, and at "Everything" links what it holds. Maps built before this need building again: until then these things have neither a pin nor a dot, and a chest's name still says what's in it.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters** (Silver Points are read but untracked: Verification, "Untracked"): Active Party Leader Level, the EXP left to the next level (`NEXT`: the leader's record `+0x2B`, CT-10) and what the level takes in all (CT-11), HP/maxHP, MP/maxMP, effective Power/Stamina/Speed/Magic/Magic Defense (with gear bonuses), Gold (`0x80020C53`), Millennial Fair Silver Points (`0x8001005F`), Chapter (`1..26`), Storyline Step (`0x80010000`), Recruited Time Travelers (`1..7`), Key Items Found, Elemental Rocks Held (`0..5`), Total Single/Double/Triple Techs Learned (`0..116`), Treasure Chests Opened (`0..248`), Endgame Side Quests Completed (`0..8`), and Play Time (`0x8002E400..0x8002E405`, a decimal digit a byte).
- **Time Travelers, Key Items & Rocks**: All **7 Playable Heroes** (the party's nine slots, `0x80020980`: three walking, six waiting), **22 Key Items & Legendary Relics** (`Pendant`, `Gate Key`, `C. Trigger`, `Clone`, `Bent Sword`, `Bent Hilt`, `Dreamstone`, `Hero Medal`, `Masamune`, `Masamune II`, `Ruby Knife`, `Toma's Pop`, `PrismShard`, `Moon Stone`, `Sun Stone`, `Rainbow`, `Seed`, `Bike Key`, `Race Log`, `Jerky`, `Tools`, `Yakra Key`), and **5 Triple-Tech Elemental Rocks** (`Black`, `Blue`, `Silver`, `White`, `Gold Rock`) scanned across both the 256-slot inventory (`0x80020400`) and equipped character slots. A key item the story used up still counts as found (CT-23): by what it became or was traded for, the quest it was needed for, for the Ruby Knife the chapter after, or, for Toma's Pop, the Moon Stone, the Jerky and the Tools, the bit their room's script sets as they change hands. A New Game + brings the Rainbow with it, but neither Masamune. The Masamune is one item, held as the reforged key item (`0x52`) or as Frog's sword (`0x3D`). An item has no picture, for the disc has only a sign for its kind: its slot shows its name (PICS-01).
- **Walkthrough, Missions & Collectibles**: 5-act `walkthrough` (from Leene Square to each endgame quest, the Black Omen and Lavos: CT-24; on an era's map the way in to the place Next names has the app's Next mark, NEXT-01), 26 Main Story chapters + 8 Gaspar endgame side quests (`0x80010057..0x800101A8`, each with its place and what it gives), and 5 Collectible checklists: Time Travelers, Key Items, Elemental Rocks, and the two built from the disc, every Tech (CT-06) and the chests still shut (CT-07: each row is what the chest holds, so below "Everything" the ones still shut are only counted). A Time Traveler's details are titled by name, with the era and element on their own rows. Each row is named for the thing alone, with its Where, Needs and Reward on their own lines, the same as its item details (`docs/specs/facts.md`).
- **The manual (Ref, CT-01 to CT-05)**: after the pack's own sections, Ref reads like the game's manual (`manual.ts`, text in `manual-text.ts`): Backstory (the Millennial Fair, Lucca's telepod, who you play), shown from the start; The Story So Far, the opening at the Fair from the start, then each part from the first save chapter (worked out from the storyline step `0x80010000` as `GAME2/MC_WRITE.BIN` does) that comes after everything it tells; Characters, Crono, Marle and Lucca from the start, then Frog, Robo, Ayla and Magus each once the save holds them and the chapter they join in has come; How to Play, the PlayStation's buttons, Active Time Battle, Techs and Combos, magic, time travel, the party, saving and New Game +. Crono's fate at the Ocean Palace, Magus's identity and what Lavos is are told only in their parts; the rest of the pack's text keeps them back too (CT-05). The text is ours, from the US SNES and PlayStation manuals, BradyGames' PlayStation guide, the Nintendo Player's Guide, Wikipedia and the Chrono Compendium, three agreeing for every fact, and only the original story (nothing from the Nintendo DS release's additions).
- **Enemies (Ref, CT-28 to CT-30)**: every named foe with its health, level, what the four elements do to it and the first place it lives in, read when the maps are built from the disc's own table (`ROM.BIN @ 0xC4800`), its list of names (`GAME1/YANBIN6.BIN`) and what each room's script loads (`enemies.ts`). The game keeps no list of foes met, but a boss's fight moves the story on or sets a flag of its own in the room's script, so each boss is named once that is there (`foes.ts`); any other enemy once the place it first lives in is behind the player, whether or not it was fought. A foe on the Map opens the same card. 42 cards say how to win, in our words, from what both BradyGames' and Nintendo's guides say. Maps built before this need building again.
- **Reference & AI**: Mysterious Sealed Chests `600 A.D. -> 1000 A.D.` double-loot upgrade guide, Elemental Rock Triple Techs (each titled by its name, with its rock and its three heroes on the Needs line), all 8 Era Time Gate routes, flame-vermilion & copper-parchment `psxTheme`, low-HP status strip, live state facts, and era-aware prompt chips.

## Limitations

- **Not tracked:** what the leader's level takes in all (for a bar), until the game has loaded its own table since GameSlate started: in the field no place holds it dependably, so it waits for an Overworld, a battle, a menu or a file's load. The EXP left is always there.
- **Not tracked:** standard shop consumables (`Tonic`, `Heal`, `Revive`, `Shelter`) and non-relic store-bought weapons/armors are not listed individually in the Inventory slot grids.
- **Not tracked:** the Fair's Silver Points, the Telepod's warp and the game-over screen (the Untracked table under Verification): no run has shown them, so the app says not tracked rather than 0 or missing.
- **Not tracked:** the last fight. The game saves nothing after Lavos falls but a New Game +, which starts the story again, so the last chapter never ticks, and Next stays on "Defeat Lavos" once every quest is done.
- **Not tracked:** the Jerky the castle's Chef gives for Zenan Bridge, once it's handed over: the Jerky listed is the one for Porre in 600 A.D., and it counts once that is given away.
- **Not shown:** 20 rooms aren't drawn and keep their outline, and the build's `picture-<place>` notes list each with why. 16 have no pictures on the disc (the blank room a new game starts on, the title's, parts of the endings); the Blackbird's four outer decks are stored with a stand-in pink the game replaces as it runs.
- **Not shown:** walls in the outline of 8 rooms, a plain box each, for the disc marks none: the Black Omen's outer deck, the Fort's outer wall, the Blackbird from above, in flight and in its hangar, where the Epoch lands and docks, and Lavos's core.
- **Not shown:** what the story changes in a room or a world after you arrive (a wall that opens, a bridge that's mended, a wood that grows): the drawing is the place as the disc stores it.
- **Not shown:** about three dozen rooms the disc fills with the same blank stand-in are drawn as that: a plain dark red room. No door in the game leads into them from outside.
- **Not shown:** Endgame Quests on Items open no checklist of what's left (design rule 12): Missions lists the eight, each with its tick, under Endgame — Era Side Quests (`plugin/live.test.ts` names it; the list only shrinks).
- **Not shown:** things a script hands over in some other way than a sealed chest or a thing on the ground have no pin: Toma's grave's Speed Tab (West Cape), the HyperEthers and the Elixir by the walls of the Northern Ruins, the SilverRock in Laruba Ruins, the Black Rock in Kajar, the Magic Tab at the Denadoro Mts. Lookout, what the Nus of Kajar and Enhasa give, and all that people hand over.
- **Not shown:** a sealed chest or a thing on the ground the game hasn't put there yet (until the Northern Ruins are mended, say) has no pin until it does. Two more are left over in the scripts of the Northern Ruins and the Terra Cave, outside the part of the room the game uses, where nobody can stand.
- **Not shown:** the game holds townspeople and things (a save point, a sparkle that gives nothing) as the same kind of object, so a dot with no pin says "Person or object".
- **Not shown:** in How to Play, Circle (cancel, and dash while held): only the US manual's Basic Controls page names it, read by eye, with no second source; Cross, Triangle and Square each have one. In Enemies, Lavos and the shapes it takes: nothing is saved after that fight, so there is no record to name it by.
- **Not shown:** how to beat Golem, Super Slash, Atropos XR, Magus on the North Cape, and Lavos: the two guides don't agree on it, or only one says.
- **Not shown:** in a battle, health for what the game leaves unnamed (a boss's hands and halves, and the last fight's true target) or what misleads (the Dragon Tank's head and wheel, Ozzie, the last core, Flea's double). The R Series, the Golem Boss (who runs), Spekkio, Gato, Lavos's copies of earlier bosses and Lavos at the Ocean Palace, a fight meant to be lost, have the small bar only, as do the helpers a boss brings that fall by themselves.
- **Can be wrong:** the lit figure on the wall panels of the Blackbird's two long halls is drawn bright pink, as the disc stores it: the game may show another colour, and no recording stands there.
- **Can be wrong:** in a battle the leader's arrow points the way they faced as it began, and a view that moves during a fight would shift every dot: none was seen to.
- **Can be wrong:** a hero the story takes away leaves the heroes, and their Techs leave the count and the list, until they're back. One who is only elsewhere for a scene (Marle at the start of 600 A.D., everyone but Crono in the prison) stays, though the game's own party screen leaves them out for that while.
- **Can be wrong:** the Black Omen ticks once it has been brought down in any one age, though it can be cleared in three.
- **Can be wrong:** a sealed chest its partner emptied ticks as if it had been opened, and then names what it held, though you never had it (CT-19): the game keeps one flag for both.
- **Can be wrong:** a chest you're routed to stays drawn, greyed, under the pin that names what was in it, until the route is cleared.
- **Can be wrong:** the disc names nothing in three chests (in Truce, the Geno Dome, and Keeper's Dome & Death Peak), so their cards don't say what they hold. The one in the Truce Inn is shut in every shared save: it may be out of reach, and would then stay on the list of what's left. Map 0's, on the title's own map, is left out.
- **Can be wrong:** in Enemies, a tick on an ordinary foe says its place is behind you, not that you fought it; two sets of fights that share a name (Slash, Flea Plus, Super Slash) are told apart by level alone; a boss's magic can change what an element does during its fight, and only Magus's card leaves the elements out for it. An element that heals a foe rather than doing nothing may be listed under what it is immune to: BradyGames' guide has the Blue Beast absorb water.
- **Can be wrong:** in Enemies, not seen in play: the marks of the fights at the end that one shared save alone has (Sun Palace, Giant's Claw, Geno Dome, the Sunken Desert, Ozzie's Fort, Death Peak, Yakra XIII), and those none has: Magus at North Cape, and Queen Zeal and the Mammon Machine. They were read from the rooms' scripts.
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
  - **Disc extraction & binary verification**: verified `SLUS_013.63` header & resident signature, `GAME1/K_NEW3.BIN` 244 item & 117 tech names + 249 chests, `GAME2/MC_WRITE.BIN` 26 chapter titles, all 8 `GAME1/KAZ_ROM.BIN` Era Overworlds, all 496 `DATA/SUBMAP.DAT` room floorplans, and all 7 lossless WebP ROM icons (`addresses.test.ts`, `map.test.ts`).

- **Shared-save runs (`2026-12-23`)**: a memory card shared online with twelve files ([MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs), `SLUS-01363-1.mcd`, uploaded to GameFAQs by houfas), loaded from power-on in PCSX ReARMed (headless) by recipes written first and followed blind, the screenshots read afterwards. Twelve runs, one a file, open the party, EQUIP, ITEM and TECH screens; twelve more walk fields and Overworlds, fight, open a chest, save again and fly the Epoch. `save-runs.test.ts` (gated on `CT_SAVE_RUNS`) holds each up against the card; the card and snapshots stay off the repo.

- **Staged-save runs (`2026-12-28`)**: seventeen saves from the Fair's end to the last fight, each loaded from power-on on the US disc in PCSX ReARMed (headless) by a recipe written first and followed blind; the field, party, ITEM and TECH screens were read afterwards. Five are files of the card above: two of them early in a New Game +, one in the Lavos Tunnel on a New Game +, one with Crono still gone at the very end, one with everything done. Twelve are Super Nintendo saves shared on Fantasy Anime ([one page](https://www.fantasyanime.com/squaresoft/ctsaves-srm.htm), and [another](https://www.fantasyanime.com/squaresoft/ctsaves-enhasa.htm)), most from one set made after each part of the story and each side quest, put into a block of that card: the PlayStation game keeps the same 2,560 bytes in the same order, so only the letters of the names and the check sums were changed. The real game loaded every one. Saves, cards and snapshots stay off the repo.

- **Battle runs (`2026-12-25`)**: the same card's file 5 loaded from power-on in BizHawk 2.10 (`Nymashock`, `SCPH-5501`), then a walk into two foes in Truce Canyon (`0x070`), presses written first and followed blind (`verify/chrono-trigger-battle.pokes` holds them). One run as it is, one with a foe's HP poked to `2000`, one with that and each hero's HP poked to `1`, one with a foe's kind poked to Yakra's before the battle loads. `battle.test.ts` (gated on `CT_BATTLE_RUNS`) checks them; the snapshots stay off the repo.

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals: HP, MP, Level and the five stats (base plus gear) | shared saves | `2026-12-23`: EQUIP and party screens of the twelve files, three heroes each, every one read from their own `0x50` record; `55/70` seen after a poke in `013350` | `save-runs.test.ts`, `source.test.ts` |
| EXP left to the next level, and the level's step (CT-10, CT-11) | shared saves | `2026-12-24`: `NEXT` on the party screen against memory for three heroes (`1510`, `16699`, `17847` in one file), and falling by the EXP a battle gave, for each of the three. The last level from a poke: a hero put one EXP short of level 99 won the game's own battle, and the screen and memory then read `0`; another levelled up to the table's own step less what was left over. The table sat whole at its place in every snapshot of the Overworld, battle, menu and memory-card overlays | `source.test.ts`, `save-runs.test.ts` |
| Gold & Play Time | shared saves | `2026-12-23`: the file list and party screen of all twelve files (`00:03` to `17:28`); gold `14800` -> `15160` -> `15460` across a battle and a chest in the Denadoro Mts | `save-runs.test.ts` |
| Key items & Elemental Rocks | shared saves | `2026-12-23`: the ITEM pages of the twelve files list what the pack holds; first seen poked in `013800` (Pendant, C. Trigger, Gold Rock) | `save-runs.test.ts`, `addresses.test.ts` |
| The heroes with the party, and who leads (CT-21) | shared saves | `2026-12-28`: the TECH pages of eight of the seventeen saves list just the heroes the pack does: no Frog from the cathedral until the sword is mended, no Crono after the Ocean Palace, nor in a file that reached the end without him. In about 80 blocks no slot held anyone the game's own list of who ever joined lacks; that list keeps those who left. `2026-12-23`: Crono and Magus each leading a file | `source.test.ts`, `save-runs.test.ts`, `manual.test.ts` |
| Endgame side quests (CT-22) | shared saves | `2026-12-28`: each bit is clear in the save made before its quest and set in the one after, and stays set. Gaspar's own script asks about the same six to say which are open. The seventh, Crono's return, is set from the save after Death Peak and clear in the file that ends without him; the eighth, the Black Omen, only in the four files past it | `source.test.ts`, `pickups.disc.test.ts` |
| Key items the story used up (CT-23) | shared saves | `2026-12-28`: the ITEM pages hold the Bent Sword, Bent Hilt and Dreamstone until the Masamune takes their place, the Ruby Knife until the Ocean Palace, the C. Trigger and the Clone until Crono is back; the bits for the Pop, the Moon Stone, the Jerky and the Tools are clear before and set after in the saves, and set beside the hand-over in the disc's scripts; seven New Game + files hold no Masamune before the story gives it | `source.test.ts` |
| Chapter & Storyline Step | shared saves | `2026-12-23`: the file list's chapter for all twelve files (steps `8` to `214`); the file at step `93`, saved again in play, took the chapter the pack said | `save-runs.test.ts`, `source.test.ts` |
| Techs learned (CT-06) | shared saves | `2026-12-23`: TECH screens of four files: each hero's own, a greyed one against a clear bit (Frog's Squash), Dual Techs by pair and Triple Techs by trio, some learned and some not. A New Game holds later heroes' first Techs already, so nobody's count until they join | `checklists.test.ts`, `save-runs.test.ts` |
| Chests opened (CT-07) | shared saves | `2026-12-23`: a Denadoro Mts chest opened on screen, its own bit and no other set, the count `40` -> `41`; opened bits from chest `10` to chest `246` across the files | `save-runs.test.ts`, `checklists.test.ts` |
| Sealed chests and things on the ground (CT-18) | shared saves | `2026-12-25`: the 512 bytes of flags read as each of the twelve files saved them. Across eight files that are one play, two flags come on and none goes off: the Small Throne Room's Magic Tab, and the Kajar Magic Lab's Speed Tab, in the bag from the same save on. `10` of the `20` sealed pins and `18` of the `34` others are ticked in some file. In no file: Truce Inn's two, Heckran Cave, Porre's four, Magic Cave, Guardia Forest's Speed Tab and the King's Tower's in 600 A.D.; and sixteen things on the ground. No recording shows one being taken, or stands in a room with one, so the dot left out is held by a made-up room only. Every sealed chest agrees by age, room and treasure with [Gamer Corner Guides' list](https://guides.gamercorner.net/ct/sealed-treasures) (facts only; the treasures of the Northern Ruins from the Brady guide, which also names most of the rest), and seventeen of the others with Brady's walkthrough | `pickups.disc.test.ts`, `pickups.test.ts`, `save-runs.test.ts`, `source.test.ts` |
| Overworld position and heading, the Epoch parked and in flight (CT-08) | shared saves | `2026-12-23`: walks in four directions on several eras' Overworlds; the Epoch boarded, flown and landed three times in 1000 A.D., at two spots, its dot where the screen has it | `save-runs.test.ts`, `source.test.ts` |
| Field dots by kind (CT-09) & battles | shared saves | `2026-12-23`: foes in the Denadoro Mts and in 65,000,000 B.C., companions following by name and HP, townspeople; the battle flag through the fights | `save-runs.test.ts`, `source.test.ts` |
| Battles: foes' places, names and health, bosses (CT-12, CT-13), and the party's HP in one | shared saves (poked) | `2026-12-25`, battle runs above: every fighter starts within 1 px of where the field had it; the game's own line reads `2000/2000` then `1008/2000` as memory does; a hero's `970` falls to `969` on screen and here. The camera held against the scroll in 176 snapshots of one room and by eye in two others. A foe poked to Yakra's kind is named and marked; no real boss's fight was seen | `battle.test.ts` |
| Phase: BIOS/boot (`loading`), `OP.STR` / Pendulum Title / File Select / Name Entry (`title`), Field & Overworld (`in_stage`), Party & Item Menus (`paused`) | attract (boot recipe) | `2026-12-14`, BizHawk 2.10 `000031..000500` (`loading`), `002001..004311` (`0x0A` / `0x09` / `0x0C` / `0x08` `mapId == 0` -> `title`), `005900` (`0x06` `KAZ.BIN` -> `in_stage`), `011120..012560` (`0x04` `KOK.BIN` -> `in_stage`), and `013350..013800` (`0x08` `MENU.BIN` `master == 1` -> `paused`) | `source.test.ts` |
| Field & Overworld Coordinates: `KOK.BIN` 64-slot `8.8` sub-tile player & NPC positions/facing + `KAZ.BIN` 1000 A.D. Overworld pixel tracking | attract (boot recipe) | `2026-12-14`, BizHawk 2.10 `005900` (`1000-ad` `0x1F0`), `011120..011310` (`cronos-house` `0x002` Bedroom: south, west, south, east, position and heading following), and `012450` (`0x001` 1F, facing east, + Mom/Cat NPC dots). The Overworld position and the dots are held by the shared saves above | `source.test.ts`, `map.test.ts` |
| Map, Chapter Labels & Icons: 8 Era Overworlds, 41 Field places (`496` rooms, `248` chests, `814` exits), 26 Chapter labels & 7 WebP icons | not checked | ROM extraction & QuickJS sandbox checks against `SLUS-01363.12d8bb23` (`48` assets pass `isValidAssetOutput`) | `map.test.ts`, `addresses.test.ts`, `assets.sandbox.test.ts` |
| Rooms and worlds drawn (CT-14, CT-16) | shared saves, attract (boot recipe) | `2026-12-25`: the recorded screens of eight rooms and four worlds held against the drawing at the game's own camera, through the pins' transform: 70% to 97% of a room's sampled pixels are the same (the rest is people, windows and moving water), and one pixel off in any direction matches worse. 600 A.D. lies under drifting cloud, so 54% of it; Zeal's clouds drift apart from its islands, 64%. The other rooms were looked at, each drawn, not held against the game | `render.disc.test.ts`, `render.test.ts`, `tiles.test.ts` |
| Silver Points (`0x8001005F`), the Telepod's warp & Mode-7 Game Over (`mode7 == 7 \| 8`) | not checked | Retail `KOK.BIN` / `MINIGAME.BIN` disassembly and synthetic RAM unit tests. Shipped untracked (Untracked below) | `addresses.test.ts`, `source.test.ts` |
| Ref: the manual (Backstory, The Story So Far, Characters, How to Play) | written text | CT-01 to CT-05; the story's later parts and the companions wait on the chapter and the inventory; the buttons read by eye from the US PlayStation manual's page | `manual.test.ts` |

### Untracked

`plugin/chrono-trigger/evidence.ts` lists these groups; `CT_TRACKED` turns one on once its evidence is recorded here, in the same change (`source.test.ts` checks this table lists every group still off). Until then the state leaves the group's fields out. The route: three snapshots whose screen shows the value, one of them a change, and a stride on two instances (`.claude/rules/memory-offsets.md`). Whether a BizHawk boot recipe with pokes counts as a PS1 run is with the maintainer; the runs below are named by what they must show, not by their type. The shared saves above settled the rest.

| Group | Fields left out | Why | What would lift it |
|---|---|---|---|
| `silverPoints` | `silverPoints` | 0 in every file of the card and in every staged save: none was at the Fair | The Fair's Silver Point counter shown changing across three snapshots |
| `warp` | `inTimeWarp` | The warp overlay was never loaded | The Telepod's warp at the Fair |
| `gameOver` | `gameOver` (a wipe reads as a cutscene) | Never seen | A lost battle reaching the Game Over screen |

**What a PC run would settle:**
- **A boss's fight**: hold its bar up against the Sightscope's line, and see whether the view moves during it.
- **Time Gate transition (`WARP.BIN`)**: step onto Lucca's Telepod at Leene Square on the PC to cross into 600 A.D. Truce Canyon (`0x070`).
