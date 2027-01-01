import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { openPsxDisc } from '../psx-iso.js';
import { BOF4_BUILD } from './addresses.js';
import { Bof4Disc, type Bof4Map } from './disc.js';
import { readBof4Ground, type Bof4Start } from './ground.js';
import type { Bof4Keeper } from './keepers.js';
import { bof4FaceIcons, BOF4_FACES_ASSET } from './faces.js';
import { BOF4_FIGHTS, type Bof4Foe } from './foes.js';
import { BOF4_BOSSES, bof4FoeCards, bof4FoeKey, bof4FoeNotes, BOF4_FOES_ASSET, bof4IsTold, BOF4_TOLD_AS } from './foe-notes.js';
import { bof4Layer, bof4Picture, type Bof4Drawn, type Bof4Level } from './map.js';
import { BOF4_LEFT_OUT, BOF4_PLACES, type Bof4Place } from './places.js';
import { bof4MapName } from './map-number.js';
import { bof4RoomKey, bof4RoomNames, inWalkingOrder, type Bof4RoomKind, type Bof4RoomNames } from './rooms.js';
import { bof4FigureOf, bof4StandsAt, BOF4_THERE } from './there.js';
import { BOF4_SIGNS_ASSET, bof4SignIcons } from './signs.js';
import { bof4ScreenOutput, BOF4_SCREEN_ASSET } from './on-screen.js';
import { bof4SkillList, BOF4_SKILLS_ASSET } from './skill-list.js';
import { bof4ThingList, BOF4_THINGS_ASSET, type Bof4WayTo } from './thing-list.js';
import { bof4PriceOf, bof4WearersOf } from './thing-rows.js';
import { bof4LootName } from './treasure.js';

/*
 * What the player's disc gives: every section of a place's maps, floor by floor. Each place is a part of its own, and
 * each map's pictures another, so that none takes long and one that can't be read fails alone.
 */
const SERIAL = /^SL(?:US-01324|ES-\d{5}|PS-\d{5}|PM-\d{5})\./;
const PICTURE = 'picture-';
const FOE_PICTURES_ASSET = 'enemy-pictures';
const HYSTERESIS_MS = 250;
/** As far as one stands from somebody over a counter, in cells. */
const COUNTER = 2;

type Section = [first: ReturnType<Bof4Map['block']['floor']>, ...rest: ReturnType<Bof4Map['block']['floor']>[]];
const sectionsOf = (map: Bof4Map): Section[] =>
    map.block.sections().flatMap(([first, ...rest]): Section[] => (first && !BOF4_LEFT_OUT.has(`${map.file}:${first.number}`) ? [[first, ...rest]] : []));

/** A place's rooms, and where one comes into each: all by `<file>:<section>`. */
interface Survey {
    /** In the order they are counted. */
    readonly names: Bof4RoomNames;
    /** From the ways that lead there, and by each treasure, for some lie past what only a scene opens. Where there is neither, by the people. */
    readonly starts: ReadonlyMap<string, readonly Bof4Start[]>;
}
function surveyOf(disc: Bof4Disc, { files }: Bof4Place): Survey {
    const rooms: Bof4RoomKind[] = [];
    const [arrivals, stands] = [new Map<string, Bof4Start[]>(), new Map<string, Bof4Start[]>()];
    const add = (to: Map<string, Bof4Start[]>, key: string, spots: readonly Bof4Start[]): void => {
        if (spots.length > 0) to.set(key, [...(to.get(key) ?? []), ...spots]);
    };
    for (const file of files) {
        const map = disc.map(file);
        for (const floors of sectionsOf(map)) {
            const [{ number: section }] = floors;
            const [key, there, exits] = [bof4RoomKey({ file, section }), map.there(section), map.exits(section)];
            const has = (kind: number): boolean => there.some(t => t.kind === kind);
            const leads = exits.flatMap(exit => exit.leads.map(lead => ({ to: bof4RoomKey({ file: bof4MapName(lead.map) ?? '', section: lead.section }), arrives: lead.arrives })));
            rooms.push({ file, section, floors: floors.map(f => f.number), hasShop: has(BOF4_THERE.seller), hasInn: has(BOF4_THERE.innkeeper), ways: leads.map(lead => lead.to) });
            add(stands, key, there.flatMap(t => bof4StandsAt(map.program, t)));
            add(arrivals, key, map.treasures(section, floors.length).map(({ at, floor }) => ({ ...at, floor })));
            add(arrivals, key, exits.flatMap(exit => exit.cells));
            for (const { to, arrives } of leads) if (arrives) add(arrivals, to, [arrives]);
        }
    }
    const starts = new Map([...stands, ...arrivals]);
    /* a way can lead to an upper floor by its own number */
    for (const { file, section, floors } of rooms) for (const upper of floors.slice(1)) add(starts, bof4RoomKey({ file, section }), arrivals.get(bof4RoomKey({ file, section: upper })) ?? []);
    return { names: bof4RoomNames(inWalkingOrder(rooms)), starts };
}

