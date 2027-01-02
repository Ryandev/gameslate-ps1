import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile, type LocationMeta } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { unpackLzs } from '../lzs.js';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import type { Ff7Build } from './addresses.js';
import { frameOfFf7Tiles, paintFf7Field, readFf7Tiles } from './background.js';
import { FF7_ENEMIES_ASSET, FF7_FIGHTS_FILE, ff7EnemyCards, readFf7Enemies, type Ff7EnemyRecord } from './enemies.js';
import { FF7_PICTURE_SHARES, ff7EnemyPictures } from './enemy-pictures.js';
import { findFf7File, listFf7Fields, readFf7File, type Ff7FieldFiles } from './disc-files.js';
import { readFf7Field, type Ff7Field } from './field-file.js';
import { readFf7FieldWords } from './field-script.js';
import { readFf7Ways } from './field-ways.js';
import { ff7Icons } from './icons.js';
import type { PaintedFloor } from '../painted-room.js';
import { ff7MarshPins } from './bosses.js';
import { ff7Floor, ff7PictureOutput } from './map.js';
import { ff7WorldGoalPins } from './step-goals.js';
import { ff7PlaceName } from './place-names.js';
import { ff7ReachedWhen } from './place-story.js';
import { ff7FieldLocation, ff7IsWorldField, FF7_WORLD_ID } from './places.js';
import { ff7Entrances } from './world-entrances.js';
import { ff7Marsh, ff7WorldMap, ff7WorldNames, paintFf7World } from './world-map.js';

/*
 * What the player's discs give: each field's map, painted picture and name, and the World Map.
 * Each field is a part of its own, so one that can't be read fails alone,
 * with its reason, and the player's own place is built first. The pictures come after every outline.
 */
const SERIAL = /^SC[UE]S-(?:94163|94164|94165)\./;
const PICTURE = 'picture-';
const ICONS = 'icons';
const ENEMY_PICTURES = 'enemy-pictures-';
const WORLD_FILE = 'WM0.MAP';
const WORLD_PICTURES_FILE = 'WM0.TXZ';
const WORLD_SCRIPTS_FILE = 'WM0.EV';
const WORLD_FIELDS_FILE = 'FIELD.TBL';
const HYSTERESIS_MS = 500;

type Disc = Pick<PsxDisc, 'findFile' | 'listDir' | 'readRange'>;
interface FieldOnDisc extends Ff7FieldFiles {
    readonly disc: Disc;
}

/** The fields of all the discs, the lowest disc's where two have one. */
function fieldsOf(discs: readonly Disc[]): Map<number, FieldOnDisc> {
    const fields = new Map<number, FieldOnDisc>();
    for (const disc of discs) for (const files of listFf7Fields(disc)) if (!fields.has(files.field)) fields.set(files.field, { ...files, disc });
    return new Map([...fields].sort(([a], [b]) => a - b));
}

/** Everything the parts share, read once: the discs' lists of files, and the names read so far. */
export class Ff7Discs {
    readonly fields: ReadonlyMap<number, FieldOnDisc>;
    private readonly names = new Map<number, readonly string[]>();
    /** Where each field read so far leads, by its own table and by its scripts. */
    private readonly ways = new Map<number, ReadonlySet<number>>();
    private enemiesRead: readonly Ff7EnemyRecord[] | null = null;

    constructor(private readonly discs: readonly Disc[]) {
        this.fields = fieldsOf(discs);
    }

    private filesOf(field: number): FieldOnDisc {
        const files = this.fields.get(field);
        guardNotNull(files, `no field ${field} on these discs`);
        return files;
    }

    private read(field: number): Ff7Field {
        const { disc, floor } = this.filesOf(field);
        const read = readFf7Field(readFf7File(disc, floor));
        this.names.set(field, readFf7FieldWords(read.script).names);
        this.ways.set(field, new Set([...read.exits.map(e => e.toField), ...readFf7Ways(read.script).toFields]));
        return read;
    }

