# Silent Hill

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Silent Hill](README.md) | `SLUS-00707.1c2b2258` (shared saves) | 3D mesh + 2D · multi-floor | pan/zoom, 2D rotate, 3D tilt | player (heading+room) | POIs, wayfind, notes | items (full)+gear; missions (main) | ref (4), chips, wayfind UI |

**2 stars: 40%**

Map 12 of 31, Items 3 of 8, Missions 1 of 7, Manual 4 of 14, Chat 2 of 3

Not in this game: Rivals and other players (Nobody races you); Level and experience (Harry has no level); Timeline or best results (Nothing in the game happens at a set time)

<!-- mabel:game-support:end -->

## Builds & Asset Extraction

| Disc | Build id | Data track's sha1 | Which copy, and where the sha1 is from |
|---|---|---|---|
| US, version 1.1, `SLUS-00707` | `SLUS-00707.1c2b2258` | `543b010e714ff2d2bbe4f099afd76fbff8f59cbd` | Ours, from `mabel drive sha1` (2026-12-29). The maps were built from it and every run was on it |
| US, version 1.1, `SLUS-00707` | `SLUS-00707.1c2b2258` | `34278d31d9b9b12b3b5db5e45bcbe548991ecbc7` | The one published for "Silent Hill (USA)", not from our own `mabel drive sha1`: no copy of it was here, and ours gives it once 154 sectors outside every file are written anew (below). Nothing was built from it |

- **Our copy isn't the published dump, and the game on the two is the same** (2026-12-29). They differ in 154 of 262,115 sectors: 12 to 15, before the disc's
  list of files, and the last 150, after the end of its last file. In ours those are blank with no form bit and no checksum, and the last two hold junk from where the
  writing of this copy stopped. Written as blank sectors of form 2, the way the published copies of Final Fantasy VII have theirs, they give the published sha1 exactly. So every
  sector of every file is the same in both.
- **Which release:** the decompilation the addresses come from is of the US retail disc, version 1.1, dated 10 February 1999. A
  review build and a beta carry the same serial, so the serial alone proves nothing. The CRC-32 of the first 4096 bytes of the
  boot program tells them apart: `CF9CD8E5` is the retail disc's, and this disc's.
- **Extraction:** every place from the game's own world, and the 23 paper maps, in thirteen parts, one for each set of places that share their sheets and one for each world that has none (`assets.ts`). The app's sandbox
  built all of them from the disc in 128 to 230 s on a 12-core laptop with other work on it, with at most 1.8 GB in use by the whole builder, 119 MB, none failed (2026-12-30).

### What is known, and how

