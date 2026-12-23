import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isTotal, normaliseReading } from '../lib/reading.js';
import { course, finding, isCourse, keyFacts, pitchRange, summaryText, trendText, whatText } from '../src/insight.js';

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
  assert.equal(keyFacts(t)[1], 'Highest in each: January, Site 1 135; February, Site 1 116.');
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

test('unrelated items do not grow, rise or step', () => {
  const t = chart('bar chart', ['Apples', 'Pears', 'Plums'], { North: [10, 20, 40], South: [30, 12, 15] });
  assert.equal(whatText(t), 'Bar chart: Visitors. 2 series, Apples, Pears, Plums, in thousands.');
  assert.equal(finding(t).text, 'Highest value: 40, North at Plums.');
  assert.deepEqual(keyFacts(t), ['Highest 40 at North, Plums; lowest 10 at North, Apples.', 'Highest in each: North, Plums 40; South, Apples 30.']);
  assert.equal(trendText(t, t.series[0]), 'North: highest 40 at Plums, lowest 10 at Apples.');
});

test('growth is kept for dates, periods, ages and numbers, and for any line chart', () => {
  const course = (xs, kind = 'bar chart') => isCourse(chart(kind, xs, { A: xs.map(() => 1) }));
  for (const xs of [['2019', '2020'], ['Jan', 'Feb', 'Total'], ['Mar 2024', 'Apr 2024'], ['Q1', 'Q2'], ["Q1 '24", 'Q2 2024'], ['Monday', 'Tuesday'], ['Week 1', 'Week 2'],
    ['09:00', '10:00'], ['9 am', '1 pm'], ['2024-01-31', '2024-02-29'], ['18-24', '25-34', '65+'], ['FY23', 'FY24'], ['10%', '20%'], ['5 km', '10 km'], ['1,000', '2,000']]) assert.ok(course(xs), xs.join());
  for (const xs of [['Apples', 'Pears'], ['Site 1', 'Site 2'], ['France', 'Spain'], ['Year', 'Month'], ['2019', 'Target'], ['iPhone 15', 'Pixel 9']]) assert.ok(!course(xs), xs.join());
  assert.ok(course(['Start', 'Finish'], 'line chart'));
});
