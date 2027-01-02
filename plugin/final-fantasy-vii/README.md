# Final Fantasy VII

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Final Fantasy VII](README.md) | `SCUS-94163.580ff3b7` (shared saves), `SCUS-94164.580ff3b7` (shared saves), `SCUS-94165.580ff3b7` (shared saves) | Textured 2D · per-room | pan/zoom | player (heading) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (full)+gear+game icons; missions (main+side+collectibles) | ref (16), chips, hints, wayfind UI |

**3.5 stars: 77%**

Map 20 of 31, Items 6 of 9, Missions 5 of 8, Manual 13 of 13, Chat 3 of 3

Not in this game: Tap a stair to change floor (Places have no floors to change); Buttons for each move (Every move is picked from a menu)

<!-- mabel:game-support:end -->

## Builds & Asset Extraction

| Disc | Build id | Data track's sha1 | Which copy, and where the sha1 is from |
|---|---|---|---|
| US Disc 1 | `SCUS-94163.580ff3b7` | `b826223c713e2d25b05512e16b362d29ceecab37` | Ours, from `mabel drive sha1` (2026-12-28). Every map was built from it |
| US Disc 1 | `SCUS-94163.580ff3b7` | `1f890164ac4daeba07def64bb5b636bfaa1d3ab9` | The published dump, not from our own `mabel drive sha1`: compared with ours sector by sector (below). Nothing was built from it |
| US Disc 2 | `SCUS-94164.580ff3b7` | `9b8456c661722b032e24f2596840b06ea5cbdd46` | Ours, from `mabel drive sha1` (2026-12-28), and the published one |
| US Disc 3 | `SCUS-94165.580ff3b7` | `3328a03660fb306006154212234f5d1d35e32fb4` | Ours, from `mabel drive sha1` (2026-12-28) |
| US Disc 3 | `SCUS-94165.580ff3b7` | `0d9614fcd1288bbff2c53e690c6f626d3ac28fd0` | The published dump, not from our own `mabel drive sha1`: no copy of it was here, and ours gives this sha1 once changed as Disc 1's differs (below). Nothing was built from it |

