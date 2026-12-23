import { c2mChart } from 'chart2music';
import { toChart2Music } from '../../lib/chart2music.js';

const cc = document.getElementById('cc');
try {
  const res = await fetch('/samples/cost-lines.json');
  if (!res.ok) throw new Error('sample');
  const { reading } = await res.json();
  const { err } = c2mChart({ ...toChart2Music(reading), element: document.getElementById('chart'), cc });
  if (err) throw new Error(err);
} catch {
  cc.textContent = 'The sample could not be loaded. Reload the page to try again.';
}
