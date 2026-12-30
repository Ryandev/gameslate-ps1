# Resident Evil 2

<!-- gameslate:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Resident Evil 2](README.md) | `SLUS-00421.d2ff1b37` (unit), `SLUS-00592.666d3824` (unit) | 2D surfaces · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, auto-hide, notes | items (full)+gear+game icons; missions (main) | ref (8), chips |

**2 stars: 44%**

Map 13 of 28, Items 4 of 8, Missions 0 of 7, Manual 5 of 14, Chat 2 of 3

Not in this game: Picture of the rooms (Its rooms are pictures from fixed cameras, with no floor to draw from above); Outline over the picture (Its rooms are pictures from fixed cameras, with no floor to draw from above); Other floors shown faintly (Each floor is a page of its own); Rivals and other players (Nobody races you); Level and experience (Neither Leon nor Claire has a level); Timeline or best results (Nothing in the game happens at a set time)

<!-- gameslate:game-support:end -->

## Builds & Asset Extraction

The **first US release** of 1998, not the later Dual Shock one: `SLUS-00421` (disc 1, Leon) and `SLUS-00592` (disc 2, Claire), whose
volumes are dated 19 December 1997. The Dual Shock release is `SLUS-00748` and `SLUS-00756`; its addresses differ and it isn't read.

| Disc | Build id | sha1 | Which copy, and where the sha1 is from |
|---|---|---|---|
| 1, Leon | `SLUS-00421.d2ff1b37` | `692464fde709e59cd43cf4e4d0a5a98a90827521` | Ours, the whole disc in one file, from `gameslate drive sha1` (2026-12-29). Every run of disc 1 was on it |
| 1, Leon | `SLUS-00421.d2ff1b37` | `289af72d48c8758bca46b7fedef97a88ea376bde` | The one published for the data track, not from our own `gameslate drive sha1` |
| 2, Claire | `SLUS-00592.666d3824` | `55cc6d6b6689a194f1d8b71742b4c8ee8fa98df9` | Ours, the whole disc in one file, from `gameslate drive sha1` (2026-12-29). Every run of disc 2 was on it |
| 2, Claire | `SLUS-00592.666d3824` | `d18e962d473a3e0f42315115f7c3e11912e0694d` | The one published for the data track, not from our own `gameslate drive sha1` |

**The game on our copy is the published one.** The data tracks differ in four bytes: the header of the last sector, which is empty and past
every file, is blank in ours. With its address written in, both tracks give the published sha1 exactly (2026-12-29).

- **It needs an app of its time.** Missions keeps the four stories apart with a rule the app has from sdk 0.56.0, so the plugin asks for that (`minSdk`). An
  older app doesn't take this version of the plugin, for any of its games: it says to update the app, and a version already there stays.
- **Extraction:** the rooms of every floor, in seven parts, one an area, and one part with the pictures of the things. Give it both discs (Limitations).

### Where the addresses come from