    /** The names a field's script sets. One that isn't on these discs, or can't be read, has none: its own map says why. */
    private readonly namesOf = (field: number): readonly string[] => {
        if (!this.names.has(field) && this.fields.has(field)) {
            try {
                this.read(field);
            } catch {
                /* Recovered: the field's own part fails with this same reason, and a door to it still has its number */
                this.names.set(field, []);
            }
        }
        return this.names.get(field) ?? [];
    };

    readonly nameOf = (field: number): string => ff7PlaceName(field, this.namesOf);

    /** Whether one field has a way to another; the World Map's own have no scripts to ask, and lead everywhere. */
    readonly leadsTo = (from: number, to: number): boolean => {
        if (ff7IsWorldField(from)) return true;
        this.namesOf(from);
        return this.ways.get(from)?.has(to) ?? false;
    };

    private floorOf(field: number): PaintedFloor & { readonly read: Ff7Field } {
        const read = this.read(field);
        return { ...ff7Floor(field, read, frameOfFf7Tiles(readFf7Tiles(read.tiles)), this), read };
    }

    fieldMap(field: number): AssetOutput[] {
        const { layer, drawing } = this.floorOf(field);
        return [{ kind: 'floorplan', id: layer.id, drawing }, locationOf(field, layer)];
    }

    /** The place comes again with its picture, the same: the app looks again only when a part writes one. */
    fieldPicture(field: number): AssetOutput[] {
        const { layer, read } = this.floorOf(field);
        const { disc, pixels } = this.filesOf(field);
        return [ff7PictureOutput(field, paintFf7Field(read.tiles, readFf7File(disc, pixels))), locationOf(field, layer)];
    }

    enemyPictures(share: number): AssetOutput[] {
        this.enemiesRead ??= readFf7Enemies(this.file(FF7_FIGHTS_FILE));
        return ff7EnemyPictures(share, this.enemiesRead, name => unpackLzs(this.file(name)));
    }

    /** One of the files every disc has, wherever it keeps it. */
    file(name: string): Uint8Array {
        for (const disc of this.discs) {
            const file = findFf7File(disc, name);
            if (file) return disc.readRange(file.lba, file.size);
        }
        throw new Error(`no ${name} on these discs`);
    }
}

function locationOf(field: number, layer: PaintedFloor['layer']): AssetOutput {
    const { viewBox } = layer;
    guardNotNull(viewBox, `${layer.id} has no size`);
    const location: LocationMeta = { name: layer.name, ...ff7ReachedWhen(field), map: { viewBox, hysteresisMs: HYSTERESIS_MS, layers: [layer] } };
    return { kind: 'location', id: layer.id, location };
}

/** The parts, in the order they are built, each with the line the player reads while it is. */
export function ff7Parts(fields: Iterable<number>): AssetDescriptor[] {
    const all = [...fields];
    const place = (field: number): Pick<AssetDescriptor, 'locations'> => ({ locations: [ff7FieldLocation(field)] });
    return [
        { id: FF7_WORLD_ID, label: 'World Map', locations: [FF7_WORLD_ID] },
        ...all.map(field => ({ id: ff7FieldLocation(field), label: `Field ${field}: map`, ...place(field) })),
        { id: ICONS, label: 'Pictures of items, materia and people' },
        { id: FF7_ENEMIES_ASSET, label: 'What each enemy is weak to' },
        { id: `${PICTURE}${FF7_WORLD_ID}`, label: 'World Map: picture', locations: [FF7_WORLD_ID] },
        ...all.map(field => ({ id: `${PICTURE}${ff7FieldLocation(field)}`, label: `Field ${field}: picture`, ...place(field) })),
        ...Array.from({ length: FF7_PICTURE_SHARES }, (_, i) => ({ id: `${ENEMY_PICTURES}${i}`, label: `Enemies: pictures ${i + 1} of ${FF7_PICTURE_SHARES}` })),
    ];
}

