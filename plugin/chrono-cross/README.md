---
gameId: chrono-cross
title: Chrono Cross
builds:
  - id: SLUS-01041.3d7086f2
    label: US Disc 1 (SLUS_010.41)
    verification: attract_only
  - id: SLUS-01080.3d7086f2
    label: US Disc 2 (SLUS_010.80)
    verification: attract_only
map:
  status: partial
  assetSource: local_rom
  geometry: vector_surfaces
  layers: per_room
  controls:
    panZoom: true
    rotate2d: false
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
    wayfinding: false
panels:
  vitals: [hp, str, res, mag, mres, dex, agl, stars, gold, playtimeMs]
  inventory:
    items: partial
    equipment: true
    counters: true
    icons: rom
  missions:
    main: true
    side: true
    collectibles: false
  reference: [places, backstory, story_so_far, people, bosses, how_to_play]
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
  - `SLUS-01041.3d7086f2`: North American PlayStation Disc 1 (`SLUS_010.41;1`, 606,208 bytes), data-track SHA-1 `91ce7726d264111c068a0bee89784f6ebd42ac54` from `mabel drive sha1` (`2026-12-13`).
  - `SLUS-01080.3d7086f2`: North American PlayStation Disc 2 (`SLUS_010.80;1`, 606,208 bytes — byte-identical executable and `.prg` overlays to Disc 1), data-track SHA-1 `0ad65d093b36ae9ecf02aa9abb15952503cb5adf` from `mabel drive sha1` (`2026-12-13`).
  - Decomp search (`2026-12-11`): inspected public Chrono Cross repositories (`OpenCross` is GPL-3.0 and `jdperos/chrono-cross-decomp` has no license); neither was imported or copied. Using a **two-agent clean room**, an isolated researcher agent inspected those repositories and retail `SLUS_010.41` / `SLUS_010.80` MIPS disassembly to write a zero-code, zero-pseudocode English prose format specification; the implementing agent read only that prose specification to write `sszl.ts`, `disc-fs.ts`, and `walkmesh.ts`. The battle models (`models.ts`, `2026-12-24`) were worked out from the discs' files and the US executable's own drawing routines; their author opened neither repository; a reviewer's note that shared points are stored second bone first was then confirmed on the disc's 22 models, where only that order closes the joints. What each treasure is and when it's in its room (`treasures.ts`, `2026-12-25`) were worked out from the two discs' field scripts, set against the chest models the rooms load, and from the handlers in the player's `field.prg`; their author opened neither repository. Disc 1 (`SLUS-01041.3d7086f2`) is verified via BizHawk 2.9.1 New Game + Party Menu poke runs (`verify/chrono-cross-new-game.steps`, `verify/chrono-cross-menu.pokes`) and RetroArch attract/4-direction runs; Disc 2 (`SLUS-01080.3d7086f2`) shares byte-identical executable and `.prg` overlays, and was booted from saves on `2026-12-28` (Saves runs, below).
- **Asset Extraction (`mabel extract-assets chrono-cross`)**: Reads the hidden Master LBA File Table (`LBA 24..35`) and Disc Identity sector (`LBA 37`), decompresses `sszl` LZSS streams, decodes all 45 painted character face portraits (records `50..93` and `99`, each the `64x96` of its painted strip that holds the face: CC-13) and all 56 Key Item painted illustrations (records `153..205` and `213..215`, `64x64`) from `.TIM` textures into lossless WebP icons, draws 13 of the 17 bosses from the battle models they're fought as (the others show their roster portrait) (records `3193 + 3 * model`, `models.ts`: CC-12), builds top-down 2D walkmesh floorplans (`Subfiles 4..6`), doorway exit pins, World Map island/landmark pins (`Subfile 3` `0x62 + 0xE0` -> `Subfile 8` `UsaGlyphs` place names), and treasure chest pins (`Subfile 3` `0xBB` loot, ticked by the one bit the chest's own script sets, `0x71` or `0x15`, in the script or in the slot of entity 0 it calls: CC-07; anything else that gives something once, in whichever part of its script the `0xBB` is, by the bit that keeps the gift back once it's set, is set whenever the gift is given and never without it, and is touched by nothing else in the room (`gift-flag.ts`): CC-14, CC-16; what each is, and when the game puts it there, from its own set-up (`treasures.ts`): CC-08, CC-17; labelled locally from `SLUS_010.41` string tables `0/4/5`) across all 36 playable El Nido & Sea of Eden locations, and extracts the player's own `"stbl"` save-slot chapter labels from `menu/menutest.prd` (record `42`). Works with Disc 1, Disc 2, or both discs in the same folder.

## Map

