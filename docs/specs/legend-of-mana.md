# Legend of Mana

What the maintainer's Ref trial (2026-12-21) asked of the pack, after Ship of Harkinian's and
Sonic Unleashed's: Ref read like the manuals that used to come with games.

- **LOM-01** Ref keeps the pack's own sections (Land Make, the Mana Spirits, the Lands and the
  mapped places), then reads like the game's manual, in its order: Backstory, The Story So Far,
  Characters and How to Play, in our own words from three sources or more, each person with a
  one-line summary. (2026-12-21, the maintainer's Ref trial)
- **LOM-02** The Story So Far tells the opening at Home from the start, then the three arcs (the
  Jumi, the four friends of Gato, the dragoons) and the final story. Each tale is told once the
  Event it ends on is over, well or badly, and the final story once its own is, or in a save begun again after the ending: until then
  each is drawn as the spoiler level says (a "?" at level 2, nothing at level 1). The always-shown text names no arc's turns.
- **LOM-03** Characters are the people the game's own manual introduces (Li'l Cactus and the
  nine it names as party members), shown from the start, each as who they are, at the depth of the manual's own introduction: no turn of their story.
- **LOM-04** How to Play gives the PlayStation's buttons: only those the US manual names in
  words or that our own runs pressed to the same effect; the moves on the face buttons the
  manual's scan doesn't name legibly are left out and named in the README.
- **LOM-05** A build of the maps starts with the place the player is in, reading only that land's scenes
  (a doorway to another land needs only that land's name). Then come the other lands and the world map, and last the icons
  and the Events' titles (`map-first.test.ts`, `skmap.test.ts`). _(the lead, 2026-12-24, issue #5; the
  core's MAP-51)_
- **LOM-06** Each of Characters' ten people has a picture: the painting of them in the game's own encyclopedia, whole,
  built from the player's disc and never committed. The page a picture comes from is titled with that person's name.
  (2026-12-24, the maintainer: no pictures of the characters, enemies or bosses in Ref)
- **LOM-07** A treasure chest's pin ticks once the player has opened it, and stays ticked until a new game: the asset build
  puts the flag its own script sets into the pin, and the live read watches the saved bytes those flags sit
  in. The game places a chest only while its flag is 0, so an opened one doesn't come back; starting again from a
  cleared save clears the flags, and the pins with them. (2026-12-24, the lead)
- **LOM-08** A chest the game keeps no such flag for has no pin, as it could never tick: one of the two in Madora
  Beach's scene 65, which an Event places. (2026-12-29, the lead; it had a pin until then)
- **LOM-09** A room's floor plan is its own: a map file holds up to four rooms and several scenes share it;
  the doors into a scene name which room it is,
  and for a scene no door leads to, its code where that says. (2026-12-24: every scene drew the first room, 191 of them wrongly)
- **LOM-10** Lands Placed opens the list of the 26 Lands, each ticked as its Artifact is placed. (2026-12-24, the
  lead; design rule 12)
- **LOM-11** Beside the hero's Level, Items says how much EXP is left to the next one, as the Status screen does after its
  arrow ("EXP 300 -> 150"), and 0 at level 99. A bar shows how far through the level the hero is. (2026-12-24,
  the maintainer: "cannot see when I will level up next")
- **LOM-12** In a battle, each monster of the group being fought is a dot with what it has left and its full amount, until it
  falls; it keeps its dot while the game draws an animation in its place. The ones waiting further on have none,
  and none shows until the battle has set its own health.
  (2026-12-25, the maintainer: health bars for every game that can have them; the core's MAP-120)
- **LOM-13** A boss is marked in its fight, and only there: one the game itself marks for its boss panel. (the core's MAP-121)
- **LOM-14** Every room's map is the game's own painting of it, built from the player's disc, as the scene opens:
  its layers in the game's order, its see-through ones mixed in, a distant one spread over the room, on the first
  frame of whatever moves. The outline stays as the other view. (2026-12-25, the lead: draw the scenes as the
  game paints them)
- **LOM-15** The painting, the outline, the pins, the player and the monsters share one place: the game looks at the
  ground at a slant, a pixel up for two steps north or one of height, so the map is drawn that way too, and what
  stands on raised ground is put where it is painted. The arrow points the way the painting shows the player facing.
- **LOM-16** What a scene opens with hidden stays out of its picture: the game shows it later.
- **LOM-17** A room's name is in words, never the code its file goes by: what the room plainly is, or its
  land with a number ("Junkyard, 3"), with the land's name on the Map once, and no two rooms of a land alike. A
  doorway is named after where it leads.
- **LOM-18** The World Map is the game's own painting of Fa'Diel, built from the player's disc: the whole world the
  player picks a part of as the game starts, with the player's pointer on its own cell of the part they picked. The
  grid of cells stays as the other view. No land is drawn on it, placed or not, so none is given away.
  (2026-12-25, the lead: draw the World Map as the game paints it)
- **LOM-19** Someone the game parks far outside a room, to keep them out of a scene, has no dot: past 64 pixels off the
  room's own painting on any side. (2026-12-25, the lead: two people stood far outside Home's Downstairs)
- **LOM-20** An Event is done, going on or failed as the game's own Event List marks it: a circle, no mark, a cross.
  Missions lists the Events that list has and no other, so none is named before the player meets it, nor on the title screen.
  (2026-12-28, the lead: every value compared with shared saves)
- **LOM-21** The Cactus Diaries are the 67 the game's own encyclopedia lists: one for every Event but the final story.
  (2026-12-28, the lead)
- **LOM-22** Weapon Power is the weapon's own, as the game's Equipment page shows it: 9 for a new hero's knife, which read
  20, and 102 in a shared save that read 26. (2026-12-28, the lead)
- **LOM-23** A Land the hero has placed is named wherever the app lists it, also on a device that never watched it being
  visited; one not placed stays back. The story's opening shows from the start. (2026-12-28, the lead)
- **LOM-24** A treasure chest's pin says what the chest gives, an item by its name on the player's disc or an amount of
  Lucre, and keeps it back until the chest is opened, at the spoiler levels that do that. (2026-12-29, mabelguide-ps1#10)
- **LOM-25** A chest has a chest's mark on the Map, as in the other games, and the Map's options can hide chests and
  doorways each by itself. (2026-12-29)
- **LOM-26** A chest is not among the room's people: the game stands it there as it does them, so a person's mark lay on
  the pin of every chest. (2026-12-29, found in the app's pictures)
- **LOM-27** A room's ways out lead to rooms of its own Land, to the World Map, or between the house and the Orchard behind it. The disc's
  marks into other Lands, up to six in a room of Madora Beach, aren't on the Map: a Land is entered from the World Map. A door
  whose script asks the story which way it goes keeps its mark, for the way that is a door: four do, two in the Tower of Leires.
  (2026-12-29, found while checking Xenogears' XG-34: "To SS Buccaneer" stood in Lands reached long before the ship)
- **LOM-28** Someone in a room the game has no name for is a "Person or object", as in Chrono Trigger: the diary on the bedroom's
  post stands in the room as the cactus beside it does, and nothing tells them apart. (2026-12-29, as Chrono Cross' CC-32: it said "NPC")
- **LOM-29** While the game holds the screen black, as it does until a room is loaded, the Map marks nobody in it, nor the player.
  (2026-12-29, found in recorded frames: seven people at one spot of a room not yet drawn)
