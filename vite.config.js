import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';

// Stamp the commit into the page so a live check can prove which build is served.
const sha = process.env.VERCEL_GIT_COMMIT_SHA || (() => { try { return execSync('git rev-parse HEAD').toString().trim(); } catch { return 'unknown'; } })();
const stamp = { name: 'build-sha', transformIndexHtml: (html) => html.replace('<html lang="en">', `<html lang="en" data-build-sha="${sha}">`) };

// The portfolio importer checks the relative build's original links before
// rebasing them. Only the standalone shell serves old browser-local saves.
function savedViewMetadata() {
  let portfolioBuild = false;
  return {
    name: 'saved-view-metadata',
    configResolved({ command, base }) {
      portfolioBuild = command === 'build' && base === './';
    },
    transformIndexHtml(html) {
      if (portfolioBuild) return;
      const desk = 'https://kvmadden.com/adherence/desk/';
      const tags = /<link rel="canonical" [^>]*>|<meta property="og:(?:url|image)" [^>]*>/g;
      return {
        html: html.replace(tags, tag => tag.replace('https://stars.kvmadden.com/', desk)),
        tags: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, follow' } }],
      };
    },
  };
}

export default defineConfig({ plugins: [react(), stamp, savedViewMetadata()], test: { include: ['tests/**/*.test.js'] } });
