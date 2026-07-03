# Asteroids (Atari-style)

Play locally:
 npm install
 npm run dev


## Deploy to Vercel
1. Push this repo to GitHub.
2. Go to vercel.com → **Add New Project** → Import your repo.
3. Framework preset: **Next.js**. Click **Deploy**. Done.

## Assets
- `public/sprites.png` — sprite sheet (ship / asteroids / explosion).
- `public/sounds/*.wav` — `fire`, `die`, `boom`, `win`.

To turn on sprites, set `USE_SPRITES = true` in `app/Game.js` and update the
`SPRITES` region coordinates to match your sheet.