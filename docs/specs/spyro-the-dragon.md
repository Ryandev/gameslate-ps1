# Spyro the Dragon

Asked by the maintainer on 2026-12-31: support for the US release, with the second and third game to follow on the same work. Round
one is offline: the reader, found in the disc's own program, and the Map of every level from the player's own disc. What is known, and
from where, is in the game's README.

What the engine's games share (`plugin/spyro/`):

- **SPYRO-01** A level is read from the disc's one big file: its pictures, its world and what stands in it. A slot that is empty, or a
  part that is cut short, is refused, never half read.
- **SPYRO-02** The faces are the near ones, with the colour at each corner, their picture and how it lies on them, and which side of
  them the game draws.
- **SPYRO-03** The ground is what the game holds him up with. Water and whatever else hurts is told apart.
- **SPYRO-04** A picture is put together from its four sharp quarters, each turned as it lies, dot for dot.
- **SPYRO-05** What stands in a level is read in the game's own order, which is what it marks things as taken by.
- **SPYRO-06** A portal is where the disc has it, and leads where the disc says.
- **SPYRO-07** Render is the level itself from above, north up: its faces with their pictures and the game's light on them, none
  smoothed. Ceilings and undersides, which the game doesn't draw from there either, are left out.
- **SPYRO-08** A roof, a bridge or a hill over ground he can walk on opens while he is under it. From another level all of it is there.
- **SPYRO-09** Outline is the ground he can walk on and a line where it ends, in the ground's own straight edges. Ground with no way to
  it isn't drawn.
- **SPYRO-10** A level he flies through has all of its ground, and nothing in it opens.
- **SPYRO-11** The second game's level is read by the same code: its faces, ground, portals and things, each from where that game has it.
- **SPYRO-12** A piece's heights count as its game has them: in the second, by two steps, or by a quarter of one in the pieces that say so.
- **SPYRO-13** A see-through picture that the game adds to what is behind it hides as little as it is dark; one it lays half and half hides half. In the first game all are half and half.
- **SPYRO-14** With a reach given, the ground's heights are handed over with the outline, by the piece they are in, and the app shades the ground by them. Without one the outline is as it was.
- **SPYRO-15** In the first game each kind of thing has its shape read from the level's file: the frame and the faces the game would draw, with their pictures and light. What the
  game hides isn't drawn, nor is a flat sign that turns to who looks; of a face that is added to what is behind it only the bright dots are.
- **SPYRO-16** Armour shines as the game has it: by the picture of light of that level, laid round or from above as the thing says.

Spyro the Dragon's own (`plugin/spyro-the-dragon/`):

- **SPYRO1-01** The Map has him where the game has him, facing as he does. Lives, Sparx, treasure, dragons, eggs and the key are the game's own.
- **SPYRO1-02** Items says what is found of what there is in each level he has been in, and names no level he hasn't. The strip along the top says it
  of the level he is in, and the chat is told the same.
- **SPYRO1-03** Each thing taken is known by the game's own mark for it, which it keeps in the save.
- **SPYRO1-04** Play, a pause, a load, a dragon talking and the Game Over are told apart. The title, and what the game plays by itself
  there, show nothing of the last game.
- **SPYRO1-05** A read of the game's memory that fails, that a frame goes by in, or that has no level the game knows gives no state at all.
- **SPYRO1-06** One release is read, the US one, and the plugin offers it. Two copies of the disc are taken: the listed one, and ours, which differs from it only in one
  sector's repair codes.
- **SPYRO1-07** Every gem is a pin with what it is worth, ticked by the game's own mark for that gem.
- **SPYRO1-08** Treasure in a chest, or carried by something, is one pin with what holds it, ticked once all of it is taken.
- **SPYRO1-09** Dragons, egg thieves, extra lives, whirlwinds, ways back and a flight's targets are pins. What gives him nothing isn't.
- **SPYRO1-10** A key is ticked while he holds it or has used it, in its own level alone, for the game forgets it as he leaves.
- **SPYRO1-11** A balloonist's pin says what he wants before he flies on.
- **SPYRO1-12** The one statue in the last home that frees two dragons is ticked at the second.
- **SPYRO1-13** A portal is a pin that opens the level it leads to.
- **SPYRO1-14** Every number read has a label, the pages give nothing away, and the look is no other game's here.
- **SPYRO1-15** The maps are built level by level, and what is shown meanwhile names none. With the wrong file chosen, it says which one to choose.
- **SPYRO1-16** Every address is one the program on the player's disc uses for that very thing.
- **SPYRO1-17** The treasure, dragons and eggs on the Map of a level add up to the game's own count for it, in every level.
- **SPYRO1-18** What is there to take lies on ground that is drawn, but for what flies, and no pin is off the Map.
- **SPYRO1-19** The faces drawn and the ground he stands on are one place: he starts on a face in every level he walks in.

