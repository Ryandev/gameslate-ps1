# Final Fantasy Tactics

What the maintainer's Ref trial (2026-12-21) asked of the pack, after Vagrant Story's and
Xenogears': Ref read like the manuals that used to come with games.

- **FFT-01** Ref keeps the pack's own sections (the job tree, zodiac compatibility, Brave and
  Faith, the gazetteer), then reads like the game's manual, in its order: Backstory, The Story So
  Far, Characters and How to Play, in our own words from three sources or more (the US manual,
  Prima's and Sybex's guides, the English and Japanese Wikipedia), each person with a one-line
  summary. Nothing in it is titled by one of the game's chapter titles, and it quotes none of
  three words or more. (2026-12-22, the lead's brief)
- **FFT-02** The Story So Far tells Chapters 1 to 4 in twelve parts, each from the pack's story
  value (`storyProgress`, the Missions' own milestones), once the last battle it tells is won, a
  chapter's last part at the next chapter's first value. A state without the value leaves each part
  as the spoiler level says (a "?" at level 2, nothing at level 1). No text shown at a
  step of a playthrough tells a turn that step hasn't reached. Chapter 4's turns are in its own
  five parts and nowhere else. Nothing tells the ending: the game sets its last value as the ending
  starts. (Chapter 4: 2026-12-29, the lead's brief)
- **FFT-03** Characters are those the manual introduces, from the start, at the manual's depth;
  each other person once the save has reached the milestone after their first scene.
- **FFT-04** How to Play gives the PlayStation's buttons as the US manual's controls pages set
  them, read by eye, a button only where a second source names it for the same act; the battle
  grid, turns and CT, jobs and JP, ability slots, Brave and Faith, signs, a fallen unit's count,
  and saving. Shown from the start, it names no one met later.
- **FFT-05** No string the pack draws outside the manual (walkthrough steps, missions and their
  headings, item labels and details, chips, the status strip and the AI's state summary) tells a
  turn of the story: who betrays whom, who dies, who a Zodiac Stone's holder becomes, the church's
  secret, Ramza's name as a heretic, or the ending.
- **FFT-06** Ramza Unlocked Jobs on Items opens a checklist of the 19 jobs a man can be, ticked by
  Ramza's own bits, each saying the job levels it needs; the count's whole is 19, never 20: the
  game bars men from Dancer. With no Ramza in the company it says nothing, never two.
- **FFT-07** Proposition Treasures opens the 27 treasures bar jobs turn up, named from the player's
  disc and ticked by the save's own bits, each saying they come at random; the Sound Novels, drawn
  from the same pool, stay in their own list and say the same.
- **FFT-08** Unexplored Lands opens the 16 lands the same way.
- **FFT-09** Guests with You is a count of the guests in the company now, not of all who ever
  joined, which the save doesn't keep; it opens no list. (2026-12-23, design rule 12)
- **FFT-10** In a battle the player's marker is on their own unit whose turn it is, the one under
  the game's AT mark, a unit on Auto-Battle included, and Ramza is then a dot like the rest; on a
  guest's or an enemy's turn, and between turns, it is on Ramza. The vitals stay Ramza's. A fallen
  enemy's dot goes, and a crystal or chest it leaves takes its tile. (2026-12-24, the lead's brief)
- **FFT-11** Each battlefield pins its Move-Find tiles, read from the player's disc. A tile with
  nothing buried has no pin; of two entries on one tile the first counts, as in the game; a
  battlefield the disc pads with one entry four times has none.
- **FFT-12** A pin is titled "Hidden item" and no more. What is buried there, and the trap on it,
  is kept back until the item is found, the player taps Reveal, or the spoiler level is
  Everything; at "Only what I've found" the pin isn't there until found.
- **FFT-13** A pin is ticked by the save's own found bit for that tile, and by nothing else.
- **FFT-14** On the World Map the Map's arrow is where the game's own marker is, along the road as it walks, and
  faces the way it goes; at rest it faces down the map, as the marker does. While the map loads there is no arrow.
  (2026-12-24, the lead's brief)
- **FFT-15** The World Map and a town's own menu read as playing; the menu, Formation, a shop and the bar as paused.
  (2026-12-24)
- **FFT-16** Each of Characters' people has the portrait the game's unit lists draw of them, built from the player's
  disc and never committed: 22 of 22, each with their earliest face in the story (the cadets Ramza and Delita, the Death
  Corps' Wiegraf), so no picture shows a later turn. Miluda, who has no face of her own on the disc, shows the lady
  Knight the game draws her as. The picture is the entry's own `icon`, so it waits where the entry waits.
  (2026-12-24, the maintainer: no pictures of the characters, enemies or bosses in Ref)
- **FFT-17** Beside Ramza's Level and EXP, Items says how much EXP is left to the next one: every level takes 100, as the
  game counts it, and at level 99 there is none left. A bar shows how far through his level he is. (2026-12-24, the
  maintainer: "cannot see when I will level up next")
- **FFT-18** The Map opens on a battlefield's own ground, seen from straight above in the textures and light of the
  player's disc, raised where it's dark. A roof over a tile a unit can stand on is cut away; one it can stand on is
  drawn. No line is painted in, and it lies exactly where the outline does. (2026-12-25, the lead's brief, after the
  maintainer's Render, Outline and Hybrid, core #529)
- **FFT-19** The black round a room is clear, so the page shows there; a pit or a black floor inside it stays black. A
  strong red is held back, so a carpet doesn't shout. (2026-12-25, the lead's brief)
- **FFT-20** Outline and picture show a battlefield as it starts, whatever order the disc lists its layouts in: map 41
  showed another layout's tiles. (2026-12-25)
- **FFT-21** The Deep Dungeon's floors have the outline only: the game keeps them dark until crystals light them.
  (2026-12-25, the lead's brief)
- **FFT-22** The World Map opens on the game's painted parchment, with no road in it: the roads are lines of the outline.
  (2026-12-25, the lead's brief)
- **FFT-23** The outline is shaded by height (`heights.md`), in the steps the game counts (its "h"), with a line where two
  tiles are a step or more apart, a heavier one at four. A unit is as high as the tile it is on, a bridge or the ground under it.
  (2026-12-25, the lead's brief)
- **FFT-24** A build makes the map of the place the player is in first, its pictures too, then the other outlines, then
  their pictures, a few a part, and last the icons, the portraits and the lists. (2026-12-25; the core's MAP-51)
- **FFT-25** Next names the place the story waits at on the World Map, at every story value, as the game's own scripts
  have it; where a scene plays on leaving a town, the place after it. A mission is ticked by the value its last battle
  sets, never before it is won. (2026-12-28, the lead's brief: "whether Next and the missions are right at each save")
- **FFT-26** Each Zodiac Stone's Where is the place of the event that gives it, and a side quest is ticked by the stone it
  gives: the colliery Aquarius, the temple Cancer. (2026-12-28)
- **FFT-28** On the World Map a place is named once the game's own Move list names it, by the save's bit for it, whether or
  not this device has seen the player there; no other is named before the player goes. (2026-12-28, the lead's brief)
- **FFT-30** On the World Map, the place Next sends the player to has the app's Next mark, at every story value, one
  place at a time; the other places stay as they are. (2026-12-29, the lead's brief: "as a player would")
- **FFT-29** The Formation screen between two battles that run back to back reads as paused, and the black either side of
  it as loading. (2026-12-28, the lead's brief)
- **FFT-31** Each of the 20 jobs has a face, in Ref's job tree and on Ramza's own checklist: the one the game's unit lists draw
  of a man of that job, a woman for the Dancer, built from the player's disc. On the checklist it waits with the job's
  name. (2026-12-29, mabelguide-ps1#9)
- **FFT-27** Before a battle the deployment screen reads as paused, and the black before it, while it loads, as loading.
  (2026-12-28)
