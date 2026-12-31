# Final Fantasy VIII (US)

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Final Fantasy VIII](README.md) | `SLUS-00892.0c172592` (unit), `SLUS-00908.0c172592` (unit), `SLUS-00909.0c172592` (unit), `SLUS-00910.0c172592` (shared saves) | Textured 2D · per-room | pan/zoom, 2D rotate | player (heading) | exits, items, objectives, POIs, notes | items (full)+game icons; missions (side) | ref (3), chips |

**2 stars: 37%**

Map 6 of 24, Items 4 of 9, Missions 0 of 7, Manual 3 of 14, Chat 1 of 3

Not in this game: 3D tilt (Each place is one painting, seen from one side); Height shading (Each place is one painting, with its height painted in); Floor names as in the game (Places have no floors to name); Other floors shown faintly (Places have no floors to show); Enemies (Nearly every enemy is met at random, and is not there to see before the fight); Enemy pictures (Nearly every enemy is met at random, and is not there to see before the fight); Rivals and other players (Nobody races you); Tap a stair to change floor (Places have no floors to change); Timeline or best results (Nothing in the game happens at a set time)

<!-- mabel:game-support:end -->

Every place on the game's own paintings with you on them, and what you hold, read live from the US release. One run on the PC
has been compared with the game's screen, on disc 4 (Verification). **Mabel doesn't read yet how far the story is, so Missions has
no next step, and most side quests and all enemies stay back.** The World Map and fights haven't been seen beside it either.

## Builds & Asset Extraction

| Disc | Build id | The sha1 of the copy read here |
|---|---|---|
| US disc 1 | `SLUS-00892.0c172592` | `5028a4f815a50d6ffe16f9c3e44ec6235a81f3f5`, from `mabel drive sha1` (2026-12-31) |
| US disc 2 | `SLUS-00908.0c172592` | `2af26ce916c1b5bbb74fbacb0a8ca1a5171dc510`, from `mabel drive sha1` (2026-12-31) |
| US disc 3 | `SLUS-00909.0c172592` | `9417003499803d9a9c3d26783570a967b0e4fba2`, from `mabel drive sha1` (2026-12-31) |
| US disc 4 | `SLUS-00910.0c172592` | `68a3e8e96eb63018f728014a8044959bcb1b2272`, from `mabel drive sha1` (2026-12-31) |

The ids are what the core's own disc reader gives for each. All four boot one program, sha1
`40706b4e0553fc6cbeb044ca1e0e9004d5ac2561`, and load the same programs after it, so one set of addresses holds for all.
A disc has the fields of its own part of the story: 851 between them that a player can come to, 401 on more than one,
and those are the same on each.

Building every map from the four discs took 24 minutes on a laptop that was busy with other work (2026-12-30).

### Where it’s from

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

## Vitals, Inventory, Missions & Reference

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
- Faces, Guardian Forces and cards are the menu's own pictures. Items have none in the game but a sign for their kind, and are named.
- An enemy's HP goes by its level, which follows the party's: two levels are given as examples. What it drops, and what can be
  mugged and drawn, is all it has at any level.
- An enemy is named by the story's count, not by the game's own record of what was scanned: the order of that record's bits isn't proven.
- **The party** is in the menu's own order, which isn't the order they joined in. The save has both.

## Limitations

- **Not tracked:** how far the story is. Missions says that it can't read your progress: every chapter is listed and each step says "Not seen
  yet" until you reveal it. A side quest shows only once it is done, by a Guardian Force that has joined or a thing that is held. The story's
  fights, the enemies and the ways in on the World Map wait too. All of them are written.
- **Not tracked:** where you are on the World Map. Mabel shows the map without you on it, and always as it is early in the story.
- **Not tracked:** that a fight is on. The Map stays on the place, and HP is left out until the fight is over: the game counts it elsewhere then.
- **Not tracked:** what has been picked up, so a pin stays open once its thing is taken; and who has which Guardian Force.
- **Not shown:** the draw points already found: the save says only whether each was drawn from lately, not that it was ever seen.
- **Not shown:** pins for card players and shops, for a dozen things given once by somebody the script puts in place later (three
  magazines among them), and for one of several things given by chance.
- **Not shown:** the World Map's own draw points: the disc has a list of 128, and where each lies isn't known.
- **Not shown:** what moves in a picture: water, smoke, people. Two places are all black by design, and a few have a black edge where the
  disc has no picture.
- **Can be wrong:** a place is as it opens the first time. One that the story changes keeps its first look, unless the game has a place of its
  own for the change, as most do. A pin in a place the story has shut stays open on that place's own Map.
