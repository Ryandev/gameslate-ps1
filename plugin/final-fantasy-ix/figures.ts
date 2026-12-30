import { guard, guardNotNull } from '@mabelguide/sdk';
import { HOME, placeIn, placePoint, turnXyz, type ModelCorner, type ModelFace, type Placement } from '../model-render.js';
import { emptyVram, loadVramBlock, VRAM } from '../psx-vram.js';
import { FF9_PART, firstOf, readFf9Box, type Ff9Part } from './archive.js';

/*
 * An enemy as it stands in its fight, built from the player's disc: its bones and faces, turned by the first frame
 * of the way it waits, with the pictures where its battle's file puts them in video memory (README, "Where it's from").
 */
const HEADER = { bones: 0x02, groups: 0x03, bonesAt: 0x0c, groupsAt: 0x10 } as const;
const GROUP = { bytes: 0x28, counts: 0x02, cornersOf: 0x14, corners: 0x18, faces: 0x1c, uvs: 0x20 } as const;
/** The two kinds of face the enemies are made of come first in a group, four corners and then three; the six other kinds have none. */
const FACES = [
    { corners: 4, bytes: 0x18, uvs: 0x08, texture: 0x13 },
    { corners: 3, bytes: 0x14, uvs: 0x0c, texture: 0x06 },
] as const;
const KINDS_OF_FACE = 8;
const MOTION = { root: 0x04, fixed: 0x0a, high: 0x0c, low: 0x10, key: 8 } as const;
/** What an enemy's own row in its battle says of its looks. */
const LOOKS = { model: 0x1e, motion: 0x20, hidden: 0x2c } as const;
const INFO = { count: 1, rows: 4, row: 12, table: 0x04 } as const;
const TIM_HEAD = 8;
const AXES = [0, 1, 2] as const;

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

export interface Ff9Looks {
    readonly model: number;
    readonly motion: number;
    /** The groups of faces that aren't drawn, a bit each. */
    readonly hidden: number;
}
export function ff9LooksOf(row: Uint8Array): Ff9Looks {
    const view = viewOf(row);
    return { model: view.getUint16(LOOKS.model, true), motion: view.getUint16(LOOKS.motion, true), hidden: view.getUint16(LOOKS.hidden, true) };
}

interface Skin {
    readonly page: number;
    readonly colours: number;
    readonly du: number;
    readonly dv: number;
    readonly x: number;
    readonly y: number;
}
/** Where each picture of a model goes, as its battle's file has it. */
function skinsOf(battle: readonly Ff9Part[], model: number): Skin[] {
    const info = firstOf(battle, FF9_PART.skins);
    const view = viewOf(info);
    const rows = Array.from({ length: view.getUint8(INFO.count) }, (_, i) => INFO.rows + INFO.row * i);
    for (const row of rows) {
        if (view.getUint16(row, true) !== model) continue;
        const word = view.getUint32(row + INFO.table, true);
        const [pages, count] = [row + (word & 0xffffff), word >>> 24];
        const [moves, places] = [pages + 4 * count, pages + 8 * count];
        return Array.from({ length: count }, (_, i) => ({
            page: view.getUint16(pages + 4 * i, true), colours: view.getUint16(pages + 4 * i + 2, true),
            du: view.getInt16(moves + 4 * i, true), dv: view.getInt16(moves + 4 * i + 2, true),
            x: view.getUint16(places + 8 * i, true), y: view.getUint16(places + 8 * i + 2, true),
        }));
    }
    throw new Error(`the battle’s file doesn’t say where the pictures of model ${model} go`);
}

/** The model's pictures, each put where its battle has it. */
function videoOf(pictures: Ff9Part | undefined, skins: readonly Skin[]): Uint16Array {
    const words = emptyVram();
    for (const [i, { x, y, colours }] of skins.entries()) {
        const picture = pictures?.things[i]?.bytes.slice();
        guardNotNull(picture, `the model has no picture ${i}`);
        const view = viewOf(picture);
        const image = TIM_HEAD + view.getUint32(TIM_HEAD, true);
        guard(((picture[4] ?? 0) & 8) !== 0 && image + 12 <= picture.length, `picture ${i} has no colours of its own`);
        for (const [at, value] of [[TIM_HEAD + 4, (colours & 63) * 16], [TIM_HEAD + 6, colours >> 6], [image + 4, x], [image + 6, y]] as const) view.setUint16(at, value, true);
        loadVramBlock(words, picture, TIM_HEAD);
        loadVramBlock(words, picture, image);
    }
    return words;
}

const eightBits = (five: number): number => (five << 3) | (five >> 2);
function texelOf(video: Uint16Array, { page, colours, du, dv }: Skin): ModelFace['texel'] {
    const depth = (page >> 7) & 3;
    guard(depth < 2, `a picture has pixels of a kind no enemy uses (${depth})`);
    const [left, top] = [(page & 15) * 64, ((page >> 4) & 1) * 256];
    const row = (colours >> 6) * VRAM.width + (colours & 63) * 16;
    return (u, v) => {
        const [x, y] = [(u + du) & 255, (v + dv) & 255];
        const word = video[(top + y) * VRAM.width + left + (depth === 1 ? x >> 1 : x >> 2)] ?? 0;
        const colour = video[row + (depth === 1 ? (word >> (8 * (x & 1))) & 255 : (word >> (4 * (x & 3))) & 15)] ?? 0;
        return colour === 0 ? 0 : ((255 << 24) | (eightBits((colour >> 10) & 31) << 16) | (eightBits((colour >> 5) & 31) << 8) | eightBits(colour & 31)) >>> 0;
    };
}

