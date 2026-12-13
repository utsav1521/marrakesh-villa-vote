import { Redis } from '@upstash/redis';

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const MAX_ITEMS = 400;
const DAYS = ['2027-03-27', '2027-03-28', '2027-03-29', '2027-03-30', '2027-03-31', '2027-04-01'];
const CATS = ['Bookings', 'Documents', 'Money', 'Packing', 'Kids', 'Other'];

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const validVoter = (v) => typeof v === 'string' && /^[A-Za-z0-9-]{6,64}$/.test(v);
const validId = (v) => typeof v === 'string' && /^[a-z0-9]{6,32}$/.test(v);
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const parse = (c) => {
  if (!c) return null;
  if (typeof c !== 'string') return c;
  try { return JSON.parse(c); } catch { return null; }
};

// Each kind keeps only these fields from what the browser sends.
const SHAPES = {
  itinerary: (x) => {
    const title = str(x.title, 120);
    if (!DAYS.includes(x.day) || !title) return null;
    const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time || '') ? x.time : '';
    return { day: x.day, time, title, place: str(x.place, 160), notes: str(x.notes, 1000) };
  },
  messages: (x) => {
    const text = str(x.text, 2000);
    if (!text) return null;
    return { title: str(x.title, 120), text, pinned: !!x.pinned };
  },
  checklist: (x) => {
    const text = str(x.text, 200);
    if (!text) return null;
    return { text, cat: CATS.includes(x.cat) ? x.cat : 'Other', who: str(x.who, 40), done: !!x.done };
  },
};
const KINDS = Object.keys(SHAPES);

async function state(voter) {
  const p = redis.pipeline();
  KINDS.forEach((k) => p.hgetall(`trip:${k}`));
  const res = await p.exec();
  const out = {};
  KINDS.forEach((k, i) => {
    out[k] = Object.values(res[i] || {})
      .map(parse)
      .filter(Boolean)
      .map(({ voter: v, ...x }) => ({ ...x, mine: v === voter }));
  });
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') return res.status(200).json(await state(String(req.query.voter || '')));
    if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    if (!validVoter(b.voter)) return res.status(400).json({ error: 'voter' });
    if (!KINDS.includes(b.kind)) return res.status(400).json({ error: 'kind' });
    const key = `trip:${b.kind}`;
    const item = b.item && typeof b.item === 'object' ? b.item : {};
    const name = str(b.name, 40);

    if (b.action === 'save') {
      let prev = null;
      if (item.id !== undefined) {
        if (!validId(item.id)) return res.status(400).json({ error: 'id' });
        prev = parse(await redis.hget(key, item.id));
        if (!prev) return res.status(404).json({ error: 'gone' });
      }
      // Anyone may pin or unpin an update, but only its author may change its text.
      const input = prev && b.kind === 'messages' && prev.voter !== b.voter ? { ...prev, pinned: item.pinned } : { ...prev, ...item };
      const shaped = SHAPES[b.kind](input);
      if (!shaped) return res.status(400).json({ error: 'invalid' });
      const now = Date.now();
      let rec;
      if (prev) {
        rec = { ...prev, ...shaped };
        // Pinning or ticking off is not an edit of the content.
        if (Object.keys(shaped).some((k) => k !== 'pinned' && k !== 'done' && shaped[k] !== prev[k])) {
          rec.editedBy = name || 'Someone';
          rec.editedTs = now;
        }
      } else {
        if (!name) return res.status(400).json({ error: 'name' });
        if ((await redis.hlen(key)) >= MAX_ITEMS) return res.status(400).json({ error: 'full' });
        rec = { ...shaped, id: newId(), by: name, ts: now, voter: b.voter };
      }
      await redis.hset(key, { [rec.id]: JSON.stringify(rec) });
    } else if (b.action === 'remove') {
      if (!validId(item.id)) return res.status(400).json({ error: 'id' });
      const prev = parse(await redis.hget(key, item.id));
      if (prev) {
        if (b.kind === 'messages' && prev.voter !== b.voter) return res.status(403).json({ error: 'owner' });
        await redis.hdel(key, item.id);
      }
    } else {
      return res.status(400).json({ error: 'action' });
    }
    return res.status(200).json(await state(b.voter));
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'server' });
  }
}