Round two (asked by the lead, 2026-12-31): Missions, Reference and what is left.

- **SPYRO1-20** A level counts as got through once he came home from it by its whirlwind, or has all of it; a flight once it has paid; a boss once
  he is beaten. Each by the game's own mark. The two levels that open the last world's gates count by the whirlwind alone, as the gates do.
- **SPYRO1-21** Missions goes from world to world in the game's order: the levels, the boss, the flight, and the balloonist with what he wants. Where the price is treasure the flight stands before the boss (SPYRO1-25). Each step
  names where its way starts, says what shuts that way on a first visit, and shows it on the Map. The last world ends with the boss, and what only a full count opens comes after, on its own.
- **SPYRO1-22** A new game is told of no world it hasn't been to: no name of one, nor of a level or a boss in it, is in anything shown.
- **SPYRO1-23** Side Quests has a quest for every level: all of its treasure, dragons and eggs, or all four kinds of a flight's targets, each part ticked by the game's
  own count against its own number of what there is. It says where the level's portal is and shows it on the Map, and is told once the level is. Where he stands,
  it says what is left there and what the balloonist still wants.
- **SPYRO1-24** Reference has the buttons, Sparx's colours, what a gem is worth, chests, and what a flight asks. Enemies and bosses are in one list
  (SPYRO1-36), and in no other section.

Round three (asked by the lead, 2026-12-31): towards four stars.

- **SPYRO1-25** A level holds Next only while the balloonist's price isn't met. With it met Next is to fly on, and what was left behind stands in Side Quests.
  With it unmet and this world's levels done, Next leads to each place that still holds what is asked, here first and then from the first world on, with its portal,
  until there is enough; a flight that holds none of it isn't waited for, and stands after those, while one that pays what is asked stands before the boss. Coming back to an earlier world never moves Next back.
- **SPYRO1-26** Reference has how it all began, the story so far and who is who. A world's part of the story and a boss come once he has been there; only the one
  who started it all, whom the opening names, is there from the first.
- **SPYRO1-27** Reference says what each count on the screen is, of this level or of the whole game as the game draws it, and what Sparx's colours mean.
- **SPYRO1-28** The enemies can be picked by world, once he has been there, and by who is a boss: eight choices at the
  most, All among them. The list opens on the world he is in.
- **SPYRO1-29** Each boss has a pin with his name in his own level, and its card says how he is beaten. Before that level is entered he is named nowhere.
- **SPYRO1-30** Every kind of enemy that carries treasure has a name, in our own words since the game gives none, and its card on the Map says how to beat it. Two kinds that only run from him with it have none. The bats carry none, and have a name too. The pin of what it carries is named for the treasure, not for the enemy.
- **SPYRO1-31** The enemies are on the Map where they are now and face the way they do, from the game's own list of what is about. One that is beaten or gone isn't, nor one the game doesn't draw yet.
  A boss is one mark: the first world's is two things that hand over at the second hit, and he is over at the last hit alone.
  While a level loads there are none.
- **SPYRO1-32** Every level has its ground as a picture, as an outline and in 3D, and Outline is shaded by how high the ground is.
- **SPYRO1-33** The game's README says under Caveats what no screen has shown yet.
- **SPYRO1-34** Every dragon and every egg has a row, by level, that is crossed off by the game's own mark and opens the Map on its pin. A level's rows are named once
  he has been there.
- **SPYRO1-35** The chat has questions of the game's own, each where it fits: how to beat a boss still unbeaten in his level, what the balloonist wants in a home he hasn't flown on from, what beats
  the enemies of the level, and what is left there. What is sent with one holds what answers it.

Round four (asked by the lead for the maintainer, 2027-01-02): the enemies' own pictures.

- **SPYRO1-36** Reference has a list of the enemies and bosses, each with its picture, where it is and how it is beaten. One is named, and its picture
  shown, once he has been in a level it is in. The game keeps no note of who was met, so nobody is ticked. A card names the level of one that is in no other; of one in several it
  names their world, and says there is more than one, for some may be still to come.
- **SPYRO1-37** An enemy's mark on the Map is its own picture, and so is a boss's, on his pin and as he moves. A portal that bears a boss's name has neither his picture nor his card.
- **SPYRO1-38** The pictures are drawn on the player's PC from the shapes on the disc, each from the first level the enemy is in, standing as the level starts it. One that starts asleep, lying
  or out of sight is drawn in another of its own moves. Kinds of one name share one picture. Where the game has one figure for several kinds, their pictures are alike.
