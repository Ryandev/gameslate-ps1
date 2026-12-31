# Suikoden (US)

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Suikoden](README.md) | `SLUS-00292.6050fac7` (shared saves) | Textured 2D · multi-floor | pan/zoom, 2D rotate | player (heading+room) | exits, items, auto-hide, notes | items (full)+gear; missions (main+side+collectibles) | ref (1), chips |

**2.5 stars: 46%**

Map 12 of 26, Items 4 of 9, Missions 2 of 6, Manual 3 of 14, Chat 1 of 3

Not in this game: 3D tilt (Each place is drawn flat, seen from one side); Height shading (Each place is drawn flat, with its height painted in); Other floors shown faintly (No screen lies under another); Enemies (Nearly every enemy is met at random, and is not there to see before the fight); Enemy pictures (Nearly every enemy is met at random, and is not there to see before the fight); Rivals and other players (Nobody races you); Optional bosses (Every big fight belongs to the story); Timeline or best results (Nothing in the game happens at a set time)

<!-- mabel:game-support:end -->

Every place and the World Map as the game draws them, the party and everything held, the 108 Stars, and who can join now, read live from the first US
release. Runs from one shared save were compared with the game's screen (Verification). **No whole story has been played beside it.** `docs/specs/suikoden.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| US, first release | `SLUS-00292.6050fac7` | A copy whose `SLUS_002.92` is sha256 `ba298d28501bb819a000138678ab05602b06a55362803c430dc82995aa6324b2` and `MAIN.EXE` `8b810e7de4e9db0a96aa27686ee492bbfce07c28968bfbd76853698ceb56140d`: opensuiko's "North America 1.0" |

The standard copy, the one Redump lists, is sha1 `266be2ffcabffb83431cc8b68694e43adada48d8` (`mabel drive sha1`, 2026-12-31, on the copy made as said next).

The copy read here is sha1 `150bd9ab729aba465ce18e3a7044d62b5be3c028` (`mabel drive sha1`, 2026-12-31). It is the standard one but for two things the game
never reads: it lacks the last three empty sectors, and it has the optional checksum of each of its 13,158 video and sound sectors, which is zero on the
standard copy. With the three put back and the checksums cleared it gives Redump's size, CRC-32, MD5 and sha1. The disc tests pass on both.

The second US release (Rev 1) keeps things at other addresses and isn't supported.

The whole build, 154 parts, took 274 s in the app's sandbox on a busy laptop (2026-12-31) and is 34 MB.

### Where it's from

Decomp search (2026-12-30), by name and by serial: no decompilation of the game in C exists. Two projects document its files and its save.

