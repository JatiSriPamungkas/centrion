<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Centrion Project Rules

Centrion is an AI-integrated project knowledge management web app where uploaded **Functional Design (FD)** and **Technical Design (TD)** PDFs are converted into **Markdown (`.md`)** as the **Single Source of Truth (SSOT)**, producing summaries, business rules, API endpoint & payload specifications, and cross-version diffs.

### Folder Structure
- **No `src/` directory.** Use root `app/` directly (`@/*` resolves to `./*`).
- **Route groups in `app/`:**
  - `app/(auth)/` — internal authentication pages (e.g. `login/`). Root `/` redirects to `/login`.
  - `app/(main)/` — authenticated workspace pages (`dashboard/`, `documents/`, `versioning/fd/`, `versioning/td/`).
- **Internal components use `_components/` uniformly:**
  - `app/_components/` — shared internal components across route groups.
  - `app/(main)/_components/` — shared layout components for `(main)` (e.g. `Sidebar`, `PageHeader`).
  - `app/<route>/_components/` — page-local components broken down cleanly and composed by `page.tsx`.
- **Component dependency rule:** Keep shared components in the **parent** scope so children reference parents rather than parents importing from children (bypass only when genuinely unavoidable).
- **External `shadcn/ui` components stay at the default `components/ui/`** so external generated primitives remain cleanly separated from internal `_components/`.
- **Non-UI directories sit at root (no `_` prefix):**
  - `lib/` — utilities (`cn`), future 9Router AI client, helpers.
  - `types/` — shared TypeScript types and interfaces.
  - `data/` — mock datasets (currently modeled around the **IDMS** reference project).
- **Layouts:** Keep `app/layout.tsx` minimal; add route-group `layout.tsx` only where needed (e.g. `app/(main)/layout.tsx` for the floating sidebar shell).

### UI & Design System Rules
- Use **Tailwind CSS v4 + `shadcn/ui`**. Prefer `shadcn/ui` primitives whenever available (even if the stock appearance differs slightly from Figma), styled with Centrion's design tokens (`#0F2F8A` primary navy, `#081435` deep navy, `#F8F9FF` canvas, `#C2D2E6` sidebar, `#92C2FF` active highlight, `#F8BA45` amber accent).
- **API & Payload tab:** Preserve the visual design from Figma **`Dashboard - 2`** (`Specification` → `API & Payload`) and populate its tables using the data shape modeled in **`API Endpoint & Payload Registry — Editable`** (Headers, Query Params, Body + copyable Mock JSON block).
- **Phase 1 scope:** UI, folder structure, `shadcn/ui`, and cohesive **IDMS** mock data. Do not wire real auth, database, PDF→MD conversion, RBAC, invite flow, or **9Router** AI execution until explicitly requested. Until auth is active, submitting the login form navigates directly to `/dashboard`.
- **Static assets:** Store downloaded images under `public/images/`; never leave temporary Figma asset URLs in code.

