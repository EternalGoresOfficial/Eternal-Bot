import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { openPreferences } from '../src/preferences.js';

test('preferences survive reopening and stay separate for adjacent Discord IDs', (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'eternal-preferences-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const directory = join(temp, 'data');
  const one = '1000000000000000000';
  const two = '1000000000000000001';

  const first = openPreferences(directory);
  try {
    assert.equal(first.get(one), undefined);
    first.set(one, 12);
    first.set(two, 42);
    first.set(one, 34);
    assert.throws(() => first.set(one, '56'), TypeError);
    assert.throws(() => first.set(one, 0));
  } finally {
    first.close();
  }

  const second = openPreferences(directory);
  try {
    assert.equal(second.get(one), 34);
    assert.equal(second.get(two), 42);
    second.delete(one);
    second.delete(one);
  } finally {
    second.close();
  }

  const third = openPreferences(directory);
  try {
    assert.equal(third.get(one), undefined);
    assert.equal(third.get(two), 42);
  } finally {
    third.close();
  }
});
