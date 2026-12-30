# Silent Hill

Asked by the maintainer on 2026-12-29 (Silent Hill is the next game). What was seen on the running game, and what
wasn't, is in the game's README, under Verification.

- **SH1-01** The game attaches only to a build whose disc has been read, and names it by its serial, its program and its
  sha1. With one pinned it is in the plugin's list of games, its sources and its packs; with none it is in none of them.
  The published dump is taken as well as the maintainer's copy: every file on the two is the same (#16, 2026-12-29).
- **SH1-02** A value no run on the game has shown stays out of the state. On the title screen, in a demo and while a
  saved game loads, no place, thing or story of the last save is given. A door loads by the same state of the game as a save does, and isn't one: what the
  game did before it tells them apart.
- **SH1-03** A read of the game's memory that fails, or that the game changed half-way, gives no state at all, never
  part of one. So does a map the game hasn't got.
- **SH1-04** Harry is where the game has him now, not where he last saved, on the floor of the paper map the game itself opens there. While a door loads he has no place on
  the Map, and what he carries and has done stays.
- **SH1-05** His health is the number now, out of 100, rounded up so that it never says 0 while he stands. The gun
  in hand shows the rounds in it and those to spare; a weapon that fires none shows no rounds.
- **SH1-06** Items draws only what is held, by name. An item number without a name is left out. Whether the light and the
  radio are on is said only once he has them.
- **SH1-07** A paper map counts as held once any sheet of that place is picked up.
- **SH1-08** The story is read only from marks the decompilation names. None is guessed. A mark without a name may be read only when exactly one
  routine sets it, and this list says which: 530, set by `MapEvent_KeyOfOphielUse` (`src/maps/map7_s01/map7_s01_2.c`) as it takes the key away. A step that ends
  with a key in hand is over by the key, and once it is used by the mark of its use.
- **SH1-09** The living creatures about are counted, and called nothing but "creature": people aren't counted, nor is
  a beaten one.
- **SH1-10** Nobody is named before the player meets them, no monster, boss, place or chapter to come is named, and nothing
  says how the story can end. A chapter, its puzzles and its fight appear when the player gets there, and a step
  once the last one before it that has to be done is over; who is in
  a fight is said only in what the player opens; the endings open by the player's own Reveal and nothing else.
- **SH1-11** The walkthrough's notes on what shows a step is over, and its spoilers, are never on a page.
- **SH1-12** A puzzle's answer is only in its entry in the Manual, after a nudge, and never in a step. What can be lost
  for good is said in the step before it is lost.
- **SH1-13** A step is ticked by what the save shows, and the next one is where the story is. A thing found out of turn
  ticks its own step only. What was skipped is left behind once it can't be had. A step nothing in the save shows
  says it isn't tracked, and where the story isn't read no step is called undone. Whatever the text says can be left or missed
  holds no later step shut, and Next never goes back to it once it can't be had. The pipe in the alley is left behind as soon as the story goes on.
- **SH1-14** Nothing of the step that is next is ever hidden, and a key is named only from the chapter that tells of it.
- **SH1-15** Each row of How to Play is drawn on the buttons its words name.
- **SH1-16** A place's name is in no list of places until the player has been there.
- **SH1-17** Each place has the game's own paper maps of it beside its world (SH1-32), and all the floors of a place are built together. What is shown while they are built
  names no place. Every sheet a door of the game leaves a place on is one of its own, or the same sheet of paper by its other number; no two sheets of a place are the same paper.
- **SH1-18** A sheet is drawn, and listed, only once the player has picked it up.
- **SH1-19** The sheet is drawn whole, as the game has it, with each of the red pen's marks on it once the game has drawn it, at every spoiler level: by the mark's own
  flag, so a door is never both scribbled out and open by our doing, where the game puts it and in its colours, cut off at the paper's edge. A mark whose flag is off, or wasn't read, is
  drawn at no level, and none is drawn, or told of, on a sheet he hasn't got.
- **SH1-20** On the Map Harry is in metres, where he stands, whether he has the sheet or not. He is on the place's own floor whichever number the game has its sheet by, and
  nowhere while the game shows another place's.
