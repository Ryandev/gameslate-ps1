# Breath of Fire IV (US)

**Not offered yet** (2026-12-31): not in the plugin's lists. This is the first step: the disc, the first eleven places on the Map, and the reader.
`docs/specs/breath-of-fire-iv.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| US | `SLUS-01324.33c88cff` | A copy with both tracks in one file, sha1 `ccf902616e6275adec54392302d6cbde9b3b1380` |

The first track alone (645,066,576 bytes, 274,263 sectors) is sha1 `24be71b32aeb52a930bc08dccda5db61e904de8a`, the one Redump lists: it is the standard disc. Checked apart
(2026-12-31): the sums and the repair codes of every data sector are right, and so is every sector's own address. Of the video and sound sectors, 24,373 have no sum, as is
usual, and none has a wrong one. When the game is listed both sums are pinned, for people have it either way.

`assets.ts` makes one part for each place and one for each map's pictures. In the core's sandbox the slowest of six timed took 5 s (2026-12-31).

## Where it comes from

| Source | Licence | What was taken |
|---|---|---|
| The disc's own program, read here | - | The layout of the maps, the ground rules, the ways out, the lists of what is held, and which addresses the program uses |
| [plaught-armor/bof4-recomp](https://github.com/plaught-armor/bof4-recomp) at `8906ac0`, its `docs/` | GPL-3.0 | Facts only: where values are kept in memory, and which routine to read. No code |
| [glitch-in-the-herring/bof4-notes](https://github.com/glitch-in-the-herring/bof4-notes) at `f668731` | CC BY-SA 4.0 | Facts only: a character's record, which agrees with the one above. No text |
| [ChimeraGaming/BreathOfFireKnowledgeBase](https://github.com/ChimeraGaming/BreathOfFireKnowledgeBase) at `0b716d7` | Text CC BY 4.0, code MIT | Facts only: that each list of what is held has another party's behind it, then read in the program |
| [rages4calm/BreathOfFire4PSXRecomp](https://github.com/rages4calm/BreathOfFire4PSXRecomp) at `e196218` | PolyForm Noncommercial 1.0.0 | Nothing. Its page was read for how many chests there are |

Names of places are the game's own, as its World Map writes them ("N.Chamba").

## Map

- **Places:** Crash, Cliff, Sarai, Valley, Chamba, N.Chamba, Kurok, Dam, Kyria, Woods and Synesta. Each floor of each room is a layer.
- **Render:** the game's ground, walls and things from straight above, in their own textures and light. What is over a head is left out where one can walk. People aren't drawn, nor
  what the game stands there as it does people: at Crash the ship itself is missing, and only its hollow is there.
- **Outline:** the ground one can come to by the game's own rules, with its heights.
- **Pins:** ways out.
- **Which way is up:** the map lies as the game's cells do. The game's own view is turned an eighth from that, so what is up on its screen is to a corner here.

## What is read, and how it is known

"Program" is the disc's own code, read here. "Documented" is bof4-recomp's word. "Run" is a start on the PC, below, beside the game's own screen. `evidence.ts` gives only what a run has shown.

| What | Where | Known by | Given |
|---|---|---|---|
| What the game is doing | `0x80114850` | documented; run: 1 loading, 2 walking, 3 menu, 4 a scene or somebody speaks. Not seen: 5 battle, 6, 7, 8, 10 | yes |
| Map, section, map loaded | `0x8011c944`, `0x8011c946`, `0x80116bc4` | program; run: Crash, the World Map and a scene. Not seen: a section but the first | yes |
| Who walks about, and who leads | `0x80116fb0`, `0xfc` each; `0x801172af` | program; run: the first of them. Not seen: another leader | yes |
| Spot and height | `+0xc`, `+0x14`, `+0x10`, in cells of 65536 | program; run: eight spots at Crash, four of them laid beside the picture. Not seen: a height but 0 | yes |
| Which floor | `+0x18` | program. Not seen but 0 | yes |
| Facing | `+0x4c`, 0 to 7, 0 up on the Map, clockwise | program; run: all four ways of the pad, which are 45, 135, 225 and 315 degrees here | yes |
| Who is in the party | `0x8011ad88`, 6 bytes | documented; run: Nina alone | yes |
| HP and AP, now and at most | `+0x14`, `+0x18`, `+0x38`, `+0x3c` of a record at `0x8011a94c`, `0x98` each | documented; run: 301 / 301 and 21 / 21. Not seen: less than all | yes |
| Level and what is worn | `+0xa`; `+0x80` to `+0x82` | documented only. Level is two bytes here and one in another project | no |
| Zenny | `0x8011ad80` | documented; run: 500 | yes |
| Time | `0x8011ad90` hours, `0x8011ad94` minutes | documented; run: 0:06 and 0:07. Not seen: an hour | yes |
| What is held | five lists from `0x8011ad98`; 128 places each, the last 24 | program; run: Healing Herb 3 (1), Aurum 1 (35), King's Sword 1 (weapon 1), and 128 places. Not seen: armor, the rest, what the story gives | yes |
| The story's marks | `0x8011b7d0`, a word for each part | documented; run: the first went on in the scene where the King's Sword is given. No other seen | yes |

## Limitations

- **Not here yet:** the other places, the World Map, treasure, the story, anything to do, and every page but the Map.
- **Not checked:** what `9` of what the game is doing means. Nothing is read then.
- **Before the party has a page:** the game counts somebody as along a while before the player meets them, so who is along isn't yet who may be named.
- **Not known:** a map the game changes as it runs (water that moves, a gate that opens) is drawn as the file has it.
- **Left out:** three rooms of the Woods' second map, whose lists point outside the file and to which nothing leads.

## Verification

- **2026-12-31, live on the PC** (RetroArch, headless; the disc above): five starts of a new game, with no save. Three reached Nina's first steps at Crash: one walked all four ways, one opened the menu, one left
  for the World Map, where the game writes "Crash" and "Cliff" as this Map does. The run changed the reader in one thing: with the menu open nothing was read.
- The World Map and the scene after it are "Elsewhere": neither is drawn yet.
- `places.disc.test.ts` reads the player's disc (`BREATH_OF_FIRE_IV_ROM`): the first places' ground, the ways out, and that each arrival but one lies in the room it leads to.