- **The game's own painted rooms (CC-18, CC-19)**: the Map opens on each room's painted backdrop, off the player's disc (`backdrop.ts`, `painted.ts`): the room file's subfiles 0 (the camera), 1 (colours) and 7 (16x16 pieces), and the room's third file (pixels). The formats were worked out from the disc's own files and the recorded runs, with neither public Chrono Cross repository opened. Each painted floor carries that camera as its `camera` and its picture's shape as its `viewBox`; the app puts the player, the residents, the pins and the notes through it, and all of them stay in the room's own units. The outline is drawn through the same camera, so Outline and Hybrid lie on the picture, and up on the Map is up on the screen, not north. `affine` is the room from above, which only an app older than sdk 0.51.0 would use, with the outline then out of place under everything: `minSdk` keeps the plugin off those. Maps built before have no `camera` and are drawn from above as they were, floor by floor, until they're built again.
- **Geometry & Layers**: Per-room walkable triangle floorplans, seen through the room's own camera where it has a picture and North-up (`+Z` north, `+X` east) where it has none (`vector_surfaces`, `per_room` keyed by active room ID) with shaded conditional & script-switched multi-level bridge/elevator/walkway surfaces (`0x00600000` attribute masks plus Subfile 6 `attrIndex` `72..75` toggled by Field VM opcodes `0x75..0x78` `setWalkmeshAttrByte`, excluding permanent wall/pit slot `attrIndex == 0`) and outer walkable-perimeter walls, plus pan/zoom. A room seen through its camera isn’t turned: that is every room of both discs but one of the 516 with a floor (counted on the discs, 2026-12-31).
- **Shaded by height (HEIGHT-01 to HEIGHT-06):** the app shades the ground by its height relative to the player: theirs is always the same mid grey, higher ground is lighter, lower ground darker. The heights are the walkmesh's own, y up (the game's runs down); the grey stops changing 1,200 units away, ten times the climb of the stair in Fort Dragonia's first room. A walkway over other ground is outlined, and so is a floor a script switches, wherever the player is.
- **Live Entities**: Controlled character 3D world position (`+0x3E/+0x42/+0x46`), 12-bit facing angle (`+0xFA`, mapped via `headingSign = 1`, `headingOffsetDeg = 90` matching `(dx, dz) = (+cos θ, -sin θ)`), active room ID, and whoever else the game draws in the room (`(flags38 & 0x4030) == 0`): the party's other members and any other character by name (CC-33), and the residents, told from the room's own doors, statues, chests and plants by what their script does when talked to and by the bones of their body (`people.ts`, CC-32). None on the World Map, where what else stands is a ship. On the World Map's sea the party is hidden where it boarded, and the position is the boat's: the one entity the pad moves (`flags38 & 1`, CC-09).
- **On the two World Maps** the way in to the place Next names has the app's Next mark, in the world the step is in (NEXT-01). Some steps mark none: those inside a dream, a ship or the Dead Sea, those with several places or ways to go, and those that begin in the other world or another place. A spot the story renames has its first name (CC-30).
- **Pins**: Scripted zone-polled and entity-collision doorway warps (`0x5A` `SET_NEXT_ROOM` and `0xDC` `MAP_JUMP_DC`), World Map island & dungeon nodes (`Arni Village`, `Termina`, `Cape Howl`, `Fort Dragonia`, `Chronopolis`, etc.), treasure chest pins, ticked as the game opens the chest (CC-07); things lying in the rooms or found by examining a spot, called "Item", and whoever else gives something once, called "Gift" (CC-08), ticked as "Found" as they're taken where the script keeps one bit for it (CC-14, CC-16), each kind with its own row in Map Options, each at the height the game puts it (CC-21); one the game puts there later, or takes away with the story, is off the Map until then and after (CC-17); what each holds is on its card, held back until it's found (CC-15: maps built before this need building again); and custom player map notes.

## Vitals, Inventory, Missions & Reference

