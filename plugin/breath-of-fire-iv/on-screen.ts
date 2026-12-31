import type { AssetOutput } from '@mabelguide/sdk';
import { psxIconOutput } from '../psx-tim.js';

/*
 * The Manual's picture of a fight's display: our own drawing, in boxes, bars and plain letters, with nothing of the game's in it. Where each
 * part stands is as in the runs of 2026-12-31.
 */
export const BOF4_SCREEN_ASSET = 'fight_screen';
const [WIDTH, HEIGHT, SCALE] = [320, 240, 3];

type Rgb = readonly [number, number, number];
type Box = readonly [x: number, y: number, w: number, h: number];
const [PAPER, EDGE, INK, RED, GREEN, PURPLE, PALE]: readonly [Rgb, Rgb, Rgb, Rgb, Rgb, Rgb, Rgb] = [[186, 178, 142], [92, 78, 56], [52, 44, 34], [196, 92, 84], [92, 196, 104], [132, 84, 176], [240, 236, 220]];

/** Each letter as five rows of three dots, a row to a digit. */
const LETTERS: Readonly<Record<string, string>> = {
    A: '75755', C: '74447', D: '65556', E: '74747', F: '74744', G: '74557', H: '55755', I: '72227', K: '55655', L: '44447', M: '57755', N: '65555', O: '75557', P: '75744', R: '65655',
    S: '74717', T: '72222', U: '55557', W: '55775', 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 6: '74757', 8: '75757',
};

class Drawing {
    readonly pixels = new Uint8Array(WIDTH * HEIGHT * 4);
    box([x, y, w, h]: Box, [r, g, b]: Rgb): void {
        for (let row = y; row < y + h; row++) for (let column = x; column < x + w; column++) this.pixels.set([r, g, b, 0xff], (row * WIDTH + column) * 4);
    }
    window([x, y, w, h]: Box, paper: Rgb = PAPER): void {
        this.box([x, y, w, h], EDGE);
        this.box([x + 2, y + 2, w - 4, h - 4], paper);
    }
    words(said: string, x: number, y: number, colour: Rgb = INK): void {
        for (const [i, letter] of [...said].entries())
            for (const [row, dots] of [...(LETTERS[letter] ?? '')].entries())
                for (const column of [0, 1, 2]) if ((Number(dots) >> (2 - column)) & 1) this.box([x + (i * 4 + column) * 2, y + row * 2, 2, 2], colour);
    }
    bar([x, y, w, h]: Box, full: number, colour: Rgb): void {
        this.box([x, y, w, h], INK);
        this.box([x, y, Math.round(w * full), h], colour);
    }
    figure(x: number, y: number, tall: number, colour: Rgb): void {
        const u = Math.round(tall / 8);
        this.box([x - u, y, 2 * u, 2 * u], colour);
        this.box([x - 2 * u, y + 2 * u, 4 * u, 3 * u], colour);
        this.box([x - 2 * u, y + 5 * u, u, 3 * u], colour);
        this.box([x + u, y + 5 * u, u, 3 * u], colour);
    }
}
/** HP and AP left, as a share: three in front, then those behind. */
const PARTY = [[1, 0.8], [0.6, 1], [0.3, 0.4], [1, 1], [1, 0.7], [0.9, 1]] as const;
const [FIRST, EACH, FRONT] = [22, 46, 3];

function drawFight(): Uint8Array {
    const d = new Drawing();
    d.box([0, 0, WIDTH, HEIGHT], [74, 84, 66]);
    d.box([0, 0, WIDTH, 70], [58, 70, 84]);
    d.figure(58, 78, 72, [120, 78, 92]);
    d.bar([36, 158, 44, 6], 0.7, GREEN);
    d.figure(204, 98, 48, [84, 120, 176]);
    d.figure(244, 112, 48, [176, 150, 84]);
    d.figure(284, 126, 48, [150, 96, 70]);
    d.window([228, 8, 84, 30], INK);
    d.words('SLIME 2', 236, 18, PALE);
    d.window([108, 46, 76, 18]);
    d.words('1ST', 114, 50, RED);
    for (const [i, word] of ['ATTACK', 'SPECIAL', 'ITEM', 'GUARD'].entries()) {
        d.window([108, 68 + i * 19, 68, 18], i === 0 ? RED : PAPER);
        d.words(word, 113, 72 + i * 19, i === 0 ? PALE : INK);
    }
    for (const [i, [hp, ap]] of PARTY.entries()) {
        const x = FIRST + i * EACH;
        const y = i < FRONT ? 186 : 194;
        d.window([x, y, 42, 40]);
        d.words('HP', x + 4, y + 5);
        d.bar([x + 22, y + 7, 16, 6], hp, GREEN);
        d.words('AP', x + 4, y + 23);
        d.bar([x + 22, y + 25, 16, 6], ap, PURPLE);
    }
    return d.pixels;
}
export const bof4ScreenOutput = (): AssetOutput => psxIconOutput(BOF4_SCREEN_ASSET, drawFight(), WIDTH, HEIGHT, SCALE);

const at = (x: number, y: number): { at: [number, number] } => ({ at: [x / WIDTH, y / HEIGHT] });
/** What the Manual says of the picture, each with its place on it: beside the words there, for on a phone a number is as big as a line of them. */
export const BOF4_CALLOUTS = [
    { label: 'Who is against you', ...at(214, 23), text: 'Each kind by its name, and how many of it are left.' },
    { label: 'Whose order it is', ...at(198, 54), text: 'You give everybody an order first, and then the round is fought. Those with more Agility act sooner.' },
    { label: 'Orders', ...at(94, 100), text: 'Special opens magic, skills and whatever else that one can do. Guard keeps somebody safe for the round, and is how they learn a skill an enemy uses on them.' },
    { label: 'The one you point at', ...at(22, 161), text: 'The bar under an enemy is the HP it has left. The Map here shows the same for all of them.' },
    { label: 'Those in front', ...at(91, 173), text: 'Green is HP, purple is AP. Only these three fight and can be hit.' },
    { label: 'Those behind', ...at(228, 181), text: 'They get AP back while they rest. You can change who stands in front during a fight.' },
];
