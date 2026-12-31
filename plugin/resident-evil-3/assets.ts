import { guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc } from '../psx-iso.js';
import { re2RealDots, roomsDrawing } from '../resident-evil-2/room-drawings.js';
import { re2Joined } from '../resident-evil-2/room-joins.js';
import { re2SetOut, type Re2FloorOf } from '../resident-evil-2/set-out.js';
import { RE3_BUILD } from './addresses.js';
import { re3StepPins, re3WaysOf, re3WithGoals } from './goals.js';
import { re3ItemPictures, re3PictureFile, RE3_PICTURES_ASSET } from './item-pictures.js';
import { re3FloorOf, re3PageNumber, re3PageNumberOf } from './pages.js';
import { re3PinsOf, type Re3Pin } from './pins.js';
import { isRe3Area, RE3_AREAS, re3CellsOf, re3CutOf, re3Location, re3PageId, re3PagesOf, re3ShiftsOn, type Re3Area, type Re3Page } from './places.js';
import { readRe3Disc, type Re3Disc } from './rooms-disc.js';
import { re3RoomsOnSheet } from './rooms-on-map.js';
import type { Re3Mark } from './step-marks.js';

/*
 * What the player's disc gives: the pictures of the things, and every room, where the game's own map has it, as the floors of the area it is of.
 */
const SERIAL = 'SLUS-00923.';

/** The label is shown while a part is built, so it names no place: that would tell what is still to come. */
const parts = (): AssetDescriptor[] => [
    ...RE3_AREAS.map((id, i) => ({ id, label: `Map pages, ${i + 1} of ${RE3_AREAS.length}`, locations: [id] })),
    { id: RE3_PICTURES_ASSET, label: 'Pictures of the things you carry' },
];

/** The pages of an area, with the real rooms side by side on each. */
export function re3PagesIn(area: Re3Area, disc: Re3Disc): Re3Page[] {
    const names = re3PagesOf(area);
    const rooms = [...new Set(names.map(n => n.sheet))].flatMap(sheet => re3RoomsOnSheet(disc, sheet));
    return names.map(name => ({
        ...name,
        plans: re2Joined(rooms.filter(({ place: { sheet, place } }) => sheet === name.sheet && re3FloorOf(sheet, place) === name.floor).map(({ place, plan }) => ({ piece: place.place, plan }))),
    }));
}

/** The pins of an area, on the floor of its rooms: a room that isn't drawn has none. */
export function re3PinsIn(pages: readonly Re3Page[], pins: readonly Re3Pin[]): Re3Pin[] {
    const floors = new Map(pages.flatMap(({ sheet, plans }) => plans.map(({ piece, plan }) => [`${re3PageNumber(sheet, piece)} ${piece}`, re2RealDots(plan)] as const)));
    const floorOf: Re2FloorOf = ({ floor, piece }) => floors.get(`${floor} ${piece}`) ?? [];
    return re2SetOut(pins.filter(({ page: { floor, piece } }) => floors.has(`${floor} ${piece}`)), floorOf);
}

/** Every pin of an area as the Map gets it, Next's marks included, by its floor. */
export function re3MarksIn(pages: readonly Re3Page[], disc: Re3Disc, pins: readonly Re3Pin[]): Re3Mark[] {
    const here = re3PinsIn(pages, pins);
    return [...re3WithGoals(here), ...re3StepPins(pages, here, re3WaysOf(disc))];
}

export function buildRe3Part(id: string, disc: Re3Disc, pins: readonly Re3Pin[] = re3PinsOf(disc)): AssetOutput[] {
    const area = isRe3Area(id) ? id : null;
    guardNotNull(area, `unknown Resident Evil 3 part "${id}"`);
    const pages = re3PagesIn(area, disc);
    const cut = re3CutOf(pages);
    const here = re3MarksIn(pages, disc, pins);
    return [
        ...pages.map((page): AssetOutput => ({ kind: 'floorplan', id: re3PageId(page), drawing: roomsDrawing(page.plans, cut, re3CellsOf) })),
        { kind: 'location', id: area, location: re3Location(area, pages, cut, {
            pins: page => here.filter(p => p.page.floor === re3PageNumberOf(page)).map(p => p.mark),
            shifts: page => re3ShiftsOn(disc.sheets, page),
        }) },
    ];
}

export function re3Extractor(): AssetExtractor {
    interface Opened {
        readonly disc: Re3Disc;
        /** Read when the pictures are built, and not before. */
        readonly pictures: () => Uint8Array;
        readonly pins: readonly Re3Pin[];
    }
    let last: { readonly files: readonly InputFile[]; readonly opened: Opened | null } | null = null;
    const open = (inputs: readonly InputFile[]): Opened | null => {
        const files = inputs.filter(f => !isCoreInput(f.name));
        if (last?.files.length === files.length && last.files.every((f, i) => f === files[i])) return last.opened;
        const found = files.flatMap(f => openPsxDisc(f) ?? []).find(d => d.buildId === RE3_BUILD);
        const disc = found && readRe3Disc(found);
        last = { files, opened: disc ? { disc, pictures: () => re3PictureFile(found), pins: re3PinsOf(disc) } : null };
        return last.opened;
    };
    const nothingFrom = (inputs: readonly InputFile[]): AssetList => {
        const other = inputs.filter(f => !isCoreInput(f.name)).find(f => openPsxDisc(f)?.buildId.startsWith(SERIAL));
        const note = other ? `${other.name} is another copy of Resident Evil 3, which isn’t supported.` : 'No Resident Evil 3 disc found: choose the .bin or .iso file of your US disc.';
        return { assets: [], notes: [note] };
    };
    return {
        listAssets: inputs => (open(inputs) ? { assets: parts(), notes: [] } : nothingFrom(inputs)),
        buildAsset: (id, inputs) => {
            const opened = open(inputs);
            guardNotNull(opened, 'no Resident Evil 3 disc in the chosen files');
            if (id === RE3_PICTURES_ASSET) return re3ItemPictures(opened.pictures());
            return buildRe3Part(id, opened.disc, opened.pins);
        },
    };
}