- **SH1-21** What an event of the game sets, asks for or leads to, and where, is read from the disc's own map files, within
  fixed bounds. A file that isn't a map's, or whose lists point outside it or never end, stops the build of the maps: nothing is made up from it.
- **SH1-22** The sheet a room is on is the one the doors that lead to it carry. A room no door settles, or that two sheets
  could have, is on none.
- **SH1-23** A step's mark on the Map is where the disc has the event that ends it: the thing picked up, the place a key is used, or the door
  to where the step goes, put on its floor as the squares of the world are (SH1-28). No place is written in the plugin. If the events
  of a step are not at one spot of one sheet, the build stops. A step no event settles has no mark.
- **SH1-24** A mark is on the Map only while its step is next, only on a sheet the player has, and one at a time: a step with several
  things to do has the mark at the first that isn't done.
- **SH1-25** A mark says its step's title and nothing more.
- **SH1-26** What the pages wait for is worked out once as the plugin loads, not once for every step or thing that asks: the
  app switches off a plugin that takes over 3 seconds to load.
- **SH1-27** The game's own world is read from the player's disc: its squares of 40 m, their pieces, what each face wears, the floors
  and the walls. Which squares a map is made of is what the map's own file says. A file that isn't one of these, or a number in one that leads
  nowhere, stops the build.
- **SH1-28** Each square is put where the game's own arrow has it on the paper map, turned as the arrow is there. One the
  game has no number for is put where the door to it is, and what he walks on into from there goes with it. Rooms no door ties to the street are put on the one spot
  the game has for them. A square nothing leads to has no place. The disc's build and the running game work it out alike,
  and where two of a place's maps have one square in two spots, it is drawn where the map that brings him to it has it.
- **SH1-29** The Map is the place itself, from above: every face of the game's world that is seen from above, where it lies, in the game's own pixels and
  colours, with nothing smoothed, brightened or made up. It is framed by what is in it, the floors of one building alike. Between the streets, where the game has nothing, is plain grey, but in the changed towns nothing at all, and a chasm stays dark.
  A room is drawn on every floor the game's doors can have him on in it, as a lift is. Where two faces of a floor lie in one plane, one is
  always seen whole over the other, however the Map is turned: that of a yard he is in; then that of the room whose floor he can walk on there, the bigger of two such. In one room, and of two
  others, what is painted to be seen through is on top, as the lines on a road are, and then the smaller face; the squares of a street are one room. Neither is
  left out, so a room shown alone has no hole.
- **SH1-30** Until he has the sheet a floor shows only where Harry is: the room, or in the streets the squares next to his. With the sheet it is all there. A yard or a house behind the
  streets is drawn only while he is in it, at every spoiler level. While a door loads, the Map stays where he was. The game keeps no record of the rooms he has been in, and
  the app makes none.
- **SH1-31** The Outline is drawn from what the game lets him walk on: the ground he can reach from a door, its slopes, the things that stand on it and the walls round it. He goes through no slit he
  wouldn't fit, and where the game draws nothing there is no ground. A floor that runs on past its square's edge goes as far as the edge. Indoors, what lies clear of every room
  with a door or an event in it, there for a scene, isn't drawn in either view. A lamp post or a tree in the streets is left out.
- **SH1-32** A place has its paper map beside its world, as one floor called "Paper map" however many sheets it has, or one for each way they lie. It shows the sheet of the floor he is on, or was last on, with
  the red marks, once he has that sheet, and is never the floor the Map opens by itself. It lies flat enough, marks and all, for the app to draw it on a device without 3D graphics.
- **SH1-33** Rooms with no plan on paper are shown by the room Harry is in and those a door away, whatever may be shown. Where the doors lead where they can't, his room is in the middle
  and each next one is put on through its door the way he goes, once for every room it is beside; one that would lie on another is left out. Grounds with no paper map lie as on the disc. The amusement park
  and the changed resort are drawn as their Outline only: from above their own pixels can't be read. A building of a place has the place's name on its tab, or "Indoors" where it has none.
