import { describe, expect, it } from 'vitest';
import { reviewHref } from '../src/ui/PaymentReviewLink.jsx';

describe('payment review deep links', () => {
  it.each([undefined, null, ''])('opens the general review for an absent gap (%s)', gap => {
    expect(reviewHref(gap)).toBe('#/plan?section=verification');
  });

  it('opens a specific fictional gap in the review', () => {
    expect(reviewHref('demo-gap-1')).toBe('#/plan?section=verification&gap=demo-gap-1');
  });

  it.each(['demo & section=other', 'demo#?+/%', 'demo café'])(
    'preserves the gap identifier without injecting route parameters (%s)', gap => {
      const [route, query] = reviewHref(gap).split('?');
      expect(route).toBe('#/plan');
      expect([...new URLSearchParams(query).entries()]).toEqual([
        ['section', 'verification'],
        ['gap', gap],
      ]);
    },
  );
});
