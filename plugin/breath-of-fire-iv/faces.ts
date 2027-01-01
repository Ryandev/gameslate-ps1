import type { AssetOutput } from '@mabelguide/sdk';
import { psxIconOutput } from '../psx-tim.js';
import { VRAM } from '../psx-vram.js';
import type { EmiPart } from './emi.js';
import { BOF4_FACE } from './manual-text.js';
import { BOF4_PEOPLE } from './names.js';
import { bof4Vram, cutBof4 } from './textures.js';

/*
 * The face of each person in Who is who, cut from the player's disc: the party's from the menu, in the order of their records, and the
 * others' from the sheet of a map where they talk. A line of the talk begins with the face it is said with and that face's colours, and
 * faces.disc.test.ts holds each of these to who says it. The sheet's layout is documented by bof4-recomp (facts only: README).
 */
export const BOF4_FACES_ASSET = 'faces';
/** A map's file, a face on its sheet, and a row of its colours. */
export interface Bof4Speaker {
    readonly file: string;
    readonly face: number;
    readonly colours: number;
}
const talks = (file: string, face: number, colours: number): Bof4Speaker => ({ file, face, colours });
export const BOF4_SPEAKERS: Readonly<Record<string, Bof4Speaker>> = {
    marlok: talks('S011', 1, 1), elina: talks('D015', 5, 3), tarhn: talks('M042', 0, 0), mami: talks('M030', 0, 0), abbess: talks('M020', 0, 0),
    deis: talks('D134', 1, 1), rasso: talks('D155', 0, 0), zig: talks('M027', 2, 2), yuna: talks('D015', 2, 2),
};
/** The party's own faces; the last of the seven isn't in the Manual. */
const PARTY: readonly string[] = BOF4_PEOPLE.slice(0, 6).map(name => name.toLowerCase());

const FACE = { width: 40, height: 48, left: 8, across: 6 } as const;
export const BOF4_TALK = { sheet: 0x1e08, colours: 0x80037c00 } as const;
export const isBof4Talk = ({ to, isPicture }: Pick<EmiPart, 'to' | 'isPicture'>): boolean => (isPicture ? to >>> 16 === BOF4_TALK.sheet : to === BOF4_TALK.colours);
/** Where the two sheets and their colours come to lie in the console's memory, and where on them the faces begin. */
export const [BOF4_IN_TALK, BOF4_IN_MENU] = [{ page: 960, top: 256, colours: 254 * VRAM.width }, { page: 832, top: 192, colours: 511 * VRAM.width }] as const;
const [ROW_COLOURS, ROWS_ACROSS] = [16, 16];

export function bof4FaceIcon(id: string, video: Uint16Array, sheet: typeof BOF4_IN_TALK | typeof BOF4_IN_MENU, face: number, colours: number): AssetOutput {
    const { width, height, left, across } = FACE;
    const pixels = new Uint8Array(4 * width * height);
    cutBof4({ pixels, width, x: 0, y: 0 }, video, {
        page: sheet.page, left: left + (face % across) * width, top: sheet.top + Math.floor(face / across) * height, width, height,
        colours: sheet.colours + Math.floor(colours / ROWS_ACROSS) * VRAM.width + (colours % ROWS_ACROSS) * ROW_COLOURS,
    });
    return psxIconOutput(`${BOF4_FACE}${id}`, pixels, width, height);
}
export const bof4FaceIcons = (menu: readonly EmiPart[], talkIn: (file: string) => readonly EmiPart[]): AssetOutput[] => {
    const inMenu = bof4Vram(menu, []);
    return [
        ...PARTY.map((id, who) => bof4FaceIcon(id, inMenu, BOF4_IN_MENU, who, who)),
        ...Object.entries(BOF4_SPEAKERS).map(([id, { file, face, colours }]) => bof4FaceIcon(id, bof4Vram(talkIn(file), []), BOF4_IN_TALK, face, colours)),
    ];
};
