import { contrastRatio, flatten } from '../contrast';
import { avatarPalette, colors, skyLightest, textPairs } from '../theme';

// Translucent colors are measured where the sky is lightest (the worst case).
const solid = (c: string, under: string = skyLightest) => flatten(c, under);
/** A background, flattened over the sky; text over it is flattened over that. */
const ratio = (fg: string, bg: string) => {
  const b = solid(bg);
  return contrastRatio(solid(fg, b), b);
};

describe('contrastRatio', () => {
  it('matches known values', () => {
    expect(Math.round(contrastRatio('#000000', '#FFFFFF'))).toBe(21);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
  });
});

describe('theme meets WCAG AA (IS 5568)', () => {
  it('every text pair is at least 4.5:1', () => {
    const failing = textPairs
      .map(([fg, bg]) => ({ pair: `${fg} on ${bg}`, ratio: ratio(colors[fg], colors[bg]) }))
      .filter((p) => p.ratio < 4.5);
    expect(failing).toEqual([]);
  });

  it('input borders are at least 3:1 against the card and the page', () => {
    expect(ratio(colors.inputBorder, colors.card) >= 3).toBe(true);
    expect(ratio(colors.inputBorder, colors.background) >= 3).toBe(true);
  });

  it('flattens translucent colors over the sky', () => {
    expect(flatten('rgba(0,0,0,1)', '#FFFFFF')).toBe('#000000');
    expect(flatten('rgba(255,255,255,0)', '#2B4A70')).toBe('#2b4a70');
    expect(flatten('transparent', '#123456')).toBe('#123456');
  });

  it('avatar colors are at least 4.5:1', () => {
    expect(avatarPalette.filter((a) => contrastRatio(a.fg, a.bg) < 4.5)).toEqual([]);
  });
});
