# Morocco 2027 villa vote

Public voting page for the Marrakech villa shortlist: thumbs up/down and named comments per villa, shared by everyone with the link.

- `index.html` – the page
- `api/state.js` – Vercel function storing votes and comments in Upstash Redis (free tier)

## Deploy
1. In Terminal: `cd` into this folder and run `npx vercel --prod` (log in when asked, accept the defaults).
2. In the Vercel dashboard open the project → Storage → Create Database → Upstash (Redis), free plan → connect it to this project.
3. Run `npx vercel --prod` once more so the site picks up the database.