/** One part's outputs. */
export function buildFf7Part(id: string, discs: Ff7Discs): AssetOutput[] {
    if (id === ICONS) return ff7Icons(name => discs.file(name));
    if (id === FF7_ENEMIES_ASSET) return ff7EnemyCards(discs.file(FF7_FIGHTS_FILE));
    if (id.startsWith(ENEMY_PICTURES)) return discs.enemyPictures(Number(id.slice(ENEMY_PICTURES.length)));
    const isPicture = id.startsWith(PICTURE);
    const place = isPicture ? id.slice(PICTURE.length) : id;
    if (place === FF7_WORLD_ID) {
        const ground = discs.file(WORLD_FILE);
        const entrances = ff7Entrances(ground, discs.file(WORLD_SCRIPTS_FILE), discs.file(WORLD_FIELDS_FILE));
        const { drawing, location } = ff7WorldMap(ground, ff7WorldNames(entrances, discs.nameOf), [...ff7WorldGoalPins(entrances), ...ff7MarshPins(ff7Marsh(ground))]);
        const shape: AssetOutput = isPicture ? paintFf7World(ground, discs.file(WORLD_PICTURES_FILE)) : { kind: 'floorplan', id: place, drawing };
        return [shape, { kind: 'location', id: place, location }];
    }
    const field = Number(/^field-(\d+)$/.exec(place)?.[1]);
    guard(Number.isInteger(field), `unknown Final Fantasy VII part "${id}"`);
    return isPicture ? discs.fieldPicture(field) : discs.fieldMap(field);
}

/** Why there is nothing to build: another release's disc, or none. */
function nothingFrom(inputs: readonly InputFile[]): AssetList {
    const other = inputs
        .filter(f => !isCoreInput(f.name))
        .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
        .find(f => f.id !== null && SERIAL.test(f.id));
    const note = other
        ? `${other.name} is Final Fantasy VII ${other.id}, which isn’t supported.`
        : 'No Final Fantasy VII disc found: choose the .bin or .iso files of your US discs.';
    return { assets: [], notes: [note] };
}

export function ff7ExtractorFor(builds: readonly Ff7Build[]): AssetExtractor {
    const opened = new Map<InputFile, { readonly build: Ff7Build; readonly disc: PsxDisc } | null>();
    let last: { readonly key: string; readonly discs: Ff7Discs } | null = null;

    const discsIn = (inputs: readonly InputFile[]): { build: Ff7Build; disc: PsxDisc }[] =>
        inputs
            .filter(f => !isCoreInput(f.name))
            .flatMap(file => {
                let found = opened.get(file);
                if (found === undefined) {
                    const disc = openPsxDisc(file);
                    const build = builds.find(b => b.id === disc?.buildId);
                    found = disc && build ? { build, disc } : null;
                    opened.set(file, found);
                }
                return found ? [found] : [];
            })
            .sort((a, b) => a.build.disc - b.build.disc);

    const readDiscs = (inputs: readonly InputFile[]): Ff7Discs | null => {
        const found = discsIn(inputs);
        if (found.length === 0) return null;
        const key = found.map(f => f.build.id).join(' ');
        if (last?.key !== key) last = { key, discs: new Ff7Discs(found.map(f => f.disc)) };
        return last.discs;
    };

    return {
        listAssets(inputs): AssetList {
            const discs = readDiscs(inputs);
            if (discs === null) return nothingFrom(inputs);
            /* each of the three discs holds every place, so any one will do */
            return { assets: ff7Parts(discs.fields.keys()), notes: [] };
        },
        buildAsset(id, inputs): AssetOutput[] {
            const discs = readDiscs(inputs);
            guardNotNull(discs, 'no Final Fantasy VII disc in the chosen files');
            return buildFf7Part(id, discs);
        },
    };
}
