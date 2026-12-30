---
gameId: xenogears
title: Xenogears
builds:
  - id: SLUS-00664.25adc86e
    label: US Disc 1 (SLUS_006.64)
    verification: attract_only
  - id: SLUS-00669.f566b6af
    label: US Disc 2 (SLUS_006.69)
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
    objectives: false
    pointsOfInterest: true
    autoHideCollected: true
    customNotes: true
    wayfinding: true
panels:
  vitals: [hp, ep, level, expToNext, atk, def, agi, eth, ethDef, gearHp, gearFuel, gold, disc, chapter, storyProgress, heroesRecruited, gearsUnlocked, keyItemsHeld, rareEquipHeld, deathblowsLearned, playtimeMs]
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
  - `SLUS-00664.25adc86e` (US Disc 1): data-track SHA-1 `12db8ccb93516c391630f046a143762337cc21f4` from `mabel drive sha1` (`2026-12-13`).
  - `SLUS-00669.f566b6af` (US Disc 2): data-track SHA-1 `0a4c56e6c64db11f8eada43545c2af08e948665c` from `mabel drive sha1` (`2026-12-13`).
  - Struct, LZSS, hidden `LBA 0x18 / 0x28` filesystem, and 3D walkmesh/worldmap formats were derived from `yaz0r/Noah` (MIT License, `Copyright (c) 2024 Noah authors`, listed in `THIRD_PARTY_NOTICES.md`) and verified against retail `SLUS_006.64`, `SLUS_006.69`, and `field.ovl`. Non-MIT debug room strings (`fieldNames.cpp`) were excluded.
