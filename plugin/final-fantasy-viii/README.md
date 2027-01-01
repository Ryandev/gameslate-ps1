# Final Fantasy VIII (US)

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Final Fantasy VIII](README.md) | `SLUS-00892.0c172592` (shared saves), `SLUS-00908.0c172592` (shared saves), `SLUS-00909.0c172592` (unit), `SLUS-00910.0c172592` (shared saves) | Textured 2D · per-room | pan/zoom | player (heading) | exits, items, objectives, POIs, auto-hide, notes | items (full)+gear+game icons; missions (main+side+collectibles) | ref (9), chips |

**3 stars: 69%**

Map 13 of 28, Items 7 of 9, Missions 4 of 7, Manual 13 of 14, Chat 1 of 3

Not in this game: Floor names as in the game (Places have no floors to name); Other floors shown faintly (Places have no floors to show); Rivals and other players (Nobody races you); Tap a stair to change floor (Places have no floors to change); Timeline or best results (Nothing in the game happens at a set time)

<!-- mabel:game-support:end -->

Every place on the game's own paintings and the World Map with you on them, and what you hold, read live from the US release, with the story's next step. Three runs
on the PC have been compared with the game's screen, on discs 1 and 4 (Verification). **Nobody has played the whole story beside Mabel yet.**

## Builds & Asset Extraction

| Disc | Build id | The sha1 of the copy read here |
|---|---|---|
| US disc 1 | `SLUS-00892.0c172592` | `5028a4f815a50d6ffe16f9c3e44ec6235a81f3f5`, from `mabel drive sha1` (2026-12-31) |
| US disc 2 | `SLUS-00908.0c172592` | `2af26ce916c1b5bbb74fbacb0a8ca1a5171dc510`, from `mabel drive sha1` (2026-12-31) |
| US disc 3 | `SLUS-00909.0c172592` | `9417003499803d9a9c3d26783570a967b0e4fba2`, from `mabel drive sha1` (2026-12-31) |
| US disc 4 | `SLUS-00910.0c172592` | `68a3e8e96eb63018f728014a8044959bcb1b2272`, from `mabel drive sha1` (2026-12-31) |

Each is the standard copy, the one Redump lists. The ids are what the core's own disc reader gives for each. All four boot one program, sha1
`40706b4e0553fc6cbeb044ca1e0e9004d5ac2561`, and load the same programs after it, so one set of addresses holds for all.
A disc has the fields of its own part of the story: 851 between them that a player can come to, 401 on more than one,
and those are the same on each.

