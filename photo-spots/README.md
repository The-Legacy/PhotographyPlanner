# Photo Spots

A photography planner that runs in the browser and installs as an app on your phone's home screen.

- **Map**: streets, satellite or dark, with optional 3D terrain. Tap to choose a location, search by name or coordinates, or use your location.
- **Sun dial**: the ring around the pin is the sky seen from above. The rim is the horizon and the center is straight up. It shows the day's sun and moon paths, and the lines carry the sunrise, sunset, sun and moon directions across the map.
- **Timeline**: drag through the day. The app's colors follow the light at that moment, and the white band along the top is cloud cover.
- **Light**: golden and blue hour windows with a sky outlook, sunrise and sunset, shadow length, weather and moon.
- **Night**: when the sky is fully dark, and when and where the Milky Way core is visible.
- **Spots**: saved places with a type and notes, plus backup and restore as a file.
- **Shoots**: a place and a moment, which you can add to your calendar.
- **Offline**: once installed, the app opens without signal and shows street and dark map tiles you've viewed recently.

Times are shown in the time zone of the place you're looking at. Spots and shoots are stored on the device.

## Outside services

None of these need an account or key. Check their terms before making the app public or commercial.

| Service | Used for | What it receives |
| --- | --- | --- |
| OpenFreeMap | street and dark maps | the map area viewed |
| Esri World Imagery | satellite | the map area viewed |
| AWS Terrain Tiles | 3D terrain | the map area viewed |
| Open-Meteo | forecast, time zone | coordinates rounded to about 1 km |
| Photon (komoot) | search, place names | search text, chosen coordinates |

## Setup

```sh
cd photo-spots
npm install
npm run dev
```

`npm run dev` prints a Network URL (e.g. `http://192.168.1.20:5173`). Open it on your phone, on the same Wi-Fi, to try the app.

## Putting it on your home screen

Installing as an app and offline support need **HTTPS**. Deploy the production build (`npm run build` writes to `dist/`) to any static host, such as Netlify, Vercel, Cloudflare Pages or GitHub Pages. Then:

- **iPhone**: open the site in Safari, tap Share, then **Add to Home Screen**.
- **Android**: open the site in Chrome, tap ⋮, then **Install app**.

## Code layout

- `src/lib/sun.ts`: sun, moon and Milky Way positions, light windows, sky colors
- `src/lib/time.ts`: time zone conversion
- `src/lib/weather.ts`, `src/lib/geo.ts`: forecast, search and place names
- `src/lib/store.ts`, `src/lib/files.ts`: saved data, backups, calendar files
- `src/components/`: map, sun dial, timeline, search and the four tabs
- `public/manifest.webmanifest`, `public/sw.js`: home-screen app and offline support
