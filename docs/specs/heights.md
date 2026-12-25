# The Map's ground shaded by height

The look is the core's (`gameslate/docs/specs/map.md`, MAP-65 to MAP-92): ground at the player's height
is always the same mid grey, higher ground is lighter, lower ground darker. _(the maintainer,
2026-12-23, core #291: for "any map outline")_ Here: what these games hand over for it.

- **HEIGHT-01** Every room of Vagrant Story and Chrono Cross, every field of Xenogears, and every battlefield of
  Final Fantasy Tactics (FFT-23) hands over
  its walkable ground with its heights, up being more, in the units of the player's own position.
- **HEIGHT-02** The player's live height is up too, and in the recorded runs it is the height of the
  ground they stand on.
- **HEIGHT-03** A floor that runs over another never covers a player under it: its edges are a line
  over the ground, whichever of the two the player is on. A plain drop gets no such line.
- **HEIGHT-04** What a fill alone told apart keeps a line of its own over the shaded ground: Chrono
  Cross's floors that a script switches, Xenogears' ledges to jump to, and an upper tile of Vagrant
  Story's with no ground of its own.
- **HEIGHT-05** An app or a device that can't shade draws the fills, the grid and the walls as before, with
  those lines and one round the ground added.
- **HEIGHT-06** Vagrant Story's ground slopes where the game slopes it (between cells under half a
  tile apart in height), keeps its ledges sharp, and leaves out walls, pits, blocked tiles and the
  ceiling. A doorway is ground, though the game blocks its tile.
- **HEIGHT-07** A pin is as high as the ground it is on, so the directions' "Higher" and "Lower" are
  right, those of the records that hold no height too. Where such a pin has floors one over
  another at its spot, the one nearest height 0 is taken.
