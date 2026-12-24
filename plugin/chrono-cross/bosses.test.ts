import fs from 'node:fs';
import { isValidAssetOutput, type InputFile } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import type { Placement } from '../model-render.js';
import { openPsxDisc } from '../psx-iso.js';
import { CC_BOSS_PICTURES, ccBossIcon, ccBossOutputs } from './bosses.js';
import { CC_CHARACTERS, LYNX_SPEC } from './characters.js';
import { openCcDiscFs, readExeStringTable, type CcDiscFs } from './disc-fs.js';
import { CC_BOSSES } from './manual-text.js';
import { CC_BOSS_CHAPTER } from './manual.js';
import { ccBonePlacements, ccModelFaces, ccModelParts, ccPose, ccTexture, readCcModel } from './models.js';
import { ccPack } from './pack.js';

/** Little-endian bytes from fields of 1, 2 or 4 bytes: [size, value]. */
function bytes(...fields: ReadonlyArray<readonly [1 | 2 | 4, number]>): Uint8Array {
    const out = new Uint8Array(fields.reduce((n, [size]) => n + size, 0));
    const view = new DataView(out.buffer);
    let at = 0;
    for (const [size, value] of fields) {
        if (size === 1) view.setUint8(at, value & 0xff);
        else if (size === 2) view.setUint16(at, value & 0xffff, true);
        else view.setUint32(at, value >>> 0, true);
        at += size;
    }
    return out;
}
const h = (n: number) => [2, n] as const;
const w = (n: number) => [4, n] as const;
const b = (n: number) => [1, n] as const;
const point = (x: number, y: number, z: number) => [h(x), h(y), h(z), h(0)];

const at = (x: number, y: number, z: number): Placement => ({ turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], at: [x, y, z] });
const BONES = [at(100, 0, 0), at(0, 200, 0)];

/*
 * Two objects. The first: one point on bone 0, one on bone 1, one shared by both 1:3, then a
 * triangle of all three and a second that reuses two of them. The second object: one more point,
 * and a plain triangle that names points of both.
 */
function handMadeShape(): Uint8Array {
    const first = 12;
    const firstLength = 12 + 8 + 2 * 4 + 8 + 12 + 4 + 8;
    const second = first + firstLength;
    const secondLength = 12 + 8 + 4 + 8 + 4 + 8;
    const faces = second + secondLength;
    const plain = faces + 24;
    const points = plain + 12;
    const morePoints = points + 4 * 8;
    return bytes(
        w(2), w(first), w(second),
        w(faces), w(points), w(0),
        w(2), w(0), h(1), h(0), h(1), h(1),
        w(1), w(16), w(1), h(0), h(1024), h(1), h(3072),
        w(1), h(0x24), h(2), w(0),
        w(plain), w(morePoints), w(0),
        w(1), w(0), h(1), h(0),
        w(0), w(8),
        w(1), h(0x20), h(1), w(0),
        /* points are named by byte, doubled in the first two corners, whose low bits pick the colours and page */
        b(1), b(2), b(3), b(4), b(5), b(6), h(16), h(0 * 16 + 1), h(8 * 2),
        /* -32 is the same corner of the face before; -24 its next one */
        b(7), b(8), b(9), b(10), b(11), b(12), h(-32), h(-24 * 2), h(-40 * 2 + 1),
        w(0x20112233), h(24), h(0), h(8), h(0),
        ...point(1, 2, 3), ...point(4, 5, 6), ...point(8, 0, 0), ...point(0, 8, 4),
        ...point(9, 9, 9),
    );
}

