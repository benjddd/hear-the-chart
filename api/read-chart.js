// The public site's route: checks and limits around the chart reader in lib/read-chart.js.
// The key is read from the environment on the server side only. It is never logged or returned.
// The uploaded image is held in memory for the call only: it is not logged, written to disk or stored.
import { readChart, ChartReadError } from '../lib/read-chart.js';

const MAX_BASE64 = 4_200_000; // about 3 MB of JPEG
const LIMIT_MB = 3;

// Per-IP rate limit, a simple in-memory sliding window.
// This is per function instance only: each instance keeps its own counts, and they are lost when it
// is recycled. It does not cover distributed abuse; a Vercel Firewall rule covers that separately.
const RATE = [
  { windowMs: 10 * 60 * 1000, max: 6 },
  { windowMs: 24 * 60 * 60 * 1000, max: 30 },
];
const hits = new Map(); // ip -> timestamps of accepted reads, newest last

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || (req.socket && req.socket.remoteAddress) || 'unknown';
}

function rateLimited(ip, now = Date.now()) {
  const longest = Math.max(...RATE.map((r) => r.windowMs));
  const list = (hits.get(ip) || []).filter((t) => now - t < longest);
  const over = RATE.some((r) => list.filter((t) => now - t < r.windowMs).length >= r.max);
  if (!over) list.push(now);
  if (list.length) hits.set(ip, list); else hits.delete(ip);
  if (hits.size > 10_000) { // keep memory bounded
    for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] >= longest) hits.delete(k);
  }
  return over;
}

// Same origin only: the Origin header's host must equal the host this request was sent to.
// No domain is written here, so preview deployments work as well as the production one.
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  let originHost;
  try { originHost = new URL(origin).host.toLowerCase(); } catch { return false; }
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  return Boolean(host) && originHost === host;
}

function isJpegBase64(image) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return false;
  const head = Buffer.from(image.slice(0, 16), 'base64');
  return head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'method' });
    return;
  }
  if (!sameOrigin(req)) {
    res.status(403).json({ ok: false, error: 'origin' });
    return;
  }
  let body;
  try {
    body = req.body;
    if (typeof body === 'string') body = JSON.parse(body);
  } catch {
    body = null;
  }
  const image = body && typeof body.image === 'string' ? body.image : '';
  if (image.length > MAX_BASE64) {
    res.status(413).json({ ok: false, error: 'too_large', limit_mb: LIMIT_MB });
    return;
  }
  if (!image || !isJpegBase64(image)) {
    res.status(415).json({ ok: false, error: 'not_image' });
    return;
  }
  if (rateLimited(clientIp(req))) {
    res.status(429).json({ ok: false, error: 'rate_limited' });
    return;
  }

  try {
    const result = await readChart({ image });
    res.status(200).json({ ok: true, ...result });
  } catch (err) {
    // Nothing from the upstream error (status, message, stack) is returned or logged.
    const code = err instanceof ChartReadError ? err.code : 'failed';
    if (code === 'spend_limit') res.status(503).json({ ok: false, error: 'paused' });
    else if (code === 'timeout') res.status(504).json({ ok: false, error: 'timeout' });
    else res.status(502).json({ ok: false, error: 'failed' });
  }
}
