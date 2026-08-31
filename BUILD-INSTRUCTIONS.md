# Magnet Playground — AI Build Instructions

> **Purpose:** Hand this file (and optionally `magnet-playground-spec.md`) to Cursor, Claude, Copilot, or any coding agent with the prompt:  
> **“Read BUILD-INSTRUCTIONS.md and build the complete Magnet Playground app.”**  
> The agent should produce a runnable project matching this specification.

---

## 1. Product summary

**Magnet Playground** is a browser-based physics sandbox where users drag bar magnets onto a canvas. Magnets behave like real dipoles: opposite poles attract and snap, like poles repel, larger magnets are stronger and heavier, and chains form (N–S–N–S). Target users are kids and curious adults. The UI must feel playful, modern, and tactile.

**Success criteria:**

- Zero instructions needed to start playing
- Opposite poles clearly attract/snap; like poles repel
- Bigger magnets feel stronger
- 60 fps with ~20–50 magnets on a mid-range phone
- Sound + visual feedback on snap, collision, and repulsion
- Works on desktop (mouse) and mobile (touch)
- Single command to run locally: `npm run dev` (after `npm install`)

---

## 2. Tech stack (required)

| Layer | Choice | Notes |
|-------|--------|-------|
| Framework | React 18+ | Functional components + hooks |
| Build | Vite | `base: './'` for GitHub Pages / subpaths |
| Language | TypeScript | Strict mode |
| Rendering | HTML5 Canvas 2D | No PixiJS required; canvas is sufficient |
| Physics | Custom (no Matter.js required) | Dipole forces + SAT collision + snap constraints |
| Icons | lucide-react | |
| Styling | Plain CSS | One `styles.css`, Nunito font |
| Sound | Web Audio API | Custom `SoundKit` class with noise + oscillators |
| State | React state + refs | Physics world in refs; avoid restarting game loop on selection changes |

**Do not** require a backend. Persistence = `localStorage` + optional share URL (`?layout=base64json`).

---

## 3. Repository layout

```
magnet-playground/
├── index.html
├── package.json
├── vite.config.ts          # plugins: [react()], base: './'
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── eslint.config.js
├── .gitignore
├── .github/workflows/deploy-pages.yml
├── README.md
├── DEPLOYMENT.md
├── BUILD-INSTRUCTIONS.md   # this file
├── magnet-playground-spec.md
└── src/
    ├── main.tsx
    ├── App.tsx             # UI shell + canvas input + render loop
    ├── physics.ts          # MagnetWorld, forces, collisions, sparks
    ├── sound.ts            # SoundKit: clack, snap, repel
    └── styles.css
```

---

## 4. Build order (follow sequentially)

### Phase 1 — Scaffold

1. `npm create vite@latest` → React + TypeScript.
2. Add `lucide-react`, configure Tailwind **optional** (this project uses plain CSS).
3. Full-screen layout: top bar, canvas play area, bottom dock (magnet tray + tools).
4. `vite.config.ts`: `base: './'`.
5. Scripts in `package.json`:
   - `"dev": "vite"`
   - `"start": "npm install && vite"`
   - `"build": "tsc -b && vite build"`
   - `"lint": "eslint ."`

### Phase 2 — Magnet model

```ts
type MagnetSize = 'S' | 'M' | 'L' | 'XL'

interface Magnet {
  id: string
  x: number
  y: number
  angle: number
  vx: number
  vy: number
  angularVelocity: number
  size: MagnetSize
  dragging: boolean
}

const SIZE_CONFIG = {
  S:  { length: 58,  width: 27, strength: 1,   mass: 1,   label: 'Small' },
  M:  { length: 86,  width: 34, strength: 2.1, mass: 2.2, label: 'Medium' },
  L:  { length: 120, width: 43, strength: 4.2, mass: 4.5, label: 'Large' },
  XL: { length: 158, width: 52, strength: 7.2, mass: 8,   label: 'Extra large' },
}
```

Pole positions from center + angle + half length: N at `+cos/sin`, S at `-cos/sin` along magnet axis.

### Phase 3 — Spawn from tray

- Bottom tray buttons: S, M, L, XL.
- **Tap** → spawn magnet near board center (stagger positions).
- **Drag** → show floating ghost following pointer; on release over canvas, spawn at drop point.
- Use `window` `pointermove` / `pointerup` listeners (not only React `onPointerUp` on button) so drag works when pointer leaves the button.
- **Critical bug to avoid:** Do not put the animation `useEffect` dependency on `selectedId` or a `render` callback that changes when selection changes — that restarts the loop and reloads `localStorage`, wiping new magnets. Use refs for selection inside the render loop; load saved layout only once (`loadedRef`).

### Phase 4 — Physics loop

- Fixed timestep 60 Hz inside `requestAnimationFrame`.
- Per frame:
  1. Accumulate forces/torques on each magnet from all pole pairs (N/S on magnet A vs N/S on magnet B).
  2. Force magnitude ≈ `k * strengthA * strengthB * power / (r² + softening)`; same pole → repel, opposite → attract.
  3. Apply force at pole positions to generate torque (magnets rotate to align).
  4. Spring constraints for active snap connections between opposite poles within threshold.
  5. Integrate velocity/position with damping; optional gravity toggle.
  6. SAT rectangle collision resolution (2 iterations).
  7. Keep magnets inside board bounds.
- Spatial optimization: skip pairs beyond `range` based on center distance.
- Max velocity clamp to prevent tunneling.

### Phase 5 — Snapping & FX

- When opposite poles within ~16px and not overlapping too much, create `Connection` with spring pull.
- Break connection if poles drift apart.
- Particle sparks at snap point.
- Callbacks: `onSnap`, `onCollide`, `onRepel` for audio.

