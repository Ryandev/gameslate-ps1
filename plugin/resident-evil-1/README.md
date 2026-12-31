# Resident Evil: Director's Cut

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Resident Evil: Director’s Cut](README.md) | `SLUS-00747.437c968a` (unit) | 2D surfaces · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, auto-hide, notes | items (full)+gear+game icons; missions (main) | ref (8), chips |

**2 stars: 40%**

Map 11 of 28, Items 2 of 8, Missions 0 of 7, Manual 3 of 14, Chat 2 of 3

Not in this game: Picture of the rooms (Its rooms are pictures from fixed cameras, with no floor to draw from above); Outline over the picture (Its rooms are pictures from fixed cameras, with no floor to draw from above); Other floors shown faintly (Each floor is a page of its own); Rivals and other players (Nobody races you); Level and experience (Nobody has a level); Timeline or best results (Nothing in the game happens at a set time)

<!-- mabel:game-support:end -->

The first game, by its Dual Shock release. The Map, Missions and the Manual are for all four of its games: Jill's and Chris's, ordinary and Arrange.

## Builds & Asset Extraction

The US release of the Director's Cut, Dual Shock Ver., `SLUS-00747`, build id `SLUS-00747.437c968a`. The disc has two tracks, and the first is all that is read:

- in one file, as our copy is: sha1 `b25935416666d276cb6d539d0e1c53f7e1596798`, the plain sum of the file as `mabel drive sha1` makes it (2026-12-31);
- the first track by itself: sha1 `08fbc01ae9c3d47aa93d2a99d69fa67a54e4982b`, the same sum (`mabel drive sha1`) over that part of our copy, and the one Redump lists.

Everything is read from the player's own disc on their PC: the rooms' files, the pictures of the game's map and the program. No shape, place or table of the
game is in this repository.

### Where the facts come from

