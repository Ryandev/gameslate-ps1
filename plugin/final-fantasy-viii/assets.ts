import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { paintedPicture, type PaintedFloor } from '../painted-room.js';
import { openPsxDisc } from '../psx-iso.js';
import type { Ff8Build } from './addresses.js';
import { Ff8Archive, type Ff8Disc, type Ff8FieldFiles, type Ff8Ware } from './archive.js';
import { ff8FrameOf, ff8Laid, ff8OpeningShades, ff8OpeningStates, ff8Slides, ff8TilesShown, paintFf8Field, readFf8Pixels, readFf8Tiles, type Ff8Frame, type Ff8Tile } from './background.js';
import { readFf8Field, type Ff8Field } from './field-file.js';
import { ff8Finds, ff8ScriptedFights } from './finds.js';
import { FF8_FOES_ASSET, ff8FoeBook, ff8FoePicture, type Ff8FieldFights, type Ff8FoeBook, type Ff8FoePage } from './foe-notes.js';
import { ff8FightsOn } from './foes.js';
import { ff8CardPictures, FF8_ICONS_ASSET, ff8Icons } from './icons.js';
import { ff8Floor } from './map.js';
import { FF8_SPELLS, FF8_VEHICLES } from './names.js';
import { ff8FieldLocation, FF8_FIRST_PLACE, FF8_WORLD_STAGES, ff8WorldAt } from './places.js';
import { scanFf8Script, type Ff8Told } from './script-run.js';
import { OP, readFf8Script, type Ff8Thing } from './script.js';
import type { Ff8Words } from './text.js';
import { Ff8WorldFiles } from './world-files.js';
import { ff8WorldPins } from './world-ways.js';
import { ff8WorldMap, ff8WorldNames, paintFf8World, type Ff8WorldPlace } from './world-map.js';

/*
 * What the player's discs give: each field's map, its painted picture and its name. A disc holds only the fields its
 * part of the story needs, so all four are asked for. Each field is a part of its own, so one that can't be read
 * fails alone, with its reason. The pictures come after every outline.
 */
/** The US release's four, and the European ones. */
const SERIAL = /^SL(?:US-(?:00892|00908|00909|00910)|ES-\d{5})\./;
const PICTURE = 'picture-';
const HYSTERESIS_MS = 500;
/** The boot program's list of what each draw point gives: a byte each, from number 1, the spell in its low bits. */
const DRAW_POINTS = { at: 0x46c4a, count: 256, spell: 0x3f } as const;

interface FieldOnDisc {
    readonly files: Ff8FieldFiles;
    readonly archive: Ff8Archive;
}
interface ReadField {
    readonly data: Ff8Field;
    readonly things: readonly Ff8Thing[];
    readonly tiles: readonly Ff8Tile[];
    readonly frame: Ff8Frame;
}

/** A field's rooms share the start of their makers' name for them: "bghall_1" and "bghall_7" are one place, and "bg" is where it is. */
const stemOf = (code: string): string => code.replace(/_?\d+[a-z]?$/, '');
const WHERE = 2;
/** The disc's own word for a name it no longer has. */
const NO_NAME = 'Deleted';

/** What is asked of a field from outside it. */
interface FieldInShort {
    readonly code: string;
    /** The name its own script gives, if it gives one. */
    readonly name: string | null;
    readonly random: readonly number[];
    readonly scripted: readonly number[];
}
/** Everything the parts share, read once: the discs' lists of files, and the names read so far. */
export class Ff8Discs {
    readonly fields: ReadonlyMap<number, FieldOnDisc>;
    private inShort: ReadonlyMap<number, FieldInShort> | null = null;
    private words: Ff8Words | null = null;
    private wares: Ff8Ware[][] | null = null;
    private foes: Ff8FoeBook | null = null;
    private stems: ReadonlyMap<string, string> | null = null;

    constructor(
        private readonly archives: readonly Ff8Archive[],
        /** The boot program, one and the same on every disc. */
        private readonly boot: () => Uint8Array,
    ) {
        const fields = new Map<number, FieldOnDisc>();
        for (const archive of archives) for (const [field, files] of archive.fields) if (field >= FF8_FIRST_PLACE && !fields.has(field)) fields.set(field, { files, archive });
        this.fields = new Map([...fields].sort(([a], [b]) => a - b));
    }

