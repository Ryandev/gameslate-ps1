# Suikoden

On the maintainer's list of games to add. A first version, 2026-12-30: read from the disc and from one shared save. Runs on
2026-12-31 showed it beside the game, and it went into the plugin's lists.

- **SUIKO-01** The reader is for the first US release only, and gives a live value only once a run on the game has shown it.
  Each group has had one. One value in them hasn't: the headquarters' level, which no screen of the game writes. It rests on the save's layout and a finished save.
- **SUIKO-02** What is read comes from one place each: the place and its screen or the World Map, the hero's spot and facing,
  who is in the party and how they are, the potch, the time, what is held, the story's marks and who has joined.
- **SUIKO-03** A read that fails gives no state at all, never part of one. Where the running program, the mode, the place or
  a person isn't one the game has, there is no state. While a screen is still being loaded, or he isn't put on it yet, the hero is nowhere on it.
- **SUIKO-04** A screen's Map is the game's own ground, whole, one pixel to one of the game's, neither smoothed nor brightened,
  with what stands on it as the screen opens. A small one is drawn double, so that its edges stay sharp.
- **SUIKO-05** What is held is the bag, the castle's vault, and what everyone who is with the player carries or wears, by the game's
  names. What a slot only remembers isn't held, nor is what somebody has who is gone.
- **SUIKO-06** The 108 Stars are a list with who has joined ticked. Somebody the player hasn't had with them has no name on it,
  nor in the name of a place or a room.
  Somebody gone for good isn't counted.
- **SUIKO-12** Missions lists who can join now, and who waits for something: each a row that says where somebody is and never who, with what
  they want behind Show how. What each waits for is what the game's own script asks, and every Star whom no step of the story brings has a row. There is a row once the place has been come to, the story
  has brought them there, and everyone its words name has been met; it goes when they join, when
  their script won't begin again, and for all once the last march is ordered.
- **SUIKO-13** A place counts as come to by the game's own mark for it, so a save played without Mabel names its places too.
- **SUIKO-14** The story is in Missions and Next, each step the place and what isn't plain there, in our own words. A step is over by a mark the game's
  own scripts set in that place, and by the next step's too where the scripts don't ask for the first. The steps stand in the order the scripts ask. A step and its chapter
  are told once the one before is over; its title names nobody, and its text only who and where the game has named by then, or where it sends the player now.
  It says how to be ready, not what is about to happen, and its picture shows no place as the story is about to change it.
- **SUIKO-15** What the texts name (people, places, things, enemies, orders) is in this release's own words, and an enemy drops or a chest holds what a text says.
- **SUIKO-07** A fight stays where it was begun, on the World Map too, and the party's health in it is the fight's own.
- **SUIKO-08** The outline is the ground the hero can come to, by the game's own rule for what is in the way.
- **SUIKO-09** Ways out and treasure are what the screen's scripts say. A door is one pin, however many forms the story gives it;
  a treasure is ticked by the mark that takes it away, and says what it held only once taken, or when the player asks.
- **SUIKO-10** The World Map is the game's own ground in its eleven parts, never the map screen the game shows, with a pin where
  each place is gone into.
- **SUIKO-11** A file that isn't laid out as documented stops its own map, with the reason; no map is drawn from a guess.
