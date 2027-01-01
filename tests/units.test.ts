import { describe, expect, it } from 'vitest';
import { format, gsmToOz, parse, show, store } from '@/lib/units';

describe('units', () => {
  it('shows centimetres as they are and inches to the nearest eighth', () => {
    expect(show(53, 'cm')).toBe(53);
    expect(show(53.456, 'cm')).toBe(53.46);
    expect(show(53, 'in')).toBe(20.875);
    expect(show(null, 'cm')).toBeNull();
    expect(show(Number.NaN, 'in')).toBeNull();
  });

  it('stores what was typed as centimetres', () => {
    expect(store(53, 'cm')).toBe(53);
    expect(store(1, 'in')).toBe(2.54);
    expect(store(20.875, 'in')).toBeCloseTo(53.02, 1);
    expect(store(null, 'in')).toBeNull();
  });

  it('survives a round trip through inches without drifting', () => {
    for (const cm of [2.5, 9.5, 21.5, 53, 72, 100]) {
      const inches = show(cm, 'in')!;
      expect(show(store(inches, 'in'), 'in')).toBe(inches);
    }
  });

  it('writes inches as a tape measure reads', () => {
    expect(format(53, 'in')).toBe('20 7/8');
    expect(format(2.54, 'in')).toBe('1');
    expect(format(1.27, 'in')).toBe('1/2');
    expect(format(0.635, 'in')).toBe('1/4');
    expect(format(-1.27, 'in')).toBe('-1/2');
    expect(format(53, 'cm')).toBe('53');
    expect(format(21.5, 'cm')).toBe('21.5');
    expect(format(null, 'cm')).toBe('');
  });

  it('reads what people type', () => {
    expect(parse('53')).toBe(53);
    expect(parse(' 21,5 ')).toBe(21.5);
    expect(parse('20 7/8')).toBe(20.875);
    expect(parse('7/8')).toBe(0.875);
    expect(parse('-2 1/2')).toBe(-2.5);
    expect(parse('')).toBeNull();
    expect(parse('abc')).toBeNull();
    expect(parse('1/0')).toBeNull();
    expect(parse('5 cm')).toBeNull();
  });

  it('converts fabric weight', () => {
    expect(gsmToOz(320)).toBe(9.4);
    expect(gsmToOz(180)).toBe(5.3);
  });
});
