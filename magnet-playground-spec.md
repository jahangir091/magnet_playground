# 🧲 Magnet Playground — Build Specification

> A fun, modern web app where anyone (especially kids) can drop magnets of different sizes onto a canvas and watch them behave like **real magnets** — attracting, repelling, snapping, and chaining based on their **poles** and **size/strength**.

---

## 1. Product Vision

**One-liner:** An interactive digital sandbox of magnets that behave like the real thing — playful, colorful, and physics-accurate enough to feel magical.

**Who it's for:** Kids (primary), curious adults, teachers, and anyone who loved playing with fridge magnets.

**The core "wow" moment:** You drag a big magnet near two small ones, and they *snap* onto it with a satisfying click, sparkle, and buzz — because the poles line up. Flip a magnet and suddenly everything pushes away.

**Design principles:**
1. **Instantly playable** — no tutorial needed; a child figures it out in 5 seconds.
2. **Physically believable** — opposite poles attract, like poles repel, bigger = stronger.
3. **Delightful feedback** — every interaction has sound, motion, color, and (on mobile) haptics.
4. **Calm, modern, tactile UI** — soft shadows, rounded shapes, smooth spring animations.

---

## 2. Core Concept & Rules (The "Physics" Kids Will Feel)

| Rule | Behavior |
|------|----------|
| **Poles** | Every magnet has a **North (red)** end and a **South (blue)** end. |
| **Attraction** | Opposite poles (N↔S) pull toward each other and **snap** together. |
| **Repulsion** | Like poles (N↔N or S↔S) push apart. |
| **Size = Strength** | Bigger magnets have a stronger field and heavier mass — a big magnet can drag several small ones. |
| **Distance falloff** | Force gets rapidly weaker with distance (feels "magnetic," not gravity-like). |
| **Chaining** | Magnets can snap into chains/clusters (N–S–N–S…) like real bar magnets. |
| **Throw & fling** | Release a magnet with velocity and it slides, then gets tugged by nearby fields. |

---

## 3. Feature List

### 3.1 MVP (Build This First)
- [ ] Infinite / bounded canvas play area (the "fridge").
- [ ] **Magnet palette/tray** to pick sizes: **Small, Medium, Large** (maybe XL).
- [ ] Drag a magnet from the tray onto the canvas to spawn it.
- [ ] Each magnet renders as a **bar magnet** with a **red N half and blue S half**, size-scaled.
- [ ] Real-time physics: attraction, repulsion, snapping, chaining.
- [ ] **Drag any magnet** with the mouse/finger; others react live.
- [ ] **Rotate / flip a magnet** to swap which pole faces where (double-tap or a rotate handle).
- [ ] **Delete** a magnet (drag to a trash zone, or long-press → delete).
- [ ] **Reset / Clear board** button.
- [ ] Sound + particle "snap" feedback.
- [ ] Fully responsive: works on desktop mouse **and** mobile touch.

### 3.2 Nice-to-Have (Phase 2)
- [ ] **Field line visualization** toggle — show the magnetic field lines (huge educational + visual appeal).
- [ ] **Iron filings mode** — scatter thousands of tiny particles that align to the field (that classic science-class look).
- [ ] Adjustable **global strength slider** ("Magnet Power").
- [ ] **Gravity toggle** (on = magnets fall to the bottom; off = zero-g space mode).
- [ ] **Themes:** Fridge, Chalkboard, Space, Neon/Dark.
- [ ] Save / load a layout (localStorage) + shareable link.
- [ ] Preset "challenges": *Build a chain of 5*, *Make a floating tower*, *Repel two magnets forever*.
- [ ] Screenshot / export as image.
- [ ] Metal objects (non-magnet iron bits) that get attracted but have no pole of their own.

### 3.3 Stretch / Delight
- [ ] Fun magnet **skins**: animal magnets, alphabet letters, emoji, fruit (kids love these).
- [ ] Letter magnets → spell words on the "fridge."
- [ ] Multiplayer / shared board (real-time cursors) via WebSockets.
- [ ] Sound design pack (different click pitches by magnet size).

---

## 4. Physics Model (Implementation Guidance)

Keep it **believable, not a physics PhD**. Approximate magnetic dipoles.

### 4.1 Represent each magnet as a dipole
```
Magnet {
  id
  position: {x, y}        // center of magnet
  angle: number           // rotation in radians
  size: 'S' | 'M' | 'L' | 'XL'
  strength: number        // derived from size (e.g., S=1, M=2.5, L=5, XL=9)
  mass: number            // derived from size (bigger = heavier)
  velocity: {x, y}
  angularVelocity: number
  // Poles are computed from center + angle + halfLength:
  northPole: {x, y}       // red end
  southPole: {x, y}       // blue end
}
```

