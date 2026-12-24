# Photo Spots

A photography planner that runs in the browser and installs as an app on your phone's home screen.

## Pages

- **Today**: the next golden or blue hour, hourly weather and a 10-day forecast, which of your spots has the best sky for it, and upcoming shoots.
- **Map**: streets, satellite or dark, with optional 3D terrain and search. The ring around the pin is the sky seen from above: the rim is the horizon and the center is straight up. Drag the timeline to move the sun. The Night tab covers darkness and the Milky Way.
- **Daily**: a photo a day. Each day has a random focal length from your lenses and a random time, with streaks, a calendar and reminders.
- **Bucket**: places you want to shoot, ranked by dragging. **Find places** and the map's Photos tab show photos taken nearby.
- **Spots**: saved places. Each has its own page with notes, a week of golden hours, and your own photos linked from Google Drive.
- **Shoots**: a place and a moment, which you can add to your calendar.
- **Account**: sign-in, which is needed to save anything and syncs devices, plus backup and restore.

Once installed, the app opens without signal and shows street and dark map tiles you've viewed recently.

Times are shown in the time zone of the place you're looking at. Spots and shoots are stored on the device, and in your account if you sign in.

## Outside services

Only Supabase needs an account or key. Check their terms before making the app public or commercial.

| Service | Used for | What it receives |
| --- | --- | --- |
| OpenFreeMap | street and dark maps | the map area viewed |
| Esri World Imagery | satellite | the map area viewed |
| AWS Terrain Tiles | 3D terrain | the map area viewed |
| Open-Meteo | forecast, time zone, backup place search | coordinates rounded to about 1 km, search text |
| Supabase (if set up) | sign-in, sync | email, spots and shoots |
| Wikimedia Commons | photos of an area | coordinates searched |
| Google Drive | previews of photos you link | the linked file's id |
| Photon (komoot) | search, place names | search text, chosen coordinates |

## Setup

```sh
cd photo-spots
npm install
npm run dev
```

`npm run dev` prints a Network URL (e.g. `http://192.168.1.20:5173`). Open it on your phone, on the same Wi-Fi, to try the app.

## Turning on sign-in

Until these steps are done the app runs without accounts and saves everything on the device. Afterwards anyone can look around, but saving spots, shoots or bucket list places needs an account.

1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, paste all of `supabase/schema.sql` and run it. Run it again whenever that file changes; it keeps existing data. This creates the table and the rules that keep each person's data private.
3. In **Authentication → URL Configuration**, set **Site URL** to the address of the deployed app and add `http://localhost:5173` under **Redirect URLs**.
4. Copy `.env.example` to `.env.local` and fill in the project URL and **publishable** key. Never use the secret key here.
5. Add the same two variables to the hosting project (on Vercel: **Settings → Environment Variables**) and redeploy.

Supabase's built-in email only delivers to members of the Supabase project's team. Before other people can sign up, connect an email provider under **Authentication → Emails → SMTP Settings**.

## Putting it on your home screen

Installing as an app and offline support need **HTTPS**. Deploy the production build (`npm run build` writes to `dist/`) to any static host, such as Netlify, Vercel, Cloudflare Pages or GitHub Pages. Then:

- **iPhone**: open the site in Safari, tap Share, then **Add to Home Screen**.
- **Android**: open the site in Chrome, tap ⋮, then **Install app**.

## Code layout

- `src/lib/sun.ts`: sun, moon and Milky Way positions, light windows, sky colors
- `src/lib/time.ts`: time zone conversion
- `src/lib/weather.ts`, `src/lib/geo.ts`: forecast, search and place names
- `src/lib/library.ts`: saved spots and shoots, offline changes and syncing
- `src/lib/auth.ts`: Supabase sign-in and storage
- `src/lib/store.ts`, `src/lib/files.ts`: data types, backups, calendar files
- `src/lib/photos.ts`, `src/lib/bucket.ts`: area photos, bucket list ranking
- `src/lib/challenge.ts`: daily prompts and streaks
- `src/pages/`: one file per page
- `src/components/`: map, sun dial, timeline, search and shared pieces
- `supabase/schema.sql`: database table and privacy rules
- `public/manifest.webmanifest`, `public/sw.js`: home-screen app and offline support
