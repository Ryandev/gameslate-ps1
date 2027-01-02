# Breath of Fire IV (US)

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Breath of Fire IV](README.md) | `SLUS-01324.33c88cff` (shared saves) | Textured 2D · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, objectives, POIs, auto-hide, wayfind, notes | items (full)+gear+game icons; missions (main+side+collectibles) | ref (6), chips, hints, wayfind UI |

**3.5 stars: 72%**

Map 16 of 29, Items 5 of 9, Missions 2 of 7, Manual 12 of 14, Chat 3 of 3

Not in this game: 3D tilt (Each place is drawn flat, seen from above); Height shading (Each place is drawn flat, with its height painted in); Rivals and other players (Nobody races you); Timeline or best results (Nothing in the game happens at a set time)

<!-- mabel:game-support:end -->

The disc, all its places on the Map with their treasure and shops, the story step by step, the masters as side quests, and what is read beside the game. `docs/specs/breath-of-fire-iv.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| US | `SLUS-01324.33c88cff` | A copy with both tracks in one file |

Two copies of the disc are pinned, for people have it either way:

- ours, both tracks in one file: sha1 `ccf902616e6275adec54392302d6cbde9b3b1380`, by `mabel drive sha1` on the image (2026-12-31);
- the one Redump lists, the first track alone (645,066,576 bytes, 274,263 sectors): sha1 `24be71b32aeb52a930bc08dccda5db61e904de8a`, by `mabel drive sha1` on
  that much of ours (2026-12-31).

Checked apart (2026-12-31): the sums and the repair codes of every data sector are right, and so is every sector's own address. Of the video and sound
sectors, 24,373 have no sum, as is usual, and none has a wrong one.

`assets.ts` makes one part for each place and one for each map's pictures. In the core's sandbox the slowest of six timed took 5 s (2026-12-31).

## Where it comes from

| Source | Licence | What was taken |
|---|---|---|
| The disc's own program, read here | - | The layout of the maps, the ground rules, the ways out, the lists of what is held, and which addresses the program uses |
| [plaught-armor/bof4-recomp](https://github.com/plaught-armor/bof4-recomp) at `8906ac0`, its `docs/` | GPL-3.0 | Facts only: where values are kept in memory, and which routine to read. No code |
| [nadiv/bof4-recomp](https://github.com/nadiv/bof4-recomp) at `e008194`, its `docs/` | GPL-3.0 | Facts only: which counters the masters look at, then compared with thirteen saves; how long each record of who is there is; how a fight's file and an enemy's record are laid out; where the sheet of faces lies and which order of the talk names one; the table of those who are drawn flat. How their poses are kept was read off the files here. No code |
| [glitch-in-the-herring/bof4-notes](https://github.com/glitch-in-the-herring/bof4-notes) at `f668731` | CC BY-SA 4.0 | Facts only: a character's record and who fights, which agree with the ones above; the order of the masters, and in which file what each asks is, then read there; how much each number of harm does, and how often a thing is left. No text |
| [ChimeraGaming/BreathOfFireKnowledgeBase](https://github.com/ChimeraGaming/BreathOfFireKnowledgeBase) at `0b716d7` | Text CC BY 4.0, code MIT | Facts only: that each list of what is held has another party's behind it, then read in the program; what each master counts |
| [rages4calm/BreathOfFire4PSXRecomp](https://github.com/rages4calm/BreathOfFire4PSXRecomp) at `e196218` | PolyForm Noncommercial 1.0.0 | Facts only: how many chests there are, in which order the story's marks are set, by which the steps here were checked, and in which places the dragons' crystals lie, each then found on the disc. No text and no code |

Names of places are the game's own, as its World Map writes them ("N.Chamba").

## Map

- **Places:** 105, in the order of the World Map's points, each with the game's own name for it ("N.Chamba", "Mt. Glom"); one that has none says what it is near.
  348 of the disc's 374 maps are in them; the World Map is one more, and 25 are in no place (`BOF4_NO_PLACE`): scenes nobody walks in, and maps nothing leads to. Each floor of each
  room is a layer. The disc has no names for rooms, so an inn is "the inn", a shop "the shop", and the rest are counted as one comes to them.
- **A place at another time:** the disc has some places twice or more. Where only the light or the people differ it is one place ("another time"); where the story closes the first,
  the later is a place of its own ("later", "at night"), whose name the app holds back until the player has been there.
- **Render:** the game's ground, walls and things from straight above, in their own textures and light. What is over a head is left out where one can walk. Water and lava that move are shown at
  their first step. A thing the map's list always stands somewhere is drawn there, the ship at Crash among them.
- **Not drawn:** people; doors and lids, which the game takes from the ground's own things and moves; and what a scene moves about, such as the lift in the towers of Kyoin and WestGate.
- **Outline:** the ground one can come to by the game's own rules, with its heights.
- **Pins:** ways out, with where they lead, and treasure: 167 marks for chests and bags and 40 for hidden things, each read from the map that has it. What the game puts in a clearing
  by the road by chance has no mark and no pin.
- **Shops, inns and fish traders:** one pin each where they stand, with what they sell or swap, read from the disc's own lists. Goods that change with the story change on the pin. A shop that
  only a scene opens, and those of the faerie village, have none.
- **The lift in the last castle:** it asks for a floor and a scene takes you there, so the hall round it has a pin for each of its three doors and none for the lift, nor for the walled-off end behind it.
- **Which way is up:** the map lies as the game's cells do. The game's own view is turned an eighth from that and the player can turn it, so what is up on its screen is mostly to a corner here.

## What is read, and how it is known

"Program" is the disc's own code, read here. "Documented" is bof4-recomp's word. "Run" is a start on the PC, below, beside the game's own screen. `evidence.ts` gives only what a run has shown.

| What | Where | Known by | Given |
|---|---|---|---|
| What the game is doing | `0x80114850` | documented; run: 1 loading, 2 walking, 3 menu, 4 a scene or somebody speaks, 5 a fight. Not seen: 6, 7, 8, 10 | yes |
| Map, section, map loaded | `0x8011c944`, `0x8011c946`, `0x80116bc4` | program; run: Crash, the World Map, a scene, a clearing by the road. The map is `0xffff` while a fight's winnings are shown, and the one loaded holds then. Not seen: a section but the first | yes |
| Who walks about, and who leads | `0x80116fb0`, `0xfc` each; `0x801172af` | program; run: the first of them. Not seen: another leader | yes |
| Spot and height | `+0xc`, `+0x14`, `+0x10`, in cells of 65536 | program; run: eight spots at Crash, four of them laid beside the picture, and three by the road, two of them on higher ground (0.7 and 2.9) | yes |
| Which floor | `+0x18` | program. Not seen but 0 | yes |
| Facing | `+0x4c`, 0 to 7, 0 up on the Map, clockwise | program; run: all four ways of the pad, which are 45, 135, 225 and 315 degrees here | yes |
| Who is in the party | `0x8011ad88`, 6 bytes | documented; run: Nina alone, then Nina and Ryu | yes |
| HP and AP, now and at most | `+0x14`, `+0x18`, `+0x38`, `+0x3c` of a record at `0x8011a94c`, `0x98` each | documented; run: 301 / 301 and 21 / 21, and 175 / 230 after a fight | yes |
| HP and AP in a fight | six places at `0x801c79b8`, `0x1a4` each: a copy of the record at `+0x9c`; the fight goes on while bit 0 of any place's first byte is on | documented twice (bof4-recomp, bof4-notes); run: 230 fell to 175 there as the screen did, 13 seconds before the record. Laptop: AP 142 to 137 by a spell and HP 1108 to 1209 by it; two fallen at 0, and 1 HP after the fight for one of them; a dragon's shape with its own HP, 1813 | yes |
| The enemies of a fight | six places at `0x801c6ec0`, `0x1c8` each: bit 0 of the first byte says one is there; name `+0x9c` (8 letters), HP `+0xb0`, most HP `+0xd4`, its kind's own HP `+0xf8` | documented; laptop: in snapshots of a run's fights each name and own HP is a card of the disc's list, HP falls as the fight goes on (1700, 1478, 201, 0), and nobody is left after it (`fights.disc.test.ts`) | yes |
| Level and what is worn | `+0xa`, two bytes; `+0x80` to `+0x82` | documented; run: level 5, Baton (weapon 32), Fancy Dress (armor 32) and Hairband (2), as the Status page has them. Which of the first two is the weapon is told by the other six records, whose numbers are a sword for one with a sword only this way round. Laptop: weapon 12 to 4 and other 5 to 3 as they were put on; Ryu from level 2 to 3, with 254 to 284 HP and 7 to 9 AP. Not seen: a level over 255 | yes |
| How far the next level is | the experience at `+0xc`, and the program's own table at `0x8019bbf8`: for each of the seven 100 rows of 8 bytes, the first two half of what a level takes | program: the routine of the winnings adds up the rows to the level one has. Laptop: the winnings of one fight showed 1502, 2532 and 1652 for three people, and the same is counted here; in 352 snapshots nobody is past the next level, but for the seventh, who stops at 66 (`fights.disc.test.ts`) | yes |
| The magic one knows | `+0x1e`, 16 bytes, a number each | laptop: the menu's eight spells of Nina and the fight's four of Ryu, in the same order. A second list, 10 bytes at `+0x2e`, was on no screen: in every save it has only numbers the first never has | the first |
| Zenny | `0x8011ad80` | documented; run: 500, and 512 after a fight's 12. Laptop: 2064 to 1814 in a shop, 24150 to 24390 by a fight | yes |
| Time | `0x8011ad90` hours, `0x8011ad94` minutes | documented; run: 0:06 and 0:07. Thirteen saves: up to 74:36, as each save's own title has it | yes |
| What is held | five lists from `0x8011ad98`; 128 places each, the last 24 | program; run: Healing Herb 3 (1), Aurum 1 (35), King's Sword 1 (weapon 1), and 128 places. Laptop: Ammonia 12 to 13 as one was bought, Healing Herb 44 to 43 to 42 as two were used, HP 1899 to 2199 to 2400 with them, and what was worn going back to its list | yes |
| Which things were ever held | `0x8011b5dc`, 64 bytes: a bit for each number of the first four lists, 128 a list | program: the routine that hands a thing over sets it, and nothing takes it back. Eleven saves: set for all that is held, but for one accessory in one save, which a shop sells: what is bought and put on there gets no mark. Two more saves were made with a cheat and lack nearly all. What somebody comes with has none either. So what is held or worn now is counted as well, with what the others wear and hold while the other traveller is played | yes |
| Which chests are opened, which hidden things are found | `0x8011b63c`, 22 bytes; `0x8011b65c`, 6 bytes | program: the routine that opens a chest sets its bit. Laptop: a chest at Chedo and a hidden thing in the last castle, each of which set its own bit and no other | yes |
| The story's marks | `0x8011b7d0`, a word for each part | documented; run: the first went on in the scene where the King's Sword is given. Laptop: two steps of the story ended as they were done | yes |
| What the masters look at | `0x8011b61c` (32 bytes, a bit for each kind of enemy), `0x8011b67c` fights, `0x8011b694` hits, `0x8011b734` damage in a combo, `0x8011b760` in one hit, `0x8011b95c` fishing (30 of 2 bytes), `0x8011b9fc` faeries (20 of 40 bytes) | documented; laptop: the fights rose by one with each fight. Thirteen saves: no master has given more than these allow, but for two in one save | yes |
| How many gifts each master has given | `0x8011b6a2`, 11 bytes, `0xff` after the last | documented; the saves above | yes |
| The dragon's shapes | `0x8011b8d8`, 6 of 6 bytes: bit 0 of the first says it is there, its HP and most HP at 2 and 4 | laptop: the four in the fight's own list in one save, all six in another, by name and in this order; in a third, the one whose bit 7 is on has another name (Mammoth for Behemoth) | yes |

"Laptop" is a run of the emulator's core alone on the laptop, with no window and no sound, from a save that somebody shared; each value was read beside the picture of the same moment.

## Vitals, Inventory, Missions & Reference

- **Party:** a block for each of the six places: who, level, what the next one takes yet, HP, AP and what is worn. In a fight HP and AP are the fight's own.
- **Those you fight:** on the Map while the fight lasts, each with its name and its health, and its card at a tap. **Where they stand is ours, not the game's:** a ring round the player. One that nothing
  brings down has no bar, and one the game writes as question marks is "Enemy".
- **Things:** what is held, in the game's five lists, by the names the disc gives. `names.ts` is held to the disc by `story.disc.test.ts`.
- **Magic and skills:** opened by the count under Journey: what each does in the game's own words, its cost, its element and whom it reaches (`skills.disc.test.ts`). A spell is ticked once one of the seven knows it.
- **What each thing does:** Things found so far, under Journey, opens all 359 there are to use and to wear, in the game's own lists: the sign the game's menus draw, the game's own words with the thing's numbers in
  them, and once the story has been there, where the first is (a chest, a shop with its price, a fish trader, an enemy). A shop or a trader is named only while they are there, by the rule the Map has, and one that shuts for good says so. Who can wear it is told once the last of the party has come along. It is built from the disc on the
  player's PC (`things.disc.test.ts`). Items that only a scene, a master, a faerie or fishing gives have no place.
- **The story:** Main Quests has it in 130 steps, and Next the one to do now: the place, and the one thing that isn't plain there. Each step ends by a mark of the game's own, set
  on the way by a script or the code of the place (`story.disc.test.ts`). A step is told once the one before is over. Who the other traveller is that one plays, and what is known of
  the one who leads, is said nowhere.
- **Where Next is:** 37 steps end by somebody who stands in one spot, or by a spot one comes to. Each has a mark there while it is Next, where the one stands whose own script sets the step's mark
  (`goals.test.ts`), and opens its place from Missions.
- **Hints:** the chat has three for each step without an AI: something to think about, the place, and the step's own text (`hints.test.ts`).
- **A step done early:** most scripts ask for no other mark, so each step but a chapter's last was tried before its turn: Next stays where it is (`story.test.ts`). Two chapters can have their last step
  done first; those wait for the step before.
- **Masters:** each is a side quest from when the story has been there: what they want to see, how much of it the player has, and a step for each gift.
- **Dragon shapes:** a set of six, opened by its count under Journey, each with where it is come by: named once they have it, or once the player can go there. The place is the one whose code gives it
  (`story.disc.test.ts`).
- **While you can:** the chests of three places that close for good (three in the Dam, one in Ludia by night, one outside Soma) are side quests, ticked when all are opened and missed once one can't
  be. The Dam and Soma close by a line of the World Map's own, which turns the player away. Two more chests with pins on Soma's Map, in the town itself, are in no quest: no save has opened either, and nothing
  here shows yet that one can walk to them before the town is shut.
- **A fight to look for:** the one boss the story passes by is a side quest from when one can go there, ticked by the game's own mark. That mark is set as the fight begins, and only who wins can save after it.
- **Enemies:** 172, from the disc's 130 fights and the story's own: health, weaknesses, what each pays and leaves, and one place it is in. Each has its name once the game marks it as beaten, and a boss
  once a step is over that comes after its fight. The boss who can be passed by has a mark of its own; the guard at night has none that stays, and is "Not tracked" (`foes.disc.test.ts`). Which maps a
  fight belongs to is read off the maps' own lists. Ten have no place, for no list names their fights, and for two it can’t be told which place comes first. Three more had been beaten in a save that had not come to their one place, the Cove, so none is named: each card says so.
- **Pictures of the enemies:** 154 of the 172, each as it stands in a fight, on its card and on the Map (`looks.test.ts`, `foes.disc.test.ts`).
- **Faces:** each of the fifteen people in Who is who has the face the game gives them: the party's from the menu, the others' from a map where they talk. Whose each is was read off the talk: who answers when
  a name is called, who gives it as their own, and for the chief in the camp who talks most there (`faces.disc.test.ts`). Ryu's and Ershin's
  rest on the order of the game's own records, which the rest of the party's bear out, and on a look.
- **How a boss is beaten:** a line on the card of each fight of the story, from what the disc says harms its enemies (`foes.disc.test.ts`). The card is there in the fight itself.
- **Reference:** a manual in our own words: what came before, the story so far, who is who, How to Play, the screen of a fight in a picture drawn for Mabel, the enemies, and what is worth a trip. Each
  chapter waits for its end and each person until they are met (`manual.test.ts`). The stalls in Kyoin that go for good are told in the step before they do.

## Caveats

What is shown though no screen has borne it out, with the test that holds what can be held:

- **The story as a whole (untested):** nobody has played it beside Mabel. `saves.test.ts` holds that in thirteen saves, from the first minutes to the last castle, Next has no open step behind it, and
  `story.disc.test.ts` that each step's mark is set in its place.
- **A master's gift as it is given (untested):** the steps tick by the game's own count of gifts, which `saves.test.ts` holds against what each has earned.
- **Hits, damage, kinds of enemy, fishing points and faeries (untested):** nowhere on a screen that was looked at. The same test holds them.
- **Three chests that no save has opened (untested):** marks 110, 120 and 121. `places.disc.test.ts` holds that each has a pin and a mark of its own.
- **The chests that go away, as they are missed (untested):** eleven of the thirteen saves are past all three places. None lacks a chest of the Dam's, four lack Ludia's and six lack Soma's. `story.test.ts` holds when each is told, and
  `story.disc.test.ts` what shuts the place.
- **Where a shape is come by (untested):** nobody walked there. `story.disc.test.ts` holds which place's code gives each.
- **What a thing does, its price and who can wear it (untested):** the words and numbers are the disc's own, and none was laid beside the game's menu. `thing-list.test.ts` holds how a line is read, and
  `things.disc.test.ts` that none lacks a number.
- **How much an enemy's weakness does (untested):** the numbers are the disc's, and what each does is documented; no blow was counted beside the list. `foes.test.ts` holds each number to its word. What an enemy pays was held to two fights only, in `foes.disc.test.ts`.
- **What a shop sells after the story has changed it (untested):** one shop's list was compared with its screen. `lists.test.ts` holds how the time is chosen, and `places.disc.test.ts` the rest.

## Limitations

- **Not tracked:** which of the skills that aren't magic somebody knows: the list that seems to hold them was seen on no screen.
- **Not tracked:** what `9` of what the game is doing means. Nothing is read then.
- **Not shown:** the World Map (left out on purpose: the Map says "On the World Map" there).
- **Not shown:** where Next is for 93 steps, which end in a scene or by the place's own code: they name their place in words. Bosses have no mark on the Map.
- **Not shown:** a picture of the enemies the disc has only as models: A-tur, Agiel, Azeus, Dragonne, Fantam, I, Il, Joh, Kahbo, Kamyu, Khafu, Kham, Skulfish, Sparrow, Umadap, Won-qu, Yeleb, Ymechaf.
- **Not shown:** the other faces a person makes as they talk: each has one here.
- **Not shown:** the faerie village, each kind of fish caught, and whose pupil anybody is. Trips don't tick.
- **Not shown:** what a thing does on its own tile under Items: the tile gives its name, and the list the rest. No row opens the Map.
- **Not shown:** the words of the Royal Armor, for they name the other traveller.
- **Not shown:** Lyta's fourth gift, for a level the disc's own list there doesn't have.
- **Not shown:** ten rooms of six maps (`BOF4_LEFT_OUT`), to which nothing leads: their lists point outside the file, or there is next to nothing to see.
- **Not shown:** where two ways out lead. Two doors (in Ludia's shop and the tent on the Plains) say no more, for the disc has them lead to the very room they are in.
- **Can be wrong:** a thing that was bought, put on in the shop and later sold loses its tick, for the game never marked it.
- **Can be wrong:** the story's advice, how to win and what helps. It is from the enemies' own records on the disc and the people's words; no whole story has been played beside it.
- **Can be wrong:** what else can be missed for good. Only the three places above are shown to close. Others the story leaves may not open again either, and what an enemy drops or somebody swaps
  for a time wasn't looked at.
- **Can be wrong:** when somebody is first named. The game counts one as along a while before the player meets them, and the party's block then has their name.
- **Can be wrong:** the end of a fight one runs from or loses. None has been seen. The enemies go once nobody of the party is marked as fighting, as after the fights that were won.
- **Can be wrong:** where an enemy stands in a fight. That it is there is read; the ring round the player is drawn by us.
- **Can be wrong:** how far one is with Stoll. They count the different things in the bag, which comes and goes.
- **Can be wrong:** what no run has shown ([Caveats](#caveats)).
- **Can be wrong:** a gate that opens. A map the game changes as it runs (a gate that opens) is drawn as the file has it.

## Verification

- **2026-12-31, live on the PC, from a shared save** (RetroArch, headless, silent; 53 hours, on the World Map): into Chedo, a fight as a dragon and a chest, by presses written before it. Each change
  the reader gave had its picture: AP 176 to 134 and HP 2400 to 3600 as Ryu changed, 3426 after a blow, 2400 again at the end; Nina's 1526, 1244, 1294; 152891 to 153211 zenny; fights 1014 to 1015;
  Healing Herb 44 to 45 from the winnings; and the chest's Taser 3 to 4 with its own mark and no other.
- **2026-12-31, on the laptop, from shared saves:** thirteen saves out of the Internet Archive's copy of GameFAQs' (`game-faqs-saves-2024-09-05`), 0:06 to 74:36 on their clocks. They are nobody's here
  and are not in this repo; `saves.test.ts` reads them where `BOF4_SAVES` names a folder of them. Played from them: at the start, rooms, three fights and a level gained; at 12 and 14 hours, a shop, gear, a
  spell, two steps of the story and fights, one as a dragon and one in which Ryu fell; at 52 and 53 hours, a chest, a hidden thing, two herbs used, and fights in the last castle in which two fell.
  Their files there and sha1: 0:33 `22470` `9bad83634e878ab54f0773a12fefe74f48a4cc45`; 12:31 and 14:05 `674` `024df99d4a455743185bedabc88648cecaeb668e` and `9d1a45d7f90033717691330d780778abb25e27bf`;
  52:27 `842` `e806b7a2280358240a2d1cf8da69120bd28ec838`; 53:48 `807` `09ca28a14538aacfdb21e67ec0287efde9bd2ed7`, the one played on the PC too.
- **2026-12-31, live on the PC** (RetroArch, headless; the disc above): eight starts of a new game, with no save. Six reached Nina's first steps at Crash: one walked all four ways, two opened the menu, one left
  for the World Map, where the game writes "Crash" and "Cliff" as this Map does. The menu changed the reader: with it open nothing was read. The last run
  walked a clearing by the road and fought twice: it showed that HP in a fight is kept elsewhere, and that the map's number goes away with the winnings (BOF4-13).
- The World Map is "On the World Map", and a scene that is in no place "Elsewhere": neither is drawn.
- `places.disc.test.ts` reads the player's disc (`BREATH_OF_FIRE_IV_ROM`): every place, that each map is in one, that nearly every arrival lies in the room it leads to, and that each chest has its pin and a mark of its own.
- `story.disc.test.ts` reads it too: each step's mark is set in its place and not taken back there, the names of what can be held, and what each master asks.
