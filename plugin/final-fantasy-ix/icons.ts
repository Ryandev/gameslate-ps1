import { guard, type AssetOutput } from '@mabelguide/sdk';
import { psx8bppToRgba, psxIconOutput } from '../psx-tim.js';
import { emptyVram, loadVramBlock, putColour, VRAM } from '../psx-vram.js';
import { FF9_PART, readFf9Box } from './archive.js';
import { FF9_ITEM_NAMES } from './names.js';
import { ff9ThingRow } from './things-table.js';

/* Small pictures cut from the player's disc: everyone's face, each thing's own sign in the menu, and the sign of each place gear is worn. */
export const FF9_ICONS_ASSET = 'icons';
/** Both in the folder the whole game shares. */
export const FF9_FACES_FILE = 30;
export const FF9_MENU_FILE = 10010;

const FACE = { width: 32, height: 46, colours: 128 } as const;
const FACE_BYTES = 2 * FACE.colours + FACE.width * FACE.height;
/** Each person's face, in the order of FF9_EVERYONE; the one left out is of a person's later look. */
const FACE_OF = [0, 1, 2, 4, 7, 5, 6, 8, 9, 10, 11, 12] as const;
export const ff9FaceIcon = (person: number): string => `face_${person}`;
export const ff9ThingIcon = (thing: number): string => `item_${thing}`;
export const ff9WornIcon = (place: number): string => `worn_${place}`;

/** The boot program's list of the menu's signs: where each is in video memory, and its first row of colours. */
const SIGNS = { at: 0x800686d0, bytes: 8, things: 0x5c, worn: 0xf9 } as const;
const PLACES_WORN = 5;
const PROGRAM = { head: 0x800, loadsAt: 0x18 } as const;
const TIM_HEAD = 8;

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function faces(file: Uint8Array): AssetOutput[] {
    return FACE_OF.map((nth, person) => {
        const face = file.subarray(FACE_BYTES * nth, FACE_BYTES * (nth + 1));
        guard(face.length === FACE_BYTES, `the file of faces ends before number ${nth}`);
        const colours = new Uint8Array(512);
        colours.set(face.subarray(0, 2 * FACE.colours));
        return psxIconOutput(ff9FaceIcon(person), psx8bppToRgba(face.subarray(2 * FACE.colours), colours, FACE.width, FACE.height), FACE.width, FACE.height);
    });
}

/** The menu's sheets, where the console's video memory has them. */
function menuVideo(file: Uint8Array): Uint16Array {
    const words = emptyVram();
    for (const { bytes } of readFf9Box(file).filter(p => p.kind === FF9_PART.pictures).flatMap(p => p.things)) loadVramBlock(words, bytes, loadVramBlock(words, bytes, TIM_HEAD).end);
    return words;
}

function signsOf(boot: Uint8Array, video: Uint16Array): (sign: number, colours?: number) => { pixels: Uint8Array; width: number; height: number } {
    const view = viewOf(boot);
    const list = SIGNS.at - view.getUint32(PROGRAM.loadsAt, true) + PROGRAM.head;
    return (sign, colours = 0) => {
        const at = list + SIGNS.bytes * sign;
        guard(at + SIGNS.bytes <= boot.length, `the boot program has no sign ${sign}`);
        const [left, top, clut, width, height, page] = [view.getUint8(at), view.getUint8(at + 1), view.getUint16(at + 2, true), view.getUint8(at + 4), view.getUint8(at + 5), view.getUint16(at + 6, true)];
        guard(((page >> 7) & 3) === 0, `sign ${sign} isn’t of 16 colours`);
        const pixels = new Uint8Array(4 * width * height);
        for (let y = 0; y < height; y++)
            for (let x = 0; x < width; x++) {
                const word = video[(((page >> 4) & 1) * 256 + top + y) * VRAM.width + (page & 15) * 64 + ((left + x) >> 2)] ?? 0;
                const colour = video[((clut >> 6) + colours) * VRAM.width + (clut & 63) * 16 + ((word >> (4 * ((left + x) & 3))) & 15)] ?? 0;
                if (colour !== 0) putColour(pixels, 4 * (y * width + x), colour);
            }
        return { pixels, width, height };
    };
}

export function ff9Icons({ boot, faceFile, menuFile }: { boot: Uint8Array; faceFile: Uint8Array; menuFile: Uint8Array }): AssetOutput[] {
    const sign = signsOf(boot, menuVideo(menuFile));
    const things = FF9_ITEM_NAMES.map((_, thing) => {
        const { icon, colours } = ff9ThingRow(boot, thing);
        const { pixels, width, height } = sign(SIGNS.things + icon, colours);
        return { thing, pixels, width, height };
    });
    return [
        ...faces(faceFile),
        ...Array.from({ length: PLACES_WORN }, (_, place) => { const { pixels, width, height } = sign(SIGNS.worn + place); return psxIconOutput(ff9WornIcon(place), pixels, width, height); }),
        /* a thing nobody holds has a blank for its sign */
        ...things.filter(({ pixels }) => pixels.some(n => n !== 0)).map(({ thing, pixels, width, height }) => psxIconOutput(ff9ThingIcon(thing), pixels, width, height)),
    ];
}
