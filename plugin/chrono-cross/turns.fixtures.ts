/*
 * The turns of the story, each with the chapter (from 1) from which it is safe to tell, or `NG`
 * for those told only once the game has been finished. One list, shared by the playthrough sweep,
 * the whole-pack scan (CC-06) and the walkthrough's (CC-26).
 */
export const NG = 99;
/*
 * Turns, not places: the places (the Temporal Vortex, the Dead Sea, Chronopolis, Terra Tower) are
 * drawn by the missions and the places list from the start, the two worlds are the manual's own
 * premise, and the manual's opening names FATE and the Frozen Flame; what they are is the turn.
 */
export const SWAP = /swap|switch(es|ed)? bodies|\bbody\b|Lynx’s (form|shape)|in Lynx|as Lynx|\bstab/i;
export const TWISTS: ReadonlyArray<readonly [number, RegExp]> = [
    [6, /grave|drown|tomb/i],
    [9, /poison|\bsplit/i],
    [15, SWAP],
    [18, /vanished/i],
    [20, /Garai’s/],
    [21, /Miguel/i],
    [24, /fake Serge|at his side/i],
    [25, /own body|leaves the party/i],
    [26, /FATE|\bcoma\b|research|reunite/],
    /* Starky is a roster name, drawn from the start */
    [27, /\bfly|flies|flying|wake Kid|woken/i],
    [NG, /Time Devourer|Dragon God/i],
];
/* twists with fewer than three sources: never told at all */
export const UNTOLD = /Schala|clone|Belthasar|father|Wazuki|Arbiter|Lavos|interface/i;