function roomLevels(disc: Bof4Disc, place: Bof4Place, { names, starts }: Survey, map: Bof4Map, section: Section): Bof4Level[] {
    const [{ number }] = section;
    const key = bof4RoomKey({ file: map.file, section: number });
    const name = `${place.name}${names.get(key)?.after ?? ''}`;
    const prizes = map.treasures(number, section.length).map(t => ({ ...t, holds: bof4LootName(disc.names, t.loot) }));
    const shared = { place, file: map.file, map: map.id, section: number, exits: map.exits(number), names, figures: map.there(number).flatMap(t => bof4FigureOf(map.program, t) ?? []) };
    const grounds = readBof4Ground(map.block, section, starts.get(key) ?? []).filter(({ walked }) => walked.includes(1));
    /* the list doesn't say on which floor somebody stands: the first where one can come up to them */
    const floorOf = ({ x, z }: Bof4Keeper['at']): number => Math.max(0, grounds.findIndex(({ walked, width }) => walked.some((is, cell) => is === 1 && Math.abs((cell % width) - x) + Math.abs(Math.floor(cell / width) - z) <= COUNTER)));
    const keepers = map.keepers(number, disc.stock, disc.names).map(k => ({ ...k, on: floorOf(k.at) }));
    const goals = map.goals(number, place.id).map(g => ({ ...g, on: floorOf(g.at) }));
    return grounds.map((ground, level): Bof4Level => {
        const floors = section.filter(f => f.cells === ground.floor.cells).map(f => f.number);
        return { ...shared, level, name: level === 0 ? name : `${name}, floor ${level + 1}`, ground, floors, prizes: prizes.filter(({ floor }) => floors.includes(number + floor)), keepers: keepers.filter(({ on }) => on === level), goals: goals.filter(({ on }) => on === level) };
    });
}

function levelsOf(disc: Bof4Disc, place: Bof4Place): Bof4Level[] {
    const survey = surveyOf(disc, place);
    const levels = place.files.flatMap(file => {
        const map = disc.map(file);
        return sectionsOf(map).flatMap(section => roomLevels(disc, place, survey, map, section));
    });
    return [...survey.names.keys()].flatMap(key => levels.filter(level => bof4RoomKey(level) === key));
}

/** A place's floors, kept for the pictures that come one map after another. */
let kept: { readonly disc: Bof4Disc; readonly place: Bof4Place; readonly levels: readonly Bof4Level[]; readonly drawn: readonly Bof4Drawn[] } | null = null;
function drawnOf(disc: Bof4Disc, place: Bof4Place): { levels: readonly Bof4Level[]; drawn: readonly Bof4Drawn[] } {
    if (kept?.disc === disc && kept.place === place) return kept;
    const levels = levelsOf(disc, place);
    kept = { disc, place, levels, drawn: levels.map(bof4Layer) };
    return kept;
}

