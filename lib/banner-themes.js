// Colour tokens for lib/banner-card.jsx, kept in a plain module so the
// contrast tests can import them without a JSX loader.
//
// Both themes use the site's Hyperstudio palette: light swaps the
// obsidian/chalk pairing (chalk ground, obsidian ink) with iron and gold
// accents; dark keeps the original carbon ground with chalk type and a
// muted-gold signal.
export const BANNER_THEMES = {
  light: {
    ground: '#F3F3F3',
    muted: '#474747',
    ink: '#101010',
    signal: '#6F6759',
  },
  dark: {
    ground: '#080808',
    muted: '#9C9C9C',
    ink: '#F3F3F3',
    signal: '#8A8172',
  },
};
