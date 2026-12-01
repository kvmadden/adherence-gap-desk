// Portfolio capture mode. `?showcase=1` opens Thomas's fictional pickup in a layout sized to fill a
// 1600 by 1000 frame, then marks the page ready once its fonts have loaded. Other sizes keep the normal layout.
export function isShowcase(search) {
  return new URLSearchParams(search || '').get('showcase') === '1';
}

const FONTS = ['600 48px "Source Serif 4"', '500 21px "Source Serif 4"', '400 16px "IBM Plex Sans"', '600 16px "IBM Plex Sans"'];

// Resolves after the fonts load and two frames paint with them. Returns a cancel function.
export function markShowcaseReady(root = document.documentElement) {
  let live = true;
  const loads = document.fonts ? Promise.all(FONTS.map(font => document.fonts.load(font))).then(() => document.fonts.ready) : Promise.resolve();
  loads.catch(() => {}).then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
    if (live) root.dataset.showcaseReady = '1';
  })));
  return () => { live = false; delete root.dataset.showcaseReady; };
}