    private onDisc(field: number): FieldOnDisc {
        const found = this.fields.get(field);
        guardNotNull(found, `no field ${field} on these discs`);
        return found;
    }

    private read(field: number): ReadField {
        const { files, archive } = this.onDisc(field);
        const data = readFf8Field(archive.unpack(files.data));
        const tiles = readFf8Tiles(data.tiles);
        return { data, things: readFf8Script(data.script), tiles, frame: ff8FrameOf(tiles, data.reach) };
    }

    /** What one look at every field gives. It takes most of a minute in the app, so it is looked once. */
    private everyField(): ReadonlyMap<number, FieldInShort> {
        this.inShort ??= new Map([...this.fields].map(([field, { files, archive }]): [number, FieldInShort] => {
            const { code, fights, script } = readFf8Field(archive.unpack(files.data));
            const told = readFf8Script(script).flatMap(t => t.scripts.flatMap(scanFf8Script));
            return [field, { code, name: this.ownName(told), random: fights, scripted: ff8ScriptedFights(told) }];
        }));
        return this.inShort;
    }

    /** The name a field's own script gives the menu; most do, and one without keeps the last place's. */
    private ownName(told: readonly Ff8Told[]): string | null {
        this.words ??= this.archives[0]?.placeNames() ?? [];
        const place = told.find(t => t.op === OP.setPlace)?.stack.at(-1);
        const name = place === undefined || place === null ? null : this.words[place];
        return name && name !== NO_NAME ? name : null;
    }

    /**
     * The names to borrow: by the makers' name for the rooms, and before that by the discs as well. A place the story comes back to has rooms
     * of its own for each time, on other discs, and the disc may call the first ones something else.
     */
    private namesByStem(): ReadonlyMap<string, string> {
        const stems = new Map<string, string>();
        for (const [field, { code, name }] of this.everyField()) {
            if (name === null) continue;
            const [town = name] = name.split('- ');
            for (const [stem, called] of [[stemOf(code), name], [code.slice(0, WHERE), town]] as const) {
                for (const key of [stem, ...this.discsOf(field).map(disc => `${stem} ${disc}`)]) if (!stems.has(key)) stems.set(key, called);
            }
        }
        return stems;
    }

    private discsOf(field: number): number[] {
        return this.archives.flatMap((archive, disc) => (archive.fields.has(field) ? [disc] : []));
    }

    /** One without a name of its own has that of the rooms its makers named alike, or else of the town they are in: of those on a disc with it, if there are any. */
    private readonly nameOf = (field: number): string => {
        const known = this.everyField().get(field);
        /* on a disc that isn't here */
        if (known === undefined) return `Field ${field}`;
        this.stems ??= this.namesByStem();
        const alike = [stemOf(known.code), known.code.slice(0, WHERE)];
        const [disc] = this.discsOf(field);
        const borrowed = [...alike.map(stem => `${stem} ${disc}`), ...alike].flatMap(key => this.stems?.get(key) ?? []);
        return FF8_VEHICLES[field] ?? known.name ?? borrowed[0] ?? `Field ${field}`;
    };

    private readonly sold = (): Ff8Ware[][] => (this.wares ??= this.firstDisc().shops());
    private readonly spellOf = (drawPoint: number): string | null => {
        guard(drawPoint > 0 && drawPoint <= DRAW_POINTS.count, () => `there is no draw point ${drawPoint}`);
        return FF8_SPELLS[(this.boot()[DRAW_POINTS.at + drawPoint] ?? 0) & DRAW_POINTS.spell] || null;
    };

    /** Everybody one fights, once: the list, and the page of each. */
    private foeBook(): Ff8FoeBook {
        const first = this.firstDisc();
        this.foes ??= ff8FoeBook({ fights: ff8FightsOn(first), fields: this.fieldFights(), world: new Ff8WorldFiles(first).fights() });
        return this.foes;
    }