- **Vitals & Counters**: Active party leader and allies' HP/maxHP, Strength, Resilience, Magic, Magic Resistance, Accuracy, Agility, Star Level (`0x80071C74`), unspent Summon Stars (`0x80071C76`), Gold (`0x800719A8`), play time (`0x8006B488` VSync counter, sampled with `seqlockSample`), active disc (`0x8006B47A`), and live combatant HP override during `battle.prg` encounters (`0x800DB078`).
- **Inventory & Roster**: All 56 used Key Items (`0x800712D8` 64-bit bitmask), all 11 stackable Consumable Elements (`Medicine`..`Nostrum`, summing unallocated stock `0x80071760` and equipped character Element Grid nibbles `0x80071F3C`), all 22 Smithing Materials (`0x800712E0`), all 45 playable characters (`0x800719A0` bitmask, distinguishing Serge vs. Lynx via `StatRec[0].model_id == 49`), and equipped leader weapon/armor names (`SLUS_010.41` Table `0`).
- **Story Chapters**: 27 main story milestones driven by `SCENARIO` (`u16` at `0x80070ED8`), overlaid locally with the disc's `"stbl"` save-chapter titles when assets are extracted; a chapter the save hasn't reached waits as a "?" (CC-22).
- **Walkthrough (CC-24 to CC-28)**: every chapter has its steps, and Next says what to do now, where and how. A step ends on the story's own count, on a key item the story hands over, on a bit a script sets as the thing is done, on who has joined, or on reaching the place it sends the player to; the chapter's end ends whatever is left. Where the story branches (who helps Kid into Viper Manor, Kid turned down, the cure fetched or left, Karsh or Zoah), the words cover each way.
- **Side quest (CC-29)**: making the Chrono Cross, from the end of chapter 25.
- **Reference & AI**: El Nido locations directory, then Ref read like the game's manual (`manual.ts`, `manual-text.ts`): the Backstory, The Story So Far told only as far as the save's chapter (or all of it on a New Game+ save), the Characters once met, the Bosses once the save is past their fight, and How to Play (the PlayStation's buttons, the Element grid, Stamina and the Field Effect); status strip, live state facts, and contextual prompt chips.

## Limitations

- **Not tracked:** non-consumable combat Elements (`AquaBeam`, `Fireball`, Techs) equipped on character Element Grids are not listed individually in the Inventory grids.
- **Not tracked:** sidequests and people who can be missed, but for the making of the Chrono Cross: the roster is emptied and filled again in the middle of the story, and no value the pack has proven says when the rest open, or when they're lost. The walkthrough's words name the choices that shut someone out; recruitment is reflected once a character joins the roster bitmask.
- **Not tracked:** the walkthrough's last step, the last fight: nothing in the save says it's won, so it stays Next on a finished save.
- **Not tracked:** two of Disc 1's 214 pinned chests never tick: room 290's script sets five bits, by the story, and room 450's sets its one when the bag is too full to give, too.
- **Not tracked:** 85 of Disc 1's 299 treasure pins aren't chests: 42 things and 43 gifts (on Disc 2, 41 and 43 beside 193 chests). 74 tick as they're taken (72 on Disc 2). 11 never do, as no one bit says they were: some can still give once each bit their script sets is set (rooms 87, 93, 171, 308, 399 and 424), three set the bit without giving too, or give without setting it (69, 78 and 391), and two set none (241 and 279).
- **Not shown:** things and gifts the game keeps no one bit for, where nothing in the script asks about one either: 46 on Disc 1 and 47 on Disc 2, such as the Komodo Scale in Arni Village and the Parlor Key in Viper Manor. A pin for them could never go.
- **Not shown:** battle enemies are reported as live combat counters and status-strip facts rather than 2D map dots, because battles run in separate 3D battle stages (`battle.prg`).
- **Not shown:** the Consumable Elements and Smithing Materials have no pictures, only their short names: the Element grid's coloured tiles are drawn from a menu texture whose layout no source describes, and the smith's menu lists materials by name with no picture.
- **Not shown:** in How to Play, Square (the Key Items window) and running with Circle held: only the US manual's Basic Controls page names them, read by eye, with no second source. The Ref manual covers the original PlayStation release only: none of the 2022 Radical Dreamers Edition's added options.
- **Not shown:** the Ref manual's ending and last two bosses wait for a New Game+ save, or the player's Reveal. A finished game carried on with "Continue +" isn't told apart from any other: the save loaded there keeps its own mark, so its story opens by its own chapter.
- **Not shown:** the bosses' pictures, and the faces in the characters' portraits (before, most showed only hair), on maps and pictures built before 0.4.37: build them again from the cog. Two late bosses' pictures need Disc 2.
- **Not shown:** ground the painting doesn't reach: some floor lies past the painted edge, and a player there is held at the edge of the Map. In rooms the game shows from low down the ground is a narrow band. The room with no picture on the disc is drawn from above, as before.
- **Not shown:** for a second or two going through a door, the Map stays on the room left with no arrow and no residents, until the game has set the new room up (CC-20).
- **Not shown:** a place no chapter is titled by (the Shadow Forest, Gaea's Navel, El Nido Triangle, the dragons' other isles) is a "?" on the Map and in Ref until this device has seen the player there.
- **Not shown:** people who speak only when touched or in a scene have no mark: nothing tells them from a thing of the room. A door a scene uses to carry the player to another place says "Doorway" (CC-34).
- **Not shown:** five who answer the player with no line their scripts hold: in Chronopolis, on the Forbidden Island and in the endings (CC-32). What they do hasn't been seen.
- **Can be wrong:** six of the walkthrough's steps (the walks to Arni, Opassa Beach, Cape Howl, Fort Dragonia and Terra Tower) end on nothing but being in the place, as no script marks the arrival. Leave it with the next step undone and Next sends you there again; so does the Ice Breath's step, if you go on to Mount Pyre without it and turn back. A person who left the party counts as gone, so Starky's step is asked for again if he isn't in the roster.
- **Can be wrong:** maps built before this version hold Arni's pier under Opassa Beach, Opassa Beach under Lizard Rock and the way in at Death's Door under the Dead Sea: build them again from the cog. Rooms 429 to 432, listed as Death's Door, look by their scripts to be Forbidden Island's, and Disc 2's 496 to 504, listed as Forbidden Island, a place reached from the Hermit's Hideaway: no World Map label names them, so they stand as they were.
- **Can be wrong:** a pin waits (CC-17) only on the bits its own set-up asks about. One that asks for the chapter, a party member or an item is shown throughout, so it can be on the Map before the game puts the thing there. So is one a scene brings in, as no bit says when (room 248's, and room 479's chest on Disc 2). A giver who stands in one of two places is pinned at the first. A few pins name no contents: the giver has more than one thing to give, the disc's table has no name for the code, or the name holds a character's, which the player chose.
- **Can be wrong:** a picture is the room as it opens, and so is its camera: what the story changes later, light and mist that come and go, and a camera a scene moves aren't in it. No recorded run moved the camera.
- **Can be wrong:** after a battle or loading a save, the arrow or a person may stand in the wrong place for a second or two. What holds them back at a door (CC-20) can't tell there, as the room is the one already named. The arrow was right again in each battle and load of the Saves runs, but the seconds between weren't compared.
- **Can be wrong:** a pin's height, and so the directions' "Higher" or "Lower", where the game works it out as it runs, or keeps a hidden spot under the ground (rooms 420 and 421), and two floors lie one over the other: the one nearest height 0 is taken. Maps built before 0.4.69 do that for every pin the script gives by a floor's number: build them again from the cog.
- **Can be wrong:** two monsters that can be pushed about (room 416) are marked "Resident".
- **Not supported:** Japanese (`SLPS-02364` / `SLPM-87395`) and demo (`SCUS-94640`) releases.

## Verification

- **Verified (`2026-12-12`, Disc 1 `SLUS-01041.3d7086f2`)**:
  - **BizHawk 2.9.1 (`Nymashock`, `SCPH-5501`, disc hash `99E6AE41`, snapshot folder `SLUS-01041.3d7086f2/4ed3b3b4502c-bizhawk-2.9.1-bios-0555c6fa-poke-d80f8f71`, whose `run.json` records `dataTrackSha1` `91ce7726d264111c068a0bee89784f6ebd42ac54`, the pinned Disc 1 sha1)**: driven from power-on via `verify/chrono-cross-new-game.steps` + `verify/chrono-cross-menu.pokes` (`002451` Opening FMV, `002905` Title Screen, `003897` Name Entry `"Serge"`, `007635` unpoked Fort Dragonia Room 22 `HP 243/243, Star 20, 100 G` with Serge/Kid/Poshul via `FIELD_ACTIVE_PARTY` `0x8007E6C0`, `007690` Northward walk (`z` rising, `rawDeg` turning from 270° to 0° North), and `008130` Triangle Party Menu `menutest.prg` `0x0A` `phase: 'paused'` displaying poked `HP 177/243`, `★20/37`, `Time 000:01:23`, and `777G` alongside Kid `214/214` and Poshul `257/257`).
  - **RetroArch (`pcsx_rearmed`, `SCPH-1001`)**: 30,000-frame attract-demo run (`001502..030000`, gating `room 8` and `dem_01..12` rooms `10..21` as `title`) plus live 4-direction walk test in Fort Dragonia Room 22 confirming North-up `+Z` north / `+X` east (`Up`: `dz > 0, raw 270° -> 0°`; `Right`: `dx > 0, raw 0° -> 90°`; `Down`: `dz < 0, raw 90° -> 180°`; `Left`: `dx < 0, raw 180° -> 270°`).
- **Chest run (`2026-12-24`, `SLUS-01041.3d7086f2`, `dataTrackSha1` `91ce7726d264111c068a0bee89784f6ebd42ac54`)**: BizHawk 2.10 (`Nymashock`, `SCPH-5501`) from power-on, New Game, by `verify/chrono-cross-chests.steps` + `.pokes`, written first and followed blind (`238fd679b97a-bizhawk-2.10-bios-0555c6fa-poke-4ae7057c`). The pokes send three doors to other rooms and stand Serge beside a chest or a door; none writes the script variables. Each chest's bit was predicted from its script on the disc, and as it opened that bit was the only one to change in bytes 128 to 815, in the field's copy and the save's:
  - Room 58: the Bone (byte 404 mask 2, `007968` -> `008136`) and the Heal (404 mask 4, `008166` -> `008334`); out by the north door (`008634`) and back (`008934`), where the Bone's chest is still open and a press gives nothing (`009068`).
  - Room 54: the Bone (198 mask 8, `009498` -> `009666`). Room 298: the MagmaBurst (206 mask 1, `010200` -> `010304`). These two write their bit the other way (`0x15`), the second in its own script.
- **Gift runs (`2026-12-24`, the same build and disc)**: written first and followed blind; none writes the script variables of a gift. Each bit was predicted from the giver's script, and was the only one read to change as the gift came:
  - BizHawk, `verify/chrono-cross-gifts.steps` + `.pokes` (`238fd679b97a-bizhawk-2.10-bios-0555c6fa-poke-3ccf480e`). Room 465: the Prop Sword (byte 401 mask 16, `008168` -> `008272`), whose bit takes it out of the room; with the room entered again (`008836`) it's gone and a press gives nothing (`008970`). Room 41: the Ivory Helmet (129 mask 2, `009604` -> `009708`), whose own script tests the bit: a second press says "It's empty..." (`009812`).
  - PCSX ReARMed (headless), compared by hand, not by a test: four more talked to (rooms 32, 33, 42 and 285, each testing its own bit), and the three given by touch: Starky's in room 27 (137 mask 8), Draggy's in room 69 (323 mask 4) and Korcha's in room 72 (348 mask 1), with the member they wait for put in the party (and, in room 72, the story's own flag for the scene set).
  - The other gifts were read from the disc by the same rule; no run has taken them. The rule reads one room at a time, so both discs were swept once for scripts elsewhere that touch these bits: only the same gift offered in a second room (67 and 70, 170 and 193) and two rooms that set parts of the story up (242 and 372) do (a script of room 57 could not be read to the end).
