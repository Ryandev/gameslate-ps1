# Final Fantasy VIII

**Not in the plugin yet.** The maps build from the player's discs and the decoder is written, but the game has never
been started with it, so none of it is registered (FF8-01). "Before it ships" lists what is left.

## Builds

| Disc | Build id | The copy read here, sha1 (`sha1sum`, 2026-12-30) |
|---|---|---|
| US Disc 1 | `SLUS-00892.0c172592` | `5028a4f815a50d6ffe16f9c3e44ec6235a81f3f5` |
| US Disc 2 | `SLUS-00908.0c172592` | `2af26ce916c1b5bbb74fbacb0a8ca1a5171dc510` |
| US Disc 3 | `SLUS-00909.0c172592` | `9417003499803d9a9c3d26783570a967b0e4fba2` |
| US Disc 4 | `SLUS-00910.0c172592` | `68a3e8e96eb63018f728014a8044959bcb1b2272` |

The ids are what the core's own disc reader gives for each. All four boot one program, sha1
`40706b4e0553fc6cbeb044ca1e0e9004d5ac2561`, and load the same programs after it, so one set of addresses holds for all.
A disc has the fields of its own part of the story: 851 between them that a player can come to, 401 on more than one,
and those are the same on each.

## Where it's from

Decomp search (2026-12-30): [ff8-decomp](https://github.com/roengstrom/ff8-decomp) builds the US release byte for byte. The
sums it names for all four discs are those above, and so are those of the 2,414 files it takes out of the first disc's big
file, compared here; it was not built here.

| Source | Licence | What was taken |
|---|---|---|
| The player's own discs | | Every layout was tried on them; the instructions that use each address; the names of places and things |
| ff8-decomp (roengstrom), commit `df4cd3e` | CC0-1.0 | Names of addresses, the saved game's layout, which file is which, how a picture is laid down, which ground the story changes. No code |
| [Jegged](https://jegged.com/Games/Final-Fantasy-VIII/) and [Almar's Guides](https://www.almarsguides.com/), read 2026-12-30 as their robots.txt allows | None | Facts only: what the story asks for next, where side quests are and what they give. Every word here is ours, and each step and mark was then looked for in the discs' scripts |
| FF8 Modding Wiki, commit `1aac438` | None for its text: the licence file in it is its page template's | Facts only: what a script's instructions do, a tile's bytes, the game's letters, how an enemy's file and a fight are laid out. It describes the PC release, so each was checked on these discs |
| Deling, Hyne (myst6re), ff8-memory (ff8-speedruns) | GPL-3.0 | Nothing: not opened |

### What is known, and how

This decoder hasn't been run on the game. "Named" means that ff8-decomp has it there; "used" that the discs' own programs
hold instructions that read or write that address; "saved" that one shared save read as it should (below).

| What | Where it's from | How sure |
|---|---|---|
| Which field, and which part of the game runs | Named, used; the save has the field's number in its own copy | Good |
| Gil, time, HP, the party, their magic and Guardian Forces, what is held, cards, SeeD level, the story's number | Named, saved | Good in a save. That the running game keeps it at that address is the decomp's, and used |
| The dream's three, and their gil | Named: each has the record that carries their number. The save has each record's own number, and a second purse | Fair: no save from a dream has been read |
| Level | A thousand points of experience a level, for everybody | Good for one at the last level; not seen at another |
| What was taken | The bits the discs' scripts set; saved | Good |
| Which stage the World Map is at | Named, saved | Good for the last; the wiki tells the same four apart |
| The player's spot in a field | Named, used: the list of the field's people, and which of them is the player | Good for the units, from the save. That the list gives the player isn't seen |
| The player's facing, in a field and on the World Map; the spot there | Named, used | Fair: which way 0 points is taken from the program, and not seen |
| The title | The field's program with no field asked for yet | Fair. After the game is reset from the pad the last field may stay there |

### The shared save

One card from [MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs) (MIT by its own licence file; its save by
Space Ace, 2000, from GameFAQs), read by this decoder, never on the game (2026-12-30). Its sum is right by the game's own way
of making it, which leaves the last row of its table empty.

- 89:53 played, as the title on the card has it; Ultimecia Castle's Clock Tower, by both the card's preview and the field's number.
- Squall, Zell and Irvine at level 100 with 9999 HP, 1,349,565 gil: the preview says the same of the first and of the gil.
- All 16 Guardian Forces, and one or more of each of the 77 common cards, which is what its maker says of it.
- Of 18 marks for things to find, 14 are set. The four that aren't can be missed, and the wiki has the same bits for them.
- Where Squall stood, as the save keeps it, is on the very triangle of that field's ground the save names, 100 units from the
  pin of its save point.

Early and middle saves are still to be had.

## Map

- **Fields:** the painted picture, tile by tile in the console's own order, and for Outline the ground one can walk on, both
  through the field's camera. The picture is the field as it opens: each lamp, door and screen as its script first sets it,
  as bright as the script has it. 46 fields are two or three whole pictures and open with
  none: the first is drawn. In 40 of them the pictures are two cameras of one room, and a scene goes from one to the other and
  back, as often as a dozen times in one script; in the other six a scene changes them the same way. No count or mark in the
  save says which one is up, so none can be told. A sky that slides is laid as it is with the screen at the middle.
- **Names:** what the disc's menu calls the place. 123 fields name none, and take their neighbours'. "???" is the game's own.
- **Pins:** ways out, by the lines on the ground and by scripts that lead away; draw points, each with its spell from the boot
  program's list, kept back; places where the script allows saving; and what a script gives once, with a bit to remember it.
  One past the picture's edge is put on the nearest ground that shows.
- **World Map:** 32 by 24 pieces of the game's own ground and pictures from above, 96 pixels a piece. Outline is land and
  mountains. There are four, by the stage the save has it at.
- **Ways in on the World Map** are pins at the disc's own spots, from when the story opens each to when it shuts it. A place
  without one is a name where it lets the player out, drawn once they have been there.

## Missions

- **The story** is 117 steps. Each is over at a count one of the discs' scripts sets
  (`guide.disc.test.ts` looks for each), but for the last, which nothing ends. Twenty are over in
  another field than the one the step sends the player to, mostly the next room.
- **Side quests** tick by a bit that a script of the field named beside it sets, found in that field by the same test; by a
  Guardian Force that has joined; by a thing held; or by the save's list of rare cards once won. A magazine that is held
  ticks, and one that was sold doesn't.
- **Missed** is told by the discs: most towns have no field on the fourth. From the count at which its story
  begins, what lies only in them can't be done.
- **Odin** isn't said to be missable, though Jegged says he is: his ruins and the way in are on the fourth disc, no script there asks
  for the story's count, and Almar's Guides says he can be had then. Not seen in play.

## Inventory and Reference

- Faces, Guardian Forces and cards are the menu's own pictures. Items have none in the game but a sign for their kind, and are named.
- An enemy's HP goes by its level, which follows the party's: two levels are given as examples. What it drops, and what can be
  mugged and drawn, is all it has at any level.
- An enemy is named by the story's count, not by the game's own record of what was scanned: the order of that record's bits isn't proven.

## Limitations

- No live value is shown.
- In a fight HP isn't given: the fight's own count is named by ff8-decomp, but not where a run could show it right. Whether magic
  and items are up to date in one isn't known either.
- A pin in a place the story has shut stays open on that place's own Map.
- The draw points one has found aren't listed: the save says only whether each was drawn from lately, not that it was ever seen.
- Nobody has played these missions with Mabel. Their order and marks are the discs', their directions two guides'.
- Only what a script gives in one plain pattern is a pin. Card players and shops aren't, nor a dozen things given once by
  somebody the script puts in place later (three magazines among them), nor what gives one of several things by chance.
- The World Map's own draw points aren't pins: the disc has a list of 128, and where each lies isn't known.
- A save point is told by what its script allows. Whether each has the game's own mark on the floor hasn't been seen.
- A field is as it opens the first time: one that the story changes keeps its first look, unless the game has a field of its
  own for the change, as most do.
- Two fields are all black by design, and a few have a black edge where the disc has no picture.
- Pictures don't move: no water, smoke or people.
- Building every map from the four discs took 24 minutes on a laptop that was busy with other work (2026-12-30).

## Before it ships

1. **A run on the game**, for each group in `evidence.ts`: the save's place, gil, time, party and items against the game's own
   menu; a walk each way in a field and on the World Map; a way out; a draw point; a save point; a fight; the menu and the
   card game.
2. **Register it:** `live.ts`, `assets.ts`, the game in `manifest.json` with the sha1s above, `tools/registry-specs.ts`,
   `support.json`, the README's table and the screens in `nothing-read.test.ts`.