- **[MeganGrass/bio1-ds](https://github.com/MeganGrass/bio1-ds)** (no licence, so facts only and no code): a decompilation that is byte for byte this disc's program. How a room's file, a step of a script and a save are laid
  out, the marks, and where each value is in memory. Each address was found again in the disc's own program.
- **pmandin/reevengi-tools' wiki** (its code is GPL-2.0 and was not opened), for the names of the parts of a room's file.
- **The disc's own program and files**, for the rest: the names of the things, the lengths of the steps, where the map has each room.
- **Memory cards that players shared**, for the marks (Verification).

## Map

- **The Map is the real rooms** of five parts: the Mansion (B1, 1F, 2F), the Courtyard (B1, 1F), the Guardhouse (B1, 1F), the Laboratory (B4 to B1) and the Heliport. The floors and their names are the game's own map's, but for the
  Heliport, which that map leaves out.
- **Where a room lies is worked out**, for the game has no list of it. Two rooms are put with the two sides of their door together; the pictures of the game's map, which paint each room in colours of its own, say roughly where; rooms that would lie over
  each other are moved apart. The real rooms don't always fit each other, so a small gap or a doorway a little aside is the game's own.
- **A room with a half on another floor** is whole on its main one: 107's gallery, 10F, 110, 20C, 20F, 30B, 30F and 507. No rule of the disc parts them: seven of the eight are all at one height in
  their files, and the game's map goes by a list of camera numbers in the program, a pair for each room.
- **Pins**: things, papers and maps by name, locked doors with what opens them, typewriters and item boxes. The four games each have their own, and two that are alike are one.

## Vitals, Inventory, Missions & Reference

- **Vitals:** the status screen's word, Fine, Caution, Danger or Poison, and the story played.
- **Inventory:** what is carried and what is in the item box, in the game's own pictures.
- **Four ways through**, one for each game, from two guides read whole: Guide Flame's walkthrough, items, map and bosses pages, and the publisher's own 1996 strategy guide on archive.org. Both sites let programs read them. The words are ours
  (`mabel-plugin overlap`: no run of six words in common), and it is two sites, not the three the tool asks for: the others refuse programs or gave no page.
- **Arrange's order is worked out from the disc**, where each thing lies and what each lock asks for: no guide to Arrange was read. Its steps are held to the disc one by one (`goals.test.ts`).
- **Left out of the Manual's papers**: the torn half of a will, the Pass Number, a picture of somebody, and the three Pass Codes, which the steps are about.

## Limitations

- **Not shown:** fifteen things that a scene or a drawer brings have no spot in the files, so no pin: the three Pass Codes, the Com. Radio (twice), the Battery, the Blank Book, the Lockpick, what stands ready in the Guardhouse's chemical room (409), Barry's
  Picture, a Pass Number, a Clip in 30A and some Acid Rounds. `pins.disc.test.ts` has their marks.
- **Not shown:** the two lifts, 200 and 310: their own doors have no place in the room, so nothing says where on a floor they are.
- **Not shown:** a floor whole from the start: each room comes up as it is walked, or the floor with its map. Mansion B1, Laboratory B1 and B4 have no map in the game at all.
- **Not shown:** in How to Play, any button but those we pressed in our own runs. Neither guide that we could read has a list for this release.
- **Not shown:** "Empty" on a gun that is carried: it has "×0" on its square: the app doesn't use a pack's word for a number there, only in the item box, which reads "Empty".
- **Not shown:** what the two of them say to each other, which can change who comes along, and the ending. Missions leaves it out, as it would tell the story: a player who leaves a friend behind isn't told so.
- **Can be wrong:** the step for the power of the laboratory's lift, which nobody has seen tick in play. It ends by a mark that only the power room's script sets and that no script clears, and of the ten shared saves the three that had been in that room have it, and the seven others don't. It ticks once the lowest floor has been entered, too.
- **Not supported:** other releases, the first one and the first Director's Cut among them.

## Verification

- **From the disc** (by hand with `RE1_DISC`): all 334 room files read, each script to its end. Of 124 rooms the save has marks for, each on the disc but the two lifts is drawn, on one floor.
- **Doors** meet within 20 dots but for six pairs, which the game moves the player between: 106-111, 20E-210, 40D-40E, 505-506, 505-507 and 507-50C (`rooms.disc.test.ts` has them in tens).
- **The names of the things** are held to the program's own list, letter by letter.
- **Shared saves** (`saves.test.ts`, by hand with `RE1_SAVES`): ten, off four cards. None was found of this release: they are of the first ones, whose saves are laid out the same way. Seven are new games, with every thing where it was. Three are late in the story,
  with 111 to 120 things taken and 35 to 38 locks undone: each of those things is in a room that had been entered, and so is each lock's door or what undoes it.
- **In the app**, on an iPad and a phone: those saves' rooms on the Map, and the Map, Inventory, Missions and Manual at three points of the story for Jill and for Chris, made up from the marks of the steps before.
- **The runs** (2026-12-30 and 31, in RetroArch's pcsx_rearmed core with its built-in BIOS, silent and without a window): a new game as Chris and one as Jill, one of Jill's in Arrange, and two late saves that players shared,
  loaded in the game itself. The presses were written before each part and the pictures read afterwards. `runs.test.ts` (by hand with `RE1_RUNS`) holds the state to what was read off them:
  - **The title** keeps the values of the last game or of its demo, so a finished game read as play. Two steps of the title's own program say it is there: they were in every moment of the title, its menus and its lists of saves, and in none of play.
  - **Who is played** is in the player's own record. The save's copy, which the reader took first, says Chris in every new game until the first save.
  - **Condition**: Fine at 140, 106, 105 and 71 of Chris's 140, Caution at 70 and 36, Danger at 35 and 10; Fine at 61 of Jill's 96. The program has a step more than the screen has words: from half to three quarters the line is yellow and
    the word still Fine. Two bites, 140 to 104 to 68, were the game's own; the other values were set in the memory of our own run.
  - **The dark** before a new game's first room, and while a save is read, is told as a wait.
  - **The bag** in the order of its squares, with its numbers; the **item box** with a gun put in it; one **round** fired.
  - **Things taken**: a Clip off the first body and a Blue Herb in the laboratory, each its one mark and no other. **A lock undone** with the Sword Key, whose mark came with the game's own words that the key was used. The key was put in the
    bag in memory, so how it is found wasn't seen. The same door before said that it is locked, and set nothing.
  - **Rooms** through doors: the dining room, the corridor beyond and back, the bar, and two of the laboratory. The game's map calls the floors "Mansion 1F" and "Laboratory B3" there, as ours does.
  - **The facing and the spot**: every spot lies on the floor drawn for its room, once moved to where the room lies. Run straight ahead twice, in the dining room and beside the laboratory's lift, the player went the way the state has them face, and by it was steered to doors, a herb and the item box.
    The game's own map has no arrow to compare with.
  - **A second run** (2026-12-31, half an hour), a new game as Jill from the dining room to the search of the hall, and one of the late saves again:
    - **Poison**: the screen reads "Poison!" with either of the two marks the program asks, at full health and in Danger. The marks were set in the memory of our own run, and the health then ran down by itself; no bite of a snake was seen.
    - **The maps held**: with no mark the game draws the two rooms been in, with the first the whole of Mansion 1F, and with the second the way up to 2F and the whole of it. Those two marks were set in memory too. That a map taken sets its own mark is
      from the shared saves: the three late ones hold all but the Courtyard's, the one whose thing is still where it lay. What the other four show is read off the program.
    - **Jill's seventh and eighth squares** have the things put there in memory, by the names the screen gives them. Their pictures weren't drawn, as the game draws one only as it is picked up.
    - **A typewriter** asks for a ribbon and opens the list of saves. The state called that list play, for the system's word has no mark of it; the status word's own mark is read now. No save was written.
    - **Doors and scenes** from the dining room to the corridor, back, and to the hall, where the search begins.
  - **A third run** (2026-12-31, three minutes), Jill's search of the hall and the way up:
    - **The marks of the story**: she went round behind the stairs and came back, and the talk that gives her the Lockpick began by itself. None was set before it or in the middle of it, and one after: the one the disc's scripts set there. Next said
      to report until then, and to go up for the jewel from then on. The status screen shows no Lockpick, as on the shared saves.
    - **The main stairs**, climbed from their south end: she comes out in the hall's upper floor, still facing north, and the game's own map calls it "Mansion 2F" and draws it there, as ours does.
  - **Next** went from the shot beyond the dining room to the gun in the hall once the corridor had been in.
- **Not seen**: a poisoned bite; a map picked up; the mark for the lift's power set; a paper picked up; a door opened with the Lockpick; the return to the mansion; the part where another is played; a save written at a typewriter; Chris in Arrange; the easier game a new one
  can be; and the Courtyard, the Guardhouse and the Heliport.
