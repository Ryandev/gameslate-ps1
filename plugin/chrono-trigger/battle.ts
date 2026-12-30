import type { Bytes, EnemyActor } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import { CT_BATTLE, CT_CHAR_OFF, decodeCtFixedText } from './addresses.js';
import { ctFoeKey } from './foes.js';
import { ctFieldPixelToWorld } from './map.js';

/*
 * A battle is fought where the party stands. Its overlay takes over the field's object table and
 * keeps its own record of each of eleven fighters: three heroes, then up to eight foes.
 */
export interface CtRawFighter {
    /** 0 to 2 the heroes in the party's order, 3 to 10 the foes */
    readonly slot: number;
    /** a hero's character, or a foe's kind */
    readonly id: number;
    /** a foe's name as the game's own window gives it; '' for a part or helper it leaves unnamed */
    readonly name: string;
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly maxMp: number;
    /** in the room's own pixels, as the field has them */
    readonly pixelX: number;
    readonly pixelY: number;
}

/*
 * The kinds whose fight is a boss's: ids from Data Crystal's list, each checked against the
 * disc's own name for it, and which are bosses from Wikibooks' walkthrough.
 */
export const CT_BOSS_KINDS: ReadonlySet<number> = new Set([
    0x0a, // Mammon M.
    0x25, 0xb0, // Zeal, twice over
    0x35, 0x37, 0xb8, // Giga Mutant, TerraMutant, Mega Mutant
    0x3a, // Retinite
    0x6f, 0xd7, // Lavos Spawn
    0x90, 0xc7, // Yakra, Yakra XIII
    0x93, // Dragon Tank
    0x95, // Golem
    0x97, 0x98, 0x99, // Masa, Mune, Masamune
    0x9a, 0xbc, 0xbd, // Azala, BlackTyrano, Rust Tyrano
    0x9b, 0x9c, // Nizbel, Nizbel II
    0x9d, 0x9e, 0xa5, 0xba, // Slash, Super Slash
    0x9f, 0xa0, 0xbb, // Flea, Flea Plus
    0xa1, 0xa2, // Dalton, Dalton Plus
    0xa9, // Heckran
    0xb3, // Zombor
    0xbe, // MotherBrain
    0xc0, // Atropos XR
    0xd1, // Giga Gaia
    0xd4, // Guardian
    0xec, // Lavos, once its copies of earlier bosses are done
    0xf6, // Son of Sun
    0xf9, 0xfa, // Magus
]);

/* Foes the game names but whose health misleads: a boss's part, or one that isn't who it seems */
const CT_NO_BAR_KINDS: ReadonlySet<number> = new Set([
    0x94, 0xad, // Grinder and Tank Head, the Dragon Tank's
    0xa6, 0xa7, 0xa8, // Ozzie, who can't be hurt behind his ice
    0xcd, 0xce, // Lavos's arm, and the core that isn't the one to beat
    0xf0, // Flea?, the double before the real one
]);

/** The game's own name for a kind of foe, from the overlay's list of them all, one after another. */
function kindName(names: Bytes, kind: number): string {
    const name: number[] = [];
    let ended = 0;
    for (let at = 0; at < CT_BATTLE.namesBytes && ended <= kind; at++) {
        const byte = names.readUInt8(at);
        if (byte === 0) ended++;
        else if (ended === kind) name.push(byte);
    }
    /* this list writes a hyphen with the item list's ampersand */
    return decodeCtFixedText(Uint8Array.from(name)).replace('&', '-');
}

/**
 * The fighters of the battle that's on: empty until the battle has set them out, null when a read
 * fails. Only the battle's overlay holds them.
 */
export function readCtBattle(memory: GameMemory): CtRawFighter[] | null {
    const read = (at: number, bytes: number) => memory.read(BigInt(at), bytes);
    const records = read(CT_BATTLE.recordsBase, CT_BATTLE.fighters * CT_BATTLE.recordBytes);
    const kinds = read(CT_BATTLE.kindsBase, CT_BATTLE.fighters);
    const roster = read(CT_BATTLE.rosterBase, CT_BATTLE.fighters);
    const xs = read(CT_BATTLE.screenXBase, CT_BATTLE.fighters);
    const ys = read(CT_BATTLE.screenYBase, CT_BATTLE.fighters);
    const cameraX = read(CT_BATTLE.cameraTileX, 1);
    const cameraY = read(CT_BATTLE.cameraTileY, 1);
    const scroll = read(CT_BATTLE.scroll, 4);
    const names = read(CT_BATTLE.namesBase, CT_BATTLE.namesBytes);
    if (!records || !kinds || !roster || !xs || !ys || !cameraX || !cameraY || !scroll || !names)
        return null;

    /* a hero who's down is still in the fight; a foe who falls has left it */
    const idOf = (slot: number) => (slot < CT_BATTLE.heroes ? roster : kinds).readUInt8(slot);
    const present = Array.from({ length: CT_BATTLE.fighters }, (_, slot) => slot).filter(
        slot => idOf(slot) !== CT_BATTLE.noFighter,
    );
    const heroes = present.filter(slot => slot < CT_BATTLE.heroes);
    const foes = present.filter(slot => slot >= CT_BATTLE.heroes);
    /* before the battle sets its fighters out, their rows still hold what the field left there */
    const isPlaced = (slot: number) => ys.readUInt8(slot) > 0;
    if (heroes.length === 0 || !heroes.every(isPlaced)) return [];
    if (foes.length > 0 && !foes.some(isPlaced)) return [];

    const left = cameraX.readUInt8(0) * CT_BATTLE.cameraTilePx + (scroll.readInt16LE(0) & 7);
    const top = cameraY.readUInt8(0) * CT_BATTLE.cameraTilePx + (scroll.readInt16LE(2) & 7);
    return present.filter(isPlaced).map(slot => {
        const at = slot * CT_BATTLE.recordBytes;
        const id = idOf(slot);
        return {
            slot,
            id,
            name: slot < CT_BATTLE.heroes ? '' : kindName(names, id),
            hp: records.readUInt16LE(at + CT_CHAR_OFF.hp),
            maxHp: records.readUInt16LE(at + CT_CHAR_OFF.maxHp),
            mp: records.readUInt16LE(at + CT_CHAR_OFF.mp),
            maxMp: records.readUInt16LE(at + CT_CHAR_OFF.maxMp),
            pixelX: left + xs.readUInt8(slot),
            pixelY: top + ys.readUInt8(slot),
        };
    });
}

/** The foes still standing, with their health, and a boss marked (CT-12, CT-13). */
export function ctFoes(fighters: readonly CtRawFighter[], mapId: number): EnemyActor[] {
    return fighters
        .filter(f => f.slot >= CT_BATTLE.heroes && f.hp > 0)
        .map(f => {
            const [x, y, z] = ctFieldPixelToWorld(f.pixelX, f.pixelY);
            const hasBar = f.name !== '' && f.maxHp > 0 && !CT_NO_BAR_KINDS.has(f.id);
            return {
                id: `foe_${f.slot}`,
                label: f.name || 'Foe',
                x,
                y,
                z,
                roomId: mapId,
                ...(f.name === '' ? {} : { notes: ctFoeKey(f.id) }),
                ...(hasBar ? { health: { left: f.hp, full: f.maxHp } } : {}),
                ...(hasBar && CT_BOSS_KINDS.has(f.id) ? { boss: true as const } : {}),
            };
        });
}
