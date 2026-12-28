import { expect, it } from 'vitest';
import { existsSync } from 'node:fs';

// No publisher is the original behavior. No artifact should be eligible by default.
const policy = existsSync('android/delivery/policy.mjs') ? await import(/* @vite-ignore */ ('../../android/delivery/' + 'policy.mjs')) : null;
const eligible = paths => policy?.appChange(paths) ?? false;

it('recognizes only batches containing a real Android program change', () => {
  const extra = ['android/catalog.mjs', 'content/illustration-assets/a.png', 'android/tools/X.java',
    'android/delivery/release.mjs', 'android/test/Test.java', 'CHANGELOG.md', 'android/resources.json'];
  for (let bits = 0; bits < 2 ** extra.length; bits++) {
    const paths = extra.filter((_, i) => bits & (1 << i));
    expect(eligible(paths)).toBe(false);
  }
  expect(eligible(['android/src/Coach.java', 'android/test/Test.java', 'CHANGELOG.md'])).toBe(true);
  expect(eligible(['android/res/drawable/coach.xml'])).toBe(true);
  expect(eligible(['android/src/Coach.java', 'android/resources.json'])).toBe(false);
  expect(eligible(['android/src/Coach.java', 'android/tools/FeedTool.java'])).toBe(false);
  expect(eligible(['android/src/Coach.java', 'unclassified'])).toBe(false);
});
