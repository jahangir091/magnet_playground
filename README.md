# Magnet Playground

A playful magnetic physics sandbox built with React, TypeScript, Vite, and HTML Canvas.

**Repository:** [github.com/jahangir091/magnet_playground](https://github.com/jahangir091/magnet_playground)

## Run locally

```bash
npm install
npm run dev
```

Or in one command (fresh clone):

```bash
npm start
```

Open the URL shown in the terminal (usually `http://localhost:5173`).

## Controls

- Tap a tray size to drop a magnet on the board, or drag one straight where you want it.
- Drag and fling magnets; double-click or double-tap one to flip its poles.
- Select a single magnet (click it, or press Escape to deselect) to flip, rotate, or delete it.
- Sound reacts to the physics: a metallic clack on impact, a click-and-pull on a pole snap, and an airy sweep when like poles shove apart.
- Enable field arrows, iron filings, gravity, sounds, and board themes.
- Layouts save automatically in the browser. The share button creates a self-contained layout link.

## Deploy

| Guide | Description |
|-------|-------------|
| [DEPLOYMENT.md](./DEPLOYMENT.md) | **GitHub Pages**, **VPS + Nginx**, and **Namecheap** (cPanel / DNS) |
| [BUILD-INSTRUCTIONS.md](./BUILD-INSTRUCTIONS.md) | Full spec for rebuilding this app with Cursor or any AI agent |

### GitHub Pages (quickest)

1. Push to `main` on GitHub.
2. **Settings → Pages → Source:** GitHub Actions.
3. The workflow deploys automatically. Site URL: `https://jahangir091.github.io/magnet_playground/`

### VPS + Nginx / Namecheap

See [DEPLOYMENT.md](./DEPLOYMENT.md) for step-by-step commands.

## Rebuild from scratch with AI

Give an agent this prompt:

> Read `BUILD-INSTRUCTIONS.md` and `magnet-playground-spec.md`, then build the complete Magnet Playground app.

## Production check

```bash
npm run lint
npm run build
```

Output is in `dist/` — upload that folder to any static host.
