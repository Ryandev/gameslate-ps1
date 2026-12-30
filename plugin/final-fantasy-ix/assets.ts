import { guard, guardNotNull, isCoreInput, type AssetDescriptor, type AssetList, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { renderFigures } from '../model-render.js';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import type { Vec3 } from '../topdown.js';
import type { Ff9Build } from './addresses.js';
import { FF9_FOLDER, FF9_PART, firstOf, openFf9Archive, readFf9Place, type Ff9Archive, type Ff9File, type Ff9Part } from './archive.js';
import { ff9Exits, ff9Finds, ff9SheetsAtStart } from './finds.js';
import { ff9Buried, ff9BuriedPins, type Ff9Buried } from './buried.js';
import { ff9Icons, FF9_FACES_FILE, FF9_ICONS_ASSET, FF9_MENU_FILE } from './icons.js';
import { ff9Figure, type Ff9Looks } from './figures.js';
import { ff9Carries, ff9FieldFights, ff9FoeCards, ff9FoePicture, FF9_FOES_ASSET } from './foe-notes.js';
import { FF9_AREA_LISTS, readFf9Battle, readFf9WorldFights, type Ff9Foe } from './foes.js';
import { ff9GearList, FF9_ABILITY_NAMES, FF9_GEAR_ASSET } from './gear.js';
import { readFf9Ground } from './ground.js';
import { ff9Floor, ff9GroundSeen, ff9PictureOutput, ff9Shows, type Ff9Floor } from './map.js';
import { ff9FieldLocation, ff9PlaceOf, FF9_WORLD_ID } from './places.js';
import { ff9FrameOf, ff9TilesOf, ff9Video, paintFf9Tiles, readFf9Scene, type Ff9Frame, type Ff9Tile } from './scene.js';
import { readFf9NameList } from './text.js';
import { readFf9PlaceName, readFf9Script } from './script.js';
import { ff9HasWorld, openFf9World, readFf9AreaPack, readFf9SharedPictures } from './world-files.js';
import { FF9_WORLDS, type Ff9World } from './world-times.js';
import { ff9WorldMap, paintFf9World } from './world-map.js';
import { ff9WaysIn, ff9WorldPins, type Ff9WayIn } from './world-places.js';

/*
 * What the player's discs give: each field's map, painted picture and name, and the World Map. A disc holds only
 * the fields its part of the story needs, so all four are asked for. Each field is a part of its own, so one that
 * can't be read fails alone, with its reason. The pictures come after every outline.
 */
/** The US release's four, and the European ones. */
const SERIAL = /^SL(?:US-(?:01251|01295|01296|01297)|ES-\d{5})\./;
const PICTURE = 'picture-';
const HYSTERESIS_MS = 500;
/** The enemies' pictures come in shares, so that several threads draw them. */
const FOE_PICTURES = 'foe-pictures-';
const FOE_SHARES = 12;
/** Turned a little to the side, so that its depth is seen: 4096ths. */
const [FOE_SIZE, FOE_TURNED] = [128, 300];

interface Ff9PaintedSide extends Ff9Floor {
    readonly tiles: readonly Ff9Tile[];
    readonly frame: Ff9Frame;
    readonly parts: readonly Ff9Part[];
}

interface FieldOnDisc {
    readonly file: Ff9File;
    readonly archive: Ff9Archive;
}

interface BattleOnDisc extends FieldOnDisc {
    readonly foes: readonly Ff9Foe[];
}

/** Everything the parts share, read once: the discs' lists of files, and the names read so far. */
export class Ff9Discs {
    readonly fields: ReadonlyMap<number, FieldOnDisc>;
    private readonly names = new Map<number, string>();

    constructor(
        private readonly archives: readonly Ff9Archive[],
        /** The boot program, one and the same on every disc. */
        private readonly boot: () => Uint8Array = () => new Uint8Array(),
    ) {
        const fields = new Map<number, FieldOnDisc>();
        for (const archive of archives) for (const file of archive.filesIn(FF9_FOLDER.fields)) if (file.sectors > 0 && !fields.has(file.id)) fields.set(file.id, { file, archive });
        this.fields = new Map([...fields].sort(([a], [b]) => a - b));
    }

    private partsOf(field: number): Ff9Part[] {
        const found = this.fields.get(field);
        guardNotNull(found, `no field ${field} on these discs`);
        return readFf9Place(found.archive.read(found.file));
    }

    private keepName(field: number, script: Uint8Array): string {
        const name = readFf9PlaceName(script) ?? `Field ${field}`;
        this.names.set(field, name);
        return name;
    }

    /** One on a disc that isn't here, or that can't be read, has its number: its own map says why. */
    private readonly nameOf = (field: number): string => {
        const known = this.names.get(field);
        if (known !== undefined) return known;
        if (!this.fields.has(field)) return `Field ${field}`;
        try {
            return this.keepName(field, firstOf(this.partsOf(field), FF9_PART.script));
        } catch {
            /* Recovered: the field's own part fails with this same reason, and a door to it still has its number */
            return `Field ${field}`;
        }
    };

    /** A field from each side it is painted from that has ground in it, the one with the most first. */
    private read(field: number): Ff9PaintedSide[] {
        const parts = this.partsOf(field);
        const scriptBytes = firstOf(parts, FF9_PART.script);
        const script = readFf9Script(scriptBytes);
        const scene = readFf9Scene(firstOf(parts, FF9_PART.scene));
        const ground = readFf9Ground(firstOf(parts, FF9_PART.ground)).triangles.map(t => t.corners);
        const turned = ff9SheetsAtStart(script);
        /* a film's own field puts its whole picture away: it is shown as it was painted */
        const isAllAway = scene.cameras.every((_, i) => ff9TilesOf(scene, i, turned).length === 0);
        const views = scene.cameras
            .map((camera, number) => ({ camera, number, tiles: ff9TilesOf(scene, number, isAllAway ? undefined : turned) }))
            .filter(view => view.tiles.length > 0)
            .map(view => ({ ...view, frame: ff9FrameOf(view.tiles) }))
            .map(view => ({ ...view, seen: ff9GroundSeen(ground, view.camera, view.frame) }))
            .sort((a, b) => b.seen - a.seen);
        guard(views.length > 0, () => `field ${field} has no picture`);
        const sides = views.filter((view, i) => i === 0 || view.seen > 0);
        const others = scene.cameras.map((_, i) => i).filter(i => !sides.some(s => s.number === i));
        const [exits, finds, name] = [ff9Exits(script), ff9Finds(script), this.keepName(field, scriptBytes)];
        return sides.map(({ camera, number, tiles, frame }, i) => {
            const rest = sides.filter(s => s.number !== number);
            const shows = (world: Vec3): boolean => ff9Shows(camera, frame, world) || (i === 0 && !rest.some(s => ff9Shows(s.camera, s.frame, world)));
            const floor = ff9Floor(field, { side: i + 1, cameras: i === 0 ? [number, ...others] : [number], name, ground, camera, frame, exits, finds, shows }, this.nameOf);
            return { ...floor, tiles, frame, parts };
        });
    }

    fieldMap(field: number): AssetOutput[] {
        const sides = this.read(field);
        return [...sides.map(({ layer: { id }, drawing }): AssetOutput => ({ kind: 'floorplan', id, drawing })), locationOf(field, sides)];
    }

    /** The place comes again with its pictures, the same: the app looks again only when a part writes one. */
    fieldPicture(field: number): AssetOutput[] {
        const sides = this.read(field);
        return [...sides.map(({ layer: { id }, tiles, frame, parts }) => ff9PictureOutput(id, frame, paintFf9Tiles(tiles, frame, ff9Video(parts)))), locationOf(field, sides)];
    }

    private readonly discWith = (world: Ff9World): Ff9Archive | undefined => this.archives.find(a => ff9HasWorld(a, world));

    /** The World Maps that are on these discs: the last disc has one of its own, the others the rest. */
    get worlds(): Ff9World[] {
        return FF9_WORLDS.filter(w => this.discWith(w) !== undefined);
    }

    /** The World Map's own names, and its ways in at a point of the story. */
    private placesOf(archive: Ff9Archive, story: number): { ways: Ff9WayIn[]; buried: Ff9Buried[]; names: (string | null)[] } {
        const files = archive.filesIn(FF9_FOLDER.worlds).filter(f => f.sectors > 0).map(f => readFf9Place(archive.read(f)));
        const scripts = files.map(parts => readFf9Script(firstOf(parts, FF9_PART.script)));
        const all = scripts.flatMap(script => ff9WaysIn(script, story));
        /* there is a script for each part of the story, and they agree on what they share; a place only one of them has is that scene's, not to be gone to */
        const isScene = ({ number }: Ff9WayIn): boolean => all.filter(w => w.number === number).length < 2;
        const [first] = files;
        return {
            ways: [...new Map(all.filter(w => !isScene(w)).reverse().map(w => [w.number, w])).values()].sort((a, b) => a.number - b.number),
            /* the same list in each script that has one */
            buried: scripts.map(ff9Buried).find(spots => spots.length > 0) ?? [],
            names: first ? readFf9NameList(firstOf(first, FF9_PART.text)) : [],
        };
    }

    private fileIn(folder: number, id: number): Uint8Array {
        const found = this.archives.flatMap(archive => archive.filesIn(folder).filter(f => f.id === id && f.sectors > 0).map(file => ({ archive, file })))[0];
        guardNotNull(found, `no file ${id} in folder ${folder} on these discs`);
        return found.archive.read(found.file);
    }

    private battlesRead: ReadonlyMap<number, BattleOnDisc> | null = null;
    private battles(): ReadonlyMap<number, BattleOnDisc> {
        if (this.battlesRead) return this.battlesRead;
        const battles = new Map<number, BattleOnDisc>();
        for (const archive of this.archives) for (const file of archive.filesIn(FF9_FOLDER.battles)) if (file.sectors > 0 && !battles.has(file.id)) battles.set(file.id, { archive, file, foes: readFf9Battle(archive.read(file)) });
        this.battlesRead = battles;
        return battles;
    }

    /** One share of the enemies as they stand, each drawn from the disc its battle is on. */
    foePictures(share: number): AssetOutput[] {
        const drawn = new Map<number, { looks: Ff9Looks; battle: BattleOnDisc }>();
        for (const battle of this.battles().values())
            for (const { looks } of battle.foes.filter(ff9Carries)) if (looks.model % FOE_SHARES === share && !drawn.has(looks.model)) drawn.set(looks.model, { looks, battle });
        return [...drawn.values()].map(({ looks, battle: { archive, file } }): AssetOutput => {
            const model = archive.filesIn(FF9_FOLDER.models).find(f => f.id === looks.model && f.sectors > 0);
            guardNotNull(model, `no model ${looks.model} on the disc with its battle`);
            const picture = renderFigures([ff9Figure(archive.read(file), looks, archive.read(model))], { size: FOE_SIZE, columns: 1, turned: FOE_TURNED });
            return { kind: 'image', id: ff9FoePicture(looks.model), purpose: 'actor', encoding: { format: 'webp', lossless: true }, ...picture };
        });
    }

    /** Every kind of enemy on these discs, from the battles themselves and the scripts that begin them. */
    foes(): AssetOutput[] {
        const battles = this.battles();
        const fields = [...this.fields.keys()].flatMap(field => {
            const script = firstOf(this.partsOf(field), FF9_PART.script);
            return ff9FieldFights(field, ff9PlaceOf(this.keepName(field, script)), readFf9Script(script));
        });
        const [world] = this.worlds;
        const archive = world && this.discWith(world);
        guard(world !== undefined && archive !== undefined, 'these discs have no World Map');
        return ff9FoeCards({ foesOf: battle => battles.get(battle)?.foes ?? [], fields, world: readFf9WorldFights(readFf9AreaPack(archive, world), this.fileIn(FF9_FOLDER.programs, FF9_AREA_LISTS.program)) });
    }

    icons(): AssetOutput[] {
        return ff9Icons({ boot: this.boot(), faceFile: this.fileIn(FF9_FOLDER.shared, FF9_FACES_FILE), menuFile: this.fileIn(FF9_FOLDER.shared, FF9_MENU_FILE) });
    }

    gear(): AssetOutput[] {
        return ff9GearList(this.boot(), this.fileIn(FF9_FOLDER.programs, FF9_ABILITY_NAMES.program));
    }

    world(id: string, isPicture: boolean): AssetOutput[] {
        const world = this.worlds.find(w => w.id === id);
        guardNotNull(world, `these discs have no World Map "${id}"`);
        const archive = this.discWith(world);
        guardNotNull(archive, `no disc has the World Map "${id}"`);
        const ground = openFf9World(archive, world);
        const { ways, buried, names } = this.placesOf(archive, world.to);
        const { drawing, location } = ff9WorldMap(ground, world, [...ff9WorldPins(ground, ways, names), ...ff9BuriedPins(buried)]);
        const shape: AssetOutput = isPicture ? paintFf9World(id, ground, readFf9SharedPictures(archive, world)) : { kind: 'floorplan', id, drawing };
        return [shape, { kind: 'location', id, location }];
    }
}

type BootDisc = Pick<PsxDisc, 'findFile' | 'readRange' | 'serial'>;
export const ff9DiscsOf = (discs: readonly BootDisc[]): Ff9Discs =>
    new Ff9Discs(discs.map(openFf9Archive), () => {
        const [disc] = discs;
        const file = disc?.findFile(disc.serial.replace(/^(\w{4})-(\d{3})(\d{2})$/, '$1_$2.$3'));
        guard(disc !== undefined && file !== null && file !== undefined, 'no boot program on this disc');
        return disc.readRange(file.lba, file.size);
    });

function locationOf(field: number, sides: readonly Ff9Floor[]): AssetOutput {
    const [first] = sides;
    guardNotNull(first?.layer.viewBox, `field ${field} has no size`);
    const { name, viewBox } = first.layer;
    return { kind: 'location', id: ff9FieldLocation(field), location: { name, map: { viewBox, hysteresisMs: HYSTERESIS_MS, layers: sides.map(s => s.layer) } } };
}

/** The parts, in the order they are built, each with the line the player reads while it is. */
export function ff9Parts(fields: Iterable<number>, worlds: readonly Pick<Ff9World, 'id'>[]): AssetDescriptor[] {
    const all = [...fields];
    const each = (prefix: string, what: string): AssetDescriptor[] => all.map(field => ({ id: `${prefix}${ff9FieldLocation(field)}`, label: `Field ${field}: ${what}`, locations: [ff9FieldLocation(field)] }));
    return [
        ...worlds.map(({ id }) => ({ id, label: 'World Map', locations: [id] })),
        ...each('', 'map'),
        /* short, and what Reference and Items say of the game: before the pictures, which take minutes */
        { id: FF9_ICONS_ASSET, label: 'Faces and the menu’s signs' },
        { id: FF9_FOES_ASSET, label: 'What each enemy is weak to' },
        { id: FF9_GEAR_ASSET, label: 'What each piece of gear teaches' },
        ...worlds.map(({ id }) => ({ id: `${PICTURE}${id}`, label: 'World Map: picture', locations: [id] })),
        ...each(PICTURE, 'picture'),
        ...Array.from({ length: FOE_SHARES }, (_, i) => ({ id: `${FOE_PICTURES}${i}`, label: `Enemies: pictures ${i + 1} of ${FOE_SHARES}` })),
    ];
}

export function buildFf9Part(id: string, discs: Ff9Discs): AssetOutput[] {
    if (id === FF9_FOES_ASSET) return discs.foes();
    if (id === FF9_GEAR_ASSET) return discs.gear();
    if (id === FF9_ICONS_ASSET) return discs.icons();
    if (id.startsWith(FOE_PICTURES)) return discs.foePictures(Number(id.slice(FOE_PICTURES.length)));
    const isPicture = id.startsWith(PICTURE);
    const place = isPicture ? id.slice(PICTURE.length) : id;
    if (place.startsWith(FF9_WORLD_ID)) return discs.world(place, isPicture);
    const field = Number(/^field-(\d+)$/.exec(place)?.[1]);
    guard(Number.isInteger(field), `unknown Final Fantasy IX part "${id}"`);
    return isPicture ? discs.fieldPicture(field) : discs.fieldMap(field);
}

/** Why there is nothing to build: another release's disc, or none. */
function nothingFrom(inputs: readonly InputFile[]): AssetList {
    const other = inputs
        .filter(f => !isCoreInput(f.name))
        .map(f => ({ name: f.name, id: openPsxDisc(f)?.buildId ?? null }))
        .find(f => f.id !== null && SERIAL.test(f.id));
    const note = other
        ? `${other.name} is Final Fantasy IX ${other.id}, which isn’t supported.`
        : 'No Final Fantasy IX disc found: choose the .bin or .iso files of your US discs.';
    return { assets: [], notes: [note] };
}

export function ff9ExtractorFor(builds: readonly Ff9Build[]): AssetExtractor {
    let last: { readonly key: string; readonly discs: Ff9Discs } | null = null;
    const readDiscs = (inputs: readonly InputFile[]): Ff9Discs | null => {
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
        last = { key, discs: ff9DiscsOf(found.map(f => f.disc)) };
        return last.discs;
    };
    return {
        listAssets(inputs): AssetList {
            const discs = readDiscs(inputs);
            return discs === null ? nothingFrom(inputs) : { assets: ff9Parts(discs.fields.keys(), discs.worlds), notes: [] };
        },
        buildAsset(id, inputs): AssetOutput[] {
            const discs = readDiscs(inputs);
            guardNotNull(discs, 'no Final Fantasy IX disc in the chosen files');
            return buildFf9Part(id, discs);
        },
    };
}
