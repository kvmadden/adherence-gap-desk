import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import AboutCard, { ADHERENCE_ABOUT } from '../src/ui/AboutCard.jsx';

describe('Adherence Desk AboutCard', () => {
  it('stays closed on initial render and matches public Tier 1 metadata', () => {
    expect(ADHERENCE_ABOUT.tier).toBe('public');
    expect(ADHERENCE_ABOUT.triggerLabel).toBe('What is Adherence Desk?');
    const html = renderToStaticMarkup(React.createElement(AboutCard));
    expect(html).toContain('What is Adherence Desk?');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('role="dialog"');
  });

  it('satisfies CR-05 voice and CR-06 public privacy boundaries', () => {
    const serialized = JSON.stringify(ADHERENCE_ABOUT);
    expect(serialized).not.toContain(';');
    expect(serialized).not.toContain('\u2014');
    expect(/\p{Extended_Pictographic}/u.test(serialized)).toBe(false);
    expect(serialized).not.toMatch(/\b(Console|Command Deck|Design Home|Ascent)\b/i);
  });
});