### Phase 6 — Input

- Canvas: pointer down → pick topmost magnet (`pointInMagnet` hit test); drag with velocity from movement; release.
- Double-click / double-tap → flip magnet 180°.
- Single selection only; click empty canvas or Escape → deselect.
- Trash zone: drag over footer trash icon → delete on release.
- Selected magnet toolbar: Flip, Turn (+45°), Delete.

### Phase 7 — Sound (`sound.ts`)

```ts
class SoundKit {
  enabled: boolean
  unlock()           // call on first user gesture
  clack(impact, mass)   // body collision — bandpass noise + low thud
  snap(strength)        // pole lock — noise tick + sine pull
  repel(strength)       // like poles — sweeping bandpass noise
}
```

Wire `MagnetWorld.onCollide` when relative collision speed > threshold (with cooldown). Respect mute toggle in settings.

### Phase 8 — Visual design (canvas)

Draw each magnet as a **realistic bar magnet**:

- Rounded rectangle body, red N half / blue S half with vertical gradient shading
- **Steel end caps** on left/right with ribbed highlight lines
- Top gloss streak, bottom shadow gradient, center seam between poles
- Embossed white N/S letters; flip letter positions when `cos(angle) < 0` so labels stay readable
- Soft pole-colored aura (red/blue) scaled by strength
- Drop shadow; stronger lift when dragging
- Yellow dashed ring when selected

Tray buttons: miniature magnet previews with same red/blue styling.

### Phase 9 — Tools & settings panel

- **Field** toggle: draw field direction arrows on a grid
- **Filings** toggle: dense short lines aligned to field
- **Power** panel: global strength slider (0.2–1.2), gravity toggle, sound toggle, themes: fridge / chalkboard / space / neon
- **Reset** clears board and localStorage
- **Share** encodes layout + settings in URL query `layout`
- **Export** PNG via `canvas.toDataURL`
- Help modal on first visit (optional)
- Snap counter in header

### Phase 10 — Persistence

- Auto-save every 2s to `localStorage` key `magnet-playground-v1`: `{ magnets: [{x,y,angle,size} normalized 0–1], settings }`.
- On load: read URL `layout` param first, else localStorage. **Only once** on mount.

### Phase 11 — Responsive CSS

- Grid layout: header ~68px, flexible canvas, dock ~112px
- Mobile: smaller tray buttons, hide some labels, `touch-action: none` on canvas
- `prefers-reduced-motion` respect
- Themes change CSS variables for board background and hint text color; space theme adds star dots on canvas

### Phase 12 — Deploy

- GitHub Actions workflow: `npm ci`, `npm run build`, upload `dist/` to GitHub Pages.
- Document VPS/Nginx and Namecheap in `DEPLOYMENT.md`.

---

## 5. Physics formulas (reference)

```
poleForce = direction * (180000 * sA * sB * power) / (r² + 250)
direction = attract if opposite poles else repel

torque += cross(arm, force)   where arm = pole - center

snap spring: force along pole-to-pole axis, proportional to distance + relative velocity

collision: SAT on OBB rectangles; separate along minimum overlap axis; apply impulse if approaching
```

Constants are tunable; prioritize **feel** over physical accuracy.

---

## 6. UI wireframe

```
┌───────────────────────────────────────────────┐
│  🧲 Magnet Playground    [snaps] [share] [reset]│
├───────────────────────────────────────────────┤
│              CANVAS (full area)                │
│         [selection toolbar if selected]        │
├───────────────────────────────────────────────┤
│  [S][M][L][XL]  |  Field  Filings  Power  Trash │
└───────────────────────────────────────────────┘
```

---

## 7. Testing checklist

Before declaring done, verify:

- [ ] Tap each tray size → magnet appears on canvas
- [ ] Drag from tray → ghost follows → drop on canvas spawns
- [ ] Drag magnet on canvas → others react in real time
- [ ] Opposite poles snap with sound; like poles push apart
- [ ] Double-click flips poles
- [ ] Only one magnet selected at a time
- [ ] Spawn 5 magnets quickly → none disappear (no loop restart bug)
- [ ] `npm run lint` and `npm run build` pass
- [ ] Mobile viewport usable (Chrome DevTools device mode)
- [ ] Mute toggle disables sound

---

## 8. One-shot prompt for AI agents

Copy-paste:

```
Build the Magnet Playground web app by following BUILD-INSTRUCTIONS.md and magnet-playground-spec.md in this folder.

Requirements:
- React + TypeScript + Vite + Canvas 2D
- Custom dipole physics with snap, collision, chaining
- Realistic bar magnet rendering (steel caps, gloss, N/S poles)
- Sound on snap, collision, and repulsion (Web Audio API)
- Tray tap-to-spawn and drag-to-spawn with ghost
- Single-magnet selection; do NOT restart the game loop when selection changes
- Themes, field lines, iron filings, gravity, power slider
- localStorage save + shareable URL
- GitHub Pages workflow
- npm run dev to run locally after npm install

Deliver a complete runnable project. Run lint and build to verify.
```

---

## 9. Related files

| File | Role |
|------|------|
| `magnet-playground-spec.md` | Original product vision, UX, and feature phases |
| `DEPLOYMENT.md` | GitHub Pages, Nginx VPS, Namecheap |
| `README.md` | Quick start for humans |
| `src/physics.ts` | Reference implementation of forces and collisions |
| `src/sound.ts` | Reference audio engine |
| `src/App.tsx` | Reference UI and render loop |

---

## 10. Version notes

- **Node:** 20+ (22 recommended)
- **Vite base:** `./` (relative assets for any host path)
- **No secrets** in repo; fully static client app

*Last updated: matches implementation in `jahangir091/magnet_playground` repository.*