    everyEnemy(): readonly number[] {
        return this.foeBook().enemies;
    }

    private readonly foeOf = (enemy: number): Ff8FoePage | undefined => this.foeBook().pageOf(enemy);

    private floorOf(field: number, { data, things, frame }: ReadField): PaintedFloor {
        return ff8Floor(field, { name: this.nameOf(field), field: data, frame, finds: ff8Finds(data, things) }, { nameOf: this.nameOf, spellOf: this.spellOf, foeOf: this.foeOf, sold: this.sold() });
    }

    /** For each way out onto the World Map, the first field that has it. */
    private worldPlaces(): Ff8WorldPlace[] {
        const places = new Map<number, number>();
        for (const [field, { files, archive }] of this.fields) {
            const data = readFf8Field(archive.unpack(files.data));
            for (const { landing } of ff8Finds(data, readFf8Script(data.script)).exits) if (landing !== null && !places.has(landing)) places.set(landing, field);
        }
        return [...places].map(([landing, field]) => ({ landing, field, name: this.nameOf(field).split('- ')[0] ?? this.nameOf(field) }));
    }

    world(stage: number, isPicture: boolean): AssetOutput[] {
        const first = this.firstDisc();
        const files = new Ff8WorldFiles(first);
        const landings = files.landings();
        const pins = ff8WorldPins({ entrances: first.worldEntrances(), landings, nameOf: this.nameOf, isHere: field => this.fields.has(field) });
        const { drawing, location } = ff8WorldMap(files, stage, { names: ff8WorldNames(this.worldPlaces(), landings), pins });
        return [isPicture ? paintFf8World(files, stage) : { kind: 'floorplan', id: ff8WorldAt(stage), drawing }, { kind: 'location', id: ff8WorldAt(stage), location }];
    }

    private firstDisc(): Ff8Archive {
        const [first] = this.archives;
        guardNotNull(first, 'no disc to read from');
        return first;
    }

    icons(): AssetOutput[] {
        return ff8Icons(this.firstDisc().menuPictures());
    }

    /** Every place by its name, with who is fought there. */
    fieldFights(): Ff8FieldFights[] {
        return [...this.everyField()].map(([field, { code, random, scripted }]) => ({ field, code, place: this.nameOf(field), random, scripted }));
    }

    /** Every enemy of these discs, each with its card's picture where it has a card. */
    enemies(): AssetOutput[] {
        const first = this.firstDisc();
        const { notes } = this.foeBook();
        const cards = ff8CardPictures(first.menuPictures());
        const shown = [...new Set(Object.values(notes.actors).flatMap(a => (a.picture === undefined ? [] : [a.picture])))];
        const pictures = cards.flatMap((card, i): AssetOutput[] => (shown.includes(ff8FoePicture(i)) ? [{ kind: 'image', id: ff8FoePicture(i), purpose: 'actor', encoding: { format: 'webp', lossless: true }, ...card }] : []));
        return [{ kind: 'notes', id: FF8_FOES_ASSET, json: JSON.stringify(notes) }, ...pictures];
    }

    fieldMap(field: number): AssetOutput[] {
        const { layer, drawing } = this.floorOf(field, this.read(field));
        return [{ kind: 'floorplan', id: layer.id, drawing }, locationOf(layer)];
    }

    /** The place comes again with its picture, the same: the app looks again only when a part writes one. */
    fieldPicture(field: number): AssetOutput[] {
        const read = this.read(field);
        const { files, archive } = this.onDisc(field);
        const { layer } = this.floorOf(field, read);
        const { tiles, spare } = ff8TilesShown(read.tiles, ff8OpeningStates(read.things), ff8OpeningShades(read.things));
        const laid = ff8Laid(tiles, read.data.reach, ff8Slides(read.things));
        return [paintedPicture(layer.id, read.frame, paintFf8Field({ tiles: laid, spare }, read.frame, readFf8Pixels(archive.unpack(files.pixels)))), locationOf(layer)];
    }
}