**Two copies of Disc 1 and of Disc 3 are read, and the game on them is the same** (core #1059, 2026-12-29). Disc 1 against the published dump: the same boot program, and 1,867 of 317,787 sectors differ. Each of those is blank in ours, and only the form bit of its sub-header and the checksum that follows from it differ: no byte of game data does. The published dump of Disc 3 was never here: making that same change to ours, in 1,298 blank sectors before the last 150, gives its sha1 exactly, and the same rule on Disc 1 gives Disc 1's.

All three boot one program, sha1 `a95e8b16b97071203b953bb81a33980509262f30`, which is the one the decompilation rebuilds, so its addresses hold for each. The field program, the names and the World Map's files are the same on all three, and every disc holds all 703 places: any one of them builds every map. Only one picture differs, field 778's, which ends short on Disc 1 and is drawn as far as it goes.

- **Addresses:** [Xeeynamo/ff7-decomp](https://github.com/Xeeynamo/ff7-decomp) at `33ce78c9`: its symbol lists, and `offsetof` compiled over its headers (`tools/ff7-addresses.json` makes `decomp-addresses.ts`). It is AGPL-3.0, so only facts were taken: addresses, field names and layouts. No code, table or text of it is here, and its own file readers (archive, picture, camera, floor) were never opened.
- **File formats:** the [Final Fantasy Inside wiki](https://ff7-mods.github.io/ff7-flat-wiki/): LZS, the field DAT and MIM files, the field scripts, the kernel file and its text, the World Map's files and scripts, and the shapes of a fight's enemies with how they stand. Our readers are written from its descriptions. `gunzip.ts` is written from RFC 1951 and 1952.
- **Extraction:** `ff7ExtractorFor` in `assets.ts` builds the World Map, each field's map, the small pictures (`icons.ts`), then the big ones, and last the enemies' (`enemy-pictures.ts`), in 16 shares. Each field is a part of its own, so one that can't be read fails alone.
- **Time and size:** the app's sandbox built the World Map and all 703 places from Disc 1 in 5 min 12 s on a 12-core laptop, 42 MB, none failed (2026-12-28). Discs 2 and 3 were not built that way.

### What is known, and how

| What | Where it's from | How sure |
|---|---|---|
| Save block, party records, party slots, bag, materia, gil, time | Decomp's names and probe; every struct's size matches the one its header states | Good; the values seen are under Verification |
| Item slot: 9 bits of id, 7 of count. Materia: id in the low byte, AP above | Decomp and wiki agree | Good |
| Key items: 64 bits | Decomp's item menu and wiki agree | Good |
| Which program runs, field number, the field's people and which one is the player | Decomp's names | Good |
| Where a fight began | In a field, the people are left as they were, and the decomp's field record keeps the spot the player left from: only when the two agree is he drawn. On the World Map, the save's own packed place, laid out as the wiki says | Seen: the spot a field fight gave was where he stood after it, and the World Map's note changed to where the fight was met |
| Facing | Worked out from how the decomp turns a step into a facing: 0 is down the screen, 90 right. The World Map counts it the same way | Seen: he faces the way he was sent |
| Battle: party and enemy HP, MP, level, which slots hold enemies | Decomp's names and probe | Good |
| Whether a fight's first moments could still show the last one's enemies | The decomp's fight record lies in memory the field and the World Map use for themselves | After each of three recorded fights it was already empty or written over. Not seen: one fight straight after another, and a fight's very first frames |
| Battle: each enemy's name and what it is weak to | The decomp's record of a kind of enemy, one of up to three in the fight; what its "weak" number means is seen on the disc, where Guard Scorpion has it for Bolt and Aps for Fire | Name: good. Weakness: good for those, not tried in a fight |
| Disc the story wants | Decomp's code compares it with the drive | Good; seen as the game asked for it |
| Story progress | The wiki names it; the fields' scripts on the disc set and test it, 280 values in all | Good; no screen shows the number |
| World Map player | An address the decomp gives only in a comment | Seen beside the same buildings and trees |
| Which ground the World Map has: the overworld, the sea floor or the Great Glacier's snowfield | Two of the World Map program's words with no name in the decomp, whose code returns one as the number of the ground loaded; and the byte of the save it keeps that number in | The overworld's number in every sample; the other two only in the decomp's code |
| What marks a thing as taken | The fields' scripts on the disc, by the rule under Map; which bank of the save a script's number means is the wiki's | Good: see `finds` under Verification |
| What ticks a side quest | The bits the fields' scripts set after the fight or beside the thing, read off the disc; the stables' records are the wiki's | Read over the shared saves: each ticked weapon is held, and each friend's bit is set in every save that has them, but for two edited ones that have one friend without it |
| Whether Ultimate, Ruby and Emerald Weapon are beaten | The wiki alone: no field's script sets these three bits, for the fights are met on the World Map | Two shared saves have all three and two only the first, with nothing on screen to hold them to. Not proved |
| Marks the story leaves: the guard on Mt. Nibel is beaten, the plane has left Junon, the parade is over, the captain in the rocket has been heard | The fields' scripts on the disc: fields 317, 384, 361 and 564 set them, and nothing clears any | In the shared saves the first is off up to story number 320 and on from 566; the second is on from 1391, but for one save of the 19. The last two haven't been seen beside a save made around them |
| Names of items, materia and key items | `INIT/KERNEL.BIN`, laid out as the wiki says | Read, and the menu's lists agree |
| The World Map's ground and pictures | The wiki's layout of `WM0.MAP` and `WM0.TXZ` | Read with no hole, and like the game's own screen |
| How long each order of a script is | The wiki's pages and the decomp agree on most; where they differ the decomp's is taken. A wrong one stops the read | Every script of Disc 1 reads to its end |
| Which file is which field | The decomp's table in the field program, read off the disc | The names agree with the menu's in 10 fields |

Where the wiki and the discs differ, the discs are followed: a run of ground tiles comes before the record that names its page; 256 texts are written as 0; some tiles have 4 bits a pixel; the World Map's pixels are in one part of the file; and a field file of one sector is a leftover, not a place.

**Not named anywhere read, so left out:** status effects' bits.

## Map

- **Each field is a floor of its own**, opened on the game's own painted picture. The picture is seen from an angle, so the player, exits and notes are placed through the field's own camera, which the DAT file holds (the layer's `camera`). The state's place is x, height, y.
- **The picture:** the sky first, where the game has one behind the place, then the ground, then what stands in front, furthest first. A tile a script switches is drawn only where nothing else is, in its first state. Light laid over the picture, and snow or mist drifting before it, are left out. Black is what the game leaves black.
- **The outline** of where one can walk lies on the same frame, seen through the same camera.
- **Exits** are the field's 12 gateways, at the middle of each line, and the doors, ladders and lifts its scripts make (`field-ways.ts`): a line on the ground that goes to another field, where that field leads back. A line that may lead to places of several names has none, so a lift's own room has none. Of the 593 places one walks between, 548 have a way out marked. Each says the place it opens on, named as below; "Another part of" the place where both sides have one name, as the rooms of a town do; or "To World Map", for fields 1 to 64, whose files the disc names `WM0` to `WM63`. Any other number with no files on the disc keeps its number.
- **What a place is called:** the game's own menu shows the place, and a field's script sets that name (the order MPNAM) from the field's own text. The extractor reads every script. Where a script sets two, the place has the one the player meets first, for the other can tell what is to come; the rooms the two reactors share are "Mako Reactor". A field that sets none goes by the field beside it, or by our own words (`place-names.ts`); the few left, scenes and test rooms, are "Field 12". The only names of places committed are those we mend, below; every other one is read from the player's disc.
- **Things to find** (`field-finds.ts`): items, materia and key items, each where the field's script puts it. A thing is a script that gives something, and its mark is the one bit of the save's five banks that this script sets and the same person's scripts test again: that test is how the game knows not to give it twice. No two things have the same one but where one thing is reached from two fields. Every order of the game that writes such a bit was then read (`mark-orders.fixtures.ts`). Four are taken back by another script, so those things aren't on the Map: two in Wall Market and two chests in the Shinra building. Three are set in a second place that gives something else (one in Kalm, two in the last cave), so those pins go without saying what was taken. A pin says "Item", "Materia" or "Key item", and what it was once it's taken. Those with no bit say so. Lines on the ground round one thing are one pin, in their middle.
- **What each looks like:** an item is a gold chest, a key item an orange key, a shop a striped stall and a place to rest a bed, drawn by us (`icons.ts`); materia is the game's own ball. All materia have the green one, whatever their kind.
- **Next's mark** (`step-goals.ts`): what a step goes to, a way out, a person or a line of the field, or the way into a town on the World Map, for 122 of the 135 steps. Only the game's own numbers are here: where it is comes off the player's disc. A way out, a fight or a shop takes the mark on the pin it has; any other has the step's title and is there only while Next is that step. The rest have nothing to point at, or several things that would do: `step-goals.test.ts` says which.
- **Bosses** (`boss-fights.ts`): 30 pins, each where the field's own script starts the fight, held to the disc by `fields.disc.test.ts`, and Midgar Zolom's in the middle of the world's one marsh. The card says how to win, in our own words. The pin, its name and its card wait for the point of the story the fight is at, and seven whose name would tell the story say only "Boss". The three in the raid's tunnels (Reno, Rude and Elena) let whoever helped Yuffie go by, and their script leaves the same mark either way, so their pin goes with the meeting and never reads as beaten. Three count as beaten by the mark their own field's script leaves as the fight starts, so one that was driven past stays open: Reno and Rude at Gongaga (gone from story number 599) and in the sunken plane (gone after the raid's tunnels), and Schizo. Five great fights have none: Motor Ball is on the road, and the four Weapons go about.
- **People, save points and places to rest** (`field-people.ts`, `people-pins.ts`): the build follows each person's own setup script down all its ways, and pins where it stands them, hidden while the story or the save's bits have them elsewhere. A name is read off the disc, from the first line of what they say. Of 103 such people 83 have a pin; the others are placed by a scene, or by who is in the party, which the setup alone doesn't tell.
- **Shops** are the people, or the lines at a counter, whose scripts open one.
- **Names the disc misspells** are mended (`FF7_SPELLINGS`): "Nothern", "Canon" and some twenty set unlike their neighbours, such as "Mideel,Clinic". "Corral Valley" and "Cet Wall" stay as the disc has them.
- **Fights:** the player stays where the fight began, with each enemy still in it beside him: its name, a bar of its health and, on its card, what it is weak to, resists, is immune to and absorbs. Its mark is its own picture (see Enemies' pictures). The game fights on a ground of its own, so that they are here is the game's, and how they stand, in a ring round him, is ours. The cards are built from the disc's fights (`enemies.ts`), by name and level; two records alike in both say only what holds for each.
- **The World Map** is the game's ground drawn from above with its own textures, 2304 by 1792, north up. It is the world as the story begins: the blocks that take others' place later are left out. So are the game's names of regions.
- **Names on the World Map** are the places one enters from it, read off the disc: the World Map's scripts (`WM0.EV`), the ground that runs each, and the field each opens (`FIELD.TBL`). The game keeps no list of the towns visited (nothing is marked on walking into Kalm), so a name shows once **the story has reached it**, by the number its place has in `place-story.ts`, or once this device has seen the player there. It never means "visited". Nibelheim and Mt. Nibel wait until the way there opens: the memory told in Kalm is played in their own fields and doesn’t count. **Mystery House and the four materia caves** are named only once this device has seen the player in them, for the story sends nobody there, so a cave entered before Mabel ran has no name until it is entered again. An open plain and a place the game calls "???" have none. Five shared saves made on the World Map have the player beside one of these ways in, all within 1% of the world's width of it. The names have not been seen beside the game's own screen.
- **Under the sea and in the snowfield** the World Map has grounds of their own. Each is a place here, without a map: the player is never drawn on the overworld there, nor while the game changes from one ground to another, nor on a ground it doesn't know. A fight met there keeps its place.

## Vitals, Inventory, Missions & Reference

- **Vitals:** for each of the three in the party, by name (the leader's HP and MP are the bars): level, HP, MP, Limit, EXP to the next level. In a battle HP and MP come from the fight, for the save's stand still until it ends. Also gil, time played and disc. The story's number is read for Missions and shown nowhere.
- **Inventory:** the bag, what everyone who has joined wears, materia held and worn, and key items, each by the game's own name (`item-names.ts`, held to the disc by `fields.disc.test.ts`). Only what is held has a slot. An item left off reads as not held, so the slots show only when all of it is read.
- **A thing's card** (`item-guide.ts`): what each of the game's things does and where it is from, in our own words, for all but three key items no script gives. The pins, the shops and their goods are the game's own numbers (`item-sources.ts`, held to the disc by `items.disc.test.ts`). From story number 1008 a shop of disc 1 has other goods, and its pin is shown only while it has the thing. Gifts and prizes say who gives them, from guides, and have no pin. A place is shut where the scripts shut it: the door of the Cave of the Gi opens only for Bugenhagen, who stands there up to story number 513 (its fight leaves 514), and the ladder of Gaea’s Cliff takes nobody up from 999. Midgar’s slums and Wall Market are shut from 335 until the key to Sector 5 is held. A later place our words name opens and shuts the same way, and one with a single fight in it goes once the script's own mark says that was fought: Snow on the glacier, and Rude at the rocket. Junon’s tunnels have enemies from 1253, where their scripts turn the fights on.
- **Battle:** how many enemies are left, and each one's name, HP and the elements it is weak to. One that runs away leaves the list. Two enemies of one name are told apart by their number. The Map has them too: see Fights, above.
- **Missions:** the walkthrough's 135 steps. 131 tick by themselves and give the next one; the other four can be skipped, or are the last fight, and say "not tracked". What shows each is in `steps.ts`: the story's number, or, where that stands still over several steps (Disc 1's end to the Whirlwind Maze is one number), the place the player is in, or one of the marks above. A thing held ticks its own step only. Coming back out to the World Map brings an earlier step back only where the way on leads in again: `guide.test.ts` lists each one with its reason. At a number the game's scripts never set, every step says "not tracked" and none is next.
- **Side quests:** 37 in Missions, under six headings: the two friends one can miss, seven fights one can choose, eleven quests, breeding for a gold chocobo, the four caves only a chocobo reaches, and the nine best weapons. Each ticks by its own field of the save (`side-missions.ts`): a bit the quest's own script leaves, which for the two friends stays while they are away (being in the party counts too), or the kind of chocobo in a stable. A best weapon also counts once it is held; Barret's counts only then, for a script of the last cave sets its bit and gives something else. Each says what it needs, but for four that need nothing. Nine can be lost, and say so from the point the scripts shut them (`side-missions.ts` says which for each). All but five, which can be anywhere, open their place on the Map: a thing to find, a great fight, or a pin of their own on whoever the quest turns on (`quest-spots.ts`). A quest, its heading and its line in Reference are held back until the story reaches the point where it can be done.
- **Things to hunt** (`hunts.ts`), counted in Items, where a tap on a count opens its list: the 24 enemy skills, the 16 summons and the eight last limit breaks, each with where, when and how, ticked by the save. An enemy skill counts when any Enemy Skill materia held has learned it; a summon when it is held, was taken where it lay, or went into the Master Summon (not the one the collector in Kalm trades). A list says where a thing can be had now: a way that has shut leaves its row, and one that is gone for good says so.
- **Ref** (`manual.ts`, words in `notes/`) is the game's manual in 16 pages: the story before the game and so far (28 parts, each once the game has told it), who is who, how to play, a fight's display in a drawing of ours, enemies, the story's fights, magic and commands, limit breaks, summons, enemy skills, side quests, and things to collect. A test on the disc holds the spells, commands, limit breaks, summons and enemy skills to the ones it names.
- **Enemies' pictures** (`figures.ts`, `enemy-pictures.ts`): 317 of the 318 cards have one, drawn on the player's PC from the disc's own shape of the enemy, in the first frame of the way it waits in a fight, a little to one side. They are 282 figures: the game has one
  each for six names that come back at several levels (the Chocobo at eight), and twelve more for two or three enemies of different names. The one without is **Eye**, of level 50, whose shape on the disc has nothing to draw. Six enemies change shape under one name and level: Mighty Grunt, Hell House, Aero Combatant, Flower Prong, Lost Number and Gargoyle. Their picture is of the first shape, and stays so when they change. The three discs have the same shapes, which a test compares. In Ref and in a fight on the Map it is the same picture,
  and 24 great fights have it on their pin. A fight with several shows one of them, and the pins that say only "Boss" have none.
- **Enemies in Ref** (`enemies.ts`, `enemy-places.ts`): every kind on the disc that is met anywhere, with its weakness, what it carries and the part of the world it is met in, held by a test to the fights the disc has in each place and region. The game keeps no record of what has been met, so the story does: a kind is named from when its own place can be reached (a part of the world opens piece by piece), a boss once it is beaten, and one that can be gone past only when the save has it beaten. Above the list are seven choices at the most: all, bosses, and five parts of the world, each from when the story comes to it; the place itself is on the card. Only a boss is ticked and counted, for only its win is in the save, and until then the list doesn't show that it is to come. Eight are never ticked, as nothing in the save shows the win: Midgar Zolom, Reno, Rude and Elena in the raid's tunnels, and the last four, of whom three are named at Everything alone.
- **Hints in the chat**, without an AI (`notes/hints.ts`, `hint-graph.ts`): two of our own for each of the 135 steps, then the step's words. The state says which step Next is, and a hint is given only for that one, in the part of the game it is played in.
- **What the app holds back:** at its first spoiler level the app hides a line that names a thing or place not seen yet. Things that come and go, like a Potion, count as seen, for no name of theirs tells the story; people, key items and places count from the story number at which the walkthrough first names them (`things.ts`, `place-story.ts`). So nothing of the step that is next is ever hidden.

## Limitations

- **Not tracked:** Game Over: Untracked, below, says why. Of the walkthrough, four steps nothing read shows: Corel's thanks, Junon's airfield, the Shinra building on Disc 2 and the last fight.
- **Not tracked:** Midgar Zolom, which comes back, Fort Condor's battles, the sunken plane, the Ancient Forest, the cave behind the waterfall and the trade of Huge Materia, as quests, and catching and racing chocobos. Reference has them, with no tick; what lies there is on the Map.
- **Not shown:** some things to find: those handed over in a scene, the prizes of the Gold Saucer, of Bone Village and of a clock's rooms, two chests that fall on Mt. Corel's tracks, the two bodies at the very first station, and what a party member finds rather than Cloud.
- **Not shown:** what an enemy's picture can't tell: how it moves, and the light and smoke the game adds in a fight.
- **Not shown:** where other enemies wait before a fight, the walkthrough's spoilers, and what moves in a field's picture.
- **Not shown:** a fight under the sea or in the snowfield, on the Map: those grounds have none. Items lists the enemies and their HP.
- **Not shown:** a picture of each thing in Items: the disc has one sign for all items, one for all swords and so on, which would stand where the name does.
- **Not shown:** that the menu is open on the World Map: the game's own mode word doesn't change there.
- **Not shown:** that a Huge Materia was lost. The step's text says until when it can be had, and Next goes on.
- **Can be wrong:** how the enemies of a fight stand round you on the Map: the ring is ours.
- **Can be wrong:** under the sea and in the snowfield nobody has been seen to move in play: which ground is loaded is known from the decomp's code there. If it were wrong, the marker would be on the overworld.
- **Can be wrong:** if the red submarine gets away, Next goes on naming its wreck until the player is at Junon's airfield or in Rocket Town, or the plane has left. The step says what to do then.
- **Can be wrong:** a few pictures keep a small patch of flat colour or black where the game draws a moving part: a wall in the cargo ship, a rail in the snow, a floor in the Honey Bee Inn.
- **Can be wrong:** a place shows as the story first leaves it, so one the story changes keeps its first picture.
- **Can be wrong:** a player's own names aren't used: Aeris stays Aeris, whatever she was called.
- **Can be wrong:** a thing the story has put out of reach stays on the Map as not taken. One that moves, or falls, has its pin at the first place its script gives.
- **Not supported:** the European and Japanese releases. The addresses are the US release's.

## Verification

**In the app (2026-12-29).** The Map, Items, Missions, its side quests and Reference, looked at on a phone's and an iPad's size at six points of one player's game: Sector 5, the Shinra building, before the temple, the Forgotten City, disc 2 with the airship, and the last cave. Fights were seen on two recordings. The lead, who built none of it, looked at pictures of the app on 2026-12-31, not at the app running: Wall Market with its doors, their names and the arrow, beside the game's own screen, on a phone and an iPad; and the side quests with where, needs, reward and Show on map.

**Shared saves (2026-12-28).** Nineteen saves other players shared for the US release, from Sector 5 to the last cave, on the disc its part of the story is on, in RetroArch with PCSX ReARMed and no sound. A list of presses written before the run loaded each, walked four ways, and opened the menu; the decoder's values were then set beside the screenshots. The saves and pictures are not here.

- The nineteen are on four memory cards from [MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs) (`Individual Games/Final Fantasy VII/SCUS-94163`), whose readme says each came from GameFAQs:
  - `SCUS-94163-1.mcd` (sha1 `adbf153e19c59dd51435a4992aa83b99830731d8`): fifteen saves, the fourteen of one player's game and the one from the makers' test rooms
  - `SCUS-94163-2.mcd` (sha1 `70005cd44d59e1b1cec10ee597e843e724c26063`): two saves
  - `SCUS-94163-3.mcd` (sha1 `b289c1be58941a2601a95394cbcbb17f0a2462a9`): the edited one
  - `SCUS-94163-4.mcd` (sha1 `ecd4205118849e56f112121876fcd8413665f9c3`): one save

| Group | Seen on the game's own screen |
|---|---|
| `place` | The menu's place name against the name read for that field, in 10 fields. A door on the airship and the way into and out of a town each changed the place; the title, the menu, black screens and three fights read as what they were |
| `position` | Four facings and the spots between them in three fields: the spot lies at his feet on the field's painting. While a place loads the game has cleared the spot, so none is given |
| `worldMap` | Seven samples near two places: the same buildings, trees and cliffs lie round the spot on our map as round him on the screen |
| `party` | Level, HP and MP of up to three people in 14 saves, and EXP to the next level on the Status page in 7. An X-Potion raised his HP, and both numbers were read. For HP in a battle see `battle` |
| `gil` | The menu's in 14 saves, early ones and late |
| `playtime` | The menu's clock, to within the seconds between the press and the picture |
| `items` | The first nine or ten lines of the item menu in three saves, name and number; the X-Potions went down by one when one was used |
| `disc` | A Disc 2 save started from Disc 1: the game asked for Disc 2, and the read said 2 |
| `story` | No screen shows the number, so it is held to what the screens do show. In 17 of the 19 saves its scene fits the place, who is in the party and the key items, and the next step it gives fits too. Fourteen of those are one player's game, saved from Sector 5 to the last cave, where it rises in the guide's order. The other three are from two more players and look boosted (the highest level and a fortune after a few hours), and all three are at one point, so they add little. Two saves were set aside: an edited one (seconds played, the most of everything, and Aeris in the party at the end of Disc 3), and one made in the makers' test rooms, at 0. It has not been seen to rise in play |
| `materia` | All 32 lines of the materia list in one save, name for name and in order, and Cloud's own as he wore them. Taking off Restore, then Odin, moved each from him to the list and left the count as it was |
| `battle` | One fight won on commands. Each hit took from the enemy's HP what the screen showed; each enemy left the count as it fell. Both people's HP and MP were as on the screen. In a second fight both enemies ran away, and the game's list of who is still there dropped each. Each enemy's name (Vice) and level are the fight's own record's; the screen wasn't showing a name to hold it to. A third fight, out on the World Map from a late save: Cid's HP fell by what the screen showed, and the enemy's (Hell Rider VR2) to 0 as he fell. No boss has been fought with the app, and no enemy with a weakness |
| `learned` | No screen was held to it. The decomp's code reads both: the enemy skills are 24 bits of the materia, in the order of the disc's own list, and a limit break's bit is its place among twelve, three to a level. In fourteen saves of one player's game no bit ever goes back out: Trine is there after the enemy on Mt. Nibel who teaches it, Beta and Death Sentence later, all 24 at the end; and nobody whose manual is still in the bag has learned its limit break, while everyone has in the three where no manual is left, but Cait Sith, who has none |
| `finds` | Fourteen saves of one player's game, from Sector 5 to the last cave: a few things marked as taken in the first, most in the last, and never one fewer from one save to the next. Of the weapons, accessories, materia and key items that lie in one place only, each marked one is held and each unmarked one is not, but for key items the story uses up and things that can be had elsewhere or sold. Not seen: a chest opened with the app beside it |
| `keyItems` | The key item page name for name in four saves (none, 6, 11 and 16 of them), and its number of lines in four more |

On made-up memory and files: each read blocked in turn gives no state, in a field, on the World Map, in a battle and in a menu; the save's HP and the fight's differ, so a test knows which was read; a file that isn't laid out as documented stops with the reason. With `FF7_CD1_ROM` set, and the other two discs' for the marks, `fields.disc.test.ts` holds every mark against every order that writes its bit, checks the boot program, reads every field, script and name, checks that the floors land on their pictures, and draws the World Map. With `FF7_DECOMP` and `CLANG_INCLUDE` set, `addresses.test.ts` compiles the probe again and compares.

### Next

1. A fight where the party is hurt with the command window closed, and one that is lost.
2. Measure how many units a metre is (`unitsPerMeter` in `pack.ts` is a stand-in).

### Untracked

`evidence.ts` lists these groups. Until one is on, the state leaves its values out.

| Group | What | What would lift it |
|---|---|---|
| `gameOver` | Game Over | One lost fight |
