import { describe, expect, it } from 'vitest';
import { dayLabel } from '../src/ui/format.js';

describe('fictional desk calendar labels', () => {
  it.each([
    [0, 'Jan 1'], [30, 'Jan 31'], [31, 'Feb 1'],
    [58, 'Feb 28'], [59, 'Mar 1'], [89, 'Mar 31'], [90, 'Apr 1'],
    [272, 'Sep 30'], [273, 'Oct 1'], [333, 'Nov 30'], [334, 'Dec 1'],
    [364, 'Dec 31'],
  ])('formats zero-based day %i as %s', (day, label) => {
    expect(dayLabel(day)).toBe(label);
  });

  it('keeps dates beyond the fixed 365-day demo horizon distinct', () => {
    expect(dayLabel(365)).toBe('Dec 31+');
    expect(dayLabel(400)).toBe('Dec 31+');
  });

  it('leaves missing dates blank without treating the first day as missing', () => {
    expect(dayLabel(null)).toBe('');
    expect(dayLabel(undefined)).toBe('');
    expect(dayLabel(0)).toBe('Jan 1');
  });
});