function locationOf(layer: PaintedFloor['layer']): AssetOutput {
    const { id, name, viewBox } = layer;
    guardNotNull(viewBox, `${id} has no size`);
    return { kind: 'location', id, location: { name, map: { viewBox, hysteresisMs: HYSTERESIS_MS, layers: [layer] } } };
}

export const ff8DiscsOf = (discs: readonly Ff8Disc[]): Ff8Discs =>
    new Ff8Discs(discs.map(disc => new Ff8Archive(disc)), () => {
        const [disc] = discs;
        guard(disc !== undefined, 'no disc to read the boot program from');
        return disc.exe.bytes;
    });

/** The parts, in the order they are built, each with the line the player reads while it is. */
export function ff8Parts(fields: Iterable<number>): AssetDescriptor[] {
    const all = [...fields];
    const each = (prefix: string, what: string): AssetDescriptor[] => all.map(field => ({ id: `${prefix}${ff8FieldLocation(field)}`, label: `Field ${field}: ${what}`, locations: [ff8FieldLocation(field)] }));
    const worlds = (prefix: string, label: string): AssetDescriptor[] => FF8_WORLD_STAGES.map(ff8WorldAt).map(id => ({ id: `${prefix}${id}`, label, locations: [id] }));
    return [{ id: FF8_ICONS_ASSET, label: 'Faces and cards' }, ...each('', 'map'), ...worlds('', 'World Map'), ...each(PICTURE, 'picture'), ...worlds(PICTURE, 'World Map: picture'), { id: FF8_FOES_ASSET, label: 'Enemies' }];
}

export function buildFf8Part(id: string, discs: Ff8Discs): AssetOutput[] {
    if (id === FF8_ICONS_ASSET) return discs.icons();
    if (id === FF8_FOES_ASSET) return discs.enemies();
    const isPicture = id.startsWith(PICTURE);
    const place = isPicture ? id.slice(PICTURE.length) : id;
    const stage = FF8_WORLD_STAGES.find(s => ff8WorldAt(s) === place);
    if (stage !== undefined) return discs.world(stage, isPicture);
    const field = Number(/^field-(\d+)$/.exec(place)?.[1]);
    guard(Number.isInteger(field), `unknown Final Fantasy VIII part "${id}"`);
    return isPicture ? discs.fieldPicture(field) : discs.fieldMap(field);
}

/** Why there is nothing to build: another release's disc, or none. */
function nothingFrom(inputs: readonly InputFile[]): AssetList {
    const other = inputs
        .filter(f => !isCoreInput(f.name))
        .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
        .find(f => f.id !== null && SERIAL.test(f.id));
    const note = other
        ? `${other.name} is Final Fantasy VIII ${other.id}, which isn’t supported.`
        : 'No Final Fantasy VIII disc found: choose the .bin or .iso files of your US discs.';
    return { assets: [], notes: [note] };
}

export function ff8ExtractorFor(builds: readonly Ff8Build[]): AssetExtractor {
    let last: { readonly key: string; readonly discs: Ff8Discs } | null = null;
    const readDiscs = (inputs: readonly InputFile[]): Ff8Discs | null => {
        const files = inputs.filter(f => !isCoreInput(f.name));
        const key = files.map(f => `${f.name} ${f.size}`).join('\n');
        if (last?.key === key) return last.discs;
        const found = files
            .flatMap(file => {
                const disc = openPsxDisc(file);
                const build = builds.find(b => b.id === disc?.buildId);
                return disc && build ? [{ build, disc }] : [];
            })
            .sort((a, b) => a.build.disc - b.build.disc);
        if (found.length === 0) return null;
        last = { key, discs: ff8DiscsOf(found.map(f => f.disc)) };
        return last.discs;
    };
    return {
        listAssets(inputs): AssetList {
            const discs = readDiscs(inputs);
            return discs === null ? nothingFrom(inputs) : { assets: ff8Parts(discs.fields.keys()), notes: [] };
        },
        buildAsset(id, inputs): AssetOutput[] {
            const discs = readDiscs(inputs);
            guardNotNull(discs, 'no Final Fantasy VIII disc in the chosen files');
            return buildFf8Part(id, discs);
        },
    };
}
