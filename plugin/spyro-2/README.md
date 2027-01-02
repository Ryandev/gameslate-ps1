# Spyro 2: Ripto's Rage!

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Spyro 2: Ripto’s Rage!](README.md) | `SCUS-94425.cdc0917c` (shared saves) | Textured 2D · single | pan/zoom, 2D rotate | player (heading+room) | exits, items, POIs, auto-hide, wayfind, notes | counters; missions (main) | ref (3), timeline, chips, wayfind UI |

**2 stars: 41%**

Map 10 of 30, Items 2 of 7, Missions 2 of 7, Manual 4 of 14, Chat 1 of 3

Not in this game: Rivals and other players (Nobody races you); Tap a stair to change floor (Levels have no floors to change); Equipment (Spyro wears and wields nothing); Level and experience (Spyro has no level); Optional bosses (Every boss ends a world)

<!-- mabel:game-support:end -->

`docs/specs/spyro-2.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| US | `SCUS-94425.cdc0917c` | The one Redump lists: sha1 `b3a28f8c5ec02dfbd1f9bd47adbe1d75186a5d3f`, by `mabel drive sha1` on our image (2026-12-31). Its `SCUS_944.25` is sha1 `42633ff8cf1b43c49c5fe23d00eca6eb2703828b` and `WAD.WAD` `b4ff28fcff1fcdd13deaea176e0b6bc6090b8318` |

The whole build, 29 parts, takes 4 s outside the app's sandbox (2026-12-31).

### Where it's from

| Source | Licence | What was taken |
|---|---|---|
| [spyro-2](https://github.com/TheMobyCollective/spyro-2) | CC0-1.0 | Rebuilds this very program byte for byte. Where the game keeps things and what their values mean, how a level's file is laid out, and the orders in what people say |
| [S2AP](https://github.com/Uroogla/S2AP) | MIT | What the life bottle is, by the game's number: it counts 23, and so do we. Which level each skill point is in, and what opens each way |
| [darkspyro.net](https://www.darkspyro.net/) | read for facts | How each level is got through, how the bosses fall, and what a skill point asks. In our own words |

Everything on the Map is read from the player's disc as the maps are built, people's names too. Written here are the names of levels, the game's
numbers for them and for a few kinds of things, how many orbs a level has, and what Moneybags asks for; the last two are held against the disc.

### What is known, and how

Each address is found again on the player's own disc, in the routine of the program that uses it for that thing (`disc.test.ts`).

| What | How the game keeps it |
|---|---|
| What the game is doing | One number, 0 to 12: play, talk, someone being looked at, coming back, a pause, leaving, the story's films, flying to the next place, a scene, a load, the credits, the title, the beam between homes |
| The level | Tens for its chapter and ones for the level, and its place in every list. The films are numbered from 70 |
| Spyro | His spot, 16 units to a step of the ground, and which way he faces, 4,096 to a circle from the east, against the clock |
| Lives, Sparx | Sparx is the health: three hits, gold, blue, green and gone |
| Gems | What he has to spend, and what was found in each level |
| Orbs | One count in all, and a bit for each of a level's |
| Talismans | One count in all, and a mark for each level. For a boss the same mark says he is beaten, and in the last world that what the level is about is done |
| Skill points | A mark for each, in one list, beside a list of their names |
| Each thing taken | A bit for every thing of every level, by its number in the level's own list; it is part of the save |
| What Moneybags sells | Its price and whether it is paid, in one list: three moves, bridges, a wall, a submarine, a lift and portals |
| Which levels he has been in | A mark for each |

### What the game counts, and what of it is shown

| The game counts | In all | Shown |
|---|---|---|
| Gems found | 400 in each of 25 levels: 10,000 | In all, by level, and each on the Map; a speedway's 400 are paid for its targets, so none lie there |
| Gems to spend | | Yes |
| Orbs | 64, one to four in 25 levels | In all, by level, each on the Map where it lies or with who gives it |
| Talismans | 14, six in the first world and eight in the second | In all, by level, each with who gives it |
| Moves | 3 | Once their home was seen |
| What else Moneybags sells | 9 | On his pins alone |
| Life bottles | 23 | On the Map |
| Skill points | 16 marks, with their names | In Reference, by level, once he has been there |
| Spirits of beaten foes in a level | | Not yet |
| The per cent of a level | Gems, 200 for an orb, 500 for a talisman | Not shown: it follows from the three above, and is what they were checked by |
| Bosses beaten | 3, in the talismans' list | In Missions and Reference |

## Map

Render is the level itself from above, north up: the fine shape with its own pictures and the light the game lays over them, up to
where the console stops at white. Ceilings, and the undersides of anything, are left out. Outline is the ground
the game would let him stand on, in its own straight edges. What lies over ground he can walk on opens while he is under it.

Pins are gems with their worth, what holds one, boxes with all that flies out of them, orbs, who gives an orb or the talisman, life bottles, Moneybags with
what he asks, portals, the way home at a level's end, whirlwinds, and who else talks. What is taken, given or paid is ticked by the game's own marks.

### What is shared with the first game, and what differs

`plugin/spyro/` draws both: the big file, the pieces, the ground and where he can get to, Outline, the cells
that open, the pictures. What differs is in one place, `formats.ts`:

| | First | Second |
|---|---|---|
| What a face says of itself | Its picture, turn and sides in two words; may be plain colour | One word; every face has a picture |
| See-through | Said by the face | Said by the picture; all are added to what is behind them. A few of the first game's say so too, but stay half and half: seen beside the game's screen, added came no nearer |
| A corner's height | One step | Two steps, or a quarter of one in the low, wide pieces, most of them water |
| Portals | Of any number of corners, one after another | Five corners, in a list |
| What stands there | A type of its own for each worth of gem | One type, with its worth beside it and whether it is kept in mind |

The second game's alone (`plugin/spyro-2/`): who talks and what he gives, boxes whose gems fly out, tolls, orbs and talismans.
For the third game, `formats.ts` gets a third entry; whether its people are told of as here is not looked at.

## Vitals, Inventory, Missions & Reference

The strip along the top has the level with its gems and orbs. Items has the whole game's counts, lives, Sparx, the three moves, and gems, orbs and
talismans by level, of the levels he has been in.

Missions goes through the three worlds in an order in which every way is open when it is sent to, each step with what shuts it: orbs, a move, or gems. A
level is done by the game's own mark, a speedway once it has paid. Side Quests counts what is left in each level he has been in, says whether some of it
waits for a move, and has what Moneybags still sells there. Reference has How to Play, the skill points by the game's own names, and each boss once he is met.

## Caveats

Built from the game's own program and marks, and not yet seen beside the running game. What it can't do is in [Limitations](#limitations).

- **An orb as you get it** (untested): the count and its pin come from the game's own mark, which finished saves have set.
- **A talisman as you get it** (untested): the same.
- **A skill point as you do it** (untested): ticked by the game's own mark for it.
- **A price as you pay it** (untested): Moneybags' pin and his line in Side Quests go by what the game says he is paid.
- **A speedway’s targets as you clear them** (untested): only what they paid is counted.
- **A boss as he falls** (untested): his step is done by the game's own mark.
- **The second home in play** (untested): Autumn Plains is drawn and counted like the other two.

## Limitations

- **Not tracked:** which targets of a speedway are done, only what they paid; and how many foes are still to be beaten for a powerup.
- **Not tracked:** the mark the game sets on 22 things we don't know, none of them set in the finished save we read: 13 in Colossus, 5 in Winter Tundra, 3 in Ocean Speedway and 1 in Skelos Badlands. The 37 boxes and rocks with
  a mark of their own have a pin, ticked by what comes out of them.
- **Not shown:** what lifts or throws him but the whirlwinds, and the powerups.
- **Not shown:** whether a whirlwind blows yet, or the way home is open. Their pins say what each waits for.
- **Not shown:** the foes, Sparx's butterflies, and what stands about for show. Only the levels themselves are drawn.
- **Not shown:** the sky, water that moves, and the few pieces of a level that move or change shape. They are as the level starts.
- **Can be wrong:** where a person stands. Some are in more than one spot in the game's list and only one is there at a time; what they give is pinned at the first.
- **Can be wrong:** an orb that someone gives, and the gems a box throws. The pin is at the person or the box, not where the work for it is.
- **Can be wrong:** a hill or a roof opens by how high he is, all of that height at once, not only the part over him.
- **Can be wrong:** Outline leaves out a ledge with nothing on it that he reaches only by a glide.
- **Can be wrong:** a floor in very strong light shows less of its picture than in the game. Of the four speedways one was seen beside the game; the sea of the others may be lighter there.
- **Not supported:** the European and Japanese releases, and the remake.

## Verification

- **The program** (2026-12-31): every address in the routine that uses it, on the disc (`disc.test.ts`).
- **Every level** (2026-12-31): gems, orbs and talismans on the Map against the game's own lists, all 29 equal; gems that lie about are over ground that is drawn, but for
  one on a steep bank under water; he starts on a drawn face in every level he walks in.
- **The console's core alone, with no app** (2026-12-31): a new game to play in Glimmer, and a shared save (MemCard-Pro-Packs, sha1
  `e4ed87784f2688e7d5f8121f16d56f770cf14c52`; its note says 100 per cent and the game says 4) loaded into Colossus. The game's guidebook against what is read: 311 gems, 5 lives, 3 orbs, 2 of
  400 here; its per cent of three levels, 27, 78 and 1, are what our gems, orbs and talismans of them make. A gem walked over set one mark and its pin alone, and the counts rose by its 2.
  The ticked gem pins of three levels add up to 132, 277 and 2, the game's own numbers. The Map's shape seen from the game's own camera lies on its screen, dot for dot, at four spots.
- **Shared saves of finished games** (2026-12-31), from the archive.org item `game-faqs-saves-2024-09-05`, folder `ps/198753-spyro-2-riptos-rage/`. File 26 (its card is sha1
  `6331498d88ce15324ff7c08bef62460efab30e51`): each of the 2,496 pins that can be ticked is, all 16 skill points and every level are done, and Missions and Side Quests have nothing left. Files 18400
  and 25524 leave out one and ten life bottles, and the first one skill point. The names on the game's own page of skill points stand beside the levels given here.
- **A finished game, played on from that save** (2026-12-31, the console's core alone, no input chosen from the screen): the park left from the pause menu; the third home; the last boss, where Sparx is blue, green and gone
  on the screen as 2, 1 and 0 are read, and 28 lives left of 29 on both; and Canyon Speedway through its portal, where he is on the Map where he flies, and its lava has the game's colours. Exit Level out of Colossus leads
  to its portal in Summer Forest.
- **On the gaming PC, read beside its screen** (2026-12-31, headless, the same two shared saves): in Colossus, two gems picked up took 309 to 314 on both, and the pause page's 5 of 400 gems, 3 orbs and 5 lives are
  what is read; Exit Level led to Summer Forest. In the finished save, the park, the third home and their pause pages (10,000 gems, 64 orbs, 29 lives) read right. Three walks up to the last boss missed
  his gate there, so a hit, a lost life and the speedway were seen only on the console's core alone.
- **Not seen:** a talisman, an orb, a skill point or a toll as it is taken or paid, a speedway's targets, how a boss falls, and the second home in play.
