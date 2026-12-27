/**
 * A color as solid #RRGGBB: translucent rgba() and 'transparent' are painted over `base`
 * (the sky behind the glass), so their contrast can be measured.
 */
export function flatten(color: string, base: string): string {
  if (color === 'transparent') return base;
  const m = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/i.exec(color);
  if (!m) return color;
  const [r, g, b] = [m[1], m[2], m[3]].map(Number);
  const a = Number(m[4]);
  const under = flatten(base, '#000000');
  const ch = (i: number) => parseInt(under.slice(1 + i * 2, 3 + i * 2), 16);
  const mix = [r, g, b].map((c, i) => Math.round(c * a + ch(i) * (1 - a)));
  return '#' + mix.map((c) => c.toString(16).padStart(2, '0')).join('');
}

/** WCAG 2 contrast ratio between two hex colors (#RRGGBB). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`Bad color: ${hex}`);
  const [r, g, b] = m.slice(1).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
