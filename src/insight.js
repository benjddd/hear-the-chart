// What the chart says: plain code on the cleaned reading, no model and no page. Used for the headline,
// the key facts, the trends and the pitch range of the melody.
import { tidy } from '../lib/reading.js';

// Verify tolerance, the one constant. A value matches when it is within the larger of
// ABS units or REL of the record's value.
export const VERIFY_TOLERANCE = { abs: 3, rel: 0.05 };

export const fmt = (n) => n.toLocaleString('en-GB', { maximumFractionDigits: 2 });

export function cap(text) {
  const s = tidy(text);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const known = (points) => points.filter((p) => p.value !== null);
const shortUnit = (t) => (t.unit && t.unit.length <= 8 ? ` ${t.unit}` : '');
const tolerance = (v) => Math.max(VERIFY_TOLERANCE.abs, VERIFY_TOLERANCE.rel * Math.abs(v));

// ---------- totals: a total is the sum of its neighbours, not one more of them ----------

// The points of a series in order, without totals: what the melody, the line and the trend follow.
export function course(t, s) {
  return t.totals.length ? s.points.filter((p) => !t.totals.includes(p.x)) : s.points;
}

// What may be compared: no total points and no total series, and a note naming what was left out.
function comparable(t) {
  const all = t.series.map((s, si) => ({ name: s.name, si, points: s.points }));
  const kept = t.series
    .map((s, si) => ({ name: s.name, si, points: course(t, s) }))
    .filter((s) => !t.totalSeries.includes(s.name));
  if (!kept.some((s) => known(s.points).length)) return { series: all, note: '' };
  const out = [...t.totals, ...t.totalSeries];
  return { series: kept, note: out.length ? `, not counting ${out.length > 2 ? 'totals' : out.join(' or ')}` : '' };
}

function extremes(series) {
  let hi = null, lo = null;
  series.forEach((s) => known(s.points).forEach((p) => {
    if (!hi || p.value > hi.p.value) hi = { p, s };
    if (!lo || p.value < lo.p.value) lo = { p, s };
  }));
  return { hi, lo };
}

// The values the melody's lowest and highest notes stand for. A total above them gets the highest note.
export function pitchRange(t) {
  const values = t.series.flatMap((s) => known(course(t, s)).map((p) => p.value));
  return values.length ? { min: Math.min(...values), max: Math.max(...values), log: t.log } : { min: t.min, max: t.max, log: t.log };
}

// ---------- order: growth and trends need labels that follow one another ----------

const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DAY = 'mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?';
const NAMED = new RegExp(`^(?:${MONTH}|${DAY})$`, 'i');
const COUNTED = /^(?:q[1-4]|h[12]|(?:fy|cy)?['’]?\d+(?:st|nd|rd|th)?|(?:day|week|wk|month|quarter|half|year|yr|hour|age|w|d|m|y|t)\d*|am|pm|to|e|f)$/i;

// "2019", "Mar 2024", "Q3", "09:00", "Week 4", "2024-01-31", "18-24" and "10 km" follow one another; "Apples" does not.
function isStep(label) {
  const s = String(label).trim();
  if (/^[<>≤≥~+-]?\s*\d[\d.,]*\s*(?:%|\+|°?[a-zµ]{1,3})?$/i.test(s)) return true; // a number, with a unit or without
  const parts = s.split(/[\s.,:/()–-]+/).filter(Boolean);
  return parts.every((p) => NAMED.test(p) || COUNTED.test(p)) && parts.some((p) => NAMED.test(p) || /\d/.test(p));
}

// A line is drawn through things in order; any other chart is a course only when all its labels are steps.
// "Grew", "rising" and "biggest step" are said of a course only: from Apples to Pears nothing grows.
export function isCourse(t) {
  if (/\b(?:line|area)\b/i.test(t.kind)) return true;
  const xs = t.xs.filter((x) => !t.totals.includes(x));
  return xs.length > 1 && xs.every(isStep);
}

// ---------- the sentences ----------

function seriesWord(t) {
  if (!/panel/i.test(t.kind)) return 'series';
  return t.series.length === 1 ? 'panel' : 'panels';
}

export function whatText(t) {
  const xs = t.xs.filter((x) => !t.totals.includes(x));
  const items = !isCourse(t) && xs.length > 1;
  const xr = items ? (xs.length > 4 ? `${xs.length} items from ${xs[0]} to ${xs[xs.length - 1]}` : xs.join(', ')) : xs.length > 1 ? `${xs[0]} to ${xs[xs.length - 1]}` : (xs[0] || '');
  const plus = t.totals.length ? ` plus ${t.totals.length > 2 ? 'totals' : t.totals.join(' and ')}` : '';
  return `${cap(t.kind)}${t.title ? `: ${t.title}` : ''}. ${t.series.length} ${seriesWord(t)}, ${xr}${plus}${t.unit ? `, in ${t.unit}` : ''}.`;
}

// The single most notable finding, in this order: an overtake; the fastest growth; the largest value.
export function finding(t) {
  const kind = t.kind.toLowerCase();
  const ordered = !/heat/.test(kind) && isCourse(t); // a heatmap row is not a course over time
  const lineLike = ordered && !/panel|bar/.test(kind);
  const { series, note } = comparable(t);
  if (lineLike && series.length > 1) {
    let best = null;
    series.forEach((A) => series.forEach((B) => {
      if (A === B) return;
      for (let i = 1; i < Math.min(A.points.length, B.points.length); i += 1) {
        const a0 = A.points[i - 1].value, a1 = A.points[i].value, b0 = B.points[i - 1].value, b1 = B.points[i].value;
        if ([a0, a1, b0, b1].some((v) => v === null)) continue;
        if (b0 - a0 > tolerance(b0) && a1 - b1 > tolerance(b1) && (!best || i > best.i || (i === best.i && a1 - b1 > best.gap))) {
          best = { i, gap: a1 - b1, si: A.si, text: `${A.name} overtakes ${B.name} in ${A.points[i].x}.` };
        }
      }
    }));
    if (best) return { text: best.text, si: best.si };
  }
  if (ordered) {
    let best = null;
    series.forEach((s) => {
      const k = known(s.points);
      if (k.length < 2 || k[0].value <= 0) return;
      const mult = k[k.length - 1].value / k[0].value;
      if (!best || mult > best.mult) best = { mult, s, first: k[0], last: k[k.length - 1] };
    });
    if (best && best.mult >= 1.5) {
      const by = best.mult >= 2 ? `${fmt(Math.round(best.mult * 10) / 10)} times` : `up ${Math.round((best.mult - 1) * 100)}%`;
      return { si: best.s.si, text: `${best.s.name} grew fastest: ${by}, from ${fmt(best.first.value)} in ${best.first.x} to ${fmt(best.last.value)} in ${best.last.x}.` };
    }
  }
  const { hi } = extremes(series);
  return { si: hi.s.si, text: `Highest value: ${fmt(hi.p.value)}${shortUnit(t)}, ${hi.s.name} at ${hi.p.x}${note}.` };
}

// The trend of one series in two or three words.
function trendWord(points) {
  const k = known(points);
  if (k.length < 2) return 'not read';
  const first = k[0].value, last = k[k.length - 1].value;
  const hi = k.reduce((a, p) => (p.value > a.value ? p : a));
  const lo = k.reduce((a, p) => (p.value < a.value ? p : a));
  const range = hi.value - lo.value;
  if (range <= tolerance(hi.value)) return 'flat';
  if (hi !== k[0] && hi !== k[k.length - 1] && hi.value - Math.max(first, last) > 0.25 * range) return `peak in ${hi.x}`;
  if (lo !== k[0] && lo !== k[k.length - 1] && Math.min(first, last) - lo.value > 0.25 * range) return `dip in ${lo.x}`;
  return last > first ? 'rising' : last < first ? 'falling' : 'flat';
}

// The biggest change between neighbours, and each trend.
function courseFacts(t, series) {
  let step = null;
  series.forEach((s) => s.points.forEach((p, i) => {
    const q = s.points[i + 1];
    if (p.value === null || !q || q.value === null) return;
    if (!step || Math.abs(q.value - p.value) > Math.abs(step.d)) step = { d: q.value - p.value, s, p, q };
  }));
  const groups = new Map();
  t.series.forEach((s) => {
    const w = trendWord(course(t, s));
    if (!groups.has(w)) groups.set(w, []);
    groups.get(w).push(s.name);
  });
  const facts = [];
  if (step) facts.push(`Biggest step: ${step.s.name}, ${step.p.x} to ${step.q.x}, ${step.d >= 0 ? 'up' : 'down'} ${fmt(Math.abs(step.d))}.`);
  facts.push(`${[...groups].map(([w, names]) => `${cap(w)}: ${names.join(', ')}`).join('. ')}.`);
  return facts;
}

// For items in no order: where each series is highest.
function itemFacts(series) {
  if (series.length < 2 || series.length > 4) return [];
  const tops = series.map((s) => ({ s, hi: extremes([s]).hi })).filter((x) => x.hi);
  return [`Highest in each: ${tops.map(({ s, hi }) => `${s.name}, ${hi.p.x} ${fmt(hi.p.value)}`).join('; ')}.`];
}

// Key facts: highest and lowest with place; then what fits a course or a set of items; then a lone total's values.
export function keyFacts(t) {
  const { series, note } = comparable(t);
  const { hi, lo } = extremes(series);
  const facts = [`Highest ${fmt(hi.p.value)} at ${hi.s.name}, ${hi.p.x}; lowest ${fmt(lo.p.value)} at ${lo.s.name}, ${lo.p.x}${note}.`];
  facts.push(...(isCourse(t) ? courseFacts(t, series) : itemFacts(series)));
  if (t.totals.length === 1 && t.series.length <= 4) {
    const values = t.series.map((s) => ({ name: s.name, p: s.points.find((p) => p.x === t.totals[0]) })).filter((v) => v.p && v.p.value !== null);
    if (values.length) facts.push(`${t.totals[0]}: ${values.map((v) => `${v.name} ${fmt(v.p.value)}`).join(', ')}.`);
  }
  return facts;
}

// One series in two sentences, and its totals. Empty when fewer than 2 values were read.
export function trendText(t, s) {
  const pts = known(course(t, s));
  if (pts.length < 2) return '';
  const first = pts[0], last = pts[pts.length - 1];
  const { hi, lo } = extremes([{ points: pts }]);
  const d = last.value - first.value;
  const move = d > 0 ? `rises by ${fmt(d)}` : d < 0 ? `falls by ${fmt(-d)}` : 'ends level';
  const ends = `ighest ${fmt(hi.p.value)} at ${hi.p.x}, lowest ${fmt(lo.p.value)} at ${lo.p.x}.`;
  const totals = known(s.points).filter((p) => t.totals.includes(p.x)).map((p) => ` ${p.x}: ${fmt(p.value)}.`).join('');
  if (!isCourse(t)) return `${s.name}: h${ends}${totals}`;
  return `${s.name} ${move}, from ${fmt(first.value)} at ${first.x} to ${fmt(last.value)} at ${last.x}. H${ends}${totals}`;
}

// The whole chart in one sentence.
export function summaryText(t) {
  const { series, note } = comparable(t);
  const { hi, lo } = extremes(series);
  const kind = t.kind.charAt(0).toUpperCase() + t.kind.slice(1);
  return `${kind}, ${t.series.length} series${t.unit ? `, in ${t.unit}` : ''}: lowest ${fmt(lo.p.value)} at ${lo.s.name}, ${lo.p.x}; highest ${fmt(hi.p.value)} at ${hi.s.name}, ${hi.p.x}${note}.`;
}
