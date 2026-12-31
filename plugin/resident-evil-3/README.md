# Resident Evil 3: Nemesis

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Resident Evil 3: Nemesis](README.md) | `SLUS-00923.54c92e07` (unit) | 2D surfaces · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, auto-hide, notes | items (full)+gear+game icons; missions (main) | ref (8), chips |

**2 stars: 43%**

Map 12 of 28, Items 4 of 8, Missions 0 of 7, Manual 5 of 14, Chat 2 of 3

Not in this game: Picture of the rooms (Its rooms are pictures from fixed cameras, with no floor to draw from above); Outline over the picture (Its rooms are pictures from fixed cameras, with no floor to draw from above); Other floors shown faintly (Each floor is a page of its own); Rivals and other players (Nobody races you); Level and experience (Jill has no level); Timeline or best results (Nothing in the game happens at a set time)

<!-- mabel:game-support:end -->

## Builds & Asset Extraction

The US release, `SLUS-00923`, build id `SLUS-00923.54c92e07`. Our copy is the whole disc in one file, sha1
`d72f2904f666992563f5c8f85a1dcf4236be1ee0`, from `mabel drive sha1` (2026-12-30). Everything is read from the player's own disc on their PC: the rooms' files, the file of the
game's map and the program. No shape, place or table of the game is in this repository.

**The standard copy, the one Redump lists, isn't read yet:** its sha1 is `c5993ac3ea6efb4181554aa32d8749a7f728a7ad`, and the app refuses it. Ours is
as long, and five of its 307,043 sectors are damaged: their own checksums are wrong, and the codes beside them can't mend them (2026-12-31). They are one each in
`STAGE1/R11B.BSS` and `STAGE4/DOOR4B.DO4`, two in the film `INS06.STR` and one in `OPN.STR`. Every other sector with a checksum has the right one, but for the last 150, which are
blank in ours without any. So ours can't be turned into the standard copy to show that the rest is the same. A copy with that sha1, read once, would settle it.

### Where the facts come from

- **[biorand/biohazard-utils](https://github.com/biorand/biohazard-utils)** (MIT, read at `6095aee`), for how a room's file is packed.
- **The disc's own program**, disassembled for it, for the rest: the routines that stop the player and find the ground under them (the figures and heights), the
  one for each step of a script (the lengths), and those that draw the game's map (where each room lies, its floors, and which rooms are shown by themselves).
- **The running game** (`addresses.ts`) is from the same program: the routines for a change of room, the status screen, a new game, the word for Condition and the
  map. The things' numbers and names are from the program's own list, each checked against its own words on the thing.
- The editors of the game that are under the GPL were not opened.

## Map

- **The Map is the real rooms** of seven areas: floor, raised floor, walls, furniture, stairs and doors. The game's own map says only where each room lies.
- **Every room is placed by the program's own rule**, none by eye. The program has a table of 49 rooms that lie elsewhere than
  their number says: the Police Station's and the Hospital's, and rooms as they are later in the story.
- **The areas' names** are the program's own titles for its map. **Floors** are the game's too: three in the Clock Tower and the Hospital, two in the Police
  Station and the Dead Factory.
- **Four small places have a page to themselves**, for the game shows each alone: 20F's first half (the upper passage of Downtown), 212 (its side passage), 410 (the Park's
  passage) and 415's first half (its winding path). The game's files have no name for them, so those words are ours, from their shape and where they lead.

- **Pins** are from the rooms' own scripts: what lies about, by the program's names, and the locked doors with what opens each. The game chooses some things as the story begins, and the Map
  says that a spot is one of those, never what it holds.

## Vitals, Inventory, Missions & Reference

