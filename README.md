# Marrakech 2027 trip hub

A shared planning site for the Marrakech family trip (27 Mar – 1 Apr 2027). Everyone with the link sees the same data.

Sections (one page, switched with the tabs at the top):

- **Overview** – countdown, our booked villa, checklist progress, latest updates and a day-by-day summary
- **Our villa** – the booked villa (Amelkis, n°2) on top; the other six shortlisted villas stay below, greyed out, with voting closed
- **Itinerary** – plans for each day of the trip, with time, place (links to Google Maps) and notes
- **Expenses** – Splitwise-style cost sharing: members (people or families), expenses in € or MAD split equally, by shares or by exact amounts, balances, the fewest payments to settle up, and a Deleted list that anyone can restore from
- **Updates** – important messages for the group; anyone can pin, only the author can delete
- **Checklist** – shared to-dos by category, with who's on each one and a progress bar
- **Game** – "Road to Marrakech", a running-and-jumping game; the best score is saved on each device only

Files:

- `index.html` – the whole front end, apart from the game
- `game.js` – the game, loaded when the Game tab is first opened
- `api/state.js` – Vercel function for villa votes and comments
- `api/trip.js` – Vercel function for itinerary, updates, checklist, expense members and expenses

Both functions store data in Upstash Redis (free tier). People are identified by a random ID saved in their browser plus the name they type in; there are no accounts.

## Deploy
1. In Terminal: `cd` into this folder and run `npx vercel --prod` (log in when asked, accept the defaults).
2. In the Vercel dashboard open the project → Storage → Create Database → Upstash (Redis), free plan → connect it to this project.
3. Run `npx vercel --prod` once more so the site picks up the database.

If the Vercel project is connected to this GitHub repo (Settings → Git), every push to `main` deploys automatically.