- **Things run (`2026-12-25`, the same build and disc)**: PCSX ReARMed (headless), from power-on, New Game, a run a room, compared by the test's own rule for rooms 31, 39, 41 and 243 and by hand for the rest. Serge was stood beside each and Cross pressed; none wrote the script variables of what was taken. Each predicted bit was set as the thing was taken, and no other pin's was:
  - Things: rooms 31 (byte 128 mask 64), 39 (128 mask 128), 40 (138 mask 8) and 41 (129 mask 128: the Heckran Bone). Gifts: rooms 129 (260 mask 128) and 243 (391 mask 8).
  - Room 254's four chests, placed by variables: 407 masks 4, 8, 16 and 32, the first read on screen by the name the pin gives it.
  - What puts a pin on the Map (CC-17): rooms 128, 398, 414, 456 and 464 were entered with the bit their set-up asks about clear, then set by a poke, and the game had the thing off the field, then on it. Rooms 69 and 214 were entered with the pin's own bit clear, then set: there, then gone. Room 248's was off the field both ways, as read; so was 241's, which something the pin can't ask about keeps away too.
  - Not taken in any run: the other things, chests and gifts, read from the disc by the same rule, and all of Disc 2's. Presses beside twelve more (rooms 37, 39's second giver, 43 to 45, 85, 154, 155, 223, 412, 463 and 531) reached nothing: the spot stood on was wrong, or the story isn't there yet. Beside a fan guide's list, the finds agree by place in Arni Village, Viper Manor and the Dead Sea, its overworld's four chests included.