- **Vitals:** the status screen's word, Fine, Caution or Danger.
- **Inventory:** what is carried, with its counts and the game's own pictures, and what is in the item box.
- **The names of the things** are from the program's own list. For the 109 not met in the first run, that name, the thing's picture on the disc and
  [Evil Resource](https://www.evilresource.com)'s page on it agree. The four guns with enhanced bullets in them have a name on the list that no other source has: three are called
  the gun they are, "(enhanced)", and the fourth is another Mine Thrower.

### Missions

One walkthrough for the whole story, with a list of detours.

- **A step ends on what is certain**: a thing had, in the bag or the box; a door unlocked; a room been in; or, up to the cable car, a thing taken by its mark. From the
  Clock Tower on it ends by what is had or was used. No run has shown the marks of the story, so no step rests on them.
- **The game's choices** change the way, not the story. A step they touch ends by whichever sign comes, and its words give both places: where the second gem is, how the
  cable car's ride ends, and which way leads into the factory. No step says that there is a choice, nor what comes of one.
- **When the game has you play another**, their bag and box are another's. The gears had by then don't show, so Missions goes by who is played. Between the bell and that change, for a scene and a fight,
  Next points back to the silver wheel.
- **On the disc** (`steps.disc.test.ts`, by hand with `RE3_DISC`): every room a step names, every thing it has the player take, every lock and mark it ends on is in that room by its
  scripts, and no step goes through a door before its key.
- **Next has one mark** from every room of a step's area: on the thing or the door, else in the middle of the room, else in the nearest room that is drawn.
- **The last step has no end**, and stays next.
- **Nobody is named**, and no title or direction says who comes, what a fight is, or how anything turns out.

### The Manual

- **The words are ours**, from the printed manual, Versus Books' guide of 1999, an Italian, a Portuguese and a timed guide, and Evil Resource. Where they disagree the disc's scripts decide, or the text
  says only how the thing works, as for the music box.
- **When each is told:** a key once it is had or named by a step come to; a weapon with all that is only for it; a creature once its room is been in; a fight and a puzzle by its step.
- **Held to the disc** (`manual.disc.test.ts`): every creature's kind is placed by the scripts of the rooms that name it, every paper is in its room, and every key a door wants has its note.
- **The clocks' and the oil store's tables** follow from the rule the sources give for each, worked out by hand.
- **The papers' names are ours**, not their own titles.

## Limitations

- **Not tracked:** a scene, a puzzle's screen, and the choice the game stops for. One mark of the program was on in every scene of the first run, and at the end of a game, and off in play; it isn't read yet.
- **Not shown:** which weapon is in hand, creatures, people, typewriters and item boxes on the Map, and doors that aren't locked.
- **Not shown:** 10D, the room of the first scene: no door leads into it, and nothing in it says where the player stands.
- **Not shown:** 415's second half has the place that 411 has, and 411 is drawn there.
- **Not shown:** stairs that stand askew have no lines for their steps.
- **Can be wrong:** when a step ends. Only the first two were seen to end on the running game. The others were tried on saves, which tell what has been done by then and not the moment.
- **Can be wrong:** which storey a floor of the Police Station and the Hospital is, and the Clock Tower's 3F, from guides and the game's own map.
- **Can be wrong:** a room that changes in the story is drawn once, as the file of its own number has it. The two short stages at the end of the disc, the first two over again, aren't drawn.
- **Can be wrong:** floor known only from something used on it: parts of 104, 106, 208, 40B, 40E, 502, 504 and 510 lie behind a gate or a wall that the walk from the doors doesn't pass. A few may be
  spots the player only looks into.
- **Can be wrong:** 506's stairs run down under 507, on the same floor of the game's map: where they cross, 506 is drawn.
- **Can be wrong:** raised floor with nothing under it is taken for floor, for most raised streets have no shape in their file. Where that would run on without end, as in 400 and
  510, only what has a shape under it is drawn.
- **Not supported:** the game beside the main one, other countries' releases, and the versions for other machines.
- **Not supported:** the standard copy of the disc (Builds). Only a copy byte for byte like ours is read, so most people's is refused, and the app says why.

## Verification

- **From the disc** (`rooms.disc.test.ts`, by hand with `RE3_DISC`): all 130 rooms read, each script to its end; each of the 106 places but one has its room;
  every door lets the player in on floor or beside it, but for one a scene carries them by.
- **Doors** meet within 8 dots of the game's map for 99 of the 111 pairs of rooms that share a sheet. The other 12 are scenes that carry the player off, lifts, ladders and
  stairs between storeys: 101-10D, 10A-10F, 114-118, 206-212, 300-310, 30B-30D, 30D-310, 404-409, 405-409, 40C-40E, 50D-50F and 50E-50F.
- **The first run** (2026-12-30, a new game in Hard Mode, in RetroArch's pcsx_rearmed core with its built-in BIOS, silent and without a window) went from the first street
  through the warehouse and its save room to the two alleys beyond: six rooms, 10D, 101, 100, 102, 103 and 104. The presses were written before each part and steered by the place and the facing in
  memory. The pictures were read afterwards, and `runs.test.ts` (by hand with `RE3_RUNS`) holds the state to what was read off them:
  - **Condition**: Fine at 200 and 140, Caution at 80, Danger at 20, and the end of the game at none. The program's steps, at 100 and 20, lie between those.
  - **The bag and the item box**, thing by thing: the Hand Gun with its rounds before and after shots, Reloading Tool, Game Inst. A and B, Ink Ribbon, Warehouse Key and Knife, and the knife changed for the gun in
    the box. A thing with no figure on the screen has a zero in its slot's third byte.
  - **The rooms been in**: as many as the game's map has coloured, from one to five.
  - **The facing**: the arrow on the game's map pointed west four times, north-west once and south-west once, as the state has it. The spot is right to within a step: she was steered by it to doors, a desk and a key.
  - **The title, its demo, a door, the status screen, the options, the map, the item box and the save's screen** are each told from play.
    The title after a game wasn't seen: the last game's values may stand there, but the title's own program takes the mark of play away as it starts, and by that mark it is told (read off the program in memory).
  - **The marks of what was taken and of the locks**: none at the start, the Ink Ribbon's and the Warehouse Key's once each was in the bag, and the warehouse door's lock once the
    key had been used. The disc's scripts have those three under the same numbers.
- **The second run** (2026-12-30, the same core, silent and without a window) loaded two shared memory cards in the game itself, five saves in all, and went on from them by presses written before each
  part. `runs.test.ts` holds what was read off its pictures:
  - **What is taken from the Clock Tower on**: three things, each asked for on the screen, taken, and then in the bag: the First Aid Spray in the Dead Factory's resting room, the Water Sample in its monitoring
    room and the Freeze Rounds in the Clock Tower's small library. Each set the mark the disc's script has for that spot, in the later stages' row, and no other mark of any row.
  - **Which storey**: the game's map calls the resting room's floor of the Dead Factory 2F and the monitoring room's 1F, and has a 1F and a 2F at the Clock Tower.
  - **The other player**: his face, his bag of four things and an item box of his own with nothing in it, as the state has them.
  - **A weapon without end** has the sign for it on the screen and a count beneath that says nothing: it is told as one, like a thing with no number.
  - **Where she stood** in the Clock Tower and the Dead Factory is on the floor drawn for those rooms, once moved by each room's shift. The arrow pointed north, north-east, east and north-west as the state has it. South and south-east were not seen.
  - A lock's mark was set as the Clock Tower's door was opened with nothing but a press.
- **Saves of players further on** (`saves.test.ts`, by hand with `RE3_SAVES`): 16 of the US release with a story part done, off 7 shared memory cards, and one from before the start. A save has the marks
  and what is carried as the running game has them. Nine are one story, from the warehouse to its end.
  - Next was a step of the right part of the story in each, and moved on from save to save. Every room and lock that ends a step had come in every save past it but one lock's, the treatment room's, which
    no save had: it is no longer a sign.
  - Of 1,312 marks of things taken that the scripts have a thing for, each was of a thing in a room that had been entered, those from the Clock Tower on included. Were the numbers one out, or eight, more
    than 20 in each row would not be.
  - Both places of the second gem are among them.
  - A key's pin that is ticked by what came of it is, in every save, of a thing the game itself has marked as taken.
  - A save has no screen beside it, so nothing is told to a player on its word alone.
- **Kept from a player** (`evidence.ts`), for no run has shown them: the two marks that make a player ill, the maps held, and the marks of the story.
- **Not seen**: the Gun Powder on the resting room's table, which she looked for from one side only; the game beside the main one, Easy Mode, a wide weapon, the other things the state can name, the maps of
  Downtown, the Police Station, the Hospital and the Park, and a room in two halves.
- **The shape of the rooms** agreed where she walked, up the warehouse's stairs included. In the later stages only the few rooms of the second run have been compared with the screen. Which
  storey each floor of the Police Station and the Hospital is hasn't.

- **The pins** (`pins.disc.test.ts`): 191, each on the floor of its own room and 4 dots or more from the next. In the first run the ribbon and the key in 100 were taken at the spots the scripts give.
