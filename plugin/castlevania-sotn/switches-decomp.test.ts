import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SOTN_SWITCHES } from './switches.js';
import type { SotnSwitchSpec } from './switch-spec.js';

/*
 * Each row of the switches' tables against the decomp: its id is the place of its code, and its flag
 * and bit are the ones the code named for it sets.
 */
const decomp = process.env.SOTN_DECOMP;
const STAGES = path.join(decomp ?? '', 'src/st');

/** Whether the US PlayStation build of a stage takes an `#if`'s lines. */
function takes(directive: string, inverted: boolean): boolean {
    if (/INVERTED_STAGE/.test(directive)) return inverted !== /!defined|ifndef/.test(directive);
    if (/TARGET_PSP|PLATFORM_PSYZ/.test(directive)) return /!=|!defined|ifndef/.test(directive);
    if (/BOSS_IS|STAGE_IS/.test(directive)) return /!defined|ifndef/.test(directive);
    return true;
}

/** The lines the build takes, its `#define`d flag names written out. */
function preprocessed(code: string, inverted: boolean): string {
    const open: boolean[] = [];
    const names = new Map<string, string>();
    const lines = code.split('\n').filter(line => {
        if (/^#\s*if/.test(line)) open.push(takes(line, inverted));
        else if (/^#\s*el/.test(line)) open.push(!open.pop());
        else if (/^#\s*endif/.test(line)) open.pop();
        else {
            if (!open.every(Boolean)) return false;
            const define = /^#define (\w+) (\w+)$/.exec(line);
            if (define?.[1] && define[2]) names.set(define[1], define[2]);
            return !line.startsWith('#');
        }
        return false;
    });
    return [...names].reduce(
        (text, [name, value]) => text.replaceAll(`g_CastleFlags[${name}]`, `g_CastleFlags[${value}]`),
        lines.join('\n'),
    );
}

const isInverted = (stageDir: string): boolean => /^R/.test(stageDir);

/** The names in the stage's `EntityUpdates[]`, in order. */
function entityCode(stageDir: string): string[] {
    const init = fs.readFileSync(path.join(STAGES, stageDir.toLowerCase(), 'e_init.c'), 'utf8');
    const table = /EntityUpdates\[\] = \{([\s\S]*?)\n\};/.exec(preprocessed(init, isInverted(stageDir)))?.[1] ?? '';
    return table
        .replace(/\/\*.*?\*\/|\/\/.*/g, '')
        .split(',')
        .map(n => n.trim())
        .filter(n => /^\w+$/.test(n));
}

/** A function's own text, from the stage's folder or a header it includes. */
function bodyOf(stageDir: string, name: string): string {
    const dir = path.join(STAGES, stageDir.toLowerCase());
    for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.c') && !f.endsWith('_psp.c'))) {
        const own = fs.readFileSync(path.join(dir, file), 'utf8');
        const headers = [...own.matchAll(/#include "\.\.\/(\w+\.h)"/g)].map(m => path.join(STAGES, m[1] ?? ''));
        for (const text of [own, ...headers.map(h => fs.readFileSync(h, 'utf8'))]) {
            const code = preprocessed(text, isInverted(stageDir));
            const at = code.indexOf(`void ${name}(Entity* self) {`);
            if (at >= 0) return code.slice(at, code.indexOf('\n}', at));
        }
    }
    throw new Error(`${stageDir}: no ${name}`);
}

/** The values a function gives a castle flag, `self->params` being the row's. */
function valuesSet(body: string, spec: SotnSwitchSpec): number[] {
    return [...body.matchAll(/g_CastleFlags\[(\w+)\]\s*\|?=\s*([^=;][^;]*);/g)]
        .filter(m => m[1] === spec.doneBy?.flag)
        .map(m => {
            const value = (m[2] ?? '').replace(/^\((.*)\)$/, '$1');
            if (value === 'true') return 1;
            if (/^\d+$/.test(value)) return Number(value);
            if (value === '1 << self->params') return 1 << (spec.params ?? NaN);
            const named = new RegExp(`const int ${value} = \\(1 << (\\d)\\);`).exec(body)?.[1];
            if (named === undefined) throw new Error(`${spec.id}: can't read "${value}"`);
            return 1 << Number(named);
        });
}

describe.skipIf(!decomp)("SOTN-59, SOTN-60, SOTN-62: each switch is the decomp's", () => {
    it.each(SOTN_SWITCHES)('$id: its id is the place of $code', spec => {
        expect(entityCode(spec.stageDir)[spec.entityId - 1]).toBe(spec.code);
        const own = bodyOf(spec.stageDir, spec.code);
        /* code that puts it at a fixed place on the screen overrules the layout: the row must say so (the disc's own code finds the rest, switches.test.ts) */
        if (/self->pos[XY]\.i\.hi = \d+;/.test(own)) expect(spec.placedByCode).toBe(true);
        if (spec.doneBy === undefined) return;
        /* what another's code sets, its own code still reads */
        expect(own).toContain(`g_CastleFlags[${spec.doneBy.flag}]`);
        const values = valuesSet(bodyOf(spec.stageDir, spec.setBy ?? spec.code), spec);
        const { bit } = spec.doneBy;
        expect(values.length).toBeGreaterThan(0);
        if (bit !== undefined) expect(values).toContain(1 << bit);
    });
});