describe('CC-12: Bosses show who you fight', () => {
    it('CC-12: every boss names a picture: the roster’s own portrait of someone who joins, else one of the fight', () => {
        const bosses = ccPack.catalogue.reference?.find(s => s.id === 'bosses')?.entries ?? [];
        expect(bosses.map(e => [e.id, e.icon])).toEqual(CC_BOSSES.map(x => [`boss_${x.id}`, ccBossIcon(x.id)]));
        const roster = new Set<string>([...CC_CHARACTERS.map(c => c.id), LYNX_SPEC.id]);
        const portraits = CC_BOSSES.filter(x => !(x.id in CC_BOSS_PICTURES)).map(x => ccBossIcon(x.id));
        expect(portraits).toEqual(['char_lynx', 'char_viper', 'char_lynx', 'char_radius']);
        expect(portraits.every(p => roster.has(p))).toBe(true);
        /* the fake Serge is not shown as Serge */
        expect(ccBossIcon('dark-serge')).toBe('boss_dark-serge');
        expect(bosses.every(e => e.revealWhen !== undefined)).toBe(true);
        expect(Object.keys(CC_BOSS_CHAPTER)).toHaveLength(bosses.length);
    });

    it('CC-12: places points by their bones, shared ones between two', () => {
        const faces = ccModelFaces(handMadeShape(), BONES, () => 0xff000000);
        const [own, , plain] = faces;
        expect(faces).toHaveLength(3);
        expect(own?.corners.map(c => c.point)).toEqual([[101, 2, 3], [4, 205, 6], [27, 156, 3]]);
        expect(own?.corners.map(c => [c.u, c.v])).toEqual([[1, 2], [3, 4], [5, 6]]);
        /* the second object's own point, then two of the first's */
        expect(plain?.corners.map(c => c.point)).toEqual([[109, 9, 9], [101, 2, 3], [4, 205, 6]]);
        expect(plain?.texel(0, 0)).toBe(0xff112233);
    });

    it('CC-12: a face reuses the points of the one before by how far back they are', () => {
        const [own, reuse] = ccModelFaces(handMadeShape(), BONES, () => 0xff000000);
        const [p, q, r] = own?.corners.map(c => c.point) ?? [];
        expect(reuse?.corners.map(c => c.point)).toEqual([q, p, r]);
    });

    it.each([[0x2c, 'textured'], [0x28, 'plain']])('CC-12: both halves of a four-cornered face (%i, %s) are wound the same way', (code) => {
        const shape = 8;
        const faces = shape + 12 + 8 + 4 + 8 + 4 + 8;
        const corners = code === 0x2c
            ? [...Array.from({ length: 8 }, () => b(0)), h(0), h(16), h(16), h(24)]
            : [w(0x28ffffff), h(0), h(8), h(16), h(24)];
        const points = faces + (code === 0x2c ? 16 : 12);
        const quad = bytes(
            w(1), w(shape), w(faces), w(points), w(0),
            w(1), w(0), h(4), h(0), w(0), w(32), w(1), h(code), h(1), w(0),
            ...corners,
            /* as the disc names them: left to right, then the row below */
            ...point(0, 0, 0), ...point(9, 0, 0), ...point(0, 9, 0), ...point(9, 9, 0),
        );
        const halves = ccModelFaces(quad, BONES, () => 1).map(f => f.corners.map(c => [c.point[0] - 100, c.point[1]]));
        expect(halves).toHaveLength(2);
        for (const [p, q, r] of halves) {
            const turn = ((q?.[0] ?? 0) - (p?.[0] ?? 0)) * ((r?.[1] ?? 0) - (p?.[1] ?? 0)) - ((r?.[0] ?? 0) - (p?.[0] ?? 0)) * ((q?.[1] ?? 0) - (p?.[1] ?? 0));
            expect(turn).toBe(81);
        }
    });

    it('CC-12: a face’s two low bits pick its row of colours and its page', () => {
        const asked: number[][] = [];
        const faces = ccModelFaces(handMadeShape(), BONES, (...a) => (asked.push([...a]), 1));
        faces[0]?.texel(9, 8);
        faces[1]?.texel(9, 8);
        expect(asked).toEqual([[9, 8, 1, 0], [9, 8, 0, 1]]);
    });

    it('CC-12: refuses a bone, a point or a kind of face that isn’t there', () => {
        expect(() => ccModelFaces(handMadeShape(), BONES.slice(0, 1), () => 1)).toThrow('bone 1 of 1');
        const odd = handMadeShape();
        odd[12 + 12 + 8 + 8 + 8 + 12 + 4] = 0x30;
        expect(() => ccModelFaces(odd, BONES, () => 1)).toThrow('kind of face 48');
        expect(() => ccModelParts(bytes(w(1), w(8), w(8)))).toThrow('of 1 parts');
    });

    it('CC-12: a pose adds its turn, then its move, to each bone’s own', () => {
        const bone = (parent: number, z: number, x: number) => [w(parent), h(0), h(0), h(z), h(x), h(0), h(0), h(0), h(0)];
        const bones = bytes(w(2), ...bone(-1, 0, 10), ...bone(0, 0, 5));
        /* one movement of 1 frame: a word of bits for up to 16 bones, the frame's offset, the frame */
        const movements = bytes(w(1), w(12), w(12 + 12 + 24), w(1), w(0), w(12), h(0), h(0), h(1024), h(1), h(2), h(3), h(0), h(0), h(0), h(0), h(0), h(0));
        const [root, tip] = ccBonePlacements(bones, ccPose(movements, 0, 2));
        expect(root?.at).toEqual([11, 2, 3]);
        expect(tip?.at.map(n => Math.round(n))).toEqual([11, 7, 3]);
        expect(() => ccPose(movements, 1, 2)).toThrow('no movement 1');
    });

    it('CC-12: a texture’s images lie where their headers put them, each in its row of colours', () => {
        const image = (x: number, y: number, wide: number, high: number, fill: number) => [w(0x1100), h(0), h(0x100), h(x), h(y), h(wide), h(high), ...Array.from({ length: wide * 2 * high }, () => b(fill))];
        const colours = [w(0x1101), h(0), h(254), h(0), h(0), h(256), h(2), ...Array.from({ length: 512 }, (_, i) => h(i === 1 ? 31 : i === 258 ? 31 << 10 : 0))];
        const texel = ccTexture(bytes(w(3), w(16), w(16 + 16 + 1024), w(16 + 16 + 1024 + 16 + 16), ...colours, ...image(0, 0, 4, 2, 1), ...image(64, 2, 4, 2, 2)));
        expect(texel(7, 1, 0, 0)).toBe(0xff0000ff);
        expect(texel(8, 1, 0, 0)).toBe(0);
        expect(texel(0, 2, 1, 1)).toBe(0xffff0000);
        expect(texel(0, 1, 1, 1)).toBe(0);
        /* a colour of nothing is clear */
        expect(texel(0, 0, 1, 0)).toBe(0);
    });

    it('CC-12: a model left off Disc 1 leaves its boss without a picture; off Disc 2 it fails', () => {
        const none = (discNumber: 1 | 2): CcDiscFs => ({ discNumber, entries: [], readRecord: () => null, readRoomBin: () => null });
        expect(ccBossOutputs([none(1)])).toEqual([]);
        expect(() => ccBossOutputs([none(1), none(2)])).toThrow('missing from disc');
    });
});