- **[MeganGrass/bio2-ds](https://github.com/MeganGrass/bio2-ds)** (read at `2c0ffb2`), a decompilation of the Dual Shock release, for what
  the fields mean. It has no licence, so it is facts only: no code or text of it is here, and its addresses don't fit this release.
- **[MeganGrass/Resident-Evil-2-Starter-Kit](https://github.com/MeganGrass/Resident-Evil-2-Starter-Kit)** and
  **[eggu/resident-evil-2-annotated-map](https://github.com/eggu/resident-evil-2-annotated-map)** (MIT, the PC version) agree on the layout of the save.
- **`pages.ts` was worked out from the first disc's own program**, disassembled for it, by someone who had not opened bio2-ds. Someone else on
  this pack had read the same rule there, and passed nothing of it on, in a note or in code.
- **[biorand/biohazard-utils](https://github.com/biorand/biohazard-utils)** (MIT) and eggu's agree on the items' numbers. Their names are the game's own, from its program,
  but where it shortens one or gives several the same.
- **The map and the pins come from the discs alone**: the program's own routine that draws the map, for where each room
  lies, and each room's file, for its shape and its scripts. The length of each step of a script is from the program's
  routine for it, and every script of both discs reads to its end with them.
- The addresses themselves were found in each disc's own program: the table of its flag banks gives the save, and the code that picks the
  word for Condition gives the health. Disc 2 keeps the save, the player and the program's marks 0x238 below disc 1's, the count of
  frames 0x138 below and the tables of the map 0xF8 below.

## Map

- **The Map is the real rooms**: floor, walls, furniture, steps, stairs and doors, from each room's own file on the disc. The game's own map says only where each
  room lies: 20 floors in seven areas, with the player where the game's own arrow is.
- **A room is drawn when the game's map has it**: brightest with the player in it, blue once been in, dark on a floor whose map is held, and not at all otherwise.
- **Locked doors** are pinned with the key each needs, until unlocked. The key is said once the room is been in.
- **What lies about** is pinned in the stories that have it, until the game marks it taken.
- **Next is marked** for every step: on its thing or its door, else in the middle of its room. While that room isn't drawn yet, the mark is on the
  door to it if you are in the room beside it, else in the nearest room that is drawn.

## Vitals, Inventory, Missions & Reference

- **Vitals:** the status screen's word, Fine, Caution, Danger or Poison, and the story played.
- **Inventory:** what is carried, with its counts and the game's own pictures, and what is in the item box.

### Missions

One walkthrough holds the four stories: Leon A, Claire B, Claire A and Leon B. A step that stories share is one step.

- **What ends a step** is a mark the game keeps: a thing taken, something done, or a room been in. Each was read from the scripts of the
  rooms on both discs, and `steps.disc.test.ts` plays every step against them: something in the step's own room sets its mark in each story that has
  the step, nothing sets it earlier or elsewhere (but for the ones named there with the reason), and no script takes it back. One mark is set by no
  script: the program sets it as the card is used at the hall's computer.
- **Each story was gone through by the scripts** (`playthrough.disc.test.ts`), from its first step to its last: the doors, their keys, what a script shuts and
  what a place asks for. Every step can be come to and ended with what came before it, and none needs a thing its story hasn't. For 103
  of the 179 steps, counted story by story, a later one is shown to wait for them. The test names the rest: a wall or water inside a room is in no script.
  It finds more than there is where a thing is used up, where a way goes only one way, and where a door shuts for good; it takes 58 marks
  that no script sets to be set, and things no step mentions to be taken, each of them named in the test.
- **The last step of each story has no mark** and stays next to the end.
- **The order** is that of the guides, and what a locked door needs always comes before the step behind it. Where a story does two steps
  the other way round, either may be done first and ticks itself alone.
- **Detours**: the cord, the basement's power, the red card and weapon store, the second lab card, the security room and the locker key. The story
  goes on without them, so they are never next while anything else is.
- **Leon's second story leaves out the medal and the Spade Key**: nothing on his way is behind them.
- **Only the story played is there**: a step of another, and a chapter with none of this one's, isn't drawn, counted or next. Before the
  story is read, none is.
- **Who follows, who dies and what the last fights are is not told.** A title waits until its step is come to.

The directions are in our own words. Three guides were read for the order of play and the places, and the scripts on the discs settled it where
they disagree.

### The Manual

- **The words are ours** (`notes/manual-*.ts`); what decides when each is told is in `manual.ts`. A key waits until it is carried, put in the box or
  named by a step come to, a creature until its room is been in, a fight and a puzzle until their step, a paper until its room. A weapon waits
  until it, or something only for it, is carried or in the box; the ones a character starts with, herbs and ribbons are named from the start. What only the other character has isn't listed.
- **Held to the discs** (`manual.disc.test.ts`): the room a thing is for asks for it by its number, or a lock does; every creature's kind is placed by the
  scripts of the rooms that name it; every paper is in its room, by its own mark.
- **Checked in the guides**: the safe's number, the order of the burners, the advice on weapons and creatures.
- **The pictures** are the game's large ones, `COMMON/DATA/ITPS.ITP`, one for each number, made on the player's PC. The frame and the blue behind are left out.

## Limitations

- **Not tracked:** which weapon is in hand.
- **Not shown:** a pin for a thing with no spot: what the story hands over, or turns up in a desk or a statue, the script keeps out of the room until then.
  The spade key and one of the red jewels are among them. Nor has one that nothing marks as taken.
- **Not shown:** creatures, people, typewriters and item boxes on the Map, and doors that aren't locked.
- **Not shown:** the other character's pins, with one disc. Each has only its own character's rooms, so that story has the map and no pins; the build says so.
- **Not shown:** the papers' own titles. Their names are ours.
- **Can be wrong:** when a step ends. **No whole story was played.** That each step ends when it should, and that the player has to do it, rests on the scripts and the guides, not on a save from someone's play; one was
  seen to tick on the running game.
- **Can be wrong:** where the rooms lie on one of the 20 floors, the Vacant Factory's lift on its way, where a scene plays: it wasn't compared with the game's screen. It
  comes from the same tables by the same rule. The other areas' were compared on disc 1 only.
- **Can be wrong:** a room is what stops the player in it, not what the eye sees. The lift on its way is square for that reason, though its walls look eight-sided, and
  what a script puts in a room or takes away is drawn as the room's file has it.
- **Can be wrong:** in two places of the Sewage Disposal, the two sides of a door lie a little apart, as they do on the game's own map.
- **Can be wrong:** four coaches of the train share one spot, and one of them is drawn for all; so do two rooms of the Laboratory. One more coach is on Claire's disc only.
- **Can be wrong:** the Laboratory's room that the game's map draws narrower in the second scenario is drawn whole in both. On a map built before
  the rooms were drawn as they are, a strip of it is missing until the map is built again.
- **Can be wrong:** the interrogation room's two halves are one drawing, brightest with the player in either. The game's own map shows which half was been in.
- **Can be wrong:** a room has the doorways of all four stories, so rooms 117, 404, 40C, 40F and 611 can show one the story played hasn't got.
- **Can be wrong:** with spoilers set to show everything, Next can have two marks for one step, its thing's and its room's.
- **Can be wrong:** two rooms of the Sewage Disposal are drawn a little apart on the two discs, and the Map has the first one's.
- **Can be wrong:** a thing the game may not have put out yet is pinned all the same, where a script asks about something other than the story played.
- **Can be wrong:** a thing's pin is near its spot, not on it: moved off a wall's line, or beside another pin (`set-out.ts`).
- **Can be wrong:** the fingerprint door and the reward weapons, told from the guides alone.
- **Can be wrong:** beside the game's map, a locked door is pinned in a room that was been in even without the floor's map; the game marks it only with it.
- **Not supported:** the Dual Shock release, other countries' releases, and the two short games beside the main one, 4th Survivor and Tofu.

## Verification

Every run was in RetroArch's PCSX ReARMed on a laptop, silent and on no screen, following a list of presses written before it (2026-12-29).
The saves were put together by hand for the purpose, so they show that a value is read as the game's screen shows it, and nothing about how the story goes.
Snapshots are kept outside the repository; `RE2_RUNS` names their folder and `runs.test.ts` reads every one. What was read off a moment's
screen by eye is in a `seen.json` beside it, and the test holds the state to it on each disc: with an address moved by 4 or 8 bytes it fails.

| Value | Seen beside the game's own screen |
|---|---|
| Room, and the spot on the page | Rooms 100, 10C, 116, 118, 200, 201, 203, 204, 607 and 612; the arrow on the game's own map page in 201 and 204, on 1F. Walking, turning and a door from 201 to 200 moved it as they should |
| Facing | A walk forwards and backwards, then a walk after a turn in each of three runs on disc 1 (`n1c-u2`, `n1d-pk`, `n1d-w2`) |
| Scenario | The game's list of saves said LeonA, LeonB, ClaireA and ClaireB for the four pairs of marks |
| Condition | Fine at 101 and 200, Caution at 100, 40 and 21, Danger at 20, Poison with the count of poison running; each of the four words on both discs |
| The bag | 15 kinds of thing by their pictures and counts, and the character's own (lighter, lockpick) among them |
| The item box | Its first three things and their counts on the box's own screen, then one of them swapped for the handgun: both lists changed as the screen did |
| Floors, rooms, floor maps | The pages of 1F and 2F drew the rooms marked and no others; with the map of 1F held, all of its rooms in outline |
| Where the rooms lie, and which are drawn | The police station's four floors on both discs, first scenario and second, from rooms on 1F, 2F, 3F and the outside stairs; on disc 1 the two pages of the streets, the Sewage Disposal, the Sewer's two, three of the Vacant Factory's four, the Laboratory's five and the two of Transport. On each, at least 97 dots in 100 of the game's own pictures of the rooms, put where the Map has each room and shown when it shows it, are the colour on the game's screen (`map-screens.test.ts`), the interrogation room's two halves among them. What differs is the faint lines of the page, and a strip of the train's where two rooms lie over each other and the game mixes their colours. The arrow is where ours is on each page that has it |
| Locked doors | On each of those pages, every coloured door the game draws has its pin showing, and with the floor's map held no other has |
| The rooms' shapes | Not compared with the game's screen by eye, but every spot the player stood at in a run is on the floor drawn, and so is every spot where a door lets them in (`room-plan.disc.test.ts`) |
| Which page a room is on | The program's own routine, run against ours for every room (`pages.test.ts`) |
| Locks opened | On each disc, the spade key in 204 set the number that the disc's own room file gives that door, the game asked to throw the key away, and it left the bag |
| Things picked up | Taking a green herb in 116, on each disc, set the number that the disc's own room file gives that herb. Taking one in 60E, on each disc, set its number in the second set and none in the first |
| What the story has done | On each disc, using the medal at the statue of the main hall set a number in one set of the story's marks, as the game showed it in its place. On disc 1, using the last of three plugs in the big door set its number in the other set, as the plug was seen to go in |
| A step of Missions | "Put three plugs in the big door" on disc 1: still to do before that last plug, done after it. The only one seen to tick |
| Death | The red splash over the screen as Leon dies, before the screen that ends the game and the title, with the health far below nothing and no mark of the program's set |
| Sherry | Played on disc 2: the status screen has her name over the slots that were Claire's |
| A thing's picture | Disc 1, the Unicorn Medal looked at on the status screen: the picture on the screen is the one the pack takes for it, within a shade at every dot, and no other of the 96 is. The rest go by the same numbers and were compared by eye with their small pictures |
| The buttons | Disc 1: Start pauses, Select opens the options, Circle the status screen; Triangle and L2 do nothing. The others are from the N64 booklet and the disc's own page of them |
| Phase | The title, demos and opening films (all told as the title), play, the status screen, the item box, a scene and a door |

**The app was looked at on states made from the runs' memory**, with the marks of every step before a point set by hand, on a phone and an iPad.
The support table says "unit tests" for that reason: the runs were of saves made by hand, neither shared ones nor someone's play.

### Not seen

In the state but not seen: Ada, whom no save put together by hand would play as; the program's own mark of Game Over; the typewriter, the ending, a wide weapon in two slots, and anything of the factory and the sewers but its numbers. A film in the middle of the game
may clear the mark that a room is up, and would then read as the title. 4th Survivor and Tofu were never run: that they give no state rests on
the program's marks for them alone.

One run is left out of the folder: a save that put the player in 612 at a spot no door leads to had the arrow outside the room on the page, and the
game's own page wasn't opened there. 612 entered by its own door has it inside. The game's own arrow can be outside: in 101 it is, and ours is
where the game's is.

### What is next

An evening's play on the PC.
