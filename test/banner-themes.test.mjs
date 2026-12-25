import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANNER_THEMES } from '../lib/banner-themes.js';

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map((part) => {
    const c = parseInt(part, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('light and dark banners render on distinct grounds', () => {
  const { light, dark } = BANNER_THEMES;
  assert.notEqual(light.ground, dark.ground);
  assert.ok(luminance(light.ground) > 0.5, 'light ground is pale');
  assert.ok(luminance(dark.ground) < 0.05, 'dark ground stays near-black');
});

test('every token meets contrast on its own ground', () => {
  for (const [name, theme] of Object.entries(BANNER_THEMES)) {
    const ink = contrast(theme.ink, theme.ground);
    assert.ok(ink >= 7, `${name}.ink is ${ink.toFixed(2)}:1`);
    for (const token of ['muted', 'signal']) {
      const ratio = contrast(theme[token], theme.ground);
      assert.ok(ratio >= 4.5, `${name}.${token} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test('dark theme keeps its original palette', () => {
  assert.deepEqual(BANNER_THEMES.dark, {
    ground: '#080808',
    muted: '#9C9C9C',
    ink: '#F3F3F3',
    signal: '#8A8172',
  });
});