- **World Map run (`2026-12-24`, the same build, emulator and disc)**: `verify/chrono-cross-world-map.steps` + `.pokes`, from power-on, New Game, written first and followed blind (`238fd679b97a-bizhawk-2.10-bios-0555c6fa-poke-611da4e7`). The pokes send doors to the World Map and stand the party by three places; the walking and sailing are the pad's.
  - On foot in the Home World (room 252): Up, Right, Down and Left (`008088` -> `008136` -> `008184` -> `008232` -> `008280`) move the party up, right, down and left on the screen and `+z`, `+x`, `-z`, `-x` in the state, heading the same way. The game names Fossil Valley - North (`008430`), Fort Dragonia (`008580`), the Hydra Marshes (`008730`) and Arni Village (`008790`) where the state stands by that pin.
  - At sea (room 250): the boat goes up, right, up, left and down (`009244` -> `009304` -> `009444` -> `009552` -> `009632` -> `009712`), and the game names Arni Village (`009304`) and Pyre Shore (`009632`) with the state 12 and 4 units from their pins. Until this run the pack read the hidden party's place there, which stands still.
  - The Another World's rooms and the Sea of Eden's were not in it: they're read the same way.
- **Items run (`2026-12-24`, the same build, emulator and disc)**: `verify/chrono-cross-items.steps` + `.pokes` (`238fd679b97a-bizhawk-2.10-bios-0555c6fa-poke-eccdc77e`). The pokes send doors to other rooms, stand Serge beside a chest or on a door, and lower his HP so a Tablet can be used; none writes an item, a count or an Element grid.
  - Key items: the game's Key Items menu lists nothing (`007958`), the Medical Book once its chest is opened (`012228`, `012548`), then the Aroma Pouch above it (`013404`, `013724`), as the state does.
  - Consumable Elements: the Medicine chest's 5 (`008814`), which the Element menu shows (`009688`); Serge's 5 Tablets on his grid (`009688`), taken off into the stock (`009840`), one used on Serge (`010486`: 5 to 4 on screen, HP 100 to 150), and put back (`011090`). The state's count, the stock and the three members' grids together, is 15 Tablets, 15, 14 and 14. Until this run the pack read the grids' closed slots as the filled ones, and would have left out whatever was on them.
