import { describe, expect, it } from 'vitest';
import { mulberry32, hashSeed, pick, weighted, normal, expo } from '../src/engine/rng.js';

describe('synthetic plan random tools', () => {
  it('replays the same sequence from the same seed', () => {
    const first = mulberry32(17);
    const second = mulberry32(17);
    const sequence = Array.from({ length: 32 }, () => first());
    expect(Array.from({ length: 32 }, () => second())).toEqual(sequence);
    expect(sequence.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(Array.from({ length: 32 }, mulberry32(18))).not.toEqual(sequence);
  });

  it('hashes the same seed parts consistently and preserves their order', () => {
    expect(hashSeed('demo', 17)).toBe(hashSeed('demo', 17));
    expect(hashSeed('demo', 17)).not.toBe(hashSeed(17, 'demo'));
    expect(hashSeed('demo', 17)).toBeGreaterThanOrEqual(0);
    expect(hashSeed('demo', 17)).toBeLessThan(2 ** 32);
  });

  it('selects the first and last available choices at the ends of the random range', () => {
    const choices = ['first', 'middle', 'last'];
    expect(pick(() => 0, choices)).toBe('first');
    expect(pick(() => 0.999999, choices)).toBe('last');
  });

  it('selects weighted choices on either side of the cumulative boundary', () => {
    const choices = [['first', 1], ['second', 3]];
    expect(weighted(() => 0.249, choices)).toBe('first');
    expect(weighted(() => 0.251, choices)).toBe('second');
  });

  it('keeps the normal draw finite when the random source returns zero', () => {
    expect(Number.isFinite(normal(() => 0))).toBe(true);
  });

  it('preserves the exponential scale for a known draw', () => {
    expect(expo(() => 0, 5)).toBeCloseTo(0);
    expect(expo(() => 0.5, 5)).toBeCloseTo(5 * Math.log(2));
  });
});