- **Asset Extraction (`mabel extract-assets xenogears`)**: Extracts all visual and structural assets locally inside QuickJS from Disc 1 alone, Disc 2 alone, or both discs together:
  - **28 lossless WebP ROM icons**: all **11 `48x48` 8bpp Character Status Portraits** (`Dir 0x10 File 1 sub[4]`, including Sword Citan & Adult Emeralda), **11 `24x24` 8bpp Mini-Portraits** (`sub[1][18..28]`), **4 Menu & Zohar Emblem TIMs** (`sub[1][0,1,2,31]`), and **2 Field Compass Ring/Rose TIMs** (`Dir 4 File 167`).
  - **15 pictures of the Gears** (`gears`), drawn from the models the battle loads: the battle's program (`Dir 0x10 File 12`) has a table at `0xC5A4`, two bytes a Gear slot, whose first is the file (`Dir 0x29`) the Gear's own start after; `+1` holds textures, parts and joints, `+2` the poses, the first of them the Gear standing (Noah's `createGearLoadingFileRequests`, `mechaSetPoseFromKeyframe`) (XG-33).
  - **6 dialogue portraits** (`portraits`) for the people in Ref who never join the party: `64x64` 8bpp TIMs, `Dir 4 File 0x46 + n` (XG-11).
  - **68 Scenario Chapter Titles (`chapters` `labels` asset)**: decoded locally on the player's PC from `Dir 0x11 File 1`'s `354` Full-Width Shift-JIS save-block chapter strings (committed fallback titles are numbered `Chapter 1`..`Chapter 68`).
  - **World of Xenogears Map (`ignis-world-map`)**: `128 x 128` radar terrain contours (`Dir 0x24 File 46 sub[6]`, all of the picture, 256 world units a pixel: XG-16) projected into `[wx, 0, -wz]` (`32768 x 32768` world units) and pinned with named towns, sanctuaries, dungeons, Anima Relics, and Deus across all 9 World Map progression configurations (`Dir 0x24 Files 44..132`).
  - **All 729 Playable 3D Field Walkmesh Floorplans (`Dir 4`, `0..729` minus `490` Title Screen)**: decompressed `sWalkMeshBundle` walkable/jump-ledge triangle meshes and boundary wall edges across 31 regional locations (not a field's last mesh, which only the camera is kept over: XG-17), pinned with **doorway & World Map exits** (`fieldTriggerData` quads + `OP 0x98/0x47/0x12/0x56`), **78 Memory Cube Save Points** (`OPX 0x99 0x01` + `OPX 0x55/0x57`), and **Treasure Chests** (`OP 0x8C/0x8F`, but not the light-blue cubes that share the script with the item code `0x7700`, no kind of item; labeled dynamically from `Dir 0x11 File 5` item tables, ticked by the one bit the chest's own script sets, `OP 0x3A`, `OP 0x3F` or `OPX 0x0A`, in the script or in the `act[0]` slot it calls: XG-09; whoever else gives something, by the bit that keeps the gift back once it's set, is set whenever the gift is given and never without it, and is touched by nothing else in the field (`gift-flag.ts`): XG-12).

## Map

- **Geometry & Layers**: Per-room 2D vector floorplans (`per_room` keyed by `roomId = fieldMapNumber` `0..729`) plus the full-world `ignis-world-map`, oriented North-up (`+X` East, `+Z` North).
- **Shaded by height (HEIGHT-01 to HEIGHT-06):** the app shades the ground by its height relative to the player: theirs is always the same mid grey, higher ground is lighter, lower ground darker. The heights are the walkmesh's own, y up (the game's runs down); the grey stops changing 600 units away. A walkway over other ground is outlined in grey, a ledge to jump to in violet, wherever the player is. The World Map keeps its own colours.
- **The game's own ground (XG-18 to XG-22)**: the Map opens on a picture of the room seen from straight above, in the textures of the player's disc; the outline above stays as a choice. Of the 729 fields 583 have one, and the World Map (`Dir 0x24` files 45 and 52) as it is when the story begins. The picture and the outline share one frame (`xgRoomGround`), so everything on the Map is on the right spot in both, and no line is painted in. What stands more than 100 units over the ground is cut away, but ground with nothing drawn at its own height shows the lowest thing over it (which counts as drawn for XG-20); nothing more than 64 units past the outline's ground is painted, and what is past it is dark and fades out. Dark rooms are raised so they can be read. A picture has about a pixel a texel of the floor's, 480 to 1000 a side.
- **What a picture shows (XG-19)**: the room as it opens. `things.ts` reads the field's things and what every actor's first two scripts do to them: what they hide, themselves or by the scripts they call, or may by how the story stands, isn't drawn, nor is what gives an item (its pin tells it). In 20 fields a script picks which piece of the ground itself is there, or can't be read, so they keep their outline alone.
- **Building it**: maps built before 0.4.50 show only the outline: build them again from the cog. The outlines come first, all of them in about half a minute on the dev laptop, then the pictures in parts of eight rooms: the whole build takes four to five minutes there by how busy it is (about half a minute without pictures), fills 50 MB (32 MB before), and uses up to 1.3 GB of memory (1.0 GB before). Disc 2 adds nothing to the maps: its fields are the same.
- **Live Entities**: Controlled 3D Field actor position (`sFieldScriptEntity + 0x20..0x28`, `vx >> 16`) and 4096-step 2D sprite facing yaw (`sFieldScriptEntity + 0x108`: `3072: North -> 0°`, `0: East -> 90°`, `1024: South -> 180°`, `2048: West -> 270°`), live visible 2D party companion & NPC sprites (`(eFlags & 0x60) === 0x40 && (scriptFlags4 & 0x800) === 0`) as `npcs` dots, and live World Map radar coordinates (`0x8009D55C..0x8009D564`) with the heading from `0x8006EE58` (`0: North -> 0°`, `1024: East -> 90°`), on foot and in a Gear; in a World Map battle, the spot it began (XG-07).
- **Names (XG-30, XG-31)**: people go by the name over their own lines, read from the running game: the field's lines and script (pointers at `0x800ADBF0` and `0x800ADBF8`, found by searching recorded snapshots for the disc's own unpacked lines and script, then for the words that point at them: the same two addresses in 23 and 24 rooms), and in it the slot each actor runs when talked to (`talk.ts`). A name in another slot is often someone else's line in a scene, so none is taken from there. Who has no name is "Shopkeeper" or "Someone to talk to"; who says nothing isn't marked. Rooms are "Shop", "Gear shop" or "Memory Cube" where their scripts say so, else counted within their place.
- **On the World Map** the way in to the place Next names has the app's Next mark (NEXT-01), and a Disc 2 place is a "?" until the player has been there (XG-29), as the Lighthouse and Duneman Isle are until Side Quests names them (XG-32).
- **Pins**: Treasure chest pins, ticked as the game opens the chest (XG-09); whoever or whatever else gives an item or money, called "Gift" (XG-10) and ticked as it's given where its script keeps one bit for it (XG-12); what each holds is on its card, held back until it's found (XG-15: maps built before this need building again); Memory Cube save-point pins, inter-room and World Map doorway exit pins, custom notes, and cross-location wayfinding links.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters**: Active Party Leader Level, the Exp left to the next level (`Next LV`: the leader's record `+0x44`, XG-14), HP/maxHP, EP/maxEP, Lead Gear HP/maxHP & Fuel/maxFuel (automatically promoted into the status strip when mounted in a Gear!), Gold (`0x8006EF58`), Disc (`1..2`), Scenario Progress (`0..353`) & Chapter (`1..68`), Recruited Heroes (`1..9`), Hangar Gears & Omnigears (`0..15`), Key Items Held (`0..28`), Signature Accessories & Ultimate Gear Parts (`0..16`), Total Deathblows Learned (`0..76`), and Play Time (`0x80059488`, in 1/60 s; `0x80059370..0x80059484` is the clock since power-on). Attack, Defense, Agility, Ether and Ether Defense are read but untracked.
- **Heroes, Gears, Key Items & Parts**: All **9 Playable Heroes** (`0x8006F364`), **15 Playable Gears & Omnigears** (`Weltall`, `Weltall-2`, `Vierge`, `Heimdal`, `Brigandier`, `Renmazuo`, `Stier`, `Giant Chu-Chu`, `Seibzehn`, `Crescens`, `El-Andvari`, `El-Fenrir`, `El-Renmazuo`, `El-Stier`, `Xenogears` gated by `partyFrameMask` `0x8006F366`), **28 Key Items** (`0x4C..0x6C`, less the five the game never gives, XG-24), and **16 Signature Accessories & Gear Parts** (`Speed Shoes`, `EtherDoubler`, `Jr. Dolls`, `Mermaid Ring`, `Combo Star`, `MomentoChain`, `Frame HP90`, `DeathBlower 1–3`, `GNRS50`, `X Charger`).
- **Walkthrough, Missions & Reference**: 6-act `walkthrough` covering Disc 1 & Disc 2, all 68 Main Story chapters + 4 Side Quests, 5 Collectible checklists (heroes, Gears, key items, signature gear, and every Deathblow by fighter, built from the disc, XG-06; each row named for the thing alone, with its Where, Needs and Reward on their own lines, the same as its item details), and 4 Reference sections (*Deathblow Hidden Proficiency & AP Banking*, *Gear Fuel & EtherDoubler Scaling*, *Gear Upgrades & Hyper Mode*, *Permanent Missables*; what is late in the story waits until it's there, XG-28), styled in a Zohar amethyst-violet & dark Solaris cockpit `psxTheme`.
- **The manual (Ref, XG-01 to XG-05)**: after the pack's own sections, Ref reads like the game's manual (`manual.ts`, text in `manual-text.ts`): Backstory (who you play, the war on Ignas, Lahan), shown from the start; The Story So Far, both discs in seventeen parts, each opening at the first chapter after everything it tells (the scenario value the Missions read, grouped into the disc's 68 chapters); Characters, Fei and Citan from the start, then each person once the chapter after their first scene is reached; How to Play, the PlayStation's buttons, fighting on foot and in Gears (AP, Deathblows and Combos, fuel, Attack Level, Charge and the Booster), Ether, Chi and Arcane, getting around and saving. Who Fei, Elly, Grahf and Wiseman were before, what Citan does for Solaris and what Id is are told only by the story's own Disc 2 parts (XG-05). The text is ours, from the US manual, BradyGames' guide, a Chinese guide and the English and Japanese Wikipedia, two agreeing for every fact.

## Limitations

- **Not tracked:** what a level takes in all, so an app's bar can't be filled from this pack: the game's table is loaded only with its menu and on some fights, at a different place each time.
- **Not tracked:** standard shop consumables (`Aquasol`, `Rosesol`, `Omegasol`) and common store-bought weapons/armors are omitted from the Inventory slot grids (though every chest carrying them still says its item's name on its card).
- **Not tracked:** Attack, Defense, Agility, Ether and Ether Defense: the record holds them before equipment, so they'd read lower than the Status screen (30 for its 32). The Yggdrasil on the World Map, the Battling arena and the game-over screen: no run has shown them (the table under Verification).
- **Not tracked:** six of Disc 1's 174 chests are pinned but never tick: the game sets no bit for the four in `Field 393`, and one of two bits, by the story, for two (`603` and `604`).
- **Not tracked:** 59 of Disc 1's 233 treasure pins aren't chests but people, creatures or spots that give something. They share the Treasure Chests category and are called "Gift". 24 tick as they're given (XG-12; on Disc 2, 10 of 22); 35 never do, as no one bit says they've been given:
  - 19 can still give once each bit their script sets is set: they give again, or by the story, or have several gifts (the Sewer Keys, Bledavik's four Iron Mails, Shevat's Power Ring S).
  - 13 set no bit at all (prizes and exchanges, the Shevat and Merkava Maps, the Mermaid Ring).
  - 3 set the bit without giving too, or give without setting it (the RPS Badge, 120 G and an Aquasol in Lahan).
- **Not shown:** names for most rooms. The disc has none, so most of a place's floor buttons are a count ("Area 3"), and a door between two such rooms is a "Doorway". On Disc 1, five in six of those who talk have no name of their own, or have two.
- **Not shown:** the Gears' pictures (XG-33) on maps and pictures built before this version: build them again from the cog. They stand still, without the whips of Brigandier and El-Andvari.
- **Not shown:** key items, accessories and Gear parts have no picture: the asset code builds none from the disc, so their slots and rows show the app's "?" frame rather than a pilot's portrait or a menu emblem standing in (one thing, one picture).
- **Not shown:** two Where lines are left out: Xenogears (sources named two places) and Combo Star (no field script on either disc gives one, and its shop isn't known). Five key items the bag has names for have no row, as no script on either disc gives them and no shared save holds one: UFO Photo, Chu-chu Doll, Chu-chu Idol (the one given is an accessory), Rock and Dirty Badge.
- **Not shown:** the Spider and the Dog Food untick once handed over (XG-37): the game keeps nothing that says they were had. A Spider Web bought in Shevat and lost in the fountain does too, unless the player also had Lahan's, or fishes the Dark Rock out later. Each other key item stays ticked, by a mark read from both discs' scripts (`items.disc.test.ts`); no run has watched one untick or stay.
- **Not shown:** Xenogears triggers random turn-based encounters on Field walkmeshes and the World Map rather than spawning visible roaming enemy sprites on the field (`actors.enemies: none`).
- **Not shown:** the portraits of Grahf, Shakhan, Ramsus, Miang, Margie and Wiseman on maps and pictures built before 0.4.37: build them again from the cog to get them.
- **Not shown:** how the game ends: The Story So Far stops where the last chapter starts, before the last dungeon, as no later value says the ending has been seen. Disc 2's people have no entry in Characters yet (Krelian, Taura, Emperor Cain).
- **Not shown:** How to Play leaves out two battle buttons only the US manual names: the strong blow (Square, 2 AP) and ending a turn to bank AP (Circle). Neither BradyGames' guide nor our boot recipe gives Square's AP cost or Circle's turn-ending, so the two are left for a second source.
- **Not shown:** 146 of the 729 fields have no picture, only their outline: 17 with nothing to draw, 20 whose ground a script picks, and 109 where the game draws less than half of the ground (a scene's stage, the sky). Elsewhere, a piece of ground the game draws nothing on is left empty in the picture.
- **Not shown:** in the pictures: treasure chests and whatever a script may take away (a door, a lift, a person's belongings), what always turns to face the camera, and in a town the middle of a house, whose roof is cut away.
- **Can be wrong:** in a battle, HP, EP, Gear HP and fuel stay as they were when it began: the fight keeps its own and writes them back at the end.
- **Can be wrong:** a fighter the story takes away for a while keeps their place among the heroes (and may keep their dot), but their Gear leaves the Gears count until they're back, as the game's own hangar mask has it.
- **Can be wrong:** in the New Game's prologue the game sets up a party of its own, so Citan and Heimdal are ticked for its first minutes, until Lahan.
- **Can be wrong:** a World Map battle is placed on the World Map by the save's own field number being 0, seen only from files saved there; after walking out of a town it hasn't been seen.
- **Can be wrong:** a pin's height, and so the directions' "Higher" or "Lower", where the disc gives the pin none and two floors lie one over the other: the one nearest height 0 is taken.
- **Can be wrong:** where floors lie one over the other a picture shows the highest, also when the player is under it.
- **Can be wrong:** a picture is the room as it opens, and the World Map's as the story begins: what the story changes later isn't in either.
- **Can be wrong:** maps built before 0.4.49 draw the World Map's land too big, so most towns stand in the sea, and wide grey ground round rooms where nobody can walk: build them again from the cog.
- **Can be wrong:** four of the World Map's entrances still stand in the sea: the radar as the disc first has it draws no land there. No run has shown them.
- **Can be wrong:** the Duneman Isle and Lighthouse side quests have only been seen undone: no save has either finished. Duneman Isle's bits are read from the disc's scripts.
- **Not supported:** Japanese (`SLPS-01160` / `SLPS-01161`) and Square Millennium Collection (`SLPM-86613` / `SLPM-86614`) pressings.

## Verification

- **Verified (`2026-12-13`, `SLUS-00664.25adc86e`, `verification: attract_only`)**:
  - The run's `run.json` records `dataTrackSha1` `12db8ccb93516c391630f046a143762337cc21f4`, the pinned Disc 1 sha1 (every run folder of this build on the dev machine records the same).
  - **No TASVideos movie exists for Xenogears**, and no live PC `verify/*.json` route has run yet (`attract_only` under the PS1 verification rubric). Live PS1 RAM evidence comes from a **self-contained blind power-on boot recipe** (`verify/xenogears-new-game.steps` + `verify/xenogears-hud.pokes` replayed on an idle BizHawk 2.10 `Nymashock` `.bk2` with US BIOS `SCPH-5501`, BizHawk disc hash `7B3D34BE`, snapshot folder `SLUS-00664.25adc86e/9eb880b97e3a-bizhawk-2.10-bios-0555c6fa-poke-3a10cf27`):
    - `000120`, `000600`: SCPH-5501 BIOS & `SLUS_006.64` pre-overlay startup (`phase: 'loading'`, `locationId: 'menus'`).
    - `003400`, `003850`: Title Screen & Title Menu with Continue cursor (`fieldMapNumber == 490` -> `phase: 'title'`, `locationId: 'menus'`).
    - `004800`, `005743`, `009500`, `025000`: Opening Eldridge STR FMV (`movie.ovl == 8`) & Ignas War / Lahan prologue cinematics (`g_menuDisabled == 1` -> `phase: 'cutscene'`).
    - `018503`: Scripted Weltall prologue Gear battle (`battle.ovl == 6` -> `phase: 'in_stage'`, `flags.inBattle: true`).
    - `025450`, `025580`, `025680`, `025950`: Free 3D walkmesh movement across Fei's Painting Studio (`Field 14`, `lahan-village`, `phase: 'in_stage'`, one villager shown), with Fei walking east, then turning through three headings and back west (all 4 points verified inside Field 14's extracted walkmesh triangles and matching the on-screen compass).
    - `026750`, `026850`: In-game PS1 Main Menu (`Square` -> `inMenuCleared == 0 && menuOverlayGuard != 0` -> `phase: 'paused'`), where `screen.png` visibly renders `LV 1 Fei`, poked `HP 35/50`, `EP 10/10`, poked `7777 G`, and `000:07:07` -> `000:07:09` Play Time.
  - **Disc extraction & binary verification**: verified both retail US Disc 1 (`SLUS-00664.25adc86e`) and US Disc 2 (`SLUS-00669.f566b6af`) resident headers, 68 chapter runs, item tables, 28 lossless WebP ROM icons, World Map radar terrain & entrances, and 729 Field walkmesh floorplans (`addresses.test.ts`, `map.test.ts`).

- **Shared-save runs (`2026-12-23`)**: six memory cards shared online ([MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs), `SLUS-00664-1.mcd` to `-5.mcd` and `-7.mcd`, uploaded to GameFAQs by birdybro, Vey, Duke Darkwood and Unos Hambalos), loaded from power-on on both discs in PCSX ReARMed (headless) by recipes written first and followed blind, the screenshots read afterwards. Twenty-six runs of fourteen files, Lahan to Disc 2's last dungeons, open the Main Menu's Status, Skills, Items, Gear and Equip screens, walk fields and the World Map, and fight. `save-runs.test.ts` (gated on `XG_SAVE_RUNS`) holds each up against its card; the cards and snapshots stay off the repo.
- **Shared-save comparison (`2026-12-28`)**: nineteen files of the same page's cards (`SLUS-00664-1.mcd` to `-7.mcd`), Lahan to the last dungeon (scenario values 7 to 350, five on Disc 2), loaded from power-on in PCSX ReARMed (headless, no sound) by one recipe written first. The Status, Skills, Items and Gear screens of seventeen were compared by eye with the state decoded at that moment: party, levels, HP, EP, `Next LV`, gold, Gear HP and fuel, key items and Deathblow counts all agreed. The other two open on a scene, with no menu. No decoder fault was found; the faults were in what the pack said:
  - **Side quests (XG-25)**: the badge trade happens in Shevat on Disc 1 and has its own bit, clear in the file at 169 that holds all three and set in the one at 187 that has none. The hidden room's bit is set from the file at 178 on. Duneman Isle used to tick for the Dark Rock, which is Shevat's. The EtherDoubler and best-Gear-parts quests ticked by the bag alone, and no saved bit was found for a shop's sale, so they are gone; the checklist still has those parts.
  - **Next (XG-26)**: in eleven of the nineteen it named a part of the story already done, another chapter's place, or a trade Disc 2 doesn't have; each now names its own chapter's. Every scenario value is held to its chapter's place too, with four chapters listed as exceptions (`pack.test.ts`); the places come from the rooms whose scripts set each value (op `0x87`) and the disc's chapter titles.
  - **Places (XG-24)**: every key item's and signature piece's place was read again from both discs' field scripts (`items.disc.test.ts`, gated on both discs).
  - **Map (XG-27)**: Field 85 is a shop in Nisan, not Bart's Lair: its door leads to the same street as 86 to 92's. Fields 652 to 655 are Mahanon, not the second Anima Relic dungeon or Golgoda; 639 to 641 are the second dungeon's, not the first's; 709 to 716 are Merkava's core, not Deus. Field 684, a copy of Lahan's meadow (field 1), is Lahan's, not Merkava's: its one door is the village house's, both ways (XG-34; until 2026-12-29 the house's door said "To Golgoda, Point Bethlehem & Merkava"). Every room whose script sets the scenario value is held to its chapter's place (`items.disc.test.ts`), with seventeen rooms listed as exceptions.

- **Chest runs (`2026-12-24`, `SLUS-00664.25adc86e`, `dataTrackSha1` `12db8ccb93516c391630f046a143762337cc21f4`)**: BizHawk 2.10 (`Nymashock`, `SCPH-5501`) from power-on with the shared card `SLUS-00664-4.mcd`, its eleventh save, by recipes and pokes written first and followed blind. The pokes hold off random battles, stand Fei beside a chest or a door, and send one ladder to another room; none writes the field variables. Each chest's bit was predicted from its script on the disc, and as it opened that bit was the only one to change from byte 128 on, in the field's copy and the save's:
  - `verify/xenogears-chests.steps` + `.pokes` (`a0221615c57b-bizhawk-2.10-bios-0555c6fa-poke-c90951ce`): the Knight Helm (`Field 241`, byte 514 mask 16, `006370` -> `006474`), the Poison Guard (514 mask 32, `006558` -> `006662`), out by the ladder (`007134`) and back (`007562`), where the first chest is still open and a press gives nothing (`007686`); then the Aquasol DX (`Field 347`, 227 mask 64, `008234` -> `008338`).
  - `verify/xenogears-chests-packed.steps` + `.pokes` (`a0221615c57b-bizhawk-2.10-bios-0555c6fa-poke-bb498df8`): the SurvivalTent (`Field 130`, 152 mask 32, `007422` -> `007526`), whose script writes its bit the packed way (`OPX 0x0A`).
  - Disc 2 the same way in PCSX ReARMed (headless), from `SLUS-00664-7.mcd`: `Field 628`'s Ether Guard (526 mask 1) and Zetasol DX (526 mask 2).
  - Two chests (`Field 706`) write their bits a third way, a mask (`OP 0x3F`), read from the game's own code: no run has opened one.
  - The shared cards' 61 saves had odd cases, now explained: the key items sometimes gone with their flag set are ones the scripts take back (`OP 0x8D`: the Bird Egg, Bell Amulet, Books 2 and 3, RPS Badge and Tag Badge), and the Ivory, held in three saves with the flag once taken for its own clear, comes from a person in `Field 728`, not a chest.

- **Gift run (`2026-12-24`, the same build, emulator, card and save)**: `verify/xenogears-gifts.steps` + `.pokes` (`a0221615c57b-bizhawk-2.10-bios-0555c6fa-poke-46df6d37`), written first and followed blind. The pokes hold off random battles, point two ways out at other fields and stand Fei on or beside a gift; none writes the field variables. Each bit was predicted from the giver's script, and was the only one read to change as the gift came:
  - `Field 403`: the G-Godfather, given for walking there (its loop's own script), sets byte 357 mask 4 (`006858` -> `006918`); walking there again gives nothing (`007886`).
  - `Field 254`: 100 G, taken with Cross, sets 389 mask 2 (`008510` -> `008574`) and adds 100 to the Gold; a second press gives nothing (`008678`).
  - The shared cards' 60 saves of one playthrough (compared by hand, not by a test): 6 gifts taken in the first, 18 in the last, none ever untaken. No new-game or attract snapshot has one.
  - The other 22 were read from the disc by the same rule; no run has taken them. The rule reads one field at a time, so both discs were swept once for scripts elsewhere that touch these bits: only the same gift offered in a second field (the M Disk) and the debug chambers do (the scripts of an actor in fields 317 and 489 could not be read to the end).
- **Op lengths (XG-13, `2026-12-24`)**: how far each field op's handler steps the script on was read from the running game's code. Until then some forty ops were stepped over at a wrong length (`field-script.test.ts`), which lost nine of Disc 1's chests, 18 Memory Cubes and many doorways, and drew a few that aren't there.

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals: HP, EP and Level | shared saves | `2026-12-23`: Status and Main Menu screens of Fei, Elly, Citan, Bart, Billy and Rico across ten files (levels 1 to 70), each read from their own `0xA4` record; a hacked save's 999 HP shown as held (its screen draws 99 EP for a held 999); `2026-12-28`: the same in the nineteen-file comparison above | `save-runs.test.ts`, `source.test.ts` |
| Gold & Play Time | shared saves | `2026-12-23`: Main Menu screens from `0:20` and 550 G to `54:30` and 268,139 G, the clock running on from the save's; before, `7777 G` and `000:07:07` -> `000:07:09` in `026750` and `026850`; `2026-12-28`: the same in the nineteen-file comparison above | `save-runs.test.ts`, `source.test.ts` |
| Scenario Progress & Chapter | shared saves | `2026-12-23`: each file's own title on the card names the chapter its scenario value falls in on the disc; `2026-12-28`: the same in the nineteen-file comparison above | `save-runs.test.ts` |
| Exp left to the next level (XG-14) | shared saves | `2026-12-24`: `Next LV` on the Main Menu and Status screens against memory for Fei, Elly, Citan, Bart and Rico across five files (levels 20 to 70), falling by the Exp a run's battles gave (on the Gear screens, Exp up and Next LV down by the same); `0` for all three of a level 99 party in the hacked save, on screen and in memory; `2026-12-28`: the same in the nineteen-file comparison above | `save-runs.test.ts`, `source.test.ts` |
| Heroes recruited & the active party | shared saves | `2026-12-23`: Main Menu parties, and Disc 2's Change Members list (Elly, Billy, Rico, Emeralda, Chu-Chu, Maria) against the roster bits. One menu disagrees: Rico, away in the story, is still in the party bytes (Limitations) | `save-runs.test.ts` |
| Gears, their HP and fuel, in or out of them | shared saves | `2026-12-23`: the Gear pages of Weltall, Vierge, Heimdal, Brigandier, Renmazuo, Stier and Xenogears (Weltall `10376/12400`, fuel `2930/3500`), Walk or Gear shown as the mounted bytes say; after a Gear battle the next one's bars show the three HPs the pack read in between; `2026-12-28`: the same in the nineteen-file comparison above | `source.test.ts` |
| Key items, signature accessories & Gear parts | shared saves | `2026-12-23`: the Items pages of six files against the bag; EtherDoubler in the accessory list, DeathBlower 1, GNRS50 and MomentoChain on their wearers; `2026-12-28`: the same in the nineteen-file comparison above | `save-runs.test.ts`, `source.test.ts` |
| Deathblows learned (XG-06) | shared saves | `2026-12-23`: the Skills lists of Fei, Elly, Citan, Bart, Billy and Rico, learned names and percentages against the bits: from Lahan's first to a late file where Fei, Citan and Elly show their first eleven and Fei's last two stay at 100%, unlearned. Emeralda's list and the later Citan record were never on screen | `checklists.test.ts`, `save-runs.test.ts` |
| World Map position and heading, on foot and in a Gear, and through a battle there (XG-07) | shared saves | `2026-12-23`: walks in four directions against the radar, X, Z and heading together; a Gear battle; into the Ethos orphanage and its field | `save-runs.test.ts`, `source.test.ts`, `map.test.ts` |
| World Map land and rooms' ground under the party (XG-16, XG-17) | shared saves and boot recipes | `2026-12-25`: every recorded World Map position against the radar's land, and every recorded place in a room against the meshes kept and the camera's | `ground.test.ts` |
| Map: the rooms drawn with the game's own ground (XG-18, XG-19) | shared saves and boot recipes | `2026-12-25`: a snapshot's memory still holds the list of faces the console was drawing. In nine rooms of the shared-save and chest runs above (Fields 5, 69, 104, 241, 254, 290, 466, 628 and 641) every textured quad told by its texture is where one camera puts the drawn one, to 2 pixels, with the player near the middle of the screen. In every recorded room on Disc 1 the game was drawing the things a picture shows (but for 1 in 90, in rooms still loading) and none that it leaves out as hidden. The other rooms weren't compared with a screen | `painted.disc.test.ts` |
| Gifts tick their pins (XG-12) | boot recipe from a shared save, poked | `2026-12-24`: one of each of the two ways a Xenogears gift keeps its bit, each naming its gift on screen as the predicted bit sets (Gift run, above); the rest, and Disc 2's, read from the disc only | `gift-flag.test.ts`, `chests.test.ts` |
| Opened chests tick their pins (XG-09) | boot recipe from a shared save, poked | `2026-12-24`: four chests on Disc 1, one read again after leaving the room, and two on Disc 2, each naming its item on screen as the predicted bit sets (Chest runs, above; the Disc 2 pair compared by hand, not by a test) | `chests.test.ts`, `source.test.ts` |
| Side quests tick by the save's own bits (XG-25) | shared saves | `2026-12-28`: the badge trade and the hidden room before and after, across files; Duneman Isle's three bits only from the disc's scripts, never seen set | `pack.test.ts` |
| Next names the save's own chapter (XG-26) | shared saves | `2026-12-28`: the step shown for each of the nineteen files against its chapter; eight of them on the app's pages, phone and iPad | `pack.test.ts` |
| Disc number | shared saves | `2026-12-23`: 1 in every Disc 1 run, 2 in every Disc 2 run | `save-runs.test.ts` |
| Phase: BIOS/boot (`loading`), Title Screen & Title Menu (`field == 490` -> `title`), STR FMV & Field prologue (`cutscene`), Battle (`in_stage` + `inBattle`), 3D Field (`in_stage`), Main Menu (`paused`) | attract | `2026-12-13`, BizHawk 2.10 blind boot recipe across `000120..000600` (`loading`), `003400..003850` (`title`), `004800..005743` & `025000` (`cutscene`), `018503` (`battle.ovl == 6`), `025450..026300` (`field.ovl == 4` -> `in_stage`), and `026750..026850` (`paused`) | `source.test.ts` |
| 3D Field Coordinates, Heading & Actors: `sFieldScriptEntity` 16.16 fixed-point player position, `+0x108` 2D sprite compass heading & visible 2D NPC sprite filtering | attract | `2026-12-13`, BizHawk 2.10 in Fei's Studio (`Field 14`, `025450..025950`): Fei walking east, then back west, turning through four headings, inside Field 14's walkmesh with one villager shown while excluding hidden party slots `act[2..8]` | `source.test.ts`, `map.test.ts` |
| Field maps: the ground shaded by height, the player's included | shared saves | `2026-12-24`, every recorded field snapshot in play: the live height is the drawn ground's, above and below 0; the build of every room and the drawing are held by unit tests and were looked at in the app at phone and iPad size, on maps built from the disc | `height-live.test.ts`, `height-shading.test.ts`, `map.test.ts` |
| Ref: the manual (Backstory, The Story So Far, Characters, How to Play) | written text | XG-01 to XG-05; each story part and later person opens at a chapter of the scenario value; the chapters' order and first values from the disc's save-block titles; the buttons read by eye from the US manual's control pages, each with BradyGames' guide or the boot recipe | `manual.test.ts` |
| Items: the Gears' pictures (XG-33) | shared saves | `2026-12-29`: in every snapshot of the runs with a Gear battle's models in memory, those models are of the Gears the party is in; for the Gears no run fights in, the game's own table alone says which model is whose. All 15 looked at beside their names, and in the app at phone and iPad size on two saves. No battle's screen compared with a picture | `gears.test.ts` |
| Ref: Characters' pictures (XG-11) | not checked | The lines the field scripts say under each dialogue portrait open with that person's name, counted over every field of both discs; the party's seven are the Status portraits (shared saves, above); every picture looked at beside its name and in the app at phone and iPad size on a build from the disc. No run's screen compared with a dialogue portrait yet | `portraits.test.ts` |
| Map, Chapter Labels & Icons: World Map, 31 Field regions (`729` rooms, `78` Memory Cubes, doorway exits & chests), 68 Chapter labels & 28 WebP icons | not checked | ROM extraction & QuickJS sandbox checks against retail US CD1 (`SLUS-00664.25adc86e`) & US CD2 (`SLUS-00669.f566b6af`) (`36` assets pass `isValidAssetOutput`) | `map.test.ts`, `addresses.test.ts`, `assets.sandbox.test.ts` |
| The Yggdrasil modes, the Battling arena & Battle Party Wipe (`0x800C48EA == 0x81`) | not checked | `yaz0r/Noah` MIT struct offsets + retail `field.ovl` / `worldmap.ovl` / `battle.ovl` disassembly and synthetic RAM unit tests. Shipped untracked (Untracked below) | `addresses.test.ts`, `source.test.ts` |

### Untracked

`plugin/xenogears/evidence.ts` lists these groups; `XG_TRACKED` turns one on once its evidence is recorded here, in the same change (`source.test.ts` checks this table lists every group still off). Until then the state leaves the group's fields out. The route: three snapshots whose screen shows the value, one of them a change, and a stride on two instances (`.claude/rules/memory-offsets.md`). Whether a BizHawk boot recipe with pokes counts as a PS1 run is with the maintainer; the runs below are named by what they must show, not by their type.

Decomp search (2026-12-23): `brianblakely/xenogears-ex-machina` (MIT, commit `0bec0a5`) says every program image of both US discs rebuilds byte for byte. It hasn't been built here, so it is a lead until a recorded build matches the discs (`.claude/rules/memory-offsets.md`, "The decomp route"). It names the Deathblow screen's bits: the first 16-bit word of each character's 0x20-byte skill record, thirteen rows, the top bit first, as the decoder reads them and the Skills screens show. `ladysilverberg/xenogears-decomp` asks that LLMs not use its work: leave it alone.

| Group | Fields left out | Why | What would lift it |
|---|---|---|---|
| `attributes` | `atk`, `def`, `agi`, `eth`, `ethDef` | The Status screen adds equipment the record doesn't: Attack 32 for a held 30, Defense 38 for 22 | The equipment's own bonuses read off the disc and added, then matched on three Status screens |
| `yggdrasil` | `onYggdrasil`, `yggdrasilFlying` | The runs crossed the World Map on foot and in a Gear only | A save aboard the Yggdrasil, sailing and then flying |
| `arena` | `inBattlingArena` | The Battling arena overlay was never loaded | Three Battling arena snapshots |
| `partyWipe` | `gameOver` (a wipe stays a battle) | Never seen | A lost battle reaching the Game Over screen |

**What a PC run would settle:**
- **The Yggdrasil**: sail and fly it over the World Map, watching the ship's flags.
