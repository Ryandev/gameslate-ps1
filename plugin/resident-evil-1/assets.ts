import { guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile, type LocationMeta } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { re2RealDots, roomsDrawing } from '../resident-evil-2/room-drawings.js';
import { re2Joined } from '../resident-evil-2/room-joins.js';
import { re2SetOut } from '../resident-evil-2/set-out.js';
import { re3PageNumberOf } from '../resident-evil-3/pages.js';
import { re3AreaFlag, re3CellsOf, re3CutOf, re3LayerOf, re3PageId, re3RoomNumber, type Re3Page, type Re3Shifts } from '../resident-evil-3/places.js';
import type { Re3Mark, Re3Way } from '../resident-evil-3/step-marks.js';
import { RE1_BUILD } from './addresses.js';
import { re1StepPins, re1WithGoals } from './goals.js';
import { re1ItemPictures, RE1_PICTURES_ASSET, re1ReadPictures, type Re1PictureFiles } from './item-pictures.js';
import { readRe1Boxes } from './map-pictures.js';
import { RE1_LOCK, re1PinsOf, type Re1Pin } from './pins.js';
import { readRe1Rooms } from './rooms-disc.js';
import { isRe1Area, RE1_AREAS, re1FloorOf, re1PagesOf, RE1_PLACES, type Re1Area } from './rooms-named.js';
import { re1InDots, re1IsUsed, re1RoomsOn, type Re1Disc, type Re1PlacedRoom } from './rooms-on-map.js';

/* What the player's disc gives: the pictures of the things, and every room as it is, laid out as the floors of the part of the game it is of, with what is in it. */
const SERIAL = 'SLUS-00747.';

/** The label is shown while a part is built, so it names no place: that would tell what is still to come. */
const parts = (): AssetDescriptor[] => [
    { id: RE1_PICTURES_ASSET, label: 'Pictures of the things you carry' },
    ...RE1_AREAS.map((id, i) => ({ id, label: `Map pages, ${i + 1} of ${RE1_AREAS.length}`, locations: [id] })),
];

export const readRe1Disc = (disc: PsxDisc): Re1Disc => ({ rooms: readRe1Rooms(disc), boxes: readRe1Boxes(disc, re1FloorOf) });

/** A thing whose spot is further than this, in dots, from any floor of its room is one a scene brings: where isn't known. */
const OFF_THE_FLOOR = 12;

/** The doors of a floor's rooms that the player can go through from there, but for a key. */
const waysFrom = (disc: Re1Disc, sheet: number, rooms: readonly Re1PlacedRoom[]): Re3Way[] =>
    rooms.flatMap(({ place, at }) => disc.rooms.filter(r => r.sheet === sheet && r.place === place).flatMap(room => room.doors.flatMap((door): Re3Way[] => {
        if (!re1IsUsed(door) || door.lock?.key === RE1_LOCK.fromBeyond) return [];
        const [across, down] = re1InDots(door.x, door.z);
        return [{ from: { sheet, place }, to: door.to, world: [across + at[0], 0, down + at[1]] }];
    })));

export interface Re1PageIn {
    readonly page: Re3Page;
    readonly pins: readonly Re1Pin[];
    readonly ways: readonly Re3Way[];
    /** Where each room's own nought is on the floor: the Map places the player by it. */
    readonly shifts: Re3Shifts;
}
/** The pages of an area with their rooms, and the pins in them, each on the floor of its room. */
export function re1PagesIn(area: Re1Area, disc: Re1Disc, pins: readonly Re1Pin[]): Re1PageIn[] {
    return re1PagesOf(area).map(name => {
        const rooms = re1RoomsOn(disc, name.sheet, name.floor);
        const plans = re2Joined(rooms.map(({ place, plan }) => ({ piece: place, plan })));
        const floors = new Map(plans.map(({ piece, plan }) => [piece, re2RealDots(plan)] as const));
        const here = pins.filter(p => p.page.floor === re3PageNumberOf(name)).flatMap((pin): Re1Pin[] => {
            const room = rooms.find(r => r.place === pin.page.piece);
            if (!room) return [];
            const { mark: { world: [x, y, z] } } = pin;
            const world = [x + room.at[0], y, z + room.at[1]] as const;
            const isNear = floors.get(room.place)?.some(dot => Math.hypot(dot.x - world[0], dot.y - world[2]) <= OFF_THE_FLOOR) ?? false;
            return isNear ? [{ ...pin, mark: { ...pin.mark, world: [...world] } }] : [];
        });
        return { page: { ...name, plans }, pins: re2SetOut(here, ({ piece }) => floors.get(piece) ?? []), ways: waysFrom(disc, name.sheet, rooms), shifts: Object.fromEntries(rooms.map(({ place, at }) => [String(re3RoomNumber(name.sheet, place)), at])) };
    });
}

