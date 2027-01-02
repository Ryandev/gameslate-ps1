# Metal Gear Solid (US)

<!-- mabel:game-support:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Metal Gear Solid](README.md) | `SLUS-00594.b8fabd8e` (shared saves), `SLUS-00776.b8fabd8e` (shared saves) | Textured 2D · multi-floor | pan/zoom, 2D rotate | player (heading+room), enemies (dots) | exits, items, POIs, auto-hide, wayfind, notes | items (full)+gear+game icons; missions (main) | ref (3), chips, wayfind UI |

**2 stars: 43%**

Map 9 of 31, Items 5 of 8, Missions 0 of 5, Manual 4 of 14, Chat 1 of 3

Not in this game: Rivals and other players (Nobody races you); Level and experience (Snake has no level; the ID card’s is shown with the items); Side missions (The story is the only mission); Optional bosses (Every fight belongs to the story); Timeline or best results (Nothing in the game happens at a set time)

<!-- mabel:game-support:end -->

The base itself as the Map, the whole story in short steps, and what Snake carries, read live from the US release.
Both discs were run beside it and compared with the game's screen (Verification): on disc 2 the control room, the Blast Furnace and the
Supply Route. **No whole story has been played beside it.** What nobody has seen yet is under Not seen.

## Builds & Asset Extraction

| Disc | Build id | The sha1 of the copy read here |
|---|---|---|
| US disc 1 | `SLUS-00594.b8fabd8e` | `848fcd22794526bfd093030c6d6ae6b632d87e4b`, from `mabel drive sha1` (2026-12-30) |
| US disc 2 | `SLUS-00776.b8fabd8e` | `48be04a1310cb53fb46e2d2865f39ed9be95be9b`, from `mabel drive sha1` (2026-12-30) |

Neither sum was compared with a published one.

Both discs start the same program and hold every place, and either builds the same maps.

### Where it’s from

Decomp search (2026-12-30): FoxdieTeam/mgs_reversing rebuilds the main program of the Japanese *Integral*
(SLPM-86247 to 86249), not the US release. It has no licence: only facts were taken from it (what a number means, the order
of the fields, the formats of the files), never code, tables or text. Its addresses don't fit these discs. Each one
here was found again in the US program, by the routine named beside it in `addresses.ts`, and `addresses.disc.test.ts`
checks it there.

Everything on the Map, pins too, is read from the player's disc as the maps are built. The names of places, weapons and
items are written here, with the game's own ids for them and for its files; positions, counts and texts are not.

Missions and Reference are in our own words. When a step is over, which card a door asks for and where a way leads come
from the disc's scripts.

## Map

Each place is the game's own, seen from above, with the far side up as its camera has it: Render with the game's pictures, Outline
the line round where he can walk. Pins are what the scripts put there at this point of the story, and are ticked by the mark the
game leaves. Guards are on it only while the game's own radar would show them: not while it is jammed or switched off, not in an
alert or the search after it, not in a duct, and never on Hard or Extreme.

A tower has some thirty flights of stairs, listed as five parts: its foot, the lower stairs, the way out halfway, the upper
stairs and the top. Each way out is on the part it opens from. The Map shows the one flight he is on, and the lowest of the part while he is elsewhere.

A room that the story opens more of is drawn as it is by then.

## Vitals, Inventory, Missions & Reference

Life is in the strip along the top, read from where the game itself takes a hit off. Items has what he has now, what is in his hand among it.
While he is held in the Medical Room, and in the last fight, the game takes his things, and so does Items.

Missions is 60 steps. A step the story can go on without, the SOCOM in the truck and the FA-MAS, is ticked only for who has it;
gone past, it stays unticked and Next leaves it behind. The choice that decides the ending says until when it can be made.

Reference has How to Play, the fights, and what each weapon and item is for. Who a fight is with, and the name of anyone met later, wait until the
player is there.

## Limitations

- **Not tracked:** how far a guard sees, and whether he has seen anything.
- **Not shown:** the fight on top of the machine near the end and the drive after it: the first has no ground in the disc's files of it, the second
  is a road that never stands still.
