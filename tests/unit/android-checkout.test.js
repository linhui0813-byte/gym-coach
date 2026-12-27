import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

it('keeps the public checkout and build free of the retired web product', () => {
  const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0');
  const old = files.filter(path => /^(?:public\/|worker\/|content\/exercise-media|firebase\.json|firestore\.rules|wrangler\.jsonc|vite\.config\.|playwright\.config\.)|\.(?:html|css)$/.test(path));
  expect(old.slice(0, 5)).toEqual([]);
  const { dependencies, devDependencies } = JSON.parse(readFileSync('package.json'));
  const tools = Object.keys({ ...dependencies, ...devDependencies });
  expect(tools.filter(name => /firebase|cloudflare|playwright|sites-vite|^vite$|wrangler|jsdom/.test(name))).toEqual([]);
});
