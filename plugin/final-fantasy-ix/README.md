# Final Fantasy IX

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Final Fantasy IX](README.md) | `SLUS-01251.44df2df8` (shared saves), `SLUS-01295.44df2df8` (shared saves), `SLUS-01296.44df2df8` (unit), `SLUS-01297.44df2df8` (shared saves) | Textured 2D · per-room | pan/zoom | player (heading+room) | exits, items, objectives, POIs, auto-hide, notes | items (full)+gear+game icons; missions (main+side+collectibles) | ref (3), chips |

**2.5 stars: 52%**

Map 8 of 25, Items 5 of 9, Missions 1 of 7, Manual 7 of 14, Chat 2 of 3

Not in this game: 3D tilt (Each place is one painting, seen from one side); Height shading (Each place is one painting, with its height painted in); Other floors shown faintly (Places have no floors to show); Enemies (Nearly every enemy is met at random, and is not there to see before the fight); Enemy pictures (Nearly every enemy is met at random, and is not there to see before the fight); Rivals and other players (Nobody races you); Tap a stair to change floor (Places have no floors to change); Timeline or best results (Nothing in the game happens at a set time)

<!-- mabel:game-support:end -->

The Map, the party and the bag are read live on the US release's four discs. Discs 1, 2 and 4 were run with shared
saves (Verification); no whole story has been played beside it.

## Builds & Asset Extraction

| Disc | Build id | The sha1 of the copy read here, and what gave it |
|---|---|---|
| US Disc 1 | `SLUS-01251.44df2df8` | `4bbd0132b25ee1cc436b45f2a665a21db0d6e9b4`, from `mabel drive sha1` (2026-12-30) |
| US Disc 2 | `SLUS-01295.44df2df8` | `afdfe5f846909d7dfbee03cd09175ba76d31b070`, from `mabel drive sha1` (2026-12-30) |
| US Disc 3 | `SLUS-01296.44df2df8` | `eb85348d88fce2c76bf6f3b616f54242878f5a46`, from `mabel drive sha1` (2026-12-30) |
| US Disc 4 | `SLUS-01297.44df2df8` | `3392de8f304bc05ed7c845c1eb6d91b4021ecd2b`, from `mabel drive sha1` (2026-12-30) |

