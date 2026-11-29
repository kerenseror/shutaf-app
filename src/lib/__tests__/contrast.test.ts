import { contrastRatio } from '../contrast';
import { avatarPalette, colors, textPairs } from '../theme';

describe('contrastRatio', () => {
  it('matches known values', () => {
    expect(Math.round(contrastRatio('#000000', '#FFFFFF'))).toBe(21);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
  });
});

describe('theme meets WCAG AA (IS 5568)', () => {
  it('every text pair is at least 4.5:1', () => {
    const failing = textPairs
      .map(([fg, bg]) => ({ pair: `${fg} on ${bg}`, ratio: contrastRatio(colors[fg], colors[bg]) }))
      .filter((p) => p.ratio < 4.5);
    expect(failing).toEqual([]);
  });

  it('input borders are at least 3:1 against the card and the page', () => {
    expect(contrastRatio(colors.inputBorder, colors.card) >= 3).toBe(true);
    expect(contrastRatio(colors.inputBorder, colors.background) >= 3).toBe(true);
  });

  it('avatar colors are at least 4.5:1', () => {
    expect(avatarPalette.filter((a) => contrastRatio(a.fg, a.bg) < 4.5)).toEqual([]);
  });
});
