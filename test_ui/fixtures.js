// Fixture : sert le site construit (_build/default/web/site) sous http://camlcad.test,
// y compris pour le worker ; three, CodeMirror et manifold-3d viennent des CDN.
import { test as base, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const SITE = path.resolve(process.env.CAMLCAD_SITE ?? new URL('../_build/default/web/site', import.meta.url).pathname);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ml': 'text/plain' };

// CAMLCAD_CDN (scripts/ui-cloud.sh) : les modules des CDN servis depuis npm, là où ils sont bloqués.
const CDN = process.env.CAMLCAD_CDN && path.resolve(process.env.CAMLCAD_CDN);
async function serveCdn(route) {
  const u = new URL(route.request().url()), headers = { 'access-control-allow-origin': '*' };
  const js = (body) => route.fulfill({ body, contentType: 'text/javascript', headers });
  if (u.host === 'esm.sh' && !u.pathname.startsWith('/cm/')) return js(`export * from 'https://esm.sh/cm/${path.basename(u.pathname).replace(/@.*/, '')}.js';`);
  const file = u.host === 'esm.sh' ? u.pathname.slice(1) : u.pathname.replace(/^\/npm\/([^@/]+)@[^/]+/, 'node_modules/$1');
  try {
    const body = await readFile(path.join(CDN, file));
    return file.endsWith('.wasm') ? route.fulfill({ body, contentType: 'application/wasm', headers }) : js(body);
  } catch { return route.fulfill({ status: 404, body: 'absent' }); }
}

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route('http://camlcad.test/**', async (route) => {
      let p = new URL(route.request().url()).pathname;
      if (p.endsWith('/')) p += 'index.html';
      try {
        const body = await readFile(path.join(SITE, p));
        await route.fulfill({ body, contentType: TYPES[path.extname(p)] ?? 'application/octet-stream' });
      } catch { await route.fulfill({ status: 404, body: 'absent' }); }
    });
    // Panneau de code ouvert, comme pour qui s'en est déjà servi : les scénarios y lisent et y écrivent.
    // Le départ d'un nouveau venu (replié) se teste dans code_replie.spec.js.
    await context.addInitScript(() => { try { localStorage.getItem('camlcad-code') ?? localStorage.setItem('camlcad-code', 'ouvert'); } catch { /* page sans stockage */ } });
    if (CDN) await context.route(/^https:\/\/(cdn\.jsdelivr\.net|esm\.sh)\//, serveCdn);
    await use(context);
  },
});
export { expect };
