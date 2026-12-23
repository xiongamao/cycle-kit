<div align="center">

# Cycle Kit

**Precision Cycling Geometry & Bike Fitting Toolbox**

A local-first, zero-backend cycling workbench connecting mechanical frame geometry, 2D rider kinematics, and real-time engineering visuals.

**English** · [简体中文](./README.zh-CN.md)

[![Deploy to GitHub Pages](https://github.com/xiongamao/cycle-kit/actions/workflows/deploy.yml/badge.svg)](https://github.com/xiongamao/cycle-kit/actions/workflows/deploy.yml)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?logo=tailwindcss&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)

**[Live Demo](https://xiongamao.github.io/cycle-kit/)** · **[Open Fitting Studio](https://xiongamao.github.io/cycle-kit/#/fitting)** · **[Open Gear Ratio & Speed](https://xiongamao.github.io/cycle-kit/#/gearing)**

</div>

---

## Why Cycle Kit?

Many bike geometry tools treat `Stack` and `Reach` as independent sliders, which silently compresses the fork into the front wheel when you lengthen the head tube—or lack a kinematic rider model to show how frame sizing, stem length, or spacer changes actually affect your riding posture.

**Cycle Kit** solves the frame bottom-up from real mechanical dimensions and angles in your browser with instant visual feedback, helping riders and home mechanics reason clearly about frame sizes, cockpit changes, and fit trade-offs before buying parts.

---

## Tool Suite

| # | Tool | Status | Description |
| :---: | --- | :---: | --- |
| `01` | **Fitting Studio** | Live | Mechanical frame geometry builder, 2D inverse-kinematics (IK) rider fit simulator, ghost comparison, and engineering exports |
| `02` | **Frame Compare** | Planned | Multi-frame geometry overlay and key dimension diffing |
| `03` | **[Gear Ratio & Speed](docs/gearing-model.md)** | Live | ETRTO wheel model, 1×/2×/3× drivetrains, custom cassettes, 3-view spectrum/curves/climbing stage, W/kg climbing conversion, 5-column grade reference table, KPI strip, interactive matrix and target-speed lookup |
| `04` | **Tire Pressure** | Planned | Rider weight, tire width, and surface-tuned pressure calculator |

---

## Highlights (Fitting Studio)

- **Mechanical Bottom-Up Frame Model**
  Built from 9 physical frame tube lengths and angles (down-tube length, fork Axle-to-Crown, head-tube length, seat-tube length, head/seat tube angles, fork offset, chainstay, and BB drop). `Stack`, `Reach`, `ETT` (effective top tube), `Actual Top Tube`, `Front Center`, `Wheelbase`, and `Trail` are derived read-only outputs—so lengthening the head tube never collapses the fork.
- **Shared Physical Junctions & Interference Diagnostics**
  Live stage, Ghost overlay, and Hub preview all render from one shared set of physical `FrameJunctions` scaled in true millimetres (inward-stroked tires touching the ground line, rim-terminating spokes, tangent chain spans, and foreground crankset). Automatically detects crown, down-tube, and seat-tube tire interference as well as non-closing frame geometry.
- **2D Rider IK & Direct Canvas Manipulation**
  Computes torso angle, internal knee angle, saddle-to-hood drop, signed two-sided arm reach margin, and full-revolution pedaling reachability. Drag the **saddle, shoulder, or pedal** directly on the SVG canvas with a frozen gesture camera and full undo/redo (`Ctrl/Cmd + Z`).
- **Ghost Compare**
  Pin any setup as a baseline to overlay a dashed comparison silhouette of the frame, crank, and rider with live `Δ` readouts across topbar telemetry and KPI cards.
- **Presets, URL Sharing & Static Exports**
  Includes 5 road bike presets (Madrid 470 / 490 / 510 / 530, RC500 M), compact URL sharing (`?cfg=`), JSON import/export (`cycle-kit/fitting@2` with lossless automatic migration from legacy `@1` configs), and crisp **SVG / 2× PNG** exports.
- **Bilingual & Local-First**
  Complete **English / 简体中文** interface with automatic persistence in `localStorage`—no login or server required.

## Highlights (Gear Ratio & Speed)

- **ETRTO Wheel & Tire Model**
  Seven BSD standards (`700c`, `650b`, `26in`, `20-451`, `20-406`, `16-349`, `16-305`) with nominal outer diameter and circumference plus a measured-circumference override. Full reference wheel normalization lets you compare across wheel sizes.
- **1× / 2× / 3× Drivetrain & Custom Cassettes**
  11 bike presets, 37 cassette presets grouped by speed (7–14), and custom 1–15-speed cassettes with per-cog editing, duplicate protection, quick paste, and geometric spacing.
- **Three-View Deep-Carbon Stage & Interactive Matrix**
  A variable-height speed spectrum with linear and log scales, a 1160×500 cadence chart, a 1160×500 gradient–cadence climbing view, and a zero-shift three-band inspector. Compare against Baseline B, check four live KPI cards, switch the matrix to climbing cadence, or find a gear for a target speed.
- **Zero-Jargon Climbing Conversion**
  Estimate climbing speed, easiest-gear feel, max comfortable/standing grade (closed-form Martin 1998 solver), and cog/ring upgrade targets from slope (`4% / 7% / 10% / 14%` scenarios or `0–25%`) and Coggan-benchmarked W/kg fitness tiers (`2.1 / 2.7 / 3.8 / 5.8 W/kg` with live 8% reference speed). Includes collapsible flat-cruise proxy, direct watts, weight, surface and crank fine-tuning, power-free A/B relative effort comparisons, and a 5-column quick-reference table with boundary-aware cadence/ratio precision.
- **Share Links, JSON & ViewBox-Aware Exports**
  Compact `?cfg=` links (`v: 1` diff), `cycle-kit/gearing@1` JSON import/export, local persistence, plus SVG and 2× PNG stage exports sized from each SVG `viewBox`.
- **Gearing Documentation**
  See the [product and interaction specification](docs/gearing-prd.md) for Quick and Detail workflows and the [gearing model](docs/gearing-model.md) for formulas, ranking, sharing, and persistence.

---

## Quick Start

Requires **Node.js `>= 22.12.0`** (Node 24 recommended) and **pnpm**.

```bash
# Install dependencies
pnpm install

# Start local dev server → http://localhost:5173/cycle-kit/
pnpm dev
```

Common scripts:

```bash
pnpm typecheck   # Strict TypeScript checks (app + build config)
pnpm test        # Run Vitest unit & integration suites (29 files / 443 tests)
pnpm build       # Build static production bundle into dist/
pnpm preview     # Preview production build → http://localhost:4173/cycle-kit/
```

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Build & UI | Vite 8 · React 19 · TypeScript (Strict) |
| Routing | TanStack Router (file-based · `HashRouter` · auto code splitting) |
| Styling & Primitives | Tailwind CSS v4 · Radix UI Primitives · Lucide Icons |
| State Management | Zustand (undo/redo history · gesture batching · versioned persistence) |
| Internationalization | i18next · react-i18next (`en` / `zh-CN` strict key parity) |
| Testing | Vitest · React Testing Library · jsdom |

---

## Project Structure

```text
src/
├── routes/                  # TanStack Router file routes (Hub / Fitting Studio / Gearing)
├── tools/registry.ts        # Extensible multi-tool registry
├── features/
│   ├── hub/                 # Hub homepage and live SVG preview
│   ├── fitting/
│   │   ├── domain/          # Pure math engine (zero React / DOM dependencies)
│   │   ├── store/           # Zustand store, undo/redo, ghost baseline & v1→v2 migration
│   │   └── components/      # Control panel, layered SVG stage, KPI strip & toolbar
│   └── gearing/             # ETRTO/drivetrain domain, store, dual-view stage, matrix & views
├── components/              # AppShell layout & accessible Radix UI primitives
├── i18n/                    # Language detection, TypeScript types & en / zh-CN locales
└── lib/                     # Utilities & offline SVG / 2x PNG export
```

The pure domain engine under `src/features/fitting/domain/` has zero React or DOM dependencies (BB origin at `(0, 0)`, millimetres, +x forward, +y up) and can be reused directly in tests or alternate renderers:

```ts
import { calculateFit, createPresetConfiguration } from '@/features/fitting/domain'

const config = createPresetConfiguration('madrid-510')
const fit = calculateFit(config)
// fit.frame   → derived Stack / Reach / ETT / Front Center / Wheelbase / Trail, FrameJunctions & clearance checks
// fit.rider   → joint coordinates, knee/elbow angles & arm/leg reachability
// fit.metrics → KPI metrics & full-cycle pedaling margin
```

---

## Deployment (GitHub Pages)

This repository ships with [.github/workflows/deploy.yml](.github/workflows/deploy.yml) for on-demand static deployment via GitHub Actions (no separate `gh-pages` branch needed):

1. Open **Settings → Pages** in your GitHub repository.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Whenever you want to publish `main`, go to **Actions → Deploy to GitHub Pages → Run workflow** to run typecheck, tests, build, and deploy to `https://<username>.github.io/cycle-kit/`.

> To host at a custom domain or root path, override the base path at build time: `VITE_BASE_PATH=/ pnpm build`.

---

## Disclaimer

Fitting Studio uses a simplified 2D mechanical and kinematic model designed for relative geometry comparison and fit exploration. It is not a substitute for an in-person professional bike fit.

---

## License

Released under the [MIT License](./LICENSE) © 2026 XiongAmao.