- **Not shown:** the machine in the fight at the Supply Route. The game's radar draws its outline and where it looks; the Map has neither.
- **Not shown:** the lighting. Places are as bright as their pictures.
- **Not shown:** the frequency to call where the player has to find one. The step says where to look.
- **Can be wrong:** a refill in a fight. The game puts one where the screen isn't looking, once he has none left; those pins stay on the Map through the fight.
- **Can be wrong:** a Ration on the first tower's upper stairs. The disc's script puts it where there is no floor, and nobody has looked for it.
- **Can be wrong:** where the PAL key is. Nothing tells a rat has it from it lying in the water, so its step says both.
- **Can be wrong:** a gun he left behind, while the game has all his things: its step has a tick until he gets them back.
- **Can be wrong:** the wall he climbs down is seen from above, so it is a thin strip.
- **Can be wrong:** the black lids the game lays on its walls. Over a way he crawls they are left out; elsewhere they are the colour of the Map's background.
- **Not supported:** other countries' releases, *Integral*, *VR Missions* and the PC release. The training rooms on the title's own list have no map.

## Verification

- **The program** (2026-12-30): all addresses and offsets, on both discs (`addresses.disc.test.ts`).
- **Eight shared memory-card saves** of the US release (2026-12-30; read, never committed): the checksum
  of all eight is right by the layout used here. In every one that has been played, the time the game wrote down is its count of frames
  divided by sixty, to the second. The difficulty, life, weapons, items and card level are what each stage of the story
  can have. Three saves keep a spot he stood on, and all three are on the floor of the right place on the Map.
  They are on five memory cards that were shared on GameFAQs, from the Internet Archive's copy (`ps_savegames.zip` in
  <https://archive.org/details/gamefaqs_savegames>, its folder `Metal Gear Solid/playstation-dexdrive-save-north-america`):
  - `65.gme` (sha1 `9d97d02202f64f254e831f6812fed8960f820676`): three saves, two of them run in the game: the Underground Passage
    and the Supply Route
  - `54.gme` (sha1 `db8de1271620c61d49df95a05e9ca681139d6c9c`): one save, run in the game: the control room
  - `3179.gme` (sha1 `d8eef358aad575b6815aa2e72d5f4664e6030fec`): two saves, only read
  - `1034.gme` (sha1 `247e983f6442ff2663841264717d6e5b6f4193b6`) and `1791.gme` (sha1
    `fc8fd74ed961af8226cb05b48dfd659be1df44ad`): one save each, at the start of a new game, only read
- **The story marks** (2026-12-30): on the six of those saves that have been played, the story's number is where each save
  stands, and every pin's test has an answer. What a pin then says hasn't been seen beside the game.
- **Missions** (2026-12-30): each number that ends a step is set by a script of the disc, and each step's pin is on the disc on
  the side its text says (`guide.disc.test.ts`). On the six played saves Next is the step each stands at.
- **The game running** (2026-12-30, disc 1 on the gaming PC, no screen, pictures beside what was read, twice a second): a
  shared save in the Underground Passage, the same save changed to start in the Tank Hangar and at the Heliport, and a new game to
  the Loading Dock. Right in all of them:
  - the disc's id, the place, his spot and which way he faces as he ran up, right, down and left; the same height crawling;
  - life down to a Game Over, the card's level, the items and rounds in the game's own lists, the key's shape;
  - loading, a scene, a pause, the lists, the codec, an alert;
  - the guards, measured against the dots and the way the cones open on the radar in the Hangar; nobody while the
    radar is jammed by the place or by chaff, shows an alert, or is off by the setting that Hard and Extreme have;
  - a stun grenade taken from the floor set the mark its pin asks.
- **Disc 2 running** (2026-12-30, the same way): two shared saves, in the control room and at the Supply Route, and the first one changed to
  start in the Blast Furnace. Right in all of them:
  - the disc's id, the place and its floor, his spot and the way he faces as he ran down, left, right and up;
  - life at three quarters, and in the fight down hit by hit to a Game Over;
  - the card's level, the PAL key, and the rounds of the eight weapons on the screen in the game's own list;
  - loading, a scene, a pause, the lists, the codec, a radar jammed by the place;
  - two guards on walkways over him, each where the radar has its dot in every picture that shows one, and no guard for the mouse there;
  - Next: the hot key, then the way on, and the machine once its fight is on;
  - a Ration taken as he stood on it: one more in the bag, and the mark its pin asks.

### Not seen

Each is read as the game's program asks it (`addresses.disc.test.ts`), and no run has shown it yet:

- the rest of disc 2: the Cargo Lift, the warehouses, the underground base but for its control room and the walkway outside, the way out and its countdown;
- a tower's stairs, and which flight of them the Map shows;
- the search after an alert;
- a radar switched off by the script, or behind a camera's picture;
- a duct seen through his own eyes;
- anyone on the radar who is not an ordinary guard.

No whole story was played beside it, so when a step of Missions ends rests on the scripts and on where six shared saves stand.
