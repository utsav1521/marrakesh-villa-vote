import { Redis } from '@upstash/redis';

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const MAX_ITEMS = 1000;
const CURRENCIES = ['EUR', 'MAD'];
const SPLITS = ['equal', 'shares', 'exact'];
const DAYS = ['2027-03-27', '2027-03-28', '2027-03-29', '2027-03-30', '2027-03-31', '2027-04-01'];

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
    const cat = str(x.cat, 30).replace(/\s+/g, ' ');
    return { text, cat: cat || 'Other', who: str(x.who, 40), done: !!x.done };
  },
  members: (x) => {
    const name = str(x.name, 40).replace(/\s+/g, ' ');
    return name ? { name } : null;
  },
  // Amounts are whole cents in the expense's own currency; rate is how many of
  // that currency make one euro. A payment is money from paidBy to the one key in parts.
  expenses: (x) => {
    const type = x.type === 'payment' ? 'payment' : 'expense';
    const amount = Math.round(Number(x.amount));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e8) return null;
    const currency = CURRENCIES.includes(x.currency) ? x.currency : 'EUR';
    const rate = currency === 'EUR' ? 1 : Number(x.rate);
    if (!(rate > 0 && rate < 10000)) return null;
    if (!validId(x.paidBy)) return null;
    const split = type === 'payment' ? 'exact' : SPLITS.includes(x.split) ? x.split : 'equal';
    const parts = {};
    const raw = x.parts && typeof x.parts === 'object' ? Object.entries(x.parts).slice(0, 60) : [];
    for (const [k, v] of raw) {
      const n = Number(v);
      if (!validId(k) || !Number.isFinite(n) || n <= 0 || n > 1e8) continue;
      parts[k] = split === 'shares' ? Math.round(n * 100) / 100 : Math.round(n);
    }
    const keys = Object.keys(parts);
    if (!keys.length) return null;
    if (type === 'payment' && (keys.length !== 1 || keys[0] === x.paidBy)) return null;
    if (split === 'exact' && keys.reduce((t, k) => t + parts[k], 0) !== amount) return null;
    const title = str(x.title, 120);
    if (type === 'expense' && !title) return null;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(x.date || '') ? x.date : '';
    return { type, title, amount, currency, rate, paidBy: x.paidBy, split, parts, date, notes: str(x.notes, 500), deleted: !!x.deleted };
  },
};
const QUIET = ['pinned', 'done', 'deleted']; // changing these is not an edit of the content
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
        if (Object.keys(shaped).some((k) => !QUIET.includes(k) && JSON.stringify(shaped[k]) !== JSON.stringify(prev[k]))) {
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
        if (b.kind === 'expenses') {
          // Expenses are never really deleted, so everyone can see and restore them.
          const rec = { ...prev, deleted: true, deletedBy: name || 'Someone', deletedTs: Date.now() };
          await redis.hset(key, { [prev.id]: JSON.stringify(rec) });
        } else {
          await redis.hdel(key, item.id);
        }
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
