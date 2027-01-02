# Final Fantasy IV (US, Final Fantasy Chronicles)

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Final Fantasy IV](README.md) | `SLUS-01360.29b021c5` (shared saves) | Textured 2D · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (full)+gear; missions (main+side+collectibles) | ref (3), chips, wayfind UI |

**2.5 stars: 53%**

Map 12 of 27, Items 5 of 9, Missions 4 of 7, Manual 1 of 14, Chat 1 of 3

Not in this game: 3D tilt (Each place is drawn flat, seen from one side); Height shading (Each place is drawn flat, with its height painted in); Enemies (Nearly every enemy is met at random, and is not there to see before the fight); Enemy pictures (Nearly every enemy is met at random, and is not there to see before the fight); Rivals and other players (Nobody races you); Timeline or best results (Nothing in the game happens at a set time, and we found no best results it keeps)

<!-- mabel:game-support:end -->

Every place floor by floor and the three World Maps as the game draws them, with ways out, chests and save points, and the party, its things and its gil read live
from the first US release of Final Fantasy Chronicles, disc 1. Runs from one shared save were compared with the game's screen (Verification). Missions leads through the story step by step, with side trips and what can be missed. **No whole story has been played beside it.**
`docs/specs/final-fantasy-iv.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| Final Fantasy Chronicles, disc 1, US, first release | `SLUS-01360.29b021c5` | Our copy, sha1 `a84f64d3281b8b5122536a8954629629d0efd9a5` (`mabel drive sha1`): the one Redump lists |

The second US release (Rev 1, sha1 `a5393f90ad01142a5c05fb2972d212fb2937a86d`) isn't supported. Chrono Trigger, the other disc, is a game of its own here.

The whole build takes about 80 s on the dev machine in the app's sandbox, and makes 6.6 MB (2026-12-31).

### What kind of port it is

The disc's program is the Super Nintendo's own, turned routine by routine into the PlayStation's. It still names each value by where the Super Nintendo kept it, and
helpers turn that into a place in this console's memory. The maps, texts and tables are the cartridge's data in one file, `ENGBIN/FF4.BIN`. So where a value is comes
from the disc's own code: `program.disc.test.ts` runs the helpers, and `addresses.ts` names each value by the Super Nintendo's address.

### Where it's from

Decomp search (2026-12-31), by name and by serial: no decompilation of the PlayStation program exists.

| Source | Licence | What was taken |
|---|---|---|
| The player's own disc | | The program was read for the helpers, for which part runs, and for each value below; the maps, names and scripts are in its data |
| [ff4](https://github.com/everything8215/ff4), commit `a360e2ea7ddc` | GPL-3.0 | Facts only: what the Super Nintendo's program keeps where, and how its data is laid out. Each was held to this disc |
| [FFOracle](https://github.com/sourmelee/FFOracle), commit `191cee2ac5e3` | GPL-3.0 | Facts only, to compare with |
| Our own knowledge of the game | | The guide's words are ours. Each step's mark, what a fight's enemy is weak to, who gives what and what a level teaches was read on this disc, and tests hold the guide to it |
| A finished save by AetherKnight, offered by [Caves of Narshe](https://www.cavesofnarshe.com/ff4/downloads/) | None given | Read by the runs; nothing of it is here |

### What is known, and how

| What | Where it's from | How sure |
|---|---|---|
| Where values are | The program's own helper, run on the disc's code | Good: the same address in each of the three banks, and each value below was seen beside the game, but where its row says not |
| Whether a game is played | The bag: every game that is begun or loaded has two tools in it, what sorts it and what throws things away (`$1440`) | Seen: the title and its menu read as the title, with somebody in the party already behind it; New Game and three loaded games as games |
| Which part runs: walking, a fight, a film | The bank of the routine the program calls for each picture (`$0203`) | Read in the program; seen: walking, menus and five fights. The films' part wasn't met on a run |
| Place and World Map, the square, the way the party looks | `$1700` to `$1707` | Seen: a tower, two caves and the three World Maps, walked four ways in four of them, with the Map beside the screen; and an airship flown east, north and back over the first World Map |
| The five: who, level, HP, MP, experience, what is worn | 64 bytes each from `$1000`, in the order they are kept; the menu's order is a table in the program | Seen: three parties of five and one of three in the menu's order, HP 4321 and 2222 of 9999, one Equip page, one Status page, and somebody down at 0. Somebody joining or leaving is (untested), and so is a change of any but HP and MP in play |
| HP and MP in a fight | The fight's own record of each, twice as wide, from `$2000` | Seen: 9302 for the two who were hit, single points lost by five, and MP 999, then 994 after a spell of 5 |
| Gil, the time | `$16A0`, `$16A4` | Seen: 123456, 54321, and 19 more after a fight; 1:02 and 24:00, and a second each second. The time stands still in the menu |
| The bag | 48 places from `$1440` | Seen: beside the Item page, and Bacchus in it once its chest was opened |
| Chests | A mark each from `$12A0` | Seen: one opened, whose mark went on and no other |
| What has happened | 256 marks from `$1280` | Seen: four marks went on in play, each as its scene ended and no other with it: `02` at Rosa's bed in Kaipo, `3F` in the Cave of Summons, `51` as a Behemoth fell, `54` at the Sylphs' house. They lie in three of the 32 bytes. Which mark is whose is read in the disc's scripts; that the other steps' marks go on in play is (untested) |
| Spells | 13 lists of 24 from `$1560`, a spell's number in each place that is taken | Seen: Rydia's two lists beside her Magic page, and Sylph put into the empty place of one as the Sylphs gave it. Whose the other lists are is read in the program; Cecil's, Rosa's and Edge's are (untested) beside the screen |

## Map

- **Places:** 48 places, 300 floors, and three World Maps. Each floor is the game's own ground, a pixel for a pixel, neither smoothed nor brightened. People aren't drawn.
- **Names:** a place has the game's name, and a floor the one the game shows as you come in. Where it shows none, the floor is named after what it is.
- **World Maps:** all three are called World Map: which there are is the story's to tell. The first two are 256 and 128 squares wide, the moon 64.
- **Outline:** the ground the party can walk on, by the game's rule for a square.
- **Pins:** ways out, by where they lead, and which side when two lead to the same; chests, ticked by the game's own mark; save points. A chest says what it holds only once opened, or when asked. Next is marked on the World Map where its place is
  gone into. The Tower of Babil's lower door goes once the story shuts it.
- **Left out:** 58 of the game's 384 maps, which nothing in the game leads to: earlier forms, copies and empty numbers. 26 more only a scene goes to.

## Vitals, Inventory, Missions & Reference

- **Party:** a block for each of the five places: who, level, HP, MP, experience and what is worn.
- **Things:** what is in the bag, by kind. The game writes many short names twice, "Mythril" for a sword, a knife, a staff: those say which they are.
- **Missions:** the story in 57 steps, each over at the mark the game sets there. A step is told once the one before is over, and nobody is named before the game has.
  A chapter is over with its last step, and none of those can be had early: seven wait for the step before in the scripts, and the other four (the inn, the throne, the falcon and the last fight) lie behind the only way there.
- **Side trips:** the four summons that are won, a friend's errand and what comes of it, the two tails and the smith, the four guarded weapons.
- **Reference:** how to play; the story's fights, each closed until opened; what can be missed for good, and until when.
- **Lists:** what is left of the 401 chests by place and floor, never saying what is inside; and the spells of the four who stay to the end, with the level or the way each comes. Both are read off the player's disc.
- **What the game counts:** the time, gil, experience and levels, how many of each thing (up to 99), chests, spells, 256 marks of what has happened, and what the Fat Chocobo keeps.

## Caveats

What ships with a known gap, in a line each. [Limitations](#limitations) has the detail.

- **Level, experience, most HP and most MP (untested):** right beside the menu in four saves, and no run has seen the game raise one.
- **What is worn (untested):** right beside the Equip page, and no run has changed it in play.
- **Who is in the party (untested):** right beside the menu for parties of five and of three, with the empty rows left out; no run has seen somebody join or leave.
- **Cecil’s, Rosa’s and Edge’s spells (untested):** whose each list is comes from the program; only Rydia’s have been seen beside the game’s own page.
- **The story’s marks no run saw set (untested):** four of the marks were seen to go on at their scenes, one of them a step’s. The rest are read in the disc’s scripts.

## Limitations

- **Not tracked:** whether a menu is open. As a saved game is picked from the list, the Map shows the place of the one looked at.
- **Not tracked:** spells of those who leave, and which guard of a weapon is beaten: a guarded weapon counts as had while it is in the bag or worn.
- **Not shown:** the airships and what else can be ridden, on the World Maps.
- **Not shown:** what the Fat Chocobo keeps, what shops sell, and how a place's people move about.
- **Not shown:** how the story changes the World Map at Damcyan and in the mountains by Mist. It is drawn as it is at first: the disc's map data has only that, and the program changes it square by square.
- **Not shown:** where Next is inside a place. It is marked on the World Map, and the words say where to go from there.
- **Not shown:** a new name given to somebody. Everyone has the name the game starts with.
- **Can be wrong:** a floor's moving water and backgrounds are drawn still, as their first picture.
- **Can be wrong:** the Outline shows a secret passage as ground, for it is ground to the game.
- **Can be wrong:** a way out that leads back to one of several places says only "Back the way you came".
- **Can be wrong:** one chest on 7F of the Tower of Babil under the ground can't be come to, and has a pin all the same.
- **Can be wrong:** what no run has met: riding anything but an airship, a place while the story changes it.
- **Not supported:** the second US release, the Japanese one, Europe's Final Fantasy Anthology, and any other disc.

## Verification

- **2026-12-31, live on the PC** (RetroArch, headless, no press chosen from the screen; the disc above). A new game from power-on, and the four games of a save shared online by AetherKnight at
  [Caves of Narshe](https://www.cavesofnarshe.com/ff4/downloads/) (`final_fantasy_chronicles_ffiv_a.gme`, sha1 `a281822e2c1cac2269143332fe5f3893233d3a48`; the card in it is sha1
  `b549c9f2afdb3614ee40710299d9928fc79ff644`). The save is one file of four games, each with a party of its own. They look edited by their maker: full HP and gil, no time played, no chest opened.
- **What was changed on the card here,** by a small script of ours that also redoes the game's two sums: where the party stands and the way it looks (`$1700` to `$1707`), the place to come back to
  (`$172C` to `$1730`), gil, time, some HP and a few things in the bag. The two cards used first are sha1 `41fd2c44a4e375ba73dd1b74c7b468f8a099c342` and `a2ea6adde1cb43741381f590e03af88ddd2d355b`. For
  the story's marks: `0bc181d71314e2f12c7e0a4f471a24e2c971029d` (in Kaipo), `137bd5f87da7ad950daf5209a9fa0981816a6c91` (at the Sylphs' house, Sylph taken from Rydia's list),
  `5566a929682b69f563a2f4ba1abfe33cde779e61` (in the Cave of Summons, Rydia down) and `629accf79da6ac75a02be0edd88671b323ef6c7d` (in Cave Bahamut). The game's own screen showed each change.
- **What the game changed itself,** with nothing of ours in between, which is what says that an address follows play:

| Value | The change |
|---|---|
| The place, the square, the way the party looks | Every step and turn; the way from the airship to Baron after New Game |
| Which part runs | Five fights begun and ended |
| HP | Blows in three fights, and 50 a step on a floor that hurts |
| MP | 5, for a spell |
| Gil | 19 more, after a fight |
| The time | A second each second |
| The bag | The Bacchus from a chest |
| Chests | That chest's mark, and no other |
| What has happened | Four marks, each at its scene |
| Spells | Sylph, in Rydia's list |
| What is ridden (read by the runs, not shown) | The airship, as the party went aboard |
| Level, experience, most HP and MP, what is worn, who is in the party | None: beside the menu only. That they follow play is (untested) |

| Run | Where | Seen beside the screen |
|---|---|---|
| a1 | Power-on | The title, New Game, the ship's way over the World Map to Baron, the clock |
| a2c | Castle Baron, East Tower 1F | Three ways walked, a chest opened and then empty, the menu, HP, MP, gil, time, the bag |
| a3c | World Map by Baron | Four ways, a fight, 19 gil more, 23:59 to 24:00 |
| a4c | Old Waterway B1F | The place, the menu, the bag, the Status page. The party stood shut in, so no walk |
| b1 | The moon | Four ways, the Equip page, a fight: HP 9302 of two |
| b2 | Under the ground, by the Dwarven Castle | A walk, a fight, MP 999 to 994 |
| b3 | Cave Bahamut B1F | Four ways, a fight: all five HP, point by point, and MP |
| b4 | Kaipo, the house | The scene at Rosa's bed, and its mark |
| c1 | World Map by Baron | Aboard an airship, 60 squares east, 60 north, and back west |
| c2 | Sylvan Cave, the house | The Sylphs' scene, its mark, and Sylph in Rydia's list as on her Magic page |
| c3 | Cave of Summons B1F | A scene and its mark; Rydia down at 0 in the menu; 50 HP a step for the four others |
| c4 | Cave Bahamut B2F | A Behemoth beaten, and its mark |
| c5 | World Map by Baron | The shared card as it came, its fourth game: a party of three on the menu's first, third and fifth rows. The game's picture shows it going into Baron and out again; none of the reader's samples fell inside |

- The runs changed the reader in two things: behind the title the program has somebody in the party already, so the bag says whether a game is played; and the menu lists the five in another order
  than they are kept in.
- **The maps beside the screen:** eight cuts of the Map where the reader had the party, each laid by the game's picture of that moment: the same ground, and the party on its square.

`program.disc.test.ts`, `names.disc.test.ts`, `maps.disc.test.ts` and `story.disc.test.ts` read the player's disc (`FFIV_ROM`).