All four boot one program, sha1 `e37e8c4dc7c374a06375f312b366f79b8fbd1764`, and the programs it loads after (folder 0
of the disc's big file) are the same on each, so one set of addresses holds for all. A disc has the fields of its own
part of the story: 818 between them, 206 on more than one, whose maps come out the same whichever disc they are read from.

### Where it's from

Decomp search (2026-12-30): [ff9-decomp](https://github.com/maurizi/ff9-decomp) builds the US release byte for byte. The
sums it names for the boot program and for the programs of the field, the fights, the World Map and the memory card are
those of the discs above, compared here; it was not built here. It was found after the addresses had been worked out,
and it has the same.

| Source | Licence | What was taken |
|---|---|---|
| The player's own discs | | The program and the scripts were read for the addresses, how the field, party and bag are laid out, and the World Map's ground, which no public source describes |
| Hades Workshop (Tirlititi) | GPL-3.0 | Facts only: file layouts, sizes of the scripts' orders, the marks for chests. One Claude agent read it and wrote them down in words; the readers here were written from those words by another, which never opened it |
| Memoria (Albeoris) | Labelled MIT, but it is the publisher's PC program taken apart | Facts only, the same way: how a camera sees a place, what a script's order does, which blocks of the world change |
| arcanis/trivia.ff9 | None given | Facts only: how the disc's big file is laid out |
| ff9-decomp (maurizi), commit `2867db3` | None for its source | Facts only: names of addresses and fields, the numbers of the game's programs, the bits for an open menu. No code |
| Lists of cheat codes | None given | Facts only: the addresses of the gil, items, cards, people and time, which agree with the program |

### What is known, and how

What a run on the game has shown is under Verification. "Named" means that ff9-decomp has the same place for it; "watched" that its
notes saw it change in a running game; "saved" that the game's own save routine takes it from there, and one shared save
read as its page and its title say (below).

| What | Where it's from | How sure |
|---|---|---|
| Gil, items, people's level, HP and MP, time | The program; named, saved, and the published codes agree | Good |
| Field number, which program runs | The program; named, watched, saved | Good |
| Health and magic in a fight | The fight's own list of who is in it, which points back at each one's record; named and watched. The record itself keeps what they came with until the fight is won | Good: in the memory kept from two fights Zidane's magic went from 66 to 55 there, as on the screen, while his record said 66 |
| A guest in the party | A bit of the record they are lent, named; which record each has is ff9-decomp's list. In the shared save the one record that is always a guest's has the bit, and nobody else's | Good: on Disc 2 Marcus was in the party, read as a guest, with his own level, HP, MP and stones as on the screen |
| Who has joined | A bit each, which the scripts set as they add somebody for the first time | Good |
| Magic stones, who is in the party, key items | The program; named, saved | Good |
| The menu is open, the game is paused | A bit each, named and watched. As a fight begins the menu's bit is set too, with the one that shuts the menu off, so that isn't a pause | Good |
| Which place the player's spot is one in | The program: the scripts' block keeps the number of the field or World Map it was loaded for, set last as it loads them (`0x8004a848`). In the memory kept from the run it was the old place's for as long as the old spot was still there | Good |
| Where a fight began | The program that ran before it; named | Good |
| Player's spot and facing | The program: the script thing the player controls; named, watched | Good |
| Player's spot on the World Map | The same thing's place, in the units of the ground: where ff9-decomp's notes have Dali is where its way in is drawn here, and the run beside Dali showed the player there (Verification, `worldMap`) | Good |
| Which of a field's cameras is in use | The program: the byte the scripts' "camera in use" answers; named | Good |
| Story number, and the marks of what was taken | The program; named, watched, saved. Which marks are chests is the source's | Good |
| Names of things and people | The disc | Good |
| Which places of the World Map have been entered | Its scripts set the mark on the way in | Good |
| Enemies | The disc: each battle's own file, and which fields and grounds start it | Good. That 10,000 too many is a scene to come, not health, is read from the battle's script |
| Gear and what it teaches | The boot program's table; the abilities by the names in the menu's own program | Good |
| What each person wears | Five numbers in their record; named, saved. In the shared save each is a thing of that place, and one that person can wear | Good |
| Faces and the menu's signs | The disc: the faces in one file of the shared folder, 32 by 46 pixels each; the signs on the menu's own sheet, cut by the boot program's list. Which file each is comes from ff9-decomp | Good: looked at |
| Pictures of enemies | The disc: the model, the first frame of the way it waits, and where its battle's file puts its pictures. The layouts are ff9-decomp's notes | Good: all 160 looked at. The light of the place isn't in them |
| Where a chocograph's treasure lies | The World Map's scripts: a list by the chocograph's number. The six scripts that have it agree on every disc, and ff9-decomp's notes saw the first dug up there in a running game | Good |
| When a step of the story is over | The story number its scripts set; the words are ours | Good for the number. No whole story was played |

## Map

- **Fields:** the painted picture, tile by tile in the game's own order, and for Outline the ground one can walk on, both
  through the field's camera. The name is the one its script gives.
- **Several cameras:** 78 of the 818 fields are painted from two sides or more. Each side with ground in it is a floor of the
  field's Map, the one with the most ground first. The Map opens on that one and the player can choose another: it doesn't
  follow the game's camera yet (Limitations). A pin is on each side that shows it.
- **Pins:** ways out, by the ground they lie on and the field they lead to; things to pick up, by the order that gives them.
- **World Map:** 24 by 20 blocks of the game's own ground and pictures from above, 128 pixels a block. Outline is land,
  mountains and water by the ground's own kinds. There are three, by the story's number: up to 4990; from then, with two
  blocks of the desert changed; and from 11090 Disc 4's own ground, where most ways in are shut. The other blocks that
  change (a damaged town, a mended gate) differ by a few pixels from above and are drawn as they begin.
- **Places on the World Map:** 42, 43 and 23 ways in. A square of the ground asks for a place by number, and a list goes from
  the number to a field by the story; the names are the World Map's own list. The save's mark for a place entered names it.
  Next's mark is on the way in the step leads to.
- **Chocographs:** 24 pins on the World Map, each there once its chocograph is the player's and ticked once dug up.
- **The black edge** of some pictures ("Memoria/Time Warp") is as painted. That field's ground runs on past its picture at the
  lower left, so one way out is pinned just outside it.
- **Time and size:** the app’s sandbox built the World Map, all 818 fields and the pictures from the four discs, 1,657 parts, none
  failed, in 8 min on a 12-core laptop with other work on it (2026-12-30). The enemies' pictures are a tenth of the work. They
  come last, so every map is there before them.

## Vitals, Inventory, Missions & Reference

- **Story:** 100 short steps in our own words, each over once the story number is past what a script on the disc sets.
- **Side quests:** the coins, the friendly monsters, the errands, two swords, one fight, and each chocograph once it is dug up.
  One that the story has shut reads as missed. The coins never are: by the exits in the game's scripts, each lies in a field that
  Disc 4's own World Map still leads to. The three coffees are, though two of them can still be picked up: the man who wants them is on Disc 4 no more.
  What a chocograph's treasure is isn't told, as the whole of it is the game's own table.
- **Inventory:** a block for each person in the party, guests too, with their face, level, HP, MP and what they wear, in a fight
  as the fight has them; what is in the bag or worn by anyone who has joined, and the key items, by the disc's names; a list of all gear, each piece with the menu's sign for it.
- **Reference:** How to Play, the story's fights by what you are doing, and 160 kinds of enemy, each with its
  picture, named once their place is behind the player.

## Limitations

- **Not tracked:** which enemies were met or beaten. An enemy has its name in Reference once the story is past where it lives, and none has a tick.
- **Not tracked:** which side of a place is shown, in the 78 places painted from two sides or more. The Map stays on the first,
  and the player can choose another: no run has shown the side change.
- **Not tracked:** what an enemy has left in a fight. Mabel knows that a fight is on, and Reference says what each enemy has in full.
- **Not tracked:** which abilities a person has learnt.
- **Not shown:** pins for what people give, shops, moogles and hidden things: only what a script gives in one plain pattern is one.
- **Not shown:** the four shrines and Memoria on the World Map, as each is entered in one scene only; and which ship or chocobo
  reaches a place.
- **Not shown:** what moves in a field's picture: water, smoke, people. The black edge its painters left is kept.
- **Not shown:** what lies where a chocograph points, beyond that some teach the chocobo.
- **Not shown:** the strength of a piece of gear, or where to get it.
- **Not shown:** a person as one card. Each is a block of small boxes, in one order whatever the party's own: the sdk has no
  widget for a person. A thing in the bag has its name and no picture, as a tile there has room for one of the two.
- **Not shown:** the card game's cards.
- **Can be wrong:** Reference tells two enemies of one name apart by level, and doesn't say which of a scene's fights can't be won.
- **Can be wrong:** the player's own names aren't used: Zidane stays Zidane, whatever he was called.
- **Not supported:** the European and Japanese releases. The addresses are the US release's.

## Verification

**On the game (2026-12-30), the first save.** Discs 1 and 4 in RetroArch with Beetle PSX HW, no sound, from one shared save. A list of presses
written before each run loaded it, and the decoder, with every group on, was read once a second beside the pictures. On Disc 4 the
save was as shared. On Disc 1 its place and its story's number were changed on the card, and for the World Map the scripts' marks were
cleared, so the party and the bag there are a late game's. The saves and pictures are not here.

| Group | Seen on the game's own screen |
|---|---|
| `place` | Memoria on Disc 4, by the menu's own name for it; on Disc 1 Dali's inn, its front, the village road and the World Map, each as the player walked into it. The new place came with no spot, never the old one's. A fight on the World Map and its winnings stayed on the World Map |
| `position` | Four ways walked on Disc 4 and in the inn: the spot moved and the facing turned as he did, and it lies where he stands on the picture. While a place loads there is none |
| `worldMap` | Beside Dali: four ways walked, the spot and facing changing with each |
| `party` | Level, HP, MP and magic stones of the four, as in the menu, and in a fight the magic as the fight's own window had it, before and after a spell; what Zidane wears, name for name, on the Equip page. After the fight three of them had gone up a level |
| `gil` | The menu's. After a won fight the game counts the winnings up on the screen: it said 84689 between two reads of 84682 and 84742. Counted out, both said 84936 |
| `playtime` | The menu's clock, and the time on the save's own title |
| `story` | No screen shows it. It is the number put on the card on Disc 1, and a late one in Memoria; at 2600 the game itself didn't let him leave the village yet |
| `items` | The item page, name and number, from the Potions to the Vaccine; Potion went from 48 to 49 as a chest gave one |
| `keyItems` | The menu's page of them on Disc 4: 24 names, from Silver Pendant to Green Stone, the same ones in the same order as the read |
| `finds` | That chest: the mark its script names was set in the same second |

**On the game (2026-12-31), the second save.** Disc 2 the same way, from a save by another player: `PS1/Final Fantasy IX/Card1/Card1-2.mcd`
in [tyisafk/GameSaves](https://github.com/tyisafk/GameSaves) at commit `685ff136e0ed11e9c8c6bc0fa5d589b4fcab550f` (no licence given),
sha1 `5c3b0a2ede2d63fe370ef6d0801d295f1e664eff`, its eighth save: 12:22 played, outside Quan's Dwelling, with Marcus as a guest. The
save's own bytes, name and block were left alone; the card's other 14 were taken out of its index, so that the list opened on it.

| Group | Seen on the game's own screen |
|---|---|
| `worldMap` | He stands by the cave's mouth, and the read puts him beside the pin of Quan's Dwelling. Four ways walked, the spot and facing changing with each |
| `party` | Steiner, Dagger and Marcus in the menu: level, HP, MP and magic stones, all as read. In one fight HP fell as the fight's own window had it: Steiner 360, 252, 90, 0; Dagger 222, 132, 82, 22; Marcus 277, 187 |
| `gil`, `playtime` | 1382 and the clock, in the menu and on the save's own title |

Not seen on Disc 2: the pages of items, key items and gear. The save seems to have the buttons for yes and no swapped, so the presses closed the
menu instead. The fight wasn't finished either. Disc 3 has not been run: neither player's cards had a save that asks for it.

**Saves read off the cards alone (2026-12-31).** Every US save on that player's nine cards, 126 from 0:26 to 54:27 played, and the four on
one more player's (`duckstation/saves/Final Fantasy IX (USA)_1.mcd` in [slwolfram/gamesaves](https://github.com/slwolfram/gamesaves), sha1
`5ae5ddb0bbf5bc1e7cde4b1597acd13c3b4894ef`): all 130 give a state, and the time read is the one the game wrote in each save's title.

**The first save, read off the card (2026-12-30).** One card from [MemCard-Pro-Packs](https://github.com/Pezz82/MemCard-Pro-Packs)
(`Individual Games/Final Fantasy IX/SLUS-01251/SLUS-01251-1.mcd`, sha1 `02a04aa53943550a2353a8e175abb4baf4e4f196`;
MIT by its own licence file; its save by XtraT, from GameFAQs), a quick, low-level game just before the end. The save packs the
memory in the order the game's save routine gives.

- Of 264 things to find in the fields, 207 taken. Those left are what a quick game leaves: the twelve signs' coins, all of
  Ipsen's Castle, Alexandria and Lindblum late on.

On made-up memory: each read blocked in turn gives no state, in a field, on the World Map and in a fight. With `FF9_CD1_ROM` to
`FF9_CD4_ROM` set, `fields.disc.test.ts` reads every field, the World Map, the enemies and the gear off the discs.

### Untracked

| Group | What | What would lift it |
|---|---|---|
| `camera` | Which side of a place is shown | A run in a place whose picture turns, such as Dali's inn |

### Next

1. Disc 3 in the emulator, an early save on Disc 1, and the pages of items, key items and gear on Disc 2.
2. The card game, the ending and Game Over: the numbers of their programs are named, and none was seen.
3. How many units a metre is (`unitsPerMeter` in `pack.ts` is a stand-in).