- **Can be wrong:** a save point is told by what its script allows, not by the mark on the floor.
- **Can be wrong:** the player's own names aren't used: Squall stays Squall, whatever he was called.
- **Can be wrong:** the missions' order and marks are the discs', their directions two guides'. Nobody has played them beside Mabel.
- **Not supported:** the European and Japanese releases, and the PC one.

## Verification

**On the game (2026-12-31).** Disc 4 in RetroArch with Beetle PSX HW, headless and with no sound, from one shared save. A list of presses
written before each run loaded it, and the decoder, with every group on, was read once a second beside the game's pictures and Mabel's own
Map. Disc 1 was started too, with the same card changed to an early place: its disc id was told and its title read as the title, and
then the game asked for disc 4. The saves and pictures are not here.

| Group | Seen on the game's own screen |
|---|---|
| `place` | The Clock Tower, by the menu's own name for it; the place outside it, as he walked there; the title; the menu opened and closed five times. While a place loads there is no spot |
| `position` | Four ways walked in the Clock Tower: the spot moved and the arrow turned as he did, and it lies where he stands on the picture |
| `party` | Zell, Squall and Irvine, each at level 100 with 9999 HP. The order was wrong and is mended (below) |
| `spells` | The first four of Zell's magic, name and number: Aura 95, Life 97, Full-life 100, Esuna 100 |
| `guardians` | All 16 on the menu's page of them. A save with some still missing has not been seen |
| `gil` | 1,349,565 in the menu |
| `playtime` | 89:54 in the menu, and it went on as the clock did |
| `seed` | Level 29 in the menu |
| `items` | The first page, eleven names and numbers, from Hero 100 to Antidote 11 |
| `cards` | The first page, eleven names and numbers, from Geezard 16 to Cockatrice 7, and the total of 606 |

Each list was seen on one page and never changing: one table gives the names and one loop reads them all.

What the run showed wrong, and what was changed, by ff8-decomp's names and the memory kept from the run. **Neither has been seen in a run since:**

- **The party's order.** The reader took the list of who joined (`battleParty`: Squall, Zell, Irvine). The menu goes by `partyMembers`, which held Zell,
  Squall, Irvine in the same memory.
- **"Please insert disc 4"** read as the Garden's front gate. The game shows that page while the disc the save needs (`expectedDiscId`, 4 then) isn't the
  one in the drive (`discId`, 1 then; 4 in the runs of disc 4). It is loading now, with no place. The page at the end of a disc has a program number of
  its own, which no run has shown.

**The same save, read off the card (2026-12-30).** One card from [MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs) (MIT by its own licence file; its save by
Space Ace, 2000, from GameFAQs), its `SLUS-00892` card, sha1 `c463f4c07b84963c2e14077e0a0d1424e9d3f453`, read by this decoder, never on the game (2026-12-30). Its sum is right by the game's own way
of making it, which leaves the last row of its table empty.

- 89:53 played, as the title on the card has it; Ultimecia Castle's Clock Tower, by both the card's preview and the field's number.
- Squall, Zell and Irvine at level 100 with 9999 HP, 1,349,565 gil: the preview says the same of the first and of the gil.
- All 16 Guardian Forces, and one or more of each of the 77 common cards, which is what its maker says of it.
- Of 18 marks for things to find, 14 are set. The four that aren't can be missed, and the wiki has the same bits for them.
- Where Squall stood, as the save keeps it, is on the very triangle of that field's ground the save names, 100 units from the
  pin of its save point.

On made-up memory: each read blocked in turn gives no state, in a field and on the World Map. With `FF8_CD1_ROM` to `FF8_CD4_ROM` set,
the disc tests read every field, the World Map, the enemies and the scripts' marks off the discs.

### Untracked

| Group | What | What would lift it |
|---|---|---|
| `worldMap` | Where the player is on the World Map | A walk there each way |
| `junctions` | Who has each Guardian Force | The menu's page of one |
| `story` | How far the story is, and which of the four World Maps it is | The World Map as an early save has it, or a scene that moves it on |
| `fights` | That a fight is on | One fight, to the page after it |
| `finds` | What was picked up, and the rare cards once won | Something taken, or a card game won |

### Next

1. The World Map, a fight, a Guardian Force's page and something picked up, from a save that disc 1 takes.
2. Early and middle saves, one from the dream among them, and discs 2 and 3 in the emulator.
3. How many units a metre is (`unitsPerMeter` in `pack.ts` is a stand-in).
