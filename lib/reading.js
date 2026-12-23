// The reading: what the model returned, cleaned into one predictable shape.
// Plain code with no dependencies; it runs in the browser and in Node.

export function tidy(text) {
  return String(text || '').trim().replace(/[.\s]+$/, '');
}

export function toNumber(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v.replace(/,/g, '')))) return Number(v.replace(/,/g, ''));
  return null;
}

// A label that names a total and nothing else: "Total", "Qtr Total", "Q1 total", "Total 2025", "Subtotal".
// "Total revenue" is a measure with its own name, so it is not one.
const PERIOD = String.raw`(?:grand|overall|sub|running|qtr|quarter(?:ly)?|q[1-4]|h[12]|half|full|year(?:ly)?|annual|month(?:ly)?|week(?:ly)?|daily|fy|\d{2,4})`;
const TOTAL = new RegExp(String.raw`^(?:${PERIOD}[\s-]*)*(?:totals?|sum)(?:[\s-]*${PERIOD})*$`, 'i');
export function isTotal(label) {
  const s = String(label).replace(/[().,:_/]+/g, ' ').trim();
  return TOTAL.test(s) || /^סה["״'׳]*כ$/.test(s);
}

// The labels that are totals, when at least two others are left to compare.
function totalsAmong(labels) {
  const totals = labels.filter(isTotal);
  return labels.length - totals.length >= 2 ? totals : [];
}

// Every value is a number or null. A null is a value the model could not read; its reason is kept.
export function normaliseReading(reading) {
  const series = [];
  const reasons = [];
  for (const s of Array.isArray(reading.series) ? reading.series : []) {
    const points = [];
    for (const p of Array.isArray(s && s.points) ? s.points : []) {
      const value = toNumber(p && p.value);
      if (value === null && p && p.reason) reasons.push(String(p.reason));
      points.push({ x: String(p && p.x !== undefined && p.x !== null ? p.x : ''), value, reason: p && p.reason ? String(p.reason) : '' });
    }
    series.push({ name: String((s && s.name) || `Series ${series.length + 1}`), points });
  }
  const xs = [];
  for (const s of series) for (const p of s.points) if (!xs.includes(p.x)) xs.push(p.x);
  const values = series.flatMap((s) => s.points.map((p) => p.value)).filter((v) => v !== null);
  const total = series.reduce((n, s) => n + s.points.length, 0);
  const unreadable = reading.unreadable && String(reading.unreadable).toLowerCase() !== 'null' ? String(reading.unreadable) : '';
  return {
    title: reading.title ? String(reading.title) : '',
    kind: reading.kind ? String(reading.kind) : 'chart',
    unit: reading.unit ? String(reading.unit) : '',
    log: String(reading.y_scale || '').toLowerCase().includes('log'),
    series, xs, totals: totalsAmong(xs), totalSeries: totalsAmong(series.map((s) => s.name)), count: values.length, missing: total - values.length,
    min: values.length ? Math.min(...values) : 0, max: values.length ? Math.max(...values) : 0,
    reason: tidy(reasons[0] || 'the model gave no reason'), unreadable,
  };
}
