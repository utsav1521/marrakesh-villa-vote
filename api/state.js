import { Redis } from '@upstash/redis';

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const VILLAS = ['akhdar', 'amelkis', 'heated', 'zitouna', 'dais', 'marrevia', 'exceptional'];
const ok = (s, max) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;
const validVoter = (v) => typeof v === 'string' && /^[A-Za-z0-9-]{6,64}$/.test(v);

async function state(voter) {
  const p = redis.pipeline();
  VILLAS.forEach((id) => p.hgetall(`votes:${id}`));
  p.hgetall('comments');
  const res = await p.exec();
  const tally = {}, mine = {};
  VILLAS.forEach((id, i) => {
    const h = res[i] || {};
    const t = { u: 0, d: 0 };
    for (const [who, val] of Object.entries(h)) {
      const n = Number(val);
      if (n === 1) t.u++; else if (n === -1) t.d++;
      if (who === voter && (n === 1 || n === -1)) mine[id] = n;
    }
    tally[id] = t;
  });
  const comments = Object.values(res[VILLAS.length] || {})
    .map((c) => (typeof c === 'string' ? JSON.parse(c) : c))
    .sort((a, b) => a.ts - b.ts)
    .map(({ voter: v, ...c }) => ({ ...c, mine: v === voter }));
  return { tally, mine, comments };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const voter = String(req.query.voter || '');
      return res.status(200).json(await state(voter));
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    if (!validVoter(b.voter)) return res.status(400).json({ error: 'voter' });
    if (b.action === 'vote') {
      if (!VILLAS.includes(b.villa) || ![1, -1, 0].includes(b.v)) return res.status(400).json({ error: 'vote' });
      if (b.v === 0) await redis.hdel(`votes:${b.villa}`, b.voter);
      else await redis.hset(`votes:${b.villa}`, { [b.voter]: b.v });
    } else if (b.action === 'comment') {
      if (!VILLAS.includes(b.villa) || !ok(b.name, 40) || !ok(b.text, 1000)) return res.status(400).json({ error: 'comment' });
      if ((await redis.hlen('comments')) >= 2000) return res.status(400).json({ error: 'full' });
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      const c = { id, villa: b.villa, name: b.name.trim(), text: b.text.trim(), ts: Date.now(), voter: b.voter };
      await redis.hset('comments', { [id]: JSON.stringify(c) });
    } else if (b.action === 'delete') {
      const raw = await redis.hget('comments', String(b.id || ''));
      const c = raw && (typeof raw === 'string' ? JSON.parse(raw) : raw);
      if (c && c.voter === b.voter) await redis.hdel('comments', c.id);
    } else return res.status(400).json({ error: 'action' });
    return res.status(200).json(await state(b.voter));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'server' });
  }
}