/** Every pin of an area as the Map gets it, Next's marks included, by its floor. */
export function re1MarksIn(pages: readonly Re1PageIn[]): Re3Mark[] {
    const pins = pages.flatMap(p => p.pins);
    return [...re1WithGoals(pins), ...re1StepPins(pages.map(p => p.page), pins, pages.flatMap(p => p.ways))];
}

export function buildRe1Part(id: string, disc: Re1Disc, all: readonly Re1Pin[] = re1PinsOf(disc.rooms)): AssetOutput[] {
    const area = isRe1Area(id) ? id : null;
    guardNotNull(area, `unknown Resident Evil part "${id}"`);
    const pages = re1PagesIn(area, disc, all);
    const cut = re3CutOf(pages.map(p => p.page));
    const marks = re1MarksIn(pages);
    const location: LocationMeta = {
        name: RE1_PLACES[area].name,
        reachedWhen: { flag: re3AreaFlag(area) },
        map: { viewBox: [cut.width, cut.height], hysteresisMs: 0, layers: pages.map(({ page, shifts }) => re3LayerOf(page, cut, marks.filter(m => m.page.floor === re3PageNumberOf(page)).map(m => m.mark), shifts)) },
    };
    return [
        ...pages.map(({ page }): AssetOutput => ({ kind: 'floorplan', id: re3PageId(page), drawing: roomsDrawing(page.plans, cut, re3CellsOf) })),
        { kind: 'location', id: area, location },
    ];
}

export function re1Extractor(): AssetExtractor {
    interface Opened {
        readonly disc: Re1Disc;
        readonly pins: readonly Re1Pin[];
        /** Read when the pictures are built, and not before. */
        readonly pictures: () => Re1PictureFiles;
    }
    let last: { readonly files: readonly InputFile[]; readonly opened: Opened | null } | null = null;
    const open = (inputs: readonly InputFile[]): Opened | null => {
        const files = inputs.filter(f => !isCoreInput(f.name));
        if (last?.files.length === files.length && last.files.every((f, i) => f === files[i])) return last.opened;
        const found = files.flatMap(f => openPsxDisc(f) ?? []).find(d => d.buildId === RE1_BUILD);
        const disc = found && readRe1Disc(found);
        last = { files, opened: disc ? { disc, pins: re1PinsOf(disc.rooms), pictures: () => re1ReadPictures(found) } : null };
        return last.opened;
    };
    const nothingFrom = (inputs: readonly InputFile[]): AssetList => {
        const other = inputs.filter(f => !isCoreInput(f.name)).find(f => openPsxDisc(f)?.buildId.startsWith(SERIAL));
        const note = other ? `${other.name} is another copy of Resident Evil, which isn’t supported.` : 'No Resident Evil disc found: choose the .bin or .iso file of your US disc of the Director’s Cut, Dual Shock Ver.';
        return { assets: [], notes: [note] };
    };
    return {
        listAssets: inputs => (open(inputs) ? { assets: parts(), notes: [] } : nothingFrom(inputs)),
        buildAsset: (id, inputs) => {
            const opened = open(inputs);
            guardNotNull(opened, 'no Resident Evil disc in the chosen files');
            if (id === RE1_PICTURES_ASSET) return re1ItemPictures(opened.pictures());
            return buildRe1Part(id, opened.disc, opened.pins);
        },
    };
}
