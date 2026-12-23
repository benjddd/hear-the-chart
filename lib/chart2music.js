// Adapter: a reading in, the configuration for Chart2Music (https://www.chart2music.com) out.
// Add your own `element` and `cc`, then pass it to c2mChart().
import { normaliseReading } from './reading.js';

export function toChart2Music(reading) {
  const t = normaliseReading(reading);
  const data = {};
  const notes = [];
  t.series.forEach((s) => {
    let name = s.name;
    for (let n = 2; Object.hasOwn(data, name); n += 1) name = `${s.name} (${n})`;
    // Chart2Music needs a number for every point, so a value that was not read is left out and named in a note.
    data[name] = s.points
      .filter((p) => p.value !== null)
      .map((p) => ({ x: t.xs.indexOf(p.x), y: p.value }));
    s.points.filter((p) => p.value === null).forEach((p) => {
      notes.push(`Not known: ${name}, ${p.x}${p.reason ? ` (${p.reason})` : ''}.`);
    });
  });
  for (const name of Object.keys(data)) if (!data[name].length) delete data[name];
  return {
    type: /\bbar\b/i.test(t.kind) ? 'bar' : 'line',
    title: t.title,
    axes: {
      x: { label: 'Horizontal axis', valueLabels: t.xs, minimum: 0, maximum: Math.max(0, t.xs.length - 1) },
      y: { label: t.unit || 'Value', type: t.log && t.min > 0 ? 'log10' : 'linear' },
    },
    data,
    ...(notes.length ? { info: { notes } } : {}),
  };
}
