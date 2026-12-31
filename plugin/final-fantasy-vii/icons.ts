import { guard, type AssetOutput } from '@mabelguide/sdk';
import { cropRgba, decodePsxTim, psxIconOutput } from '../psx-tim.js';
import { gunzip } from './gunzip.js';
import { FF7_SCREEN_ICON, ff7ScreenOutput } from './on-screen.js';

/*
 * Small pictures: everyone's face and the ball of a materia, cut from the player's disc (FF7-22), and four drawn
 * here, for what the disc has no picture of (FF7-23). Things carried keep their names in Items: the menu's own
 * sign is one for all items and one for all swords, and would stand where the name does.
 */
const WINDOW_FILE = 'WINDOW.BIN';
/** The packed length, the length unpacked and the kind, before each packed part. */
const PART_HEADER = 6;

/** Where the menu's sheet has the ball, and its row of colours for a green one: found by comparing it with the menu on the screen. */
const BALL = { x: 130, y: 34, size: 8, colours: 4 } as const;

/** The face of each person, by their number, as the disc names its file. */
const FACES = ['CLOUD', 'BARRE', 'TIFA', 'EARITH', 'RED', 'YUFI', 'KETC', 'BINS', 'CIDO', 'PCLOUD', 'PCEFI'] as const;
export const ff7FaceIcon = (person: number): string => `face_${person}`;

export const FF7_PIN_ICONS = { materia: 'ball', item: 'chest', keyItem: 'key', shop: 'stall', rest: 'bed' } as const;

const INKS: Readonly<Record<string, readonly [number, number, number]>> = {
    k: [40, 22, 8],
    g: [255, 200, 40],
    y: [255, 238, 150],
    o: [205, 130, 20],
    a: [255, 128, 32],
    l: [255, 190, 120],
    r: [226, 52, 52],
    w: [255, 255, 255],
    b: [150, 92, 48],
};

/** Our own drawings, a letter for each colour and a dot for none. */
const DRAWN: Readonly<Record<string, readonly string[]>> = {
    [FF7_PIN_ICONS.item]: [
        '................',
        '................',
        '................',
        '...kkkkkkkkkk...',
        '..kyyyyyyyyyyk..',
        '..kggggggggggk..',
        '..kggggggggggk..',
        '..kkkkkwwkkkkk..',
        '..koooowwooook..',
        '..kgggkwwkgggk..',
        '..kggggkkggggk..',
        '..kggggggggggk..',
        '..kooooooooook..',
        '...kkkkkkkkkk...',
        '................',
        '................',
    ],
    [FF7_PIN_ICONS.keyItem]: [
        '................',
        '................',
        '................',
        '................',
        '..kkkk..........',
        '.klllak.........',
        'klakkaakkkkkkkk.',
        'klk..kaaaaaaaaak',
        'kak..kaaaaaaaaak',
        'kaakkaakkkakakk.',
        '.kaaaak..kakak..',
        '..kkkk...kakak..',
        '..........k.k...',
        '................',
        '................',
        '................',
    ],
    [FF7_PIN_ICONS.shop]: [
        '................',
        '................',
        '...kkkkkkkkkk...',
        '..krrwwrrwwrrk..',
        '..krrwwrrwwrrk..',
        '.krrwwwrrwwwrrk.',
        '.krrwwwrrwwwrrk.',
        '..kkkkkkkkkkkk..',
        '...kyyyyyyyyk...',
        '...kyyyyyyyyk...',
        '..kkkkkkkkkkkk..',
        '..kbbbbbbbbbbk..',
        '..kbbbbbbbbbbk..',
        '..kkkkkkkkkkkk..',
        '................',
        '................',
    ],
    [FF7_PIN_ICONS.rest]: [
        '................',
        '................',
        '................',
        '................',
        '.kk.............',
        '.kbk............',
        '.kbkkkk.........',
        '.kbkwwwkkkkkkk..',
        '.kbkwwwkrrrrrrk.',
        '.kbkkkkkrrrrrrk.',
        '.kbwwwwwwwwwwbk.',
        '.kbbbbbbbbbbbbk.',
        '.kbkkkkkkkkkkbk.',
        '.kk..........kk.',
        '................',
        '................',
    ],
};

/** Every picture the pack may ask for. */
export const FF7_ICON_IDS: readonly string[] = [FF7_PIN_ICONS.materia, ...FACES.map((_, person) => ff7FaceIcon(person)), ...Object.keys(DRAWN), FF7_SCREEN_ICON];

/** The first packed part of the menu's file: the sheet with the ball on it. */
function menuSheet(file: Uint8Array): Uint8Array {
    const packed = new DataView(file.buffer, file.byteOffset, file.byteLength).getUint16(0, true);
    guard(packed > 0 && PART_HEADER + packed <= file.length, () => `${WINDOW_FILE} says its first part takes ${packed} of ${file.length} bytes`);
    return gunzip(file.subarray(PART_HEADER, PART_HEADER + packed));
}

function drawn(id: string, rows: readonly string[]): AssetOutput {
    const pixels = rows.flatMap(row => [...row].flatMap(letter => (letter === '.' ? [0, 0, 0, 0] : [...(INKS[letter] ?? []), 0xff])));
    return psxIconOutput(id, Uint8Array.from(pixels), rows.length);
}

export function ff7Icons(file: (name: string) => Uint8Array): AssetOutput[] {
    const sheet = decodePsxTim(menuSheet(file(WINDOW_FILE)), BALL.colours);
    const faces = FACES.map((name, person) => {
        const { pixels, width, height } = decodePsxTim(file(`${name}.TIM`));
        return psxIconOutput(ff7FaceIcon(person), pixels, width, height);
    });
    return [
        psxIconOutput(FF7_PIN_ICONS.materia, cropRgba(sheet.pixels, sheet.width, sheet.height, BALL.x, BALL.y, BALL.size, BALL.size), BALL.size),
        ...faces,
        ...Object.entries(DRAWN).map(([id, rows]) => drawn(id, rows)),
        ff7ScreenOutput(),
    ];
}