### 4.2 Force calculation (per frame)
For every **pair of poles** across two different magnets:
- Compute vector `d` between the two pole points and distance `r`.
- Force magnitude ≈ `k * (strengthA * strengthB) / (r² + softening)`
  - Use a small `softening` constant so force doesn't explode at `r → 0`.
- **Same polarity → repel** (push apart). **Opposite polarity → attract** (pull together).
- Apply force to each magnet's center **and** compute torque so magnets rotate to align (N seeks nearby S). This torque is what makes them realistically **spin to align** and form chains.

### 4.3 Integration & stability
- Use a fixed timestep (e.g., 60 fps) with **velocity damping / friction** so things settle instead of jittering forever.
- Add a **max force clamp** to avoid teleporting.
- **Snapping:** when two opposite poles are within a small threshold and low relative velocity, lock them together (a soft constraint / spring) so chains hold firm. Trigger snap FX here.
- Handle **collisions** so magnets don't overlap (simple circle/rectangle resolution).
- Keep magnets inside the play area (soft walls or bounce).

> 💡 **Recommendation:** Use a lightweight 2D physics engine (**Matter.js**) for rigid-body collision, dragging, and integration, and layer the **custom magnetic force + torque** on top each tick. This saves huge effort vs. writing collision from scratch. Alternatively **Rapier.js** (WASM, very fast) if performance matters.

### 4.4 Performance targets
- Smooth 60 fps with **~30–50 magnets** on a mid-range phone.
- If field-line / iron-filings mode is on, cap particle counts and use a grid/quadtree so pair-checks stay cheap.
- Consider **spatial hashing** so you only compute forces between nearby magnets, not all-pairs.

---

## 5. UI / UX Design

### 5.1 Overall look & feel
- **Modern, soft, tactile.** Think Duolingo × Apple: rounded corners, soft drop shadows, gentle gradients, springy motion.
- **Big, friendly touch targets** (kids + fingers).
- **Playful but clean** — lots of open space, minimal text, icon-driven.
- **Micro-interactions everywhere:** buttons squish on press, magnets have a subtle idle wobble, tray items bounce.

### 5.2 Layout
```
┌───────────────────────────────────────────────┐
│  🧲 Magnet Playground        [Theme] [Reset] ⚙ │  ← slim top bar
├───────────────────────────────────────────────┤
│                                               │
│                                               │
│              THE PLAY AREA (canvas)           │
│         (magnets live and interact here)      │
│                                               │
│                                               │
├───────────────────────────────────────────────┤
│  [S] [M] [L] [XL]   |  🧲 field  🌀 filings  🗑 │  ← magnet tray + tools
└───────────────────────────────────────────────┘
```
- **Top bar:** logo, theme switcher, reset, settings.
- **Bottom tray (dock):** the magnet sizes to drag out + tool toggles (field lines, iron filings, trash). On mobile this is a thumb-friendly dock.
- **Play area:** fills the rest. Optional subtle grid or fridge texture.

### 5.3 Magnet visual design
- Classic **bar magnet**: one half red (**N**), one half blue (**S**), with clear **N / S** letters.
- Size visibly scales (small pill → chunky block).
- **Glow/aura** intensity hints at strength (bigger = bigger soft glow).
- On drag: magnet lifts with a bigger shadow (elevation), slight scale-up.
- On snap: quick **spark/particle burst** + a brief pulse ring at the join.

### 5.4 Feedback & juice
- **Sound:** soft "click/clack" on snap (pitch varies by size), subtle whoosh on fling, gentle "boing" on repel. Include a **mute toggle**.
- **Haptics** (mobile): short vibration on snap.
- **Particles:** tiny sparkles on connection; optional trailing shimmer.
- **Color feedback:** when two magnets are about to attract, show a faint green connecting hint; about to repel, a faint red push hint (helps kids learn poles).

### 5.5 Accessibility & kid-friendliness
- No reading required to play; icons + color do the work.
- High-contrast pole colors; add a **shape/pattern** difference too (not color alone) for color-blind kids.
- Large hit areas, forgiving drag.
- No dark patterns, no ads aimed at kids, no data collection.

---

## 6. Suggested Tech Stack

| Layer | Recommendation | Why |
|-------|----------------|-----|
| **Framework** | **React + Vite** (or Next.js if you want SSR/sharing) | Fast dev, huge ecosystem. |
| **Language** | **TypeScript** | Safer physics/state code. |
| **Rendering** | **HTML5 Canvas** via **PixiJS** (recommended) or **Konva** | GPU-accelerated 2D, smooth with many objects + particles. |
| **Physics base** | **Matter.js** (easy) or **Rapier.js** (fast, WASM) | Rigid bodies, dragging, collisions; custom magnetic force on top. |
| **Animation/UI** | **Framer Motion** + **Tailwind CSS** | Springy micro-interactions + fast styling. |
| **State** | **Zustand** | Simple global store for magnets/tools. |
| **Sound** | **Howler.js** | Easy sprite-based SFX + mute. |
| **Icons** | **Lucide** / custom playful set | Clean, friendly. |
| **Persistence** | `localStorage` (MVP) → optional backend later | Save layouts, shareable links. |

