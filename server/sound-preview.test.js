// sound-info "preview": project.json sound.preview = "film" keeps reviews on the video's own sound (stems are a monitor)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { soundInfo } from './sound.js';

const dir = path.resolve('.test-tmp', 'sound-preview');
function film(meta) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, '.videohub'), { recursive: true });
  if (meta) fs.writeFileSync(path.join(dir, '.videohub', 'project.json'), JSON.stringify(meta));
  return { id: 'x', path: dir, outputs: [] };
}

test('film preview only when project.json asks for it', () => {
  assert.equal(soundInfo(film({ sound: { preview: 'film' } })).preview, 'film');
  assert.equal(soundInfo(film({ sound: { preview: 'stems' } })).preview, 'auto');
  assert.equal(soundInfo(film({})).preview, 'auto');
  assert.equal(soundInfo(film(null)).preview, 'auto');
});

test('the rest of sound-info is unchanged', () => {
  const r = soundInfo(film({ sound: { preview: 'film' } }));
  assert.equal(r.mode, 'none');
  assert.deepEqual(r.channels, []);
});