| Source | Licence | What was taken |
|---|---|---|
| The player's own disc | | The program was read for this release's addresses, the World Map's running water, and where a fight keeps health |
| [opensuiko](https://github.com/juhuanan/opensuiko), commit `283abf3014db` | MIT | How places, ground, pictures, packing and the World Map are laid out; what is in the way of somebody walking; what some rooms are |
| [retro-save-docs](https://github.com/RodrigoFNascimento/retro-save-docs), commit `7a4a02841257` | CC0-1.0 | The saved game's layout, which it tested by loading saves it had changed; the scripts' orders; names of people, places and things; which marks are the story's |
| [suikoden-recomp](https://github.com/alexbeavs-ps1-ports/suikoden-recomp), commit `65988dc7e54d` | PolyForm Noncommercial | Facts only: some addresses of Rev 1, to look for this release's |
| [Suikoden-Bizhawk-HUD](https://github.com/ak505188/Suikoden-Bizhawk-HUD) | None given | Facts only: addresses of Rev 1, the same way |
| A finished save in [MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs), commit `87f07b48ae0a` | MIT | Read by the test of the reader; nothing of it is here |

### What is known, and how

| What | Where it's from | How sure |
|---|---|---|
| Place, screen, party, levels, health, magic left, things carried and worn, potch, castle, vault, the story's marks, who has joined | One block of memory that the game saves as it is; in `MAIN.EXE` it is at `0x801b8000` | Good for the layout: a shared save read by this reader has the level its own title says, all 108 Stars, and each worn thing where such a thing goes. The runs showed the place, the party, its levels, health and magic, the hero's things, the potch, one mark, the bag, the vault and who has joined; not the castle's level |
| Whether a game is played | Which of the program's routines runs (`0x80181a88`) | Seen: the title and its menus read as the title, a loaded game as a game |
| The hero's spot in a place | `0x80180cb0`: his top left half-tile, and his figure, whose first byte is the way it is drawn. It counts only while the screen that is loaded is the one the block names | Read in the program. 1,036 of 1,046 arrivals in the scripts lie on the ground worked out from the other doors, so scripts and ground share one measure. Seen: walked four ways, with the Map beside the screen |
| The hero's spot on the World Map | The corner of the ground on the screen (`0x8017383c`) and 10 tiles across, 8 down; the way he looks is his figure's (`0x8017d604`, then `+0x28`) | Seen: beside the Northern Checkpoint and three ways from it |
| Health in a fight | The fight's list of who is in it, found by the record each was made from. The record is written when the fight is over | Seen: 674, 644 after a blow, and 674 again |
| The time | The time at the last save, and the pictures shown since it was last counted | Seen: 86:17 on the card's list and as the game begins, and it runs on |

## Map

- **Places:** 66 places and the eleven parts of the World Map. A place's screens are its floors, 615 of them. Each is the game's
  ground with what stands on it as the screen opens, a pixel for a pixel. People aren't drawn.
- **Names:** a place has the game's name. Most of its screens have none in the game: known rooms are named, a town's others are "House 3",
  another place's "Part 3". A house of somebody who can join says nothing of whose it is.
- **Outline:** the ground one can come to from the screen's own doors, people and arrivals, by the game's rule. Ground behind a wall is left out. In some caves the game's own ground
  goes on behind the rock round a doorway, and the outline with it.
- **Pins:** ways out, by where they lead; treasure, by the mark that takes it away. What people give isn't pinned.
- **World Map:** 160 by 120 tiles a part. Running water is one tile that the game lays under the ground and moves; it is drawn still.
- **Places that come twice:** Gregminster, Rockland, Lenankamp, Sarady and the palace have a file of their own for the end of the story; they are "(later)".
- **As one comes to it:** what a scene puts on a screen later isn't drawn where the screen's own script takes it away on every visit.
- **Left out:** `VE5`, an earlier form of Qlon's caves that nothing in the game leads to.

## Vitals, Inventory, Missions & Reference

- **Party:** a block for each of the six places: who, level, HP, what is left of each magic level, the weapon's level and what is worn.
- **Things:** what is in the bag, the vault, or with anyone who has joined, by kind.
- **Stars of Destiny:** the 108, ticked once they have joined; nobody is named before the player has had them along.
- **Missions:** who can join now, and who waits for something: 59 of the Stars, those who join only when asked. A row says where somebody is and never who.
  What they want is behind Show how, and is what their own script on the disc asks (`recruits.ts`, held to the disc by `places.disc.test.ts`). The others come
  with the story, or with one of the 59: `story.disc.test.ts` holds that nobody is left out. A row goes when their script won't begin again, and all go once the last march is ordered.
- **The story:** Main Quests has it in 113 steps, and Next the one to do now: the place, and the one thing that isn't plain there. The game keeps no single count
  of the story; each step ends by a mark of its own, the one the scripts set as it is done. A step is told once the one before is over, and names nobody the
  player hasn't heard of. `story.disc.test.ts` holds each to the disc: its mark, its place, its turn, who and where it names, the way on the World Map.
  A step shows its place as it was before the story changes it. `words.disc.test.ts` holds each name in the texts to this release's own words, and what enemies drop and chests hold.
- **Reference:** How to Play.

## Limitations

- **Not tracked:** whether a menu is open.
- **Not shown:** who can still be missed for good.
- **Not shown:** which way the hero looked as a fight began: his mark points down.
- **Not shown:** the four levels of magic on one line, as the game writes "8/7/6/3": the app has no line of several numbers.
- **Can be wrong:** who can join now, while the story keeps a town shut or its people away. The scripts ask for no more than is told here.
- **Can be wrong:** the picture and the map of a step in the headquarters. They are another place at each level, and a step has one: the first.
- **Can be wrong:** the story's advice, what to bring and how to win. It is what guides say, and no whole story has been played beside it.
- **Can be wrong:** the shops and furniture on the headquarters' maps. They are drawn from the start, and the game puts them there as the people who keep them join.
- **Can be wrong:** the headquarters' level. It is where the save's layout has it, and is 4 with all the Stars as it should be, but no screen of the game writes it.
- **Can be wrong:** what no run has met: somebody as they join, a party of fewer than six, somebody who walks behind, somebody gone for good, the big battles, the duels and the lake.
- **Not supported:** a copy of the disc with neither of the two sums above, the second US release, and any other region's.

## Verification

- **2026-12-31, live on the PC** (RetroArch, headless; the disc above): seven starts from a save shared online (`SLUS-00292-1.mcd` of MemCard-Pro-Packs on GitHub,
  sha1 `3db71a11fc0c7d24eb9bbd4d5484177b58ff6f4d`), as it is and
  put at the Northern Checkpoint with one chest shut again. Beside the screen: Gregminster's palace (later) and the checkpoint, each walked in; the World Map; three fights
  there and one in the palace; a chest opened, whose mark went on as its book came into the hero's things; the potch, 663979 and 669979; levels, health and magic of all six, and a
  first level spell used, 8 and then 7; what the hero wears.
- The run changed the reader in three things: the way he looks is his figure's, not the number beside his spot; for a second after a save is loaded he is
  nowhere; and a fight begun on the World Map keeps his spot there.

- **2026-12-31, live on the PC, a second time** (three starts from the same save, put into the headquarters): the bag's six things; the vault's first three pages,
  fifteen things with their counts; the Blinking Mirror put into it, which went from the hero's things to the vault's; the first fourteen names on the stone, all read as
  joined. With one Star's mark taken off the card, 107 were read, and the game had her where she waits to be asked.

- **2026-12-31, on the disc and a save:** the shared save, made just before the end, has the mark of every step but the last.

`places.disc.test.ts` and `story.disc.test.ts` read the player's disc (`SUIKODEN_ROM`) and a memory card (`SUIKODEN_SAVE`).