/** Each bone in the model's own space, in the first frame of a motion. */
function bonesOf(header: Uint8Array, motion: Uint8Array): Placement[] {
    const [bones, keys] = [viewOf(header), viewOf(motion)];
    const angle = (table: number, bone: number, axis: number): number => {
        const key = table + MOTION.key * bone;
        const value = keys.getUint16(key + 2 * axis, true);
        return (keys.getUint16(key + 6, true) >> axis) & 1 ? value : keys.getUint8(value);
    };
    const [high, low] = [keys.getUint32(MOTION.high, true), keys.getUint32(MOTION.low, true)];
    const turned = (bone: number, axis: number): number => (((angle(high, bone, axis) << 4) | (low === 0 ? 0 : angle(low, bone, axis) & 15)) & 0xfff);
    const root = (axis: number): number => {
        const value = MOTION.root + 2 * axis;
        return (keys.getUint16(MOTION.fixed, true) >> axis) & 1 ? keys.getInt16(value, true) : keys.getInt16(keys.getUint16(value, true), true);
    };
    const placed: Placement[] = [];
    for (let bone = 0; bone < bones.getUint8(HEADER.bones); bone++) {
        const turn = turnXyz([turned(bone, 0), turned(bone, 1), turned(bone, 2)]);
        const at = bones.getUint32(HEADER.bonesAt, true) + 4 * bone;
        const parent = bone === 0 ? HOME : placed[bones.getUint8(at + 3)];
        guardNotNull(parent, `bone ${bone} hangs from one that comes after it`);
        placed.push(placeIn(parent, { turn, at: bone === 0 ? [root(0), root(1), root(2)] : [0, 0, bones.getInt16(at, true)] }));
    }
    return placed;
}

function facesOf(header: Uint8Array, group: number, bones: readonly Placement[], texels: readonly ModelFace['texel'][]): ModelFace[] {
    const view = viewOf(header);
    const at = view.getUint32(HEADER.groupsAt, true) + GROUP.bytes * group;
    const [cornersOf, corners, uvs] = [GROUP.cornersOf, GROUP.corners, GROUP.uvs].map(field => view.getUint32(at + field, true));
    const points = bones.flatMap((bone, i) => Array.from({ length: view.getUint16((cornersOf ?? 0) + 2 * i, true) }, () => bone))
        .map((bone, i) => { const [x = 0, y = 0, z = 0] = AXES.map(axis => view.getInt16((corners ?? 0) + 8 * i + 2 * axis, true)); return placePoint(bone, [x, y, z]); });
    const counts = Array.from({ length: KINDS_OF_FACE }, (_, i) => view.getUint16(at + GROUP.counts + 2 * i, true));
    guard(counts.slice(FACES.length).every(n => n === 0), 'the model has faces of a kind no enemy has');
    let from = view.getUint32(at + GROUP.faces, true);
    return FACES.flatMap((kind, k) => Array.from({ length: counts[k] ?? 0 }, () => {
        const face = from;
        from += kind.bytes;
        const texel = texels[view.getUint8(face + kind.texture)];
        guardNotNull(texel, 'a face has a picture the model hasn’t');
        const corner = (i: number): ModelCorner => {
            const point = points[view.getUint16(face + 2 * i, true)];
            guardNotNull(point, 'a face has a corner the model hasn’t');
            const uv = (uvs ?? 0) + 2 * view.getUint16(face + kind.uvs + 2 * i, true);
            return { point, u: view.getUint8(uv), v: view.getUint8(uv + 1) };
        };
        const [a, b, c] = [corner(0), corner(1), corner(2)];
        return kind.corners === 3 ? [{ corners: [a, b, c] as const, texel }] : [{ corners: [a, b, c] as const, texel }, { corners: [b, corner(3), c] as const, texel }];
    }).flat());
}

/** The faces of an enemy, from its battle's file and its model's. */
export function ff9Figure(battleFile: Uint8Array, looks: Ff9Looks, modelFile: Uint8Array): ModelFace[] {
    const parts = readFf9Box(modelFile).filter(p => p.kind === FF9_PART.boxes).flatMap(p => p.things.flatMap(t => readFf9Box(t.bytes)));
    const header = firstOf(parts, FF9_PART.model);
    const motion = parts.filter(p => p.kind === FF9_PART.motion).flatMap(p => p.things).find(t => t.id === looks.motion);
    guardNotNull(motion, `model ${looks.model} has no motion ${looks.motion}`);
    const skins = skinsOf(readFf9Box(battleFile), looks.model);
    const video = videoOf(parts.find(p => p.kind === FF9_PART.pictures), skins);
    const [bones, texels] = [bonesOf(header, motion.bytes), skins.map(skin => texelOf(video, skin))];
    const groups = Array.from({ length: viewOf(header).getUint8(HEADER.groups) }, (_, i) => i);
    const shown = groups.filter(i => ((looks.hidden >> i) & 1) === 0);
    /* one that makes an entrance begins its fight unseen, all of it */
    return (shown.length > 0 ? shown : groups).flatMap(i => facesOf(header, i, bones, texels));
}