/* the enemy each picture's models belong to, by the disc's own names */
const NAMES: Readonly<Record<keyof typeof CC_BOSS_PICTURES, readonly string[]>> = {
    'cape-howl': ['Solt', 'Karsh', 'Peppor'],
    'dead-head': ['Dead Head'],
    devas: ['Zoah', 'Karsh', 'Marcy'],
    sage: ['Sage'],
    garai: ['Garai'],
    miguel: ['Miguel'],
    'hells-cook': ["Hell's Cook"],
    grobyc: ['Grobyc', 'Guillot'],
    dragons: ['WaterDragon', 'EarthDragon', 'GreenDragon', 'FireDragon', 'BlackDragon', 'Sky Dragon'],
    'dark-serge': ['Dark Serge'],
    fate: ['Fate'],
    /* the game calls both of its last two by one name; only the last is on Disc 1, for New Game+ */
    'dragon-god': ['TimeDevourer'],
    'time-devourer': ['TimeDevourer'],
};
const ENEMY_NAMES = 6;
const BATTLE_PRG_RECORD = 6;
const ENEMY_MODELS_AT = 0x353f8;
const NAMED_ENEMIES = 219;
const ONLY_ON_DISC_2: ReadonlySet<string> = new Set(['fate', 'dragon-god']);

function withDisc<T>(path: string, use: (disc: CcDiscFs, exe: Uint8Array) => T): T {
    const fd = fs.openSync(path, 'r');
    try {
        const input: InputFile = {
            name: 'cc.bin',
            size: fs.fstatSync(fd).size,
            read: (o, l) => {
                const buf = new Uint8Array(l);
                fs.readSync(fd, buf, 0, l, o);
                return buf;
            },
        };
        const disc = openPsxDisc(input);
        if (!disc) throw new Error('not a PlayStation disc');
        return use(openCcDiscFs(disc), disc.exe.bytes);
    } finally {
        fs.closeSync(fd);
    }
}

describe('CC-12: against the retail discs', () => {
    for (const [variable, number] of [['CC_CD1_ROM', 1], ['CC_CD2_ROM', 2]] as const) {
        const path = process.env[variable] ?? '';
        it.skipIf(path === '')(`CC-12: Disc ${number} names each picture's models as that boss, and builds them`, { timeout: 60_000 }, () => {
            withDisc(path, (disc, exe) => {
                const names = readExeStringTable(exe, ENEMY_NAMES);
                const table = disc.readRecord(BATTLE_PRG_RECORD)?.subarray(ENEMY_MODELS_AT);
                if (!table) throw new Error('battle.prg missing');
                const namesOf = (model: number): Set<string> => new Set(names.slice(0, NAMED_ENEMIES).filter((name, i) => name !== '' && table[i * 4] === model));
                for (const [id, picture] of Object.entries(CC_BOSS_PICTURES)) {
                    const wanted = Object.entries(NAMES).find(([k]) => k === id)?.[1];
                    expect(picture.models.map(m => [...namesOf(m)]), id).toEqual(wanted?.map(n => [n]));
                    const there = picture.models.every(m => readCcModel(disc, m) !== null);
                    expect(there, id).toBe(number === 2 || !ONLY_ON_DISC_2.has(id));
                }
                const out = ccBossOutputs([disc]);
                expect(out).toHaveLength(Object.keys(CC_BOSS_PICTURES).length - (number === 1 ? ONLY_ON_DISC_2.size : 0));
                expect(out.every(o => isValidAssetOutput(o))).toBe(true);
            });
        });
    }
});
