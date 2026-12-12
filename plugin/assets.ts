import type { PluginAssetsModule } from '@gameslate/sdk/plugin';
import { ccExtractor } from './chrono-cross/assets.js';
import { GAME_ID as CC_GAME_ID } from './chrono-cross/source.js';

const assets: PluginAssetsModule = {
    id: 'psx',
    extractors: new Map([[CC_GAME_ID, ccExtractor]]),
};
export default assets;
