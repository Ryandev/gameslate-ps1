import zlib from 'node:zlib';
import { FF7_ENEMY, FF7_SCENE } from './addresses.js';
import type { Ff7EnemyRecord } from './enemies.js';
import { letters } from './field.fixtures.js';

/* made-up enemies: none of the game's records is here */
const SCENE_BYTES = 0x1e80;

export function sceneOf(kinds: readonly Ff7EnemyRecord[]): Uint8Array {
    const scene = new Uint8Array(SCENE_BYTES).fill(0xff);
    const view = new DataView(scene.buffer);
    for (const [kind, { name, level, hp, model, affinities, drops, steals, morphs }] of kinds.entries()) {
        const at = FF7_SCENE.enemies + kind * FF7_ENEMY.bytes;
        scene.set(letters(name), at + FF7_ENEMY.name);
        view.setUint8(at + FF7_ENEMY.level, level);
        view.setUint16(FF7_SCENE.models + 2 * kind, model, true);
        view.setUint32(at + FF7_ENEMY.hp, hp, true);
        for (const [i, { what, how }] of affinities.entries()) {
            view.setUint8(at + FF7_ENEMY.affinities + i, what);
            view.setUint8(at + FF7_ENEMY.affinityKinds + i, how);
        }
        for (const [i, [thing, chance]] of [...drops.map(d => [d, 8] as const), ...steals.map(s => [s, FF7_ENEMY.stolen | 8] as const)].entries()) {
            view.setUint8(at + FF7_ENEMY.carriedChances + i, chance);
            view.setUint16(at + FF7_ENEMY.carried + 2 * i, thing, true);
        }
        for (const thing of morphs) view.setUint16(at + FF7_ENEMY.morph, thing, true);
    }
    return scene;
}

/** The disc's file: blocks of 0x2000 bytes, each a table of 16 starts, in words, and the packed scenes. */
export function fightsFile(blocks: readonly (readonly Uint8Array[])[]): Uint8Array {
    const file = new Uint8Array(blocks.length * 0x2000).fill(0xff);
    const view = new DataView(file.buffer);
    for (const [n, scenes] of blocks.entries()) {
        let at = 0x40;
        for (const [i, scene] of scenes.entries()) {
            const packed = zlib.gzipSync(scene);
            view.setUint32(n * 0x2000 + 4 * i, at / 4, true);
            file.set(packed, n * 0x2000 + at);
            at += Math.ceil(packed.length / 4) * 4;
        }
    }
    return file;
}

export const madeEnemy = (name: string, level: number, affinities: readonly (readonly [number, number])[] = [], carries: Partial<Pick<Ff7EnemyRecord, 'drops' | 'steals' | 'morphs'>> = {}): Ff7EnemyRecord => ({
    name, level, hp: 70_000 + level, model: level, affinities: affinities.map(([what, how]) => ({ what, how })), drops: [], steals: [], morphs: [], ...carries,
});
