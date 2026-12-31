# Spyro 2: Ripto's Rage!

Not in the plugin's lists yet: every level's map comes from the disc and the reader is written and tried on the console's own core, but no
run through the app on the gaming PC has shown it (Limitations). `docs/specs/spyro-2.md` has the criteria.

## Builds & Asset Extraction

| Disc | Build id | What was read here |
|---|---|---|
| US | `SCUS-94425.cdc0917c` | An image of sha1 `b3a28f8c5ec02dfbd1f9bd47adbe1d75186a5d3f`, as listed for this serial. Its `SCUS_944.25` is sha1 `42633ff8cf1b43c49c5fe23d00eca6eb2703828b` and `WAD.WAD` `b4ff28fcff1fcdd13deaea176e0b6bc6090b8318` |

The whole build, 29 parts, takes 4 s outside the app's sandbox (2026-12-31).

### Where it's from

| Source | Licence | What was taken |
|---|---|---|
| [spyro-2](https://github.com/TheMobyCollective/spyro-2) | CC0-1.0 | Rebuilds this very program byte for byte. Where the game keeps things and what their values mean, how a level's file is laid out, and the orders in what people say |
| [S2AP](https://github.com/Uroogla/S2AP) | MIT | What the life bottle is, by the game's number. It counts 23, and so do we |

Everything on the Map is read from the player's disc as the maps are built, people's names too. Written here are the names of levels, the game's
numbers for them and for a few kinds of things, how many orbs a level has, and what Moneybags asks for; the last two are held against the disc.

### What is known, and how

Each address is found again on the player's own disc, in the routine of the program that uses it for that thing (`disc.test.ts`).

| What | How the game keeps it |
|---|---|
| What the game is doing | One number, 0 to 12: play, talk, someone being looked at, coming back, a pause, leaving, the story's films, arriving, a scene, a load, the credits, the title, the beam between homes |
| The level | Tens for its chapter and ones for the level, and its place in every list. The films are numbered from 70 |
| Spyro | His spot, 16 units to a step of the ground, and which way he faces, 4,096 to a circle from the east, against the clock |
| Lives, Sparx | Sparx is the health: three hits, gold, blue, green and gone |
| Gems | What he has to spend, and what was found in each level |
| Orbs | One count in all, and a bit for each of a level's |
| Talismans | One count in all, and a mark for each level. For a boss the same mark says he is beaten |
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
| Skill points | 16 marks | Not yet: found in the program, not proved |
| Spirits of beaten foes in a level | | Not yet |
| The per cent of a level | Gems, 200 for an orb, 500 for a talisman | Not shown: it follows from the three above, and is what they were checked by |
| Bosses beaten | 3, in the talismans' list | Not yet: for Missions |

## Map

Render is the level itself from above, north up: the fine shape with its own pictures and the light the game lays over them, up to
where the console stops at white. Ceilings, and the undersides of anything, are left out. Outline is the ground
the game would let him stand on, in its own straight edges. What lies over ground he can walk on opens while he is under it.

Pins are gems with their worth, what holds one, boxes with all that flies out of them, orbs, who gives an orb or the talisman, life bottles, Moneybags with
what he asks, portals, and who else talks. All but the last two are ticked by the game's own marks.

### What is shared with the first game, and what differs

`plugin/spyro/` draws both: the big file, the pieces, the ground and where he can get to, Outline, the cells
that open, the pictures. What differs is in one place, `formats.ts`:

| | First | Second |
|---|---|---|
| What a face says of itself | Its picture, turn and sides in two words; may be plain colour | One word; every face has a picture |
| See-through | Said by the face | Said by the picture; all are added to what is behind them |
| A corner's height | One step | Two steps, or a quarter of one in the low, wide pieces, most of them water |
| Portals | Of any number of corners, one after another | Five corners, in a list |
| What stands there | A type of its own for each worth of gem | One type, with its worth beside it and whether it is kept in mind |

The second game's alone (`plugin/spyro-2/`): who talks and what he gives, boxes whose gems fly out, tolls, orbs and talismans.
For the third game, `formats.ts` gets a third entry; whether its people are told of as here is not looked at.

## Vitals, Inventory, Missions & Reference

The strip along the top has the level with its gems and orbs. Items has the whole game's counts, lives, Sparx, the three moves, and gems, orbs and
talismans by level, of the levels he has been in. Missions, Next and Reference are for round two.

### One short run on the PC

With the shared save below, silent, pictures beside what is read:

- the disc's id; the title and what it plays by itself; a load; a pause; the guidebook; someone talking; a film between levels;
- a home: his spot against a landmark, facing north, east, south and west; the counts against the guidebook, level by level;
- a gem, a box whose gems fly out, a life bottle and an orb taken: each pin ticked, the counts up;
- Moneybags paid once: his pin ticked, the gems to spend down;
- one hit taken and one butterfly eaten: Sparx down and up; a life lost;
- a way under a roof: it opens over him and closes behind him;
- a speedway: his spot, and how its sea looks beside the Map's.

## Limitations

- **Not tracked:** which targets of a speedway are done, and the skill points.
- **Not shown:** the ways back out of a level, whirlwinds and what only lifts him.
- **Not shown:** the foes, Sparx's butterflies, and what stands about for show. Only the levels themselves are drawn.
- **Not shown:** the sky, water that moves, and the few pieces of a level that move or change shape. They are as the level starts.
- **Can be wrong:** where a person stands. Some are in more than one spot in the game's list and only one is there at a time; what they give is pinned at the first.
- **Can be wrong:** an orb that someone gives, and the gems a box throws. The pin is at the person or the box, not where the work for it is.
- **Can be wrong:** a hill or a roof opens by how high he is, all of that height at once, not only the part over him.
- **Can be wrong:** Outline leaves out a ledge with nothing on it that he reaches only by a glide.
- **Can be wrong:** a floor in very strong light shows less of its picture than in the game, and a speedway's sea is darker than it may be there.
- **Not supported:** the European and Japanese releases, and the remake.

## Verification

- **The program** (2026-12-31): every address in the routine that uses it, on the disc (`disc.test.ts`).
- **Every level** (2026-12-31): gems, orbs and talismans on the Map against the game's own lists, all 29 equal; gems that lie about are over ground that is drawn, but for
  one on a steep bank under water; he starts on a drawn face in every level he walks in.
- **The console's core alone, with no app** (2026-12-31): a new game to play in Glimmer, and a shared save (MemCard-Pro-Packs, sha1
  `e4ed87784f2688e7d5f8121f16d56f770cf14c52`; its note says 100 per cent and the game says 4) loaded into Colossus. The game's guidebook against what is read: 311 gems, 5 lives, 3 orbs, 2 of
  400 here; its per cent of three levels, 27, 78 and 1, are what our gems, orbs and talismans of them make. A gem walked over set one mark and its pin alone, and the counts rose by its 2.
  The ticked gem pins of three levels add up to 132, 277 and 2, the game's own numbers. The Map's shape seen from the game's own camera lies on its screen, dot for dot, at four spots.
- **Not seen:** the app on a running game, a talisman, an orb or a toll as it is taken, a hit, a boss, a speedway, the homes after the first.