- **Story run (`2026-12-24`, the same build, emulator and disc)**: `verify/chrono-cross-story.steps` + `.pokes` (`238fd679b97a-bizhawk-2.10-bios-0555c6fa-poke-c854c7fa`). The pokes send doors to other rooms and stand Serge on a door or by Leena; none writes the chapter.
  - The game's own scripts step it: 1 in the opening dream, 4 then 8 as Serge wakes at home (`016798`, `019918`), 16 once Leena has talked on Arni's pier (`029360`). Each value is one the script of the room he is in sets, on the disc.
  - A save made at 1, 8 and 16 each names its chapter on the save screen (`031960`, `032004`, `032048`): the first, second and third of the state's.
  - Later chapters weren't reached. The save screen looks every one up by this value in the disc's own table, and every chapter's first value is one a script on the disc sets.
- **No route run (`attract_only`, `2026-12-14`)**: `verify/chrono-cross-new-game-retroarch.json` is written but no run of it is recorded (the RetroArch folders are attract runs), and the Room 23 check on the PC left no snapshots; until a recorded route run, Disc 1 is `attract_only`.
- **Saves runs (`2026-12-28`, both discs, each file's data-track SHA-1 the pinned one)**: PCSX ReARMed (headless, no sound device), from power-on, "Continue", presses written first and followed blind, by a runner that isn't in this repo; compared by hand, not by a test. The cards and snapshots stay off the repo. Two memory cards shared online:
  - **An early save**: [MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs), `SLUS-01041-1.mcd`, by Sean: Arni Village, chapter 2. Its owner had filled it by a cheat: every key item, every Element, all 44 people, 99,999,999 G.
  - **A finished save**: [Zophar's Domain](https://www.zophar.net/savestates/psx_mem/chrono-cross.html), "100% completed, all characters" by squaresoft: ★88, 18 hours, 40 people.
  - No save from the middle of the game could be had. Those moments are the finished save with its room, its chapter or its disc changed in the file (or a door sent elsewhere), so they show that the values are read right there, not what a player holds then.
  - **Menus:** the party's HP and stats, ★, gold, time, equipment and key items match on both saves, and the finished save's consumables. Both rosters match the Tele-Porter's faces, 44 and 40. A Consumable Element on the grid of someone on the bench is counted: with Kid benched, a shop says 99 in stock and 10 allocated, as the state's 109.
  - **The smith:** forging one weapon takes Denadorite 49 to 48, Humour 18 to 17, Feather 20 to 18, Scale 69 to 67 and the gold 48,997 to 41,017, on screen and in the state. The other 18 materials weren't on screen.
  - **New Game+** from the finished save: the mark is set, the chapter is the first, and the roster falls from 40 to the opening's three, as its menu shows.
  - **Shop:** read as open while Arni's Element seller's, and the smith's, is on screen, and as closed before and after.
  - **A battle** in Terra Tower: the party's HP is the screen's after every blow, a fallen member's 0 too. The game draws the enemies' as "????"; blows it shows as 56 and 143 take 598 to 542 to 399. The enemies alive fall 3, 2, 1, 0 (their HP was lowered by a poke to end it), and the battle ends after its spoils. The encounter's number is never on screen. While the battle loads its table is empty, and no HP or count is given.
  - **Chapters:** the first value of all 27, saved again, names the state's chapter on the game's own save screen.
  - **Disc 2** boots. The place and the way walked match the screen on the Home and Another World's maps and the Sea of Eden's by boat, and in Chronopolis and Terra Tower.
  - **Chests:** in seven rooms of both discs entered with the finished save (359, 452, 454, 477, 478, 480 and 493), every chest the Map ticks is gone from the room or open, and every other stands there. 85 of the 238 it pins are ticked.
  - **Pins' heights (CC-21):** 45 things the game had placed, on both discs, stand where the pin is. By the rule before, about 30 pins were on another floor. In room 463 the chest hangs 2,046 over the floor, on another thing, as the game has it. In room 420 (and 421 on the disc) the game keeps a hidden thing 450 under the only floor, so its pin is on that floor.
  - **Lynx's body:** with the byte that names Serge's model set by a poke, the party menu draws Lynx and the state says so; set back, Serge. The game's own change wasn't seen.

### Feature checks

| Feature | Checked by | Evidence | Test |
|---|---|---|---|
| Vitals: Serge HP / Max HP, Star Level, Unspent Stars, Gold | attract (boot recipe, poked) | `2026-12-12`, BizHawk 2.9.1 (`verify/chrono-cross-new-game.steps` + `verify/chrono-cross-menu.pokes`, `4ed3b3b4502c-…-poke-d80f8f71`): unpoked `243/243`, `20`, `100` at `007635..007705`; poked `177`, `37`, `777` at `007710` shown on Party Menu screen at `008130` (`HP 177 / 243`, `★20 / 37`, `777G`) | `source.test.ts`, `addresses.test.ts` |
| Vitals: STR, RES, ACC (DEX), AGI, MAG, M.RES, Play Time & Party Slots 1..3 | attract | `2026-12-12`, BizHawk `8130` Party Menu screen matches every stat of Serge (`26, 21, 87, 11, 16, 13`), Kid (`214/214, STR 20, MAG 14`), Poshul (`257/257, STR 28, MAG 7`) via `0x8007E6C0`, and `Time 000:01:23` | `source.test.ts`, `addresses.test.ts` |
| Phase: Opening FMV, Title, Attract Demos (`10..21`), Name Entry, Dialogue Lock & Triangle Party Menu (`paused`) | attract | `2026-12-12`, BizHawk `2451..4965` (`title`), `6437..6920` (`dialogOpen: true, cutsceneLock: true`), `8130` (`FIELD_SUBMENU_OPEN` `0x800E41D8 == 1` -> `paused`); RetroArch 30,000-frame attract run | `source.test.ts` |
| Location & Map: Fort Dragonia Prologue (`rooms 22 & 23`), multi-level floorplans (`attr 72..75`), player position & North-up 4-way heading | attract | `2026-12-12`, BizHawk `7635 -> 7690` & RetroArch 4-cardinal walk in Room 22: every in-play snapshot's position lies on the drawn floor, which includes the script-switched `attrIndex` `72..75` floors. Room 23 has no recorded snapshot (a PC check left none), so its walkways are drawn from the disc but no position there is checked | `map.test.ts`, `walkmesh.test.ts`, `source.test.ts` |
| Ref: the bosses' pictures (CC-12) and the characters' portraits (CC-13) | not checked | On both discs, `battle.prg`'s table gives each drawn model to the enemy of that boss's name, and to no other; every picture and all 45 portraits looked at beside their names, and in the app at phone and iPad size on a build from the discs. No battle of a run compared yet | `bosses.test.ts`, `icons.test.ts` |
| Map: the ground shaded by height, the player's included | attract | `2026-12-24`, the recorded walk in Fort Dragonia: the live height is the drawn floor's, down the stair too, once the opening's lift has landed. No recorded run stands on a bridge; the build of every room and the drawing are held by unit tests and were looked at in the app at phone and iPad size, on maps built from the disc | `height-live.test.ts`, `height-shading.test.ts`, `map.test.ts` |
| Gifts tick their pins (CC-14) | attract (boot recipe, poked) | `2026-12-24`: nine gifts, at least one of each of the four ways a Chrono Cross gift keeps its bit, as the predicted bit sets (Gift runs, above); the rest, and Disc 2's, read from the disc only | `gift-flag.test.ts`, `chests.test.ts` |
| Things lying in the rooms tick their pins, and the pins wait for them (CC-16, CC-17) | attract (boot recipe, poked) | `2026-12-25`: four things, two gifts and room 254's four chests as the predicted bit sets; the set-ups of nine rooms entered both ways (Things run, above); the rest, and Disc 2's, read from the disc only | `chests.test.ts`, `gift-flag.test.ts` |
| Opened chests tick their pins (CC-07) | attract (boot recipe, poked) | `2026-12-24`: four chests in three rooms, one read again after leaving the room, each naming its item on screen as the predicted bit sets (Chest run, above); Disc 2's read from the disc only | `chests.test.ts` |
| Map: all 36 location floorplans, doorway warps, World Map pins, chest pins & 101 icons (Disc 1 & Disc 2) | not checked | ROM extraction & MIPS instruction checks across `SLUS-01041` and `SLUS-01080` (`36/36` locations pass `AssetOutputSchema`; World Map coordinates confirm `+Z` North, `+X` East) | `map.test.ts`, `sszl.test.ts` |
| The World Map: the player's place and facing, on foot and at sea (CC-09) | attract (boot recipe, poked) | `2026-12-24`: four ways walked and sailed, six names the game shows at their pins (World Map run, above) | `evidence-runs.test.ts`, `source.test.ts` |
| Key items and Consumable Elements, with their number (CC-11) | attract (boot recipe, poked) | `2026-12-24`: none, one, then two key items as the game's menu lists them; Medicine and Tablets found, moved and used (Items run, above). Used in battle: not in the run | `evidence-runs.test.ts`, `source.test.ts` |
| Map: the painted rooms, and everyone placed on them (CC-18, CC-19) | attract | `2026-12-27`: over the runs above, the state's place, put through the built floor's `camera`, is where the console's own draw list has the leader's feet, or the boat at sea; every pin of both discs is where the room's own camera has it. Pictures checked for every room of both discs; live places on Disc 1 only. In the app on sdk 0.51.0, phone and iPad: a state from each of three runs replayed (rooms 31, 234 and 467), the arrow standing where the game's own screen has Serge. Not seen there: a live game. `2026-12-28`: the same looked at for Disc 2 and later rooms (Saves runs, above) | `backdrop.disc.test.ts`, `painted.test.ts` |
| Going through a door: no one placed until the new room is set up (CC-20) | attract (boot recipe, poked) | `2026-12-27`: over the runs above, 17 room changes on Disc 1. The room the game's own set-up names (`g_script_vars[3]`, written by `field.prg` `0x800A6580` after the new entities and camera) is the new one exactly in the snapshots whose camera in memory is the new room's own off the disc, and only the others lose their place. No battle and no loaded save in those runs | `evidence-runs.test.ts`, `source.test.ts`, `addresses.test.ts` |
| Map: who is in the room (CC-32, CC-33) | attract (boot recipe, poked) | `2026-12-29`: over every recorded frame of the runs above, no room's own door, statue, plant or chest is marked, and Kid and Poshul are, beside Serge in Fort Dragonia's opening. On Disc 1, of the things that answer when talked to, the largest that is no person has 13 bones and the smallest person 17 | `source.test.ts`, `evidence-runs.test.ts` |
| The story chapter (CC-10) | attract (boot recipe, poked) | `2026-12-24`: the first three chapters, each named by the game's save screen, both steps between them made by the game (Story run, above). `2026-12-28`: all 27, their values written into a save, named by the same screen | `evidence-runs.test.ts` |
| Missions' steps, Next and the side quest (CC-24 to CC-29) | not checked | No save from the middle of the game was to be had, so no step has been seen to end as a player plays it. Judged from both discs' scripts, at every value of the story's count (`2026-12-28`), and on states made up for the tests | `walkthrough.test.ts`, `next-step.test.ts` |
| Battle: `battle.prg` live combatant HP override (`0x800DB078`) & enemy counters | shared saves (edited) | `2026-12-28`: one battle in Terra Tower to its end (Saves runs, above). The encounter's number: `battle.prg`'s own code only | `addresses.test.ts`, `source.test.ts` |
| Inventory: Smithing Materials, the roster & Lynx form | shared saves; Lynx form poked | `2026-12-28`: four materials at the smith, three rosters, Serge and Lynx in the party menu (Saves runs, above) | `source.test.ts`, `addresses.test.ts`, `map.test.ts` |
| New Game+, the shop, and Disc 2's places | shared saves (edited) | `2026-12-28` (Saves runs, above) | `source.test.ts` |

### Untracked

`plugin/chrono-cross/evidence.ts` lists these groups; `CC_TRACKED` turns one on once its evidence is recorded here, in the same change (`source.test.ts` checks this table lists every group still off). Until then the state leaves the group's fields out. Every address in this pack is a lead (clean-room disassembly; the public decomps were read only by the clean-room researcher, under the decomp search above), so a group needs a run: three snapshots whose screen shows the value, one of them a change (`.claude/rules/memory-offsets.md`). Since the Saves runs of `2026-12-28` every group is on.

| Group | Fields left out | Why | What would lift it |
|---|---|---|---|
| None | | | |

**What a longer run would settle:**
- **Lynx's body**: a save made while Serge is Lynx, whose party menu and roster can be set beside the state.
- **A save from the middle of the game**, Disc 1 or 2: what is held, met and opened there, by a player rather than an edit.
