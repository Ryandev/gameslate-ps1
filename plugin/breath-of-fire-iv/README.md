# Breath of Fire IV (US)

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Breath of Fire IV](README.md) | `SLUS-01324.33c88cff` (attract) | Textured 2D · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, notes | items (full)+gear; missions (main) | ref (4), chips |

**2 stars: 40%**

Map 11 of 27, Items 5 of 9, Missions 0 of 7, Manual 4 of 14, Chat 1 of 3

Not in this game: 3D tilt (Each place is drawn flat, seen from above); Height shading (Each place is drawn flat, with its height painted in); Enemies (Nearly every enemy is met at random, and is not there to see before the fight); Enemy pictures (Nearly every enemy is met at random, and is not there to see before the fight); Rivals and other players (Nobody races you); Timeline or best results (Nothing in the game happens at a set time)

<!-- mabel:game-support:end -->

The disc, all its places on the Map with their treasure, the story step by step, the masters, and what is read beside the game. `docs/specs/breath-of-fire-iv.md` has the criteria.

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
| [glitch-in-the-herring/bof4-notes](https://github.com/glitch-in-the-herring/bof4-notes) at `f668731` | CC BY-SA 4.0 | Facts only: a character's record and who fights, which agree with the ones above; the order of the masters, and in which file what each asks is, then read there. No text |
| [ChimeraGaming/BreathOfFireKnowledgeBase](https://github.com/ChimeraGaming/BreathOfFireKnowledgeBase) at `0b716d7` | Text CC BY 4.0, code MIT | Facts only: that each list of what is held has another party's behind it, then read in the program; what each master counts |
| [rages4calm/BreathOfFire4PSXRecomp](https://github.com/rages4calm/BreathOfFire4PSXRecomp) at `e196218` | PolyForm Noncommercial 1.0.0 | Numbers only: how many chests there are, and in which order the story's marks are set, by which the steps here were checked. No text and no code |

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
| HP and AP in a fight | six places at `0x801c79b8`, `0x1a4` each: a copy of the record at `+0x9c`; the fight goes on while bit 0 of any place's first byte is on | documented twice (bof4-recomp, bof4-notes); run: 230 fell to 175 there as the screen did, 13 seconds before the record. Not seen: somebody fallen, AP spent, a dragon's shape | yes |
| Level and what is worn | `+0xa`, two bytes; `+0x80` to `+0x82` | documented; run: level 5, Baton (weapon 32), Fancy Dress (armor 32) and Hairband (2), as the Status page has them. Which of the first two is the weapon is told by the other six records, whose numbers are a sword for one with a sword only this way round. Not seen: a change of gear, a level over 255 | yes |
| Zenny | `0x8011ad80` | documented; run: 500, and 512 after a fight's 12 | yes |
| Time | `0x8011ad90` hours, `0x8011ad94` minutes | documented; run: 0:06 and 0:07. Not seen: an hour | yes |
| What is held | five lists from `0x8011ad98`; 128 places each, the last 24 | program; run: Healing Herb 3 (1), Aurum 1 (35), King's Sword 1 (weapon 1), and 128 places. Not seen: armor, the rest, what the story gives | yes |
| Which chests are opened, which hidden things are found | `0x8011b63c`, 22 bytes; `0x8011b65c`, 6 bytes | program: the routine that opens a chest sets its bit. No run has opened one | no |
| The story's marks | `0x8011b7d0`, a word for each part | documented; run: the first went on in the scene where the King's Sword is given. No other seen | yes |

## Vitals, Inventory, Missions & Reference

- **Party:** a block for each of the six places: who, level, HP, AP and what is worn. In a fight HP and AP are the fight's own.
- **Things:** what is held, in the game's five lists, by the names the disc gives. `names.ts` is held to the disc by `story.disc.test.ts`.
- **The story:** Main Quests has it in 129 steps, and Next the one to do now: the place, and the one thing that isn't plain there. Each step ends by a mark of the game's own, set
  on the way by a script or the code of the place (`story.disc.test.ts`). A step is told once the one before is over. Who the other traveller is that one plays, and what is known of
  the one who leads, is said nowhere.
- **A step done early:** most scripts ask for no other mark, so each step but a chapter's last was tried before its turn: Next stays where it is (`story.test.ts`). Two chapters can have their last step
  done first; those wait for the step before.
- **Reference:** what can be had only for a time, said while it is there; the masters, with what each wants to see and how much of it, from the disc; what is worth a trip; How to Play.

## Limitations

- **Not tracked:** which treasure is taken. Its marks are given once a run has shown one go on.
- **Not tracked:** what `9` of what the game is doing means. Nothing is read then.
- **Not shown:** the World Map (left out on purpose: the Map says "On the World Map" there).
- **Not shown:** how far one is with a master, the faerie village, fish caught, and whose pupil anybody is. The masters and trips don't tick.
- **Not shown:** Lyta's fourth gift, for a level the disc's own list there doesn't have.
- **Not shown:** ten rooms of six maps (`BOF4_LEFT_OUT`), to which nothing leads: their lists point outside the file, or there is next to nothing to see.
- **Not shown:** where two ways out lead. Two doors (in Ludia's shop and the tent on the Plains) say no more, for the disc has them lead to the very room they are in.
- **Can be wrong:** the story's advice, how to win and what helps. It is from the enemies' own records on the disc and the people's words; no whole story has been played beside it.
- **Can be wrong:** what else can be missed for good. Only what the disc's own lists take away is told; what an enemy drops wasn't looked at.
- **Can be wrong:** when somebody is first named. The game counts one as along a while before the player meets them, and the party's block then has their name.
- **Can be wrong:** a gate that opens. A map the game changes as it runs (a gate that opens) is drawn as the file has it.

## Verification

- **2026-12-31, live on the PC** (RetroArch, headless; the disc above): eight starts of a new game, with no save. Six reached Nina's first steps at Crash: one walked all four ways, two opened the menu, one left
  for the World Map, where the game writes "Crash" and "Cliff" as this Map does. The menu changed the reader: with it open nothing was read. The last run
  walked a clearing by the road and fought twice: it showed that HP in a fight is kept elsewhere, and that the map's number goes away with the winnings (BOF4-13).
- The World Map is "On the World Map", and a scene that is in no place "Elsewhere": neither is drawn.
- `places.disc.test.ts` reads the player's disc (`BREATH_OF_FIRE_IV_ROM`): every place, that each map is in one, that nearly every arrival lies in the room it leads to, and that each chest has its pin and a mark of its own.
- `story.disc.test.ts` reads it too: each step's mark is set in its place and not taken back there, the names of what can be held, and what each master asks.