function buildPlace(disc: Bof4Disc, place: Bof4Place, picturesOf: string | null): AssetOutput[] {
    const { levels, drawn } = drawnOf(disc, place);
    const viewBox = drawn[0]?.layer.viewBox;
    guardNotNull(viewBox, () => `${place.name} has no ground`);
    const shapes = picturesOf === null
        ? drawn.map(({ layer: { id }, drawing }): AssetOutput => ({ kind: 'floorplan', id, drawing }))
        : levels.filter(l => l.file === picturesOf).map(level => {
            const map = disc.map(picturesOf);
            const section = sectionsOf(map).find(([{ number }]) => number === level.section);
            guardNotNull(section, () => `${picturesOf} has no section ${level.section}`);
            return bof4Picture(level, map.block, map.vram, section);
        });
    return [...shapes, { kind: 'location', id: place.id, location: { name: place.name, map: { viewBox, hysteresisMs: HYSTERESIS_MS, layers: drawn.map(d => d.layer) } } }];
}

const pictureId = (file: string): string => `${PICTURE}${file.toLowerCase()}`;

/** Every kind of enemy: those met by chance, by the places whose maps name their fights, and the story's own. */
function buildFoes(disc: Bof4Disc): AssetOutput[] {
    const maps = new Map<number, string[]>();
    for (const { files } of BOF4_PLACES) for (const file of files) for (const fight of disc.map(file).fights) maps.set(fight, [...(maps.get(fight) ?? []), file]);
    /* a scene can start one that no map names: it has no place, and is marked all the same */
    const met = Array.from({ length: BOF4_FIGHTS }, (_, fight) => ({ foes: disc.foes('chance', fight), at: maps.get(fight) ?? [] }));
    return bof4FoeCards(bof4FoeNotes(met, BOF4_BOSSES.map(({ file }) => ({ file, foes: disc.foes('story', file) })), (list, item) => disc.names.find(list, item)));
}

/** Every enemy in the list as it stands in a fight, each from the first fight it is in. One that is a model has no drawing. */
function buildFoePictures(disc: Bof4Disc): AssetOutput[] {
    const drawn = new Map<string, AssetOutput>();
    const fights = [...Array.from({ length: BOF4_FIGHTS }, (_, number) => ['chance', number] as const), ...BOF4_BOSSES.map(({ file }) => ['story', file] as const)];
    for (const [of, number] of fights) {
        let looks: ReturnType<Bof4Disc['looks']> | undefined;
        for (const foe of disc.foes(of, number)) {
            const id = bof4FoeKey(foe.name, foe.hp);
            if (foe.look === null || !bof4IsTold(foe) || drawn.has(id)) continue;
            looks ??= disc.looks(of, number);
            drawn.set(id, looks(foe.look, id));
        }
    }
    return [...drawn.values()];
}

/** Every way to come by a thing that the maps and the fights tell. What a scene gives, or a master or a faerie, is in neither. */
function waysTo(disc: Bof4Disc): Bof4WayTo[] {
    const onMaps = BOF4_PLACES.flatMap(p => p.files).flatMap(file => waysOn(disc, disc.map(file)));
    return [...onMaps, ...BOF4_BOSSES.flatMap(({ file, map }) => leftBy(disc.foes('story', file), BOF4_TOLD_AS[map] ?? map))];
}
function waysOn(disc: Bof4Disc, map: Bof4Map): Bof4WayTo[] {
    const { file: at } = map;
    const inRooms = sectionsOf(map).flatMap((section): Bof4WayTo[] => {
        const [{ number }] = section;
        const lying = map.treasures(number, section.length).flatMap(({ look, loot, goneWhen }) => ('item' in loot ? [{ list: loot.list, item: loot.item, how: look, at, goneWhen }] : []));
        const traded = map.keepers(number, disc.stock, disc.names).flatMap(({ trade, gives, goneWhen }) => (trade === 'inn' ? [] : gives.map(thing => ({ ...thing, how: trade, at, goneWhen }))));
        return [...lying, ...traded];
    });
    return [...inRooms, ...map.fights.flatMap(fight => leftBy(disc.foes('chance', fight), at))];
}
const leftBy = (foes: readonly Bof4Foe[], at: string): Bof4WayTo[] => foes.flatMap(({ drops }) => drops.map(({ list, item }) => ({ list, item, how: 'foe' as const, at })));

