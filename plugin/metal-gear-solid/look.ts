import { psxTheme } from '../psx-theme.js';

const BASE = '#16211f';
const theme = psxTheme({ base: BASE, accent: '#7cc4cf', page: ['#465d56', '#141d1b'] });
/** The game's look. The maps are built with its background in them, so they are rebuilt when that changes. */
export const MGS_LOOK = { ...theme, colors: { ...theme.colors, panelBg: BASE } };
