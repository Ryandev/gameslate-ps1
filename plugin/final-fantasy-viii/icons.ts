import { guard, type AssetOutput } from '@mabelguide/sdk';
import { decodePsxTim, psxIconOutput } from '../psx-tim.js';
import { FF8_CARDS, FF8_GUARDIANS, FF8_PEOPLE } from './names.js';

/* Small pictures cut from the menu's own, on the player's disc: everyone's face, the Guardian Forces' and the cards. */
export const FF8_ICONS_ASSET = 'icons';
export const ff8FaceIcon = (person: number): string => `face_${person}`;
export const ff8GuardianIcon = (guardian: number): string => `guardian_${guardian}`;
export const ff8CardIcon = (card: number): string => `card_${card}`;

/** Where in the menu's pictures each sheet is, and what one picture on it measures. The cards take ten sheets of eleven, each ending with a card's back. */
const FACES = { people: 0x13000, guardians: 0x19800, width: 32, height: 48 } as const;
const CARDS = { at: 0xb8000, sheetBytes: 0xc800, perSheet: 11, width: 64, height: 64 } as const;

interface Sheet {
    readonly bytes: Uint8Array;
    readonly at: number;
    readonly width: number;
    readonly height: number;
}
/** Cuts one picture after another, along the rows. */
function cutterOf({ bytes, at, width, height }: Sheet): (nth: number) => Uint8Array {
    const sheet = decodePsxTim(bytes.subarray(at));
    const across = Math.floor(sheet.width / width);
    return nth => {
        const [left, top] = [(nth % across) * width, Math.floor(nth / across) * height];
        guard(top + height <= sheet.height, () => `the menu’s sheet at ${at} has no picture ${nth}`);
        const pixels = new Uint8Array(4 * width * height);
        for (let y = 0; y < height; y++) {
            const from = 4 * ((top + y) * sheet.width + left);
            pixels.set(sheet.pixels.subarray(from, from + 4 * width), 4 * y * width);
        }
        return pixels;
    };
}

/** Every card's picture, by its number. */
export function ff8CardPictures(menu: Uint8Array): { readonly pixels: Uint8Array; readonly width: number; readonly height: number }[] {
    const { at, sheetBytes, perSheet, width, height } = CARDS;
    return Array.from({ length: Math.ceil(FF8_CARDS.length / perSheet) }, (_, sheet) => cutterOf({ bytes: menu, at: at + sheet * sheetBytes, width, height }))
        .flatMap(cut => Array.from({ length: perSheet }, (_, nth) => ({ pixels: cut(nth), width, height })))
        .slice(0, FF8_CARDS.length);
}

export function ff8Icons(menu: Uint8Array): AssetOutput[] {
    const { width, height } = FACES;
    const person = cutterOf({ bytes: menu, at: FACES.people, width, height });
    const guardian = cutterOf({ bytes: menu, at: FACES.guardians, width, height });
    return [
        ...FF8_PEOPLE.map((_, i) => psxIconOutput(ff8FaceIcon(i), person(i), width, height)),
        ...FF8_GUARDIANS.map((_, i) => psxIconOutput(ff8GuardianIcon(i), guardian(i), width, height)),
        ...ff8CardPictures(menu).map(({ pixels }, i) => psxIconOutput(ff8CardIcon(i), pixels, CARDS.width, CARDS.height)),
    ];
}
