# Tasks: Flowery — App-Wide Visual & UX Redesign

**Input**: Design documents from `specs/001-cosmetics-shop/` ([spec.md](./spec.md), [plan.md](./plan.md), [design-instructions.md](./design-instructions.md))

## Phase 1: Specification & Design System Alignment

- [x] T001 Rewrite `specs/001-cosmetics-shop/spec.md` as an app-wide visual & UX redesign specification (keeping confirmed cash checkout behavior, flagging provisional workflows `US2`–`US4`)
- [x] T002 Update `specs/001-cosmetics-shop/design-instructions.md`, `plan.md`, `tasks.md`, and `checklists/requirements.md`

## Phase 2: Shared Shell & Unified Visual System

- [x] T003 Replace layered legacy themes in `src/styles.css` with unified Warm Atelier & Botanical Rose tokens (Light/Dark/System), typography, logical RTL spacing, focus rings, badges, alerts, dialogs, and narrow-window breakpoints
- [x] T004 Align `src/features/licensing/license.css` and `src/features/licensing/LicenseGate.tsx` to shared tokens and accessible alert/button/input styling
- [x] T005 Refine `src/app/App.tsx` header shell, navigation, display controls, and Settings disclosure hierarchy

## Phase 3: Targeted Screen & Dialog Visual Refinements

- [x] T006 [P] Refine `src/features/auth/AuthPages.tsx` setup/sign-in and cashier account form hierarchy (via unified shell/form styles)
- [x] T007 [P] Refine `src/features/checkout/CheckoutPage.tsx` visual hierarchy, item/cart rows, tender preview, and receipt dialog layout (preserving all confirmed behavior)
- [x] T008 [P] Refine `src/features/catalog/CatalogPage.tsx`, `CatalogOperations.tsx`, and `ProductEditor.tsx` product cards, variant rows, stock badges, and modal dialogs (via unified styles)
- [x] T009 [P] Refine `src/features/administration/AdministrationPage.tsx` daily report metrics and backup/restore visual layout (via unified styles)

## Phase 4: Verification

- [x] T010 Run `pnpm build` (`tsc --noEmit && vite build`), inspect `git diff`, and run practical rendered UI checks/screenshots with Edge headless