> If you'd rather keep it ultra-simple for a first version: **vanilla HTML Canvas + TypeScript + custom physics** (no engine). Totally viable since magnets are basically circles/rectangles. But Matter.js will save time on collisions and dragging.

---

## 7. Data & State Structure

```ts
type Pole = 'N' | 'S';
type Size = 'S' | 'M' | 'L' | 'XL';

interface Magnet {
  id: string;
  position: { x: number; y: number };
  angle: number;              // radians
  velocity: { x: number; y: number };
  angularVelocity: number;
  size: Size;
  strength: number;           // from SIZE_CONFIG
  mass: number;               // from SIZE_CONFIG
  skin?: string;              // 'bar' | 'letter-A' | 'emoji-🐶' ...
  isDragging: boolean;
  snappedTo: string[];        // ids of currently connected magnets
}

interface AppState {
  magnets: Magnet[];
  settings: {
    gravity: boolean;
    globalStrength: number;    // 0–1 "Magnet Power" slider
    showFieldLines: boolean;
    showIronFilings: boolean;
    soundOn: boolean;
    theme: 'fridge' | 'chalkboard' | 'space' | 'neon';
  };
  // actions: addMagnet, removeMagnet, clearAll, updateSettings, ...
}

const SIZE_CONFIG = {
  S:  { length: 60,  strength: 1,   mass: 1 },
  M:  { length: 90,  strength: 2.5, mass: 2.5 },
  L:  { length: 130, strength: 5,   mass: 5 },
  XL: { length: 180, strength: 9,   mass: 9 },
};
```

---

## 8. Interaction Details (Edge Cases to Handle)

- **Drag from tray:** spawn magnet at drop point; if dropped back on tray, discard.
- **Rotate/flip:** double-tap to 180° flip poles; drag a rotate handle for free rotation. Two-finger twist on mobile = rotate.
- **Multi-select / group move** (nice-to-have): drag a snapped cluster and it moves together.
- **Prevent jitter:** magnets at rest should truly rest (sleep bodies, apply friction/threshold).
- **Prevent tunneling:** cap velocity so fast flings don't pass through each other.
- **Trash:** dragging a magnet over the trash icon highlights it; release to delete.
- **Empty state:** show a friendly hint animation ("Drag a magnet here! 👇") that fades once the first magnet is placed.

---

## 9. Suggested Build Order (for Cursor)

1. **Scaffold:** Vite + React + TS + Tailwind. Render a full-screen canvas + top bar + bottom tray.
2. **Spawn magnets:** drag a size from the tray → a static bar magnet (red/blue) appears and is draggable. No physics yet.
3. **Basic physics loop:** requestAnimationFrame tick, velocity + damping, keep inside bounds.
4. **Magnetic forces:** implement pole-based attraction/repulsion between magnet pairs.
5. **Torque + alignment:** magnets rotate to align poles; chains form.
6. **Snapping constraint + FX:** lock opposite poles, add spark particles + sound + haptics.
7. **Tools:** rotate/flip, delete/trash, reset, sound toggle.
8. **Polish UI:** Framer Motion springs, shadows, themes, empty-state hint.
9. **Phase 2 toggles:** field lines, iron filings, gravity, global strength slider.
10. **Persistence + share:** save/load layout, shareable link, screenshot export.

---

## 10. Success Criteria

- ✅ A 6-year-old can open it and start playing with **zero instructions**.
- ✅ Opposite poles clearly attract & snap; like poles clearly repel.
- ✅ Bigger magnets *feel* stronger.
- ✅ Runs smoothly (60 fps) on a typical phone with 20+ magnets.
- ✅ Every interaction feels *juicy* — sound, motion, sparkle.
- ✅ Looks modern, soft, and inviting — not like a physics textbook.

---

## 11. Nice Touches to Make It Memorable

- 🎵 A subtle, cheerful ambient soundtrack toggle.
- 🏆 A tiny "magnets connected" counter or fun facts ("Did you know real magnets have a North and South pole too?").
- 🌈 Rainbow/confetti burst when a big chain forms.
- 🔤 Letter-magnet mode so kids spell their names on the fridge.
- 🖼️ "Save my creation" → downloadable image they can show parents.

---

*Hand this file to Cursor and build phase-by-phase (Section 9). Start with the MVP (3.1) — a working magnetic sandbox — before adding field lines and themes.*
