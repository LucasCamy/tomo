import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const dist = new URL('../dist-web/', import.meta.url);
const read = name => readFileSync(new URL(name, dist));
const header = read('sw.js').toString().split('\n', 1)[0];
const match = header.match(/^const \{ version, integrity, release \} = (.+);$/);
assert.ok(match, 'O worker precisa incluir a lista de arquivos do modo offline.');
const { version, integrity, release } = JSON.parse(match[1]);
assert.equal(release, JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version);
assert.ok(read('index.html').toString().includes('name="tomo-build" content="' + version + '"'));
for (const asset of readdirSync(new URL('assets/', dist))) {
  if (/\.(js|css|woff2|png)$/.test(asset)) {
    assert.ok(integrity['/assets/' + asset], 'Fora da lista offline: ' + asset);
  }
}
for (const [path, digest] of Object.entries(integrity)) {
  assert.match(path, /^\/(assets\/|icons\/|manifest\.webmanifest$)/);
  assert.equal(digest, 'sha256-' + createHash('sha256').update(read(path.slice(1))).digest('base64'), path);
}
console.log('Cache offline conferido · ' + Object.keys(integrity).length + ' arquivos');
