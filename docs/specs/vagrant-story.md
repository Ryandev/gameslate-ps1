# Vagrant Story

What the maintainer's Ref trial (2026-12-21) asked of the pack, after Symphony of the Night's,
Legend of Mana's and the Chronos': Ref read like the manuals that used to come with games.

- **VS-01** Ref keeps the pack's own sections (RISK and affinity, the Leá Monde areas), then reads
  like the game's manual, in its order: Backstory, The Story So Far, Characters and How to Play, in
  our own words from three sources or more (the US manual, BradyGames' guide, the English and
  Japanese Wikipedia), each person with a one-line summary.
  (2026-12-22, the lead's brief)
- **VS-02** The Story So Far tells each part once the save has beaten the first route boss that
  comes after everything the part tells (the pack's `enemyKillFlags` read, seen set in a TAS run);
  until then a part is drawn as the spoiler level says (a "?" at level 2, nothing at level 1). The
  Backstory, shown from the start, stops where the manual's own introduction stops. No text shown
  at a step of a playthrough tells a turn that step hasn't reached: Ashley's false memory,
  Rosencrantz's past and end, the Blood-Sin and Samantha's fate stay with their parts. Nothing
  tells how the last fight ends: the pack can't tell its last form from its first.
- **VS-03** Characters are Ashley, Callo, Sydney, Guildenstern and the duke from the start, at the
  depth of the manual and the opening; each other person once the save has beaten the route boss
  after their first scene.
- **VS-04** How to Play gives the PlayStation's buttons as the US manual's Basic Controls pages set
  them, read by eye, each face button where BradyGames' guide names the same button for the same
  act. Shown from the start, it names no one met later.
- **VS-05** The rest of the pack (mission titles, the pack's own Ref, chips) doesn't tell the
  manual's twists either.
- **VS-06** Grimoire Spells opens the 50 spells the menus list for Ashley, by class, each with where
  its grimoire is (the chest or foe and the room, from the player's disc: every sure
  place, and up to three foes that may drop it unless a chest holds the one copy it takes), ticked by the spell's own learned bit. A spell is
  named once an area that holds its grimoire has been entered.
  (2026-12-23, design rule 12, the lead's brief)
- **VS-07** Break Arts opens the 40 arts by weapon type, each with the foes to defeat with that
  weapon. A type's first art is named once a kill with that weapon has counted, each other once the
  one before it is learned.
- **VS-08** Chain & Defense Arts opens the 28 abilities, the six the story gives told apart from the
  22 the player picks, named once the story has given the first.
- **VS-09** Rooms Visited counts and opens the rooms the game's own percentage counts (361, not every
  room on the disc), by area, each with the rooms or areas its doors lead from, named once the area
  has been entered. The list shows only what's left.
- **VS-10** A build of the maps starts with the area Ashley is in, its rooms' pictures too. Then come the other areas'
  outlines, then their pictures, and last the icons, the people and the lists (`map-first.test.ts`). _(the maintainer, 2026-12-24; the core's MAP-51)_
- **VS-11** Each of Characters' twelve people has a picture, drawn from the player's disc and never committed. The game
  paints no faces, so it's the model the game shows, head to waist, as it stands at rest: Tieger and Neesa side by side
  (so smaller, their legs in the picture), the Duke in his chair, Grissom unhurt (not as he bleeds in his fight). It's the entry's own `icon`, so it waits where the
  entry waits. (2026-12-24, the maintainer: no pictures of the characters, enemies or bosses in Ref)
- **VS-12** A foe in a fight carries what it has left and its full amount, the total the fight ends on (a body part's own
  hit points aren't sent). Whoever isn't fighting carries none: a scene's people and props, whose amounts the game makes
  up. Sydney, who fights at Ashley's side against Grissom, is a person on the Map and has no bar.
  (2026-12-25, the maintainer: health bars for every game that can have them; the core's MAP-120)
- **VS-13** A boss is marked once its fight is on, and not in the scenes around it: the bosses a boss guide lists whose
  kind the disc places in no more than three of the rooms the game counts, and the Minotaur Lord met again in his room.
  An ordinary foe with a boss's name (the game gives it a kind of its own) isn't one, nor is the wounded Wyvern of the
  opening. (the core's MAP-121)
- **VS-14** The Map draws a room with the game's own ground, seen from straight above, from the player's own disc:
  its floor, steps, crates and water in the game's textures and light, the light raised so dark rooms can be read, with
  a soft shadow under every drop. It is the first look, and the height-shaded outline stays as a choice, as it was. No
  line is painted into a picture; it lies exactly where the outline does, so the player, the pins and any
  line drawn over it are on the right spot. (2026-12-25, the maintainer: "go with 2, just keep outline as an option",
  then lines over the imagery are for a view of their own, and "fine go lighter")
- **VS-15** A picture gives away nothing the outline doesn't: what lies more than two cells (half a tile) past the
  outline's ground isn't in it, nor are the marks the game puts on its doors, nor the runes a script brings in later. The little that is past the ground
  is dark, so a room's edge is plain without a line. (2026-12-25, the lead's brief)
- **VS-16** A pit the game leaves black is a dark tint, which reads as a drop: never a hole in the picture.
  (2026-12-25, the lead's brief)
- **VS-17** While the game's menu is open, or any page of it, the app says the game is paused, and keeps the place, the
  keys and every number. (2026-12-28, checked on shared saves)
- **VS-18** Sigils shows only what Ashley has in hand, as the game's own list does: one used up on its door is gone from
  it, and there is no total to reach. A key is never used up. (2026-12-28, checked on shared saves)
- **VS-19** Chests Opened counts the chests of the game being played, not the most any earlier one opened. (2026-12-28, checked on shared saves)
- **VS-20** A boss mission is done once that boss is beaten in the game being played, so New Game+ starts with none
  done; what Ref has told stays told. Each mission names, as the game does, an area the disc puts that boss
  in. (2026-12-28)
- **VS-21** The people and props of a scene who aren't fighting are not foes on the Map, nor is an actor the game gives
  no kind. (2026-12-28)
- **VS-22** The weapon's DP and its full amount are the numbers the game's Equip page shows: a part of a point counts as
  one. (2026-12-28, checked on shared saves)
- **VS-23** The app names an area once the game's own map holds it, in Ref and wherever else it is named, so a save far
  along names its areas on a device that never saw it. (2026-12-28, checked on shared saves)
- **VS-24** Missions says what to do next, from the manor to the last fight, in 19 chapters. A step is done only by what
  the game keeps for the rest of that game (its story's values, a room entered, a fight won, a sigil found, a key held),
  so Next never goes back, never runs ahead and is never empty, also after a sigil is used up on its door or in New
  Game+, which starts the steps again. The last fight's step stays: the game marks its first half won, never its second. (2026-12-28, the
  lead's brief)
- **VS-25** A step's title is the thing to do, in 48 characters at most; its text is one to four short sentences on where to
  go and how, in our own words. (2026-12-28)
- **VS-26** The disc bears the steps out: each value a step waits for is set by the script of the place it sends the player
  to and by no other, never only once a later step's
  own script has run, and each door a step opens is there and wants the key or sigil the step names. (2026-12-28)
- **VS-27** No step or chapter heading names who is met or what is fought, and none names an area, key or later power
  before the step that brings the player to it. (2026-12-28)
- **VS-28** A room goes by the title the disc has for it; one without is a "Workshop" or counted from 1 within its area, and
  a door to one is a "Doorway". One door has one pin, named for the room with a title where it opens on several. The game's own number for a room is never shown. (2026-12-29, as CC-31)
- **VS-29** A door into another area says the area it opens on, read from where the door itself sends the player.
  (2026-12-29, found while checking Xenogears' XG-34: 58 doors said the wrong one, most of them "To Wine Cellar",
  "To Catacombs" or "To Sanctum")
