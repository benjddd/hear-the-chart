import { c2mChart } from 'chart2music';
import { toChart2Music } from '../../lib/chart2music.js';

const cc = document.getElementById('cc');
const chart = document.getElementById('chart');
document.getElementById('start').addEventListener('click', () => chart.focus());
try {
  const res = await fetch('/samples/cost-lines.json');
  if (!res.ok) throw new Error('sample');
  const { reading } = await res.json();
  const { err } = c2mChart({ ...toChart2Music(reading), element: chart, cc });
  if (err) throw new Error(err);
} catch {
  cc.textContent = 'The sample could not be loaded. Reload the page to try again.';
}