const buildThings = (disc: Bof4Disc): AssetOutput[] =>
    bof4ThingList(thing => ({ words: disc.words.of(thing), wearers: bof4WearersOf(disc.game, thing), price: bof4PriceOf(disc.game, thing) }), waysTo(disc));

/** The parts, in the order they are built, each with the line the player reads while it is. */
export function bof4Parts(): AssetDescriptor[] {
    return [
        ...BOF4_PLACES.map(({ id, name }) => ({ id, label: `${name}: map`, locations: [id] })),
        { id: BOF4_FOES_ASSET, label: 'What each enemy is weak to' },
        { id: BOF4_THINGS_ASSET, label: 'What each thing does, and where it is' },
        { id: BOF4_SKILLS_ASSET, label: 'What each spell and skill does' },
        { id: BOF4_SCREEN_ASSET, label: 'The Manual’s picture of a fight' },
        { id: BOF4_SIGNS_ASSET, label: 'The sign of each thing' },
        { id: BOF4_FACES_ASSET, label: 'The face of each person' },
        { id: FOE_PICTURES_ASSET, label: 'The picture of each enemy' },
        ...BOF4_PLACES.flatMap(({ id, name, files }) => files.map((file, i) => ({ id: pictureId(file), label: `${name}: picture ${i + 1} of ${files.length}`, locations: [id] }))),
    ];
}

export function buildBof4Part(id: string, disc: Bof4Disc): AssetOutput[] {
    if (id === BOF4_FOES_ASSET) return buildFoes(disc);
    if (id === BOF4_THINGS_ASSET) return buildThings(disc);
    if (id === BOF4_SKILLS_ASSET) return bof4SkillList(n => disc.words.ofSkill(n));
    if (id === BOF4_SCREEN_ASSET) return [bof4ScreenOutput()];
    if (id === BOF4_SIGNS_ASSET) return bof4SignIcons(disc.game, disc.signs);
    if (id === BOF4_FACES_ASSET) return bof4FaceIcons(disc.signs, file => disc.talk(file));
    if (id === FOE_PICTURES_ASSET) return buildFoePictures(disc);
    const whole = BOF4_PLACES.find(p => p.id === id);
    if (whole) return buildPlace(disc, whole, null);
    const place = BOF4_PLACES.find(p => p.files.some(file => pictureId(file) === id));
    const file = place?.files.find(f => pictureId(f) === id);
    guard(place !== undefined && file !== undefined, () => `unknown Breath of Fire IV part "${id}"`);
    return buildPlace(disc, place, file);
}

/** Why there is nothing to build: another release's disc, or none. */
function nothingFrom(inputs: readonly InputFile[]): AssetList {
    const other = inputs
        .filter(f => !isCoreInput(f.name))
        .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
        .find(f => f.id !== null && SERIAL.test(f.id));
    const note = other
        ? `${other.name} is ${other.id}, which isn’t supported: only the US release of Breath of Fire IV (${BOF4_BUILD}) is.`
        : 'No Breath of Fire IV disc found: choose the .bin, .img or .iso file of your US disc.';
    return { assets: [], notes: [note] };
}

let last: { readonly key: string; readonly disc: Bof4Disc } | null = null;
function readDisc(inputs: readonly InputFile[]): Bof4Disc | null {
    const files = inputs.filter(f => !isCoreInput(f.name));
    const key = files.map(f => `${f.name} ${f.size}`).join('\n');
    if (last?.key === key) return last.disc;
    const disc = files.map(file => openPsxDisc(file)).find(d => d?.buildId === BOF4_BUILD);
    if (!disc) return null;
    last = { key, disc: new Bof4Disc(disc) };
    return last.disc;
}

export const bof4Assets: AssetExtractor = {
    listAssets(inputs): AssetList {
        return readDisc(inputs) === null ? nothingFrom(inputs) : { assets: bof4Parts(), notes: [] };
    },
    buildAsset(id, inputs): AssetOutput[] {
        const disc = readDisc(inputs);
        guardNotNull(disc, 'no Breath of Fire IV disc in the chosen files');
        return buildBof4Part(id, disc);
    },
};
