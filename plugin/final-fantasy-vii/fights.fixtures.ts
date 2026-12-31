import { FF7_ENEMY, FF7_SCENE } from './addresses.js';
import { readFf7Scenes } from './enemies.js';
import { ff7PeopleOf, openFf7Script } from './field-script.js';
import { readFf7Text } from './text.js';

const BATTLE = 0x70;

/** The numbers of the fights a field's scripts start by themselves, which a variable doesn't give. */
export function ff7FightsIn(bytes: Uint8Array): number[] {
    const script = openFf7Script(bytes);
    return ff7PeopleOf(script).flatMap(scripts => [...scripts.values()].flat())
        .filter(at => script.bytes[at] === BATTLE && script.bytes[at + 1] === 0)
        .map(at => script.view.getUint16(at + 2, true));
}

/* a scene's line-ups, by the community's notes on the file: the ids of its three kinds first, then four times six places of 16 bytes */
const LINE_UPS = { at: 0x118, count: 4, places: 6, placeBytes: 16, nobody: 0xffff } as const;

/** Who stands in each fight of the disc, by the fight's number. */
export function ff7LineUps(file: Uint8Array): Map<number, string[]> {
    const ups = new Map<number, string[]>();
    for (const [number, scene] of readFf7Scenes(file).entries()) {
        const view = new DataView(scene.buffer, scene.byteOffset, scene.byteLength);
        const kinds = new Map(Array.from({ length: FF7_ENEMY.kinds }, (_, kind) => {
            const at = FF7_SCENE.enemies + kind * FF7_ENEMY.bytes;
            return [view.getUint16(2 * kind, true), readFf7Text(scene.subarray(at, at + FF7_ENEMY.nameBytes))] as const;
        }));
        for (let up = 0; up < LINE_UPS.count; up++) {
            const ids = Array.from({ length: LINE_UPS.places }, (_, i) => view.getUint16(LINE_UPS.at + (up * LINE_UPS.places + i) * LINE_UPS.placeBytes, true));
            ups.set(LINE_UPS.count * number + up, [...new Set(ids)].filter(id => id !== LINE_UPS.nobody).flatMap(id => kinds.get(id) ?? []));
        }
    }
    return ups;
}
