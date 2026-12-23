import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { normaliseReading } from '../lib/reading.js';
import { toChart2Music } from '../lib/chart2music.js';

const sample = async (id) => JSON.parse(await readFile(new URL(`../public/samples/${id}.json`, import.meta.url)));

test('numbers, number-like text and unread values are normalised', () => {
  const t = normaliseReading({ series: [{ name: 'A', points: [{ x: 1, value: '1,200' }, { x: 2, value: null, reason: 'glare.' }, { x: 3, value: 'n/a' }] }], unreadable: 'null' });
  assert.deepEqual(t.series[0].points.map((p) => p.value), [1200, null, null]);
  assert.equal(t.count, 1);
  assert.equal(t.missing, 2);
  assert.equal(t.reason, 'glare');
  assert.equal(t.unreadable, '');
});

test('an unreadable chart gives an empty table and its reason', () => {
  const t = normaliseReading({ series: [], unreadable: 'too blurred' });
  assert.equal(t.count, 0);
  assert.equal(t.unreadable, 'too blurred');
});

test('the glare sample keeps three unread values out of the sound and names them', async () => {
  const c = toChart2Music((await sample('glare')).reading);
  assert.deepEqual(c.data.Backup.map((p) => p.x), [0, 4, 5, 6, 7]);
  assert.equal(c.info.notes.length, 3);
  assert.match(c.info.notes[0], /Backup, 2019 \(hidden by glare/);
  assert.equal(c.axes.y.type, 'log10');
});

test('series with the same name are both kept', () => {
  const s = { name: 'A', points: [{ x: '1', value: 1 }] };
  assert.deepEqual(Object.keys(toChart2Music({ kind: 'bar chart', series: [s, s] }).data), ['A', 'A (2)']);
});

test('every sample has its picture, a reading and the source data for each series', async () => {
  const files = await readdir(new URL('../public/samples/', import.meta.url));
  for (const f of files.filter((n) => n.endsWith('.json'))) {
    const s = await sample(f.replace('.json', ''));
    assert.ok(files.includes(s.image.split('/').pop()));
    assert.deepEqual(s.reading.series.map((r) => r.name).sort(), Object.keys(s.record.values).sort());
  }
});
