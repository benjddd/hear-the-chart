import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isTotal, normaliseReading } from '../lib/reading.js';
import { course, finding, keyFacts, pitchRange, summaryText, trendText, whatText } from '../src/insight.js';

const chart = (kind, xs, rows) => normaliseReading({
  title: 'Visitors', kind, unit: 'thousands',
  series: Object.entries(rows).map(([name, values]) => ({ name, points: values.map((value, i) => ({ x: xs[i], value })) })),
});
const quarter = chart('grouped bar chart', ['January', 'February', 'March', 'Qtr Total'], {
  'Site 1': [135, 116, 95, 348], 'Site 2': [111, 114, 110, 338], 'Site 3': [91, 98, 125, 317],
});

test('a total is told apart from a measure that has "total" in its name', () => {
  for (const s of ['Total', 'Qtr Total', 'Q1 total', 'Total (2025)', 'Sub-total', 'Subtotal', 'Grand Total', 'YEARLY TOTAL', 'סה"כ']) assert.ok(isTotal(s), s);
  for (const s of ['Total revenue', 'Totally new', 'Sum insured', 'Q1', '2025', 'March', 'Summer', '']) assert.ok(!isTotal(s), s);
});

test('a total is not a further month: headline, facts, trend and melody leave it out', () => {
  assert.equal(whatText(quarter), 'Grouped bar chart: Visitors. 3 series, January to March plus Qtr Total, in thousands.');
  assert.deepEqual(finding(quarter), { si: 0, text: 'Highest value: 135, Site 1 at January, not counting Qtr Total.' });
  assert.deepEqual(keyFacts(quarter), [
    'Highest 135 at Site 1, January; lowest 91 at Site 3, January, not counting Qtr Total.',
    'Biggest step: Site 3, February to March, up 27.',
    'Falling: Site 1. Flat: Site 2. Rising: Site 3.',
    'Qtr Total: Site 1 348, Site 2 338, Site 3 317.',
  ]);
  assert.equal(trendText(quarter, quarter.series[2]), 'Site 3 rises by 34, from 91 at January to 125 at March. Highest 125 at March, lowest 91 at January. Qtr Total: 317.');
  assert.match(summaryText(quarter), /highest 135 at Site 1, January, not counting Qtr Total\.$/);
  assert.deepEqual(course(quarter, quarter.series[0]).map((p) => p.value), [135, 116, 95]);
  assert.deepEqual(pitchRange(quarter), { min: 91, max: 135, log: false });
});

test('growth is still found when a total follows, and across a subtotal in the middle', () => {
  const t = chart('bar chart', ['Jan', 'Feb', 'Q1 total', 'Apr', 'May', 'Total'], { A: [10, 20, 30, 40, 50, 120], B: [10, 10, 20, 10, 11, 41] });
  assert.equal(finding(t).text, 'A grew fastest: 5 times, from 10 in Jan to 50 in May.');
  assert.equal(keyFacts(t)[1], 'Biggest step: A, Feb to Apr, up 20.');
});

test('the same chart read the other way round: a total series is not compared with its parts', () => {
  const t = chart('grouped bar chart', ['Site 1', 'Site 2', 'Site 3'], { January: [135, 111, 91], February: [116, 114, 98], 'Qtr Total': [348, 338, 317] });
  assert.equal(finding(t).text, 'Highest value: 135, January at Site 1, not counting Qtr Total.');
});

test('with only a total read, or nothing else to compare, the total is reported', () => {
  assert.equal(finding(chart('bar chart', ['Jan', 'Feb', 'Total'], { A: [null, null, 30] })).text, 'Highest value: 30, A at Total.');
  assert.deepEqual(chart('bar chart', ['Jan', 'Total'], { A: [1, 2] }).totals, []);
});

test('the recorded samples keep their headlines', async () => {
  const headline = async (id) => finding(normaliseReading(JSON.parse(await readFile(new URL(`../public/samples/${id}.json`, import.meta.url))).reading)).text;
  assert.equal(await headline('cost-lines'), 'Backup grew fastest: 87.5 times, from 12 in 2018 to 1,050 in 2025.');
  assert.equal(await headline('noise-heatmap'), 'Highest value: 88 dB, Studio at 11:00.');
  assert.equal(await headline('glare'), 'Backup grew fastest: 86.7 times, from 12 in 2018 to 1,040 in 2025.');
});
