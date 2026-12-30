# Xenogears

What the maintainer's Ref trial (2026-12-21) asked of the pack, after Vagrant Story's, Chrono
Trigger's and Legend of Mana's: Ref read like the manuals that used to come with games.

- **XG-01** Ref keeps the pack's own sections (Deathblows, Gear tuning, the Omnigears, the
  missables), then reads like the game's manual, in its order: Backstory, The Story So Far,
  Characters and How to Play, in our own words from three sources or more (the US manual,
  BradyGames' guide, the English and Japanese Wikipedia), each person with a one-line summary.
  Nothing in it is titled by one of the disc's chapter titles (the save screen's text), and it
  quotes none of three words or more. (2026-12-22, the lead's brief)
- **XG-02** The Story So Far tells both discs in seventeen parts, each from the first chapter that comes
  after everything it tells (the pack's scenario value, grouped into the disc's 68 chapters; one
  monotonic value, so a part's gate holds every earlier one). Each part opens by itself at its chapter; before that, or
  while the value isn't read, it is drawn as the spoiler level says (a "?" at level 2, nothing at
  level 1). No text shown at a chapter of a playthrough tells a turn that chapter hasn't reached.
  Disc 2's turns are in its own six parts and nowhere else, and how the game ends isn't told: the
  last chapter starts before the last dungeon. (Disc 2: 2026-12-29, the lead's brief)
- **XG-03** Characters are Fei and Citan from the start, at the depth of the manual and the
  opening (nothing of Citan's birthplace); each other person once the save has reached the
  chapter after their first scene.
- **XG-04** How to Play gives the PlayStation's buttons as the US manual's control pages set
  them, read by eye: a face button only where a second source (BradyGames' guide, our own boot
  recipe) uses it for the same act. The strong blow (Square) and ending a turn (Circle), which
  only the manual names, are left out and named in the README. Shown from the start, it names
  no one met later.
- **XG-05** No string the pack draws (walkthrough steps, the heroes' and Gears' details, chips,
  the manual itself, the status strip and the AI's state summary) tells what only the
  story's Disc 2 parts may: who Fei, Elly, Grahf and Wiseman were before, what Citan does for Solaris, what Id is.
- **XG-06** A tap on Deathblows Learned opens every Deathblow by the fighter who learns it, ticked
  by the save's own bits, each named once that fighter has joined. (2026-12-23, the lead's brief;
  design rule 12)
- **XG-07** The World Map shows where the party stands and faces, on foot and in a Gear, and
  stays up in a battle there; a loaded save shows its room on the map as a New Game does.
- **XG-08** Only what gives an item or money is pinned as treasure (not the light-blue cubes that share a chest's script, nor
  a counter whose prize is picked as you talk).
- **XG-09** A chest's pin ticks as the game opens the chest, and stays ticked: by the one bit in the save that chest's own
  script sets, read off the player's disc. (2026-12-24, the lead's brief)
- **XG-10** A pin says "Chest" only where the disc has a treasure chest. Whoever or whatever else gives something is a
  "Gift". A chest the game keeps no single bit for never ticks, and neither does a gift XG-12's rule finds none
  for. (2026-12-24)
- **XG-11** Each of Characters' people has the game's own picture of them: the seven who join the party the Status
  portrait their Hangar card shows (one person, one picture), the six others the portrait their dialogue box draws,
  built from the player's disc and never committed. The picture is the entry's own `icon`, so it waits where the entry
  waits. (2026-12-24, the maintainer: no pictures of the characters, enemies or bosses in Ref)
- **XG-12** The pin of a person, creature or spot that gives once ticks as they give, and stays ticked: by the one bit their
  own script keeps the gift back on and sets as it gives, which nothing else in the field touches. Where no bit, or more
  than one, passes, it never ticks: a wrong tick is worse than none. (2026-12-24, mabelguide-ps1#7)
- **XG-13** A field's script is read op by op as the game steps through it, so no chest, gift, doorway or Memory Cube is missed or made
  up by reading from the middle of one. (2026-12-24, found on the way to XG-12)
- **XG-14** Beside the leader's Level, Items says how much Exp is left to the next one: the menu's own Next LV, falling as
  fights are won, and 0 at level 99, as the game shows it. (2026-12-24, the maintainer: "cannot see when I will level up
  next")
- **XG-15** The pin of a chest or a gift says what it is, never what it holds, which waits
  until it's found: the card then offers its Reveal, and shows it at "Everything" (SPOILERS-19 and 24 in the core). Once found, the
  pin says what was in it. (2026-12-25, the lead's brief: the default level is "What's left, not what it is")
- **XG-16** The World Map's land lies where the game's world has it: whoever walks or rides on land stands on land there.
  (2026-12-25, the lead's brief: the towns' pins stood in the sea)
- **XG-17** A room's map holds only ground someone can stand on, and is framed on it: what only the game's camera is kept
  over isn't drawn. A scene's field with nowhere to stand is drawn whole. (2026-12-25, the lead's brief: grey rings around Lahan, Nortune and the Yggdrasil)
- **XG-18** The Map draws a room with the game's own ground, seen from straight above, from the player's own disc: its
  floor, steps and furniture in the game's textures, raised where it's dark so it can be read. It is the first look, and
  the height-shaded outline stays as a choice, as it was. No line is painted into a picture; it lies exactly where the
  outline does, so the player, the pins and any line drawn over it are on the right spot. A ceiling, a roof or
  anything else more than 100 units over the ground is cut away, but for ground with nothing drawn at its own height (a
  platform whose top lies higher), which shows the lowest thing over it; where floors lie one over the other, the highest is
  drawn. (2026-12-25, the maintainer: "go with 2, just keep outline as an option", then lines over the imagery are for
  a view of their own)
- **XG-19** A picture gives away nothing the outline doesn't: what lies more than 64 units past the outline's ground
  isn't in it, and the little that is there is dark and fades out. It shows the room as it opens: whatever a script
  hides on the way in, or may, is left out, and so is a chest, whose place is its pin's to tell. Where a script picks which piece of
  the ground itself is there, the room has no picture. (2026-12-25, the lead's brief)
- **XG-20** A room the game draws less than half of the ground of (a scene's stage, the sky) has no picture, only its
  outline. Elsewhere, ground the game draws nothing on is left empty. (2026-12-25, the lead's brief)
- **XG-21** A build of the maps starts with the place the player is in, its rooms' pictures too. Then come the other
  places' outlines, then their pictures, and last the icons, the people and the lists. (the core's MAP-51)
- **XG-22** The World Map is drawn with the game's own ground too, as it is when the story begins. (2026-12-25, the lead's brief)
- **XG-23** A room's outline has lines only where a wall, a drop or a ledge is, never along the seams of level
  ground: the Map's Hybrid draws every line of it over the picture. (2026-12-25, found on the sheet for XG-18: the
  walkmesh's triangles covered the picture)
- **XG-24** What Items, Ref and Missions say of where a key item or a signature piece comes from is where the disc's own
  scripts give it, or a shop a guide names. An item the game never gives has no row. (2026-12-28, the lead's brief: shared saves)
- **XG-25** A side quest ticks by the bit the save keeps for it, and stays ticked once its things are traded away. It never
  ticks by holding a thing: what the bag has can come from elsewhere, and can go. (2026-12-28, the lead's brief: shared saves)
- **XG-26** Next names what the save's own chapter is about, and the place it's in: a part of the story already done gives way
  to the next. At every scenario value it is the chapter's own place, but for a short list of chapters, each with its
  reason. (2026-12-28, the lead's brief: shared saves)
- **XG-27** A room is listed under the place its doors open on, and a room whose script moves the story on under the place of
  the chapter it opens or ends: the shop in Nisan and the town under guard are in Nisan, Mahanon's
  wreck in Mahanon, Merkava's core in Merkava. (2026-12-28, the lead's brief: shared saves)
- **XG-28** Ref's own sections and Side Quests name no late place, grown person or changed Gear before the story is there: each
  such entry waits, its section's heading says nothing of it, and what can be missed in Lahan is told from the start.
  (2026-12-29, the pages looked at as a player: "Adult Emeralda" and Disc 2 stood in Ref in the first minutes)
- **XG-29** On the World Map a place the story reaches on Disc 2 is a "?" until the player has been there. (2026-12-29, as XG-28)
- **XG-30** Someone in a room goes by the name the game shows over what they say when talked to, tied to them by the script
  they run then; by "Shopkeeper" or "Someone to talk to" where it shows none or more than one; and a thing or a person with
  nothing to say isn't marked. Never by a number. Someone Ref holds back (XG-28) is named no earlier than Ref names them.
  (2026-12-29, the pages looked at as a player: "NPC #14")
- **XG-31** A room is called what the disc says it is: a shop, a Gear shop, or where a Memory Cube stands. One that opens
  on the World Map has no word of its own: "way out" is a door's, not the room's. The disc has no names for rooms, so the
  floor buttons, which must differ, count the rest from 1 within their place. A door says the place it leads to, or in the
  same place which of those rooms, else "Doorway". One door has one pin, though the story picks between rooms behind it:
  it says the one that has a name, or both of two ("To Mountain Path or World of Xenogears"), and is a "Doorway" for more. So does a spot of the World Map with two ways in.
  The game's own number for a room is never shown. (2026-12-29, as XG-30: "Area 14", "To Area 13")
- **XG-32** On the World Map the Lighthouse and Duneman Isle, late parts of places that open early, are a "?" until the
  story is where Side Quests names them, each with a pin of its own. (2026-12-29, the review of XG-29: both were named from the first minutes)
- **XG-33** Each of the 15 Gears has a picture, drawn from the model the battle loads for it, standing: which model is whose
  comes from the game's own table by Gear slot. It is the Gear's own picture on Items, so it waits where the name does. The
  whips of Brigandier and El-Andvari are left out. (2026-12-29, mabelguide-ps1#9)
- **XG-34** The second copy of Lahan's meadow is in Lahan, so the house by it has a door "Doorway", not "To Golgoda, Point
  Bethlehem & Merkava", and the player there is in Lahan. No room is listed away from the one
  place its doors join it to. (2026-12-29, seen in the website's pictures)
- **XG-35** A door into a place the story reaches an act or more later is a "?" until the story is at that place's first chapter: the
  Mausoleum's from Nisan, the Orphanage's from the Yggdrasil. (2026-12-29, found with XG-34)
- **XG-36** A chapter with two jobs in two places has a step for each, parted at the story value the first one's own room
  sets: the plan in Nortune before the Gear Dock, Nisan's guards before Ft. Jasper, the Captain of the Thames before the last
  gate, and the way back to the Thames after the Ethos H.Q. (2026-12-30, the lead's sweep: Next sent the player to the second place first)
- **XG-37** A key item once had stays ticked in its checklist and in Ref, though it was handed over, used up or sold: by the bit
  its giver or its chest leaves in the save, or by the story value set as its scene ends. The checklist counts what is ticked;
  "Key Items Held" is only what is carried. The Spider and the Dog Food leave no lasting mark, so they tick only while
  carried. (2026-12-30, the lead's brief: the badges unticked as they were traded)
