import { consolePsx } from '../fake-psx.js';
import { VS_ACTIONS, VS_ACTOR, VS_ADDR, VS_BATTLE_MODE, VS_ENTITY, VS_SLOT0, VS_START_STATE, VS_STATS, VS_US_BUILD } from './addresses.js';

/* A console in the Wine Cellar mid-game, as the live pack reads it: source.test.ts and manual.test.ts share it. */
export function seedWineCellarConsole() {
    const psx = consolePsx(VS_US_BUILD);
    psx.writeU32(VS_ADDR.SLOT0_SIGNATURE, VS_SLOT0.BATTLE_PRG);
    psx.write(VS_ADDR.IN_GAME, 4, 1);
    psx.write(VS_ADDR.START_STATE, 4, VS_START_STATE.NEW_GAME);
    psx.writeU32(VS_ADDR.BATTLE_MODE, VS_BATTLE_MODE.FREE_ROAM);
    psx.write(VS_ADDR.ROOM_LOADED, 1, 1);
    psx.write(VS_ADDR.ZONE_ZND_ID, 4, 9);
    psx.write(VS_ADDR.ZONE_MAP_ID, 4, 15);
    psx.write(VS_ADDR.ZONE_SCENE_ID, 4, 1); /* Wine Cellar */

    /* Map (znd=9, map=15) -> mpdId 25 ("The Hero's Winehall") */
    psx.write(VS_ADDR.LOCATION_ZONE_MAP_IDS + 25 * 2, 1, 9);
    psx.write(VS_ADDR.LOCATION_ZONE_MAP_IDS + 25 * 2 + 1, 1, 15);

    /* Clock: 01:15:30.00, 18 rooms visited, 3 chests opened, max chain 12 */
    psx.writeBytes(VS_ADDR.GAMETIME, new Uint8Array([0, 30, 15, 1]));
    psx.write(VS_ADDR.MAX_CHAIN, 2, 12);
    psx.writeU32(VS_ADDR.MAP_COMPLETION, 18);
    psx.writeU32(VS_ADDR.OPENED_CHEST_COUNT, 3);
    /* Keys: Bronze Key (0) + Iron Key (1); Sigils: Chamomile (0); Chest 3 opened */
    psx.write(VS_ADDR.KEYS_OBTAINED, 1, 1);
    psx.write(VS_ADDR.KEYS_OBTAINED + 1, 1, 1);
    psx.write(VS_ADDR.SIGILS_OBTAINED, 1, 1);
    psx.write(VS_ADDR.CHESTS_OPENED + 3, 1, 1);
    /* Boss Minotaur (bit 114 -> word 3 bit 18) defeated */
    psx.writeU32(VS_ADDR.ENEMY_KILL_FLAGS + 3 * 4, 1 << (114 - 96));

    /* Learned actions in vs_main_actions: Heal (65, spell), Whistle Sting (184, break art), Heavy Shot (22, chain) */
    for (const [actionId, actionType] of [
        [65, VS_ACTIONS.TYPE_SPELL],
        [92, VS_ACTIONS.TYPE_SPELL],
        [184, VS_ACTIONS.TYPE_BREAK_ART],
        [22, VS_ACTIONS.TYPE_BATTLE_ABILITY],
    ] as const) {
        const actionBase = VS_ADDR.MAIN_ACTIONS + actionId * VS_ACTIONS.STRIDE;
        psx.write(actionBase + VS_ACTIONS.TYPE_BYTE, 1, actionType << 1);
        psx.write(actionBase + VS_ACTIONS.UNLOCKED_BYTE, 1, VS_ACTIONS.UNLOCKED_MASK);
    }

    /* Ashley Actor @ 0x80120000, Stats @ 0x80121000, Entity @ 0x80122000 */
    const ashActor = 0x80120000;
    const ashStats = 0x80121000;
    const ashEnt = 0x80122000;
    psx.writeU32(VS_ADDR.ASHLEY_ACTOR_PTR, ashActor);
    psx.writeU32(VS_ADDR.BATTLE_ACTORS, ashActor);
    psx.writeU32(VS_ADDR.ENTITY_PTRS, ashEnt);
    psx.write(ashActor + VS_ACTOR.ROLE, 2, VS_ACTOR.ROLE_ASHLEY);
    psx.write(ashActor + VS_ACTOR.WEAPON_DRAWN, 4, 1);
    psx.writeU32(ashActor + VS_ACTOR.STATS_PTR, ashStats);
    psx.writeU32(ashActor + VS_ACTOR.ENTITY_PTR, ashEnt);

    psx.write(ashStats + VS_STATS.CURRENT_HP, 2, 220);
    psx.write(ashStats + VS_STATS.MAX_HP, 2, 250);
    psx.write(ashStats + VS_STATS.CURRENT_MP, 2, 74);
    psx.write(ashStats + VS_STATS.MAX_MP, 2, 95);
    psx.write(ashStats + VS_STATS.RISK, 2, 64);
    psx.write(ashStats + VS_STATS.TOTAL_STR, 2, 118);
    psx.write(ashStats + VS_STATS.TOTAL_INT, 2, 102);
    psx.write(ashStats + VS_STATS.TOTAL_AGL, 2, 99);
    psx.write(ashStats + VS_STATS.WEAPON_CUR_DP, 2, 8400);
    psx.write(ashStats + VS_STATS.WEAPON_MAX_DP, 2, 9200);
    psx.write(ashStats + VS_STATS.WEAPON_CUR_PP, 2, 65);
    psx.write(ashStats + VS_STATS.WEAPON_MAX_PP, 2, 100);

    psx.write(ashEnt + VS_ENTITY.POS_X, 2, 960);
    psx.write(ashEnt + VS_ENTITY.POS_Y, 2, -64);
    psx.write(ashEnt + VS_ENTITY.POS_Z, 2, 1536);
    psx.write(ashEnt + VS_ENTITY.FACING, 2, 0x800); /* North */

    /* Slot 1 Enemy @ 0x80123000, Entity @ 0x80124000 */
    const foeActor = 0x80123000;
    const foeEnt = 0x80124000;
    psx.writeU32(VS_ADDR.BATTLE_ACTORS + 4, foeActor);
    psx.writeU32(VS_ADDR.ENTITY_PTRS + 4, foeEnt);
    psx.write(foeActor + VS_ACTOR.ROLE, 2, 0x04); /* Engaged enemy */
    psx.write(foeActor + VS_ACTOR.DEFEATED, 1, 0);
    psx.writeU32(foeActor + VS_ACTOR.ENTITY_PTR, foeEnt);
    psx.write(foeEnt + VS_ENTITY.POS_X, 2, 960);
    psx.write(foeEnt + VS_ENTITY.POS_Y, 2, -64);
    psx.write(foeEnt + VS_ENTITY.POS_Z, 2, 1920);
    psx.write(foeEnt + VS_ENTITY.FACING, 2, 0x000); /* South */

    return psx;
}