The source is [shdecompilations/silent-hill-decomp](https://github.com/shdecompilations/silent-hill-decomp) at `ae9ba34f3`, licensed GPL-3.0.
Facts only were taken: names, offsets, formats and flag numbers. None of its code, tables of text or comments is here.
`decomp-addresses.ts` is generated from its symbol list and a compiled probe of its headers (`tools/silent-hill-addresses.json`), and
`addresses.test.ts` makes it again and compares when `SH_DECOMP` and `CLANG_INCLUDE` are set.

| What | Where it's from | How sure |
|---|---|---|
| Save block, items, weapon in hand, light and radio, paper maps held, time, times finished | The decomp's names and probe; each struct's size is the one its header states | Seen |
| Difficulty | The top four bits of a word, in the save's header. A bit field, so the probe can't name it | Seen for Easy and Hard |
| Harry's place, facing and health; everyone else's kind, place and health | The decomp's names and probe. The save has copies of his place and health that are written only at a save or a change of map: not read | His: seen. Everyone else's: not seen |
| Rounds in the gun | What the game keeps of the weapon in hand. The gun's own slot in the inventory is behind it | Seen: the item screen's number follows the one read |
| What the game is doing | Two numbers with names for every value. A door and a saved game load by the same one, 10; the state before tells them apart, 11 for a door and under 10 for a save. Options opened from the title are told from options in play by the state before | Seen for the title, its demo, play, scenes, loading, the items, the paper map and the save screen |
| Which map is which place | The people, things and doors in each map's own folder of the decomp | Good for most; four maps no door leads to are only "Silent Hill" |
| Story marks | The decomp's names. Hundreds have none, and only one of those is read, 530: the one routine that sets it uses the Key of “Ophiel” up (SH1-08) | Good for the named ones. The sewer gate's mark and 530 were set in every save past them (325 and 177 snapshots), and in none before |
| The sheet the game would open, and the sheets he has | A byte of the save, and 23 bits of a word: one map picked up gives every sheet of its place | Seen |
| The sheets' pictures and the arrow | The disc's own files and the program's numbers, read by code written without sight of the decomp's drawing code (`sheets/`) | Seen |
| North | On each sheet its own compass shows it: up on most, to the right on the school's | Seen |
| Item and place names, the walkthrough, the puzzles, the fights | Two guides that agree on each fact, in our own words | Good. The game's own list has all 76 items' names: ours are the same but for capitals and "(s)" |

## Map

- **Every place is the game's own world from above** (`world/`): Render has every face that is seen from above in the game's own pixels, and Outline the ground Harry can walk
  on, from the game's collision data. Between the streets, where the game has nothing, is plain grey. The changed school is dark because the game's floors there are gratings.
- **The world is squares of 40 m, scattered.** Each is put where the game's own arrow has it on the paper map (`world/placing.ts`); a yard or a house the arrow has no number for goes where the door
  to it is. Until he has the sheet the Map shows only the room he is in, or the squares next to his in the streets. A yard or a house is drawn only while he is in it.
- **Their paper map is one more floor**, "Paper map": the sheet of the floor he is on, or was last on, with the red marks. The app never opens it by itself.
- **Rooms with no plan of their own** (a shop, the motel, the church, the boat) are a floor for each set of rooms its doors join, put where the door from the street is and
  shown one door away from Harry, with or without the sheet.
- **Nowhere can't be laid out:** its doors lead where they can't, and it has no paper map. The room Harry is in is in the middle, with the rooms a door away round it, each turned by the way he faces as he comes
  in (`world/nowhere.ts`). A room that would lie on another isn't drawn beside it, so some of its doors lead to a room not shown. The amusement park has no paper map either, and lies as on the disc, as an Outline only: its floor is near black gratings
  with holes in them, and from above can't be read. So does the resort once it changes. The town's middle is dark then too, but its streets can be followed.
- **A sheet is there once it is picked up.** Until then it is neither drawn nor listed.
- **The town's middle has two numbers for one sheet**, before and after it changes, with the same picture and the same arrow. Many doors leave the sheet as it was, so
  the game can still have the other one up in the police station and the antique shop. The Map shows the place's own (`shOwnSheet`).
- **Harry isn't drawn** while a scene back in the school shows the town's sheet to mark a place on it, nor when he first wakes in the changed hospital, where the game
  still has the town's sheet up.
- **Next is marked** for 47 of the walkthrough's 82 steps, on the floor its place is on, once the player has that floor's sheet (`step-pins.ts`). The mark is where the disc's own list of
  events has the thing to pick up, the place a key is used, or the door to go through; `step-spots.ts` says which event, and no place is written anywhere. A step
  with several things to do has the mark at the first that isn't done.
- **The app shows it in the dark too**, where the game says it is too dark to look.
- **The red marks** the game draws on doors tried and places found are on the sheet, each by its own story flag and at every spoiler level: they are Harry's own notes, not what is
  still to come. A door has two, scribbled out and open. Which piece goes where, and under which flag, is read off the disc and off the running game (`sheets/marks.ts`); the
  colour is the paper's less what the pen takes, as the game works it. None is drawn on a sheet he hasn't got.

## Vitals, Inventory, Missions & Reference

- **Vitals:** health out of 100, the weapon in hand, the rounds in it and to spare, time played, difficulty.
- **Inventory:** weapons, supplies, keys, other things and paper maps, each drawn only while held.
- **Missions:** the walkthrough's twelve chapters. A chapter appears when the player gets there, and a step once the one before it is over. Most steps tick by the mark the save keeps of
  a thing picked up; the rest by a key held or by the place (`steps.ts`).
- **Ref:** how to play, eight puzzles with a nudge before each answer, the five fights that have to be won, and what choices change, which
  stays shut until the player's own Reveal.

## Limitations

- **Not tracked:** the last fight: the save keeps nothing of it.
- **Not tracked:** whether each choice that decides the ending is made, beyond the steps that tick. The decomp names no mark for one of the two.
- **Not shown:** save points, how many creatures are about, Game Over, pictures of items, ordinary creatures in the Manual, and a creature's full health, which the game doesn't keep.
- **Not shown:** a mark for Next on 35 steps:
  - every step of the last chapter: that part has no paper map;
  - the disc gives the event no place: "Follow the girl into the alley", "Clear the way in the boiler room", "Face what waits below", "Try every floor in the elevator",
    "Win on the roof, then go to the waterworks", "Climb out by the last ladder", "Go back and find the open manhole", "Take the tunnels to the amusement park" and "Go to the merry-go-round";
  - no event on the disc's lists sets the mark that ends the step: "Open the back door on Levin Street", "Read the open book in the library" and
    "Get out by the back and reach the hospital";
  - the doors don't settle which sheet the room is on: "Find the office in the sewers" and "Search the bloody water on the upper level";
  - the room is on no sheet: "Search the first room below" and "Enter the last room below";
  - the sheet is itself what the step picks up: "Take the map and read the desk" and "Take the map from the notice board";
  - the key only shows on the disc where it is used: "Stop at the bar on Bachman Road".
- **Can be wrong:** in the police station and the antique shop the game can still have the town's other sheet up, which has marks of its own. The Map shows the place's own sheet, with that one's.
- **Can be wrong:** a few edges in the Outline, and the jetty of the changed resort has gaps where it lies lower than the street. The game's collision is made for bumping into, not for looks: a school desk has a cut corner, and the reception's furniture is missing.
- **Can be wrong:** on maps built before the places were drawn from the game's world, Harry's arrow is in the wrong place until they are built again. What reads the running game isn't told
  which maps are there, so it can't leave the arrow out; the app says the maps are old.
- **Can be wrong:** the roof is drawn a metre to one side of him: its two maps have the door to it at two spots.
- **Can be wrong:** while the game asks whether to pick a thing up it has set its mark already, so the step ticks, and unticks if the player leaves it.
- **Can be wrong:** a few steps are shown over only by the place they lead to. If the player walks back from there before the next mark, Next goes back to that
  step until they return: over the drawbridge and back, or out of the Town Center without the rifle.
- **Not supported:** the European and Japanese releases, the review build, the beta and the demo. Their memory is laid out otherwise.

## Verification

Everything here was seen on 2026-12-29 in RetroArch's PCSX-ReARMed with the core's own BIOS, headless and without sound: no one played it live.

- **The game's own demo:** 12,000 frames from power-on with no button pressed. The logos, the film, the title and the demo all read as the title, with
  nothing of a game in them.
- **Shared saves:** 24 saves by Darsel, ohnoitschris and Warhawk (their cards in [MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs), MIT by its own licence file, which says the saves came from GameFAQs and other sites; none is in this repo), from the
  school to the last fight, on Easy, Normal and Hard. Each was loaded from power-on by a recipe written first and followed blind
  (`verify/silent-hill-load-save.steps`), then its paper map and its whole item list were opened. `save-runs.test.ts` reads all 990 snapshots when `SH_SAVE_RUNS` is set.
  The cards, in that collection's `Individual Games/Silent Hill/SLUS-00707`:
  - `SLUS-00707-1.mcd` (sha1 `0587a2ee7a47173fdb3d84fb6ae6bfe75a9d95ab`)
  - `SLUS-00707-2.mcd` (sha1 `27816f0cca82f827ab0ff2c5faa8e402c3f21ed7`)
  - `SLUS-00707-3.mcd` (sha1 `b31ad1f0a0f5145d336d13effc6b3f43f3d5a941`)
  - `SLUS-00707-4.mcd` (sha1 `799c04a88081e545fc72dcebb3117e503f4a5b5a`)
- **A door:** out of the hospital into the street, from one of those saves, snapshots several times a second. The main state went from 11 to 10 with 11 before it, and stayed there
  until the street stood; the map's number changed at once, the sheet and his place a moment later. It reads as loading, with the bag and the story kept, and Harry back on the
  town's sheet after it, on the very spot of the game's arrow (`verify/silent-hill-door.steps`). A saved game loading had 4 before it.
- **New games:** two, started on Easy and on Hard, as far as the first street.

| What | Seen |
|---|---|
| Place, and what the game is doing | Each save's place on its screen; the title, scenes, loading, the items, the paper map and the save screen |
| Items, by name and number | Each entry of the item screens, read beside the list; a health drink used, 15 to 14 |
| The weapon in hand and its rounds | The item screen's number, 14, then 13 with one round fewer to spare, after two shots |
| Health | Only as the game shows it, a colour: green at 67 and up, orange at 47. A drink took 93 to 100 |
| Harry's place and facing | On the game's own map screen beside ours, on a street, in the school and in the hospital; turned and walked west, then north, with the game's arrow following |
| The places from the game's world | In the app on saves' states, on an iPad and a phone size. Harry is on a floor that is drawn, in its frame, in every snapshot of the shared saves that has him on the Map. The places without a save are drawn from the disc and not yet seen with him in them (the list below). The game wasn't running |
| The sheet on show, and the sheets he has | 24 saves: always one of the place's own, and none in the last part |
| The red marks | The game's own map screen beside ours on 14 saves' sheets, 8 of the 23, with 1 to 36 marks each: the same marks in the same places, nine in ten of their dots within a tenth of the game's colour, the rest where marks cross, under the game's arrow or in its dither. On the other sheets, only against the game's own drawing routine run from the disc, each flag alone and all together |
| The lists of events against the game's map screen | 22 saves stand within 0.6 m of their own save point's row. In a street, a drink taken at its row set that row's mark, with the game's arrow at the mark's spot. In the school, the door of the infirmary opened at its row, with the arrow there; what lies in that room was taken already |
| Next's mark in the app | On saves in the town, the school and the hospital, on a phone and an iPad; on another floor and another place's sheet from Missions; and none on a step without one |
| The lamp and the radio | Each switched off, on the screen and here |
| Difficulty | Easy and Hard, picked in the menu |
| Time played | The save screen's clock on two saves |
| The story | In every save, no step is ticked past the next one, and the next one is where the save is. A second game starts with the story's marks clear |

**Places without a save**, counted over the 990 snapshots by the game's own number for each place. The Map of these is drawn from the disc and has never been seen with Harry in it:

- the old town: the café, and the church;
- the school: the changed school's boiler room, and the school once it has changed back;
- the middle of the town: the police station, the changed streets, the town centre and the roof;
- the hospital: the changed one, the first time he is in it (a later visit has saves);
- the resort: its streets, its rooms and the motel, and the streets once they have changed (there only the lighthouse has saves);
- the sewers by the lake, the amusement park and the place of the last fight.

**Unseen:** a hit taken, a Game Over, a creature on the screen beside the count of them, a step ticking in play, a key used up, a pick-up in the school or the hospital against its row, a mark moving on to a step's second thing in play, the police station or the shop on the town's other sheet, a save before the school but for the
first street, and a play from start to end. Four creatures were counted in a room of the sewers with none in view, so the count stays out.

On made-up memory: each read blocked in turn gives no state; the save's copies and the live values differ, so a test
knows which was read; and the whole walkthrough is walked step by step, once in full and once leaving out all that can be missed.

### Next

1. **A creature and a Game Over**, on the screen beside the two groups still off.

### Untracked

`evidence.ts` lists the groups. These two are off, and the state leaves them out.

| Group | What | What would lift it |
|---|---|---|
| `enemies` | How many living creatures are about | One met, and beaten; and whether one far off is counted |
| `gameOver` | Game Over | One death |
