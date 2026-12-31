# Breath of Fire IV

On the maintainer's list of games to add; not offered yet (2026-12-31). A first version: the first places from the disc, and the reader.

- **BOF4-01** The maps are built from the US release only; another disc, or none, gives nothing and says which one is needed.
- **BOF4-02** What can be walked is worked out by the game's own rules: walls, rails and ledges stop, a stair leads to the floor above or
  below, and a thing that can be stood on counts as ground. Every arrival in these places lies in the room it leads to.
- **BOF4-03** Render is the game's own ground, walls and things from straight above, in their own textures and light. What is higher than a
  head is left out over ground one can walk, and only there.
- **BOF4-04** Outline is the ground one can come to, with its heights, and a line at each wall, rail and ledge.
- **BOF4-05** Each floor of each room is a layer of its own, by the number the state gives, with a pin for each way out.
- **BOF4-06** A file of the disc that isn't one of the game's containers, or ends too soon, is refused.
- **BOF4-07** The reader gives a live value only once a run on the game has shown it, group by group, and the README names the run.
- **BOF4-08** What is read comes from one place each, and nothing is given when a read fails, while a map is loading, or with no game played.
