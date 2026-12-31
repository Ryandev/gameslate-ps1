import fs from 'node:fs';
import { guardNotNull } from '@mabelguide/sdk';
import { openPsxDisc, type PsxDisc } from '../psx-iso.js';
import { mgsScript, type MgsScript, type MgsStep, type MgsValue } from './world/script.js';
import { mgsNameCode, mgsStageSectors, readMgsStage } from './world/stage-files.js';

/** The player's own two discs, for the tests that `MGS_DISCS` turns on: opened to read, and their paths never said. */
export const DISCS = (process.env.MGS_DISCS ?? '').split(':').filter(Boolean);

export function openedMgsDisc(path: string): PsxDisc {
    const handle = fs.openSync(path, 'r');
    const disc = openPsxDisc({
        name: 'disc',
        size: fs.fstatSync(handle).size,
        read: (offset, length) => {
            const bytes = new Uint8Array(length);
            return bytes.subarray(0, fs.readSync(handle, bytes, 0, length, offset));
        },
    });
    guardNotNull(disc, 'MGS_DISCS names a file that is not a PlayStation disc');
    return disc;
}

/** A place's script as it is on the disc. */
export function mgsScriptOf(disc: PsxDisc, stage: string): MgsScript {
    const file = readMgsStage(disc, stage, mgsStageSectors(disc).get(stage) ?? 0).files.find(f => f.kind === 'g' && f.name === mgsNameCode('scenerio'));
    guardNotNull(file, `the script of ${stage}`);
    return mgsScript(file.bytes);
}

const inValue = (value: MgsValue): readonly MgsStep[] => (value.kind === 'block' ? value.steps.flatMap(mgsInStep) : []);
/** A step and all inside it, whoever starts it. */
export function mgsInStep(step: MgsStep): readonly MgsStep[] {
    if (step.kind === 'set') return [step];
    return [step, ...step.values.flatMap(inValue), ...(step.kind === 'command' ? step.options.flatMap(o => o.values.flatMap(inValue)) : [])];
}