Building every map from the four discs took 5 and a half minutes on the gaming PC (328 s, 1,712 files, at most 1.2 GB of memory and 54 MB
on the disk, 2026-12-31), and 24 on a laptop that was busy with other work (2026-12-30).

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
- **Pins:** ways out, by the lines on the ground and by scripts that lead away, a ladder's or a lift's too, whose line asks somebody else to leave, and a door's or a hatch's that is used (fifteen let nobody through until the save has a certain bit, and are marked from then on: six hatches under the sea, the red ship's lift and eight lines); draw points, each with its spell from the boot
  program's list, kept back; places where the script allows saving; and what a script gives once, with a bit to remember it.
  One past the picture's edge is put on the nearest ground that shows.
- **Bosses:** 48 marks, each in the field whose script begins the fight. Where nobody stands there as the field opens, it is in the
  middle of the ground. The eight on the red ship each name the place of the other one of their colour, by the pairs the scripts keep. The castle's guardians
  tick by a bit each: two of them have one that the win takes away.
- **Shops:** one mark a shop, at the counter whose script opens it, with what the player's disc has it sell; one counter in Esthar opens five, drawn side by side. What only the Familiar
  ability brings out is said apart. A mark has no times of its own. An item's "Show on Map" leads to a shop only in the steps of the story in which we know the party can
  walk there; in some others it may be possible too, and nothing is shown.
- **Side quests and people:** a mark where a script sets the quest's bit, and at each person who plays for a rare card, found by the number the script gives the game of cards for them.
- **Next:** a mark in each step's place but the World Map's: at the boss, at what sets the story's count, or in the middle of the ground.
- **World Map:** 32 by 24 pieces of the game's own ground and pictures from above, 96 pixels a piece. Outline is land and
  mountains. There are four, by the story's count: the scripts change its ground beside 483, 570 and 1750.
- **Ways in on the World Map** are pins at the disc's own spots, from when the story opens each to when it shuts it. A place
  without one is a name where it lets the player out, drawn once they have been there.

## Vitals, Inventory, Missions & Reference

- **The story** is 116 steps. Each is over at a count one of the discs' scripts sets
  (`guide.disc.test.ts` looks for each), but for the last, which nothing ends. A test walks every way through every script that sets it: none puts it back over the end of a step. Twenty-one are over in
  another field than the one the step sends the player to, mostly the next room.
- **Side quests** tick by a bit that a script of the field named beside it sets, found in that field by the same test; by a
  Guardian Force that has joined; or by a thing held, a rare card too. A magazine that is held
  ticks, and one that was sold doesn't.
- **Sets:** the 16 Guardian Forces, 110 kinds of card, 15 magazines and the 13 copies of Timber Maniacs are lists of what is left. A card counts while it is held: the game's own
  list of those once won isn't read.
- **Missed** is told by the discs: most towns have no field on the fourth. From the count at which its story
  begins, what lies only in them can't be done.
- **Odin** isn't said to be missable, though Jegged says he is: his ruins and the way in are on the fourth disc, no script there asks
  for the story's count, and Almar's Guides says he can be had then. Not seen in play.
- Faces, Guardian Forces and cards are the menu's own pictures. Items have none in the game but a sign for their kind, and are named.
- **Item pages** are in our words. A test holds what each says it does to the disc's tables: what it heals or cures, the ability it teaches, the move Quistis learns, and
  what every Guardian Force likes. Where a shop sells it is the disc's list; the enemies that drop it are the enemies' own tables, and a page whose thing no enemy has says nothing of them. How an item is refined is told by the wiki's list alone.
- **The Manual's story** is told a chapter at a time, by the count of the step that ends it: 14 parts, 25 people, four pages of what came before.
- **Limit breaks:** the buttons of Zell's ten moves and what each gunblade adds are the disc's.
- **What a side quest needs** is said for 36 of the 96. Tests hold 18 of them to the discs: the card club's seven, the dog's, the statue's hand and Ultima Weapon to their scripts, three of the last castle's
  guardians to the scripts of their locks and lamp, and five Guardian Forces to the enemies they are drawn from. Of the 60 that say nothing, 37 are ticked by a script. Thirty of those scripts ask for nothing; the other seven ask for the quest's own count, which begins with whoever asks for it: the six chocobo forests and the sculptor's stones. **Not proven by the discs**, and by the guides' pages alone:
  the other 18 that ask (the lamp, the ring, Eden, two of Zell's magazines, the second strange one, the vase, ten rare cards and Omega Weapon), and that the other 23 need nothing.
- **The card club** goes by its scripts: fifteen games won, then Jack, Club, the Diamonds, Spade and Heart, each after the one before. The Joker asks for any one member beaten and the Battle Meter; the King comes after Spade, not Heart.
- **What can be had only for a time:** the headmaster gives the Battle Meter on the evening of the results and until the first train, by the scripts of his office, its lift and the hall before it; his lamp goes the same way. A line for the Meter and a step say so then, and the Joker, the lamp, the train's card and Zell's last magazine say that it is over. The four chests in the last castle begin with the first and the fourth open, and each touched once opens all four, in any order: a test plays them by their own scripts.
- **Counted against the whole game:** Jegged's own list of side quests has 18, in 14 of which Missions leads. Not among them: Obel Lake, Phoenix, the two far islands and the SeeD rank. No boss is missing: sixteen can be left alone
  (Diablos, the Brothers, Odin, the Tonberry King, Cerberus, the Jumbo Cactuar, Bahamut, Ultima Weapon, Omega Weapon and seven of the last castle's eight guardians), and each is a side quest. By the discs there is a way from
  the castle's hall to its master past none of the seven, and no place on it asks after them; Sphinxaur's mark alone is asked for, in the hall. The machine that chases the team in Dollet can be beaten too, and isn't one.
- An enemy's HP goes by its level, which follows the party's: two levels are given as examples. The red ship's four share one page, which says what each colour leaves: the colours are two fight lists', not the discs'. What it drops, and what can be
  mugged and drawn, is all it has at any level.
- **How to beat each enemy** is in our words, by the disc's own number for it. A test holds what a line says of an element, an ill, a spell
  or a Guardian Force to that enemy's own table: it showed that Edea can't be silenced, as an earlier version said.
- An enemy of a set fight is named once the story's count is past that fight, a boss from the step it is met in, one met by chance once its place was first left behind. Those who come into
  a fight later are in too. The World Map's list has three more in places that no fight there uses: they are left out.
- An enemy is named by the story's count, not by the game's own record of what was scanned: the order of that record's bits isn't proven. So only a boss is ticked, by what its fight leaves in the save, as its mark on the Map is, and everybody in that fight with it, but for Vysage's two hands, who are met by chance too. Eight kinds are both, and the Map marks each of them as a boss wherever it is fought, for which fight it is isn't read: GIM52A, Anacondaur, Ruby Dragon, Vysage, Elite Soldier, Granaldo, Raldo and Oilboyle. X-ATM092, who can be left behind, and the last one leave nothing.
- **The party** is in the menu's own order, which isn't the order they joined in. The save has both.

- **The title** is told by which part of the program is loaded, as ff8-decomp names them: its own begins with one instruction, the intro's with another,
  and the field's, the World Map's and the fights' with a table. The last journey's field and party stay in memory at the title, so they can't tell it.
  So it was in the memory kept from the runs below; after a Game Over it is known from the decompiled code alone.

## Limitations

- **Not tracked:** HP in a fight. It is left out until the fight is over: the game counts it elsewhere then.
- **Not shown:** the enemies one meets by chance in the last castle: nothing in the save says that its last fight is over, so nothing names
  them. Its guardians are named from the hall on. Nor the small visitor of the PuPu Card, who is only ever met on the World Map.
- **Not shown:** who has a Guardian Force, when it is somebody who isn't in the party.
- **Not shown:** the draw points already found: the save says only whether each was drawn from lately, not that it was ever seen.
- **Not shown:** where in its place a side quest is, for those whose script puts somebody there only later: the May magazine, the first one, two of the strange ones, the chocobo
  forests, the Shumi errands, one copy of Timber Maniacs, the club's Heart, three rare cards (Rinoa, Selphie and Edea), and the magazine Zone wants. They lead to the way in on the World Map, or say the place in words.
- **Not shown:** a way out in 140 of the 855 places. By the discs' scripts, each followed back to what sets it off (2026-12-31), 101 are left only by a scene or by nothing at all, and so are 27 more
  whose script looked like the player's own. In nine what the player sets off begins a scene, so it is no way out: fields 209, 222, 229, 264, 501, 640, 722, 801 and 803. Three can't be marked: whoever takes the player away in 539 is
  given no place by the script, and in 594 and 724 the way out and all the ground by it lie off the picture.
- **Not shown:** the World Map's own draw points: the disc has a list of 128, and where each lies isn't known.
- **Not shown:** what moves in a picture: water, smoke, people. Two places are all black by design, and a few have a black edge where the
  disc has no picture.
- **Can be wrong:** where a card player is: the mark is where they stand as the place opens, in the room the story has them in. Some walk about, and some are there only now and then. That the card is still with them is
  not read: one lost to somebody else moves on.
- **Can be wrong:** Next's mark, where the story goes on by itself: it is then in the middle of the place, and its card says so.
- **Can be wrong:** a place is as it opens the first time. One that the story changes keeps its first look, unless the game has a place of its
  own for the change, as most do. A pin in a place the story has shut stays open on that place's own Map.
- **Can be wrong:** the World Map later in the story. Only the first of the four has been seen beside the game.
- **Can be wrong:** where a boss's mark is within its place: some come in only as the scene begins. The machine that follows the party out of the tower
  has its mark where it first attacks, and no tick, for the save doesn't say whether it was beaten.
- **Can be wrong:** what a shop sells is the disc's list as the game begins; nobody has stood at each counter beside Mabel.
- **Can be wrong:** a save point is told by what its script allows, not by the mark on the floor.
- **Can be wrong:** the player's own names aren't used: Squall stays Squall, whatever he was called.
- **Can be wrong:** the missions' order and marks are the discs', their directions two guides'. Nobody has played them beside Mabel.
- **Can be wrong:** a rare card you won and lost again. Its side quest is ticked while you hold the card, and reads as open once somebody else has it.
- **Not supported:** the European and Japanese releases, and the PC one.

## Verification

**On the game, disc 4 (2026-12-31).** RetroArch with Beetle PSX HW, headless and with no sound, from one shared save. A list of presses
written before each run loaded it, and the decoder, with every group on, was read once a second beside the game's pictures and Mabel's own
Map. Disc 1 was started too, with the same card changed to an early place: its disc id was told and its title read as the title, and
then the game asked for disc 4. The saves and pictures are not here.

| Group | Seen on the game's own screen |
|---|---|
| `place` | The Clock Tower, by the menu's own name for it; the place outside it, as he walked there; the title; the menu opened and closed five times. While a place loads there is no spot |
| `position` | Four ways walked in the Clock Tower: the spot moved and the arrow turned as he did, and it lies where he stands on the picture |
| `worldMap` | Out of the front gate, and four walks: the spot moved and the arrow turned as he did, by the Garden, the coast and the mountains |
| `party` | Zell, Squall and Irvine, each at level 100 with 9999 HP, in the menu's order |
| `spells` | The first four of Zell's magic, name and number: Aura 95, Life 97, Full-life 100, Esuna 100 |
| `guardians` | All 16 on the menu's page of them. A save with some still missing has not been seen |
| `junctions` | One: Quezacotl's page marks Quistis, and so does her record. She isn't in the party, so Inventory has no line for it |
| `gil` | 1,349,565 in the menu |
| `playtime` | 89:54 in the menu, and it went on as the clock did |
| `seed` | Level 29 in the menu |
| `story` | Squall lay down to sleep in his room: 177 became 180. Zell woke him, "Meet by the front gate": 180 became 195, and Next went from "Sleep in your new room" to "Report at the front gate" |
| `items` | The first page, eleven names and numbers, from Hero 100 to Antidote 11 |
| `cards` | The first page, eleven names and numbers, from Geezard 16 to Cockatrice 7, and the total of 606 |
| `fights` | One, from its first page to the World Map again. No HP was given in it; Squall ended it on 9918, and had 9918 after |
| `finds` | "Received [Weapons Monthly, April Issue]!" in Squall's room: its mark went on, and one in the bag became two |
| `weapons` | Status pages from three saves and the Junk Shop's page of all six people: Maverick, Punishment, Chain Whip; Shooting Star, Lion Heart, Strange Vision; Ehrgeiz, Valiant, Save the Queen. In the dream the game names Machine Gun, Harpoon and Katal, one each: the record still holds the dreamer's, so the reader of that run gave none. They are given since, by the disc's own table of weapons, and that has not been on the game |
| `nextLevel` | The same Status pages: 333, 655, 442; 49, 705, 229; in the dream 500, 1000, 1000. A fight won gave 290 EXP each, and Zell's page went from 333 to 43 with the reader |
| `maxHp` | 544/1944, 529/529 and 501/1901 on the menu's first page, read before the menu was opened; 390/447, 428/558 and 438/438 in the dream; and six at full health |

But for that magazine, each list was seen on one page and never changing: one table gives the names and one loop reads them all.

What the run showed wrong, and what was changed, by ff8-decomp's names and the memory kept from the run. The run of disc 1 below has the first right:

- **The party's order.** The reader took the list of who joined (`battleParty`: Squall, Zell, Irvine). The menu goes by `partyMembers`, which held Zell,
  Squall, Irvine in the same memory.
- **"Please insert disc 4"** read as the Garden's front gate. The game shows that page while the disc the save needs (`expectedDiscId`, 4 then) isn't the
  one in the drive (`discId`, 1 then; 4 in the runs of disc 4). It is loading now, with no place. The page at the end of a disc has a program number of
  its own, which no run has shown. No run has come to either page since; on the memory kept from the first, this reader says loading.

**On the game, disc 1 (2026-12-31).** The same way, five loads of that save put at the Garden's front gate and in Squall's room, early in the story.

- **The Junction page:** while Zell's own was open the game's list of the party had only him, and Squall and Irvine left Inventory. The party stays as
  last seen now: held by a test, and right on the memory kept from this run, played through in its order.
- **The card club's scene** took one load; the bit that starts it was cleared for the next.

**On the game, four shared saves (2026-12-31).** RetroArch with Beetle PSX HW, headless, its sound sent to an output that goes nowhere, each from a list of presses written before it. The saves are four of
the 134 below; on our copies Scan was put first in everybody's magic, the cursor's memory was turned off and the fight's clock set to wait (disc 2, the middle one), and the buttons put back as the
game has them (disc 1).

What agreed is in the table above, under `weapons`, `nextLevel` and `maxHp`. The lead, who didn't build it, looked at the pictures of the game's screens beside the reader's values on 2026-12-31: level, HP, most HP, EXP to the next level
and weapon, on discs 1, 2 and 4. It was a look at pictures, not at the game running. **Not seen:** anything on disc 3; the most HP changing with a junction while the menu is open.

**What the one fight showed (disc 2, the World Map; two of kind 45, level 34).** The party's HP on the screen, 7120, 4147 and 3932, is what was read. Two enemies stood there and two were read, 1418 of 1418 each and then 0,
but the game never printed their HP: Odin ended the fight before Scan could be cast. In its first second the fight's places still held something else (three enemies, one of 218,897,962 HP): the
party's places fill first, then the enemies'. Nobody is taken from it now until all of it is set up.

**A second fight, with Scan (disc 2, the World Map, 2026-12-31).** The game's Scan page said "Gayla, LEVEL 36, HP 3016/3016"; two of 3016 of 3016 at level 36 were read. The name we gave was wrong, Iron Giant: in memory an
enemy's number is 16 more than the disc's, as in the disc's own list of fights, and the reader now takes the 16 off. By the disc's HP rule a Gayla has 3016 at level 36, and the two of the first fight (Jelleyes, by the same 16)
1418 at level 34. The party's three had 9999 on the screen and in memory. No blow landed there.

**A third fight (disc 2, the World Map, 2026-12-31).** One Mesmerize at level 54 with 2448 of 2448 was read, and one stood on the screen, alone; by the disc's HP rule it has just that, and the Life Ring the game then gave is one of its drops. 25 seconds later it fell,
and 0 was read, with nobody left. The game never printed its HP. So nothing in between, an enemy hurt and still standing, has been compared on any screen, and a fight's HP stays off until somebody has looked.

**A fourth fight (disc 2, the World Map, 2026-12-31).** Two Mesmerizes were read, level 36 with 1458 of 1458 and level 54 with 2448 of 2448. The one that was scanned shows LEVEL 54 and HP 2448/2448 on the game's own page. Each fell to one blow, so again none was seen
hurt and standing. In the Magic list the small mark stands by the one spell the save has junctioned for that person, which is what the Manual's page says of it.

**Shared saves, read off their cards (2026-12-31).** 134 saves out of the Internet Archive's copy of GameFAQs' (`game-faqs-saves-2024-09-05`), a new game to the last disc, each with its sum right by
the game's own way of adding. They are nobody's here: not kept in this repo, and but for four never on the game. In each of the 108 with somebody in the party's first place, that person's level and HP are what
the game wrote at the save's head. Everybody awake holds a weapon of their own; in the dream the record has the dreamer's (Kiros with Zell's Metal Knuckle), so each of those three is given the one weapon the disc's table has for them.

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
| `battle` | Who is in a fight, their HP and level, and the party's HP meanwhile. On the Map the enemies stand in a ring round where the player left: that they are there is the game's, how they stand is ours | An enemy hurt but not beaten, scanned, and a fight with a boss. Four fights have been seen (above): who was there, and an enemy at its full HP. Its counters and its block in Inventory ship with it: until then they are left out of the pack, for each of four places has every enemy's name (9,700 letters of the plugin's 3.3 million) |

### Next

1. The World Map from a late save, on disc 4.
2. A save on disc 3 in the emulator, and the dream's weapons beside the game's Status page.
3. How many units a metre is (`unitsPerMeter` in `pack.ts` is a stand-in).
