# Feature Specification: Flowery — App-Wide Visual & UX Redesign

**Feature Branch**: `001-flowery-core`
**Created**: 2026-12-02
**Status**: Active Redesign Specification (Checkout Behavior Confirmed; Visual Redesign In Progress; P2–P4 Workflows Provisional)
**Design Guidance**: [App Design Instructions](./design-instructions.md)
**Input**: Rewrite Spec 1 (`specs/001-cosmetics-shop/spec.md`) as a fresh app-wide redesign specification after user approval of current cash checkout behavior and rejection of the program's overall visual look. Keep confirmed workflow and business behavior, flag unconfirmed workflows, and govern a coherent original visual redesign across setup/sign-in, checkout, inventory, settings, licensing, and dialogs for Arabic RTL Windows offline use.

<!--
  SCOPE & CONFIRMATION STATUS:
  - CONFIRMED: Direct cash checkout workflow and business behavior (US1).
  - REJECTED BY USER: Prior visual appearance of the entire program (fragmented multi-theme styling, weak hierarchy, inconsistent density/contrast, narrow-window layout issues).
  - UNCONFIRMED / PROVISIONAL: Full catalog/stock management (US2), owner controls/voids/reports/backup (US3), and offline licensing/local updates (US4) remain flagged as provisional workflows pending explicit user confirmation, while still receiving the unified visual redesign across their existing screens.
-->

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Direct Cash Checkout with Saved Receipt (Priority: P1 — Confirmed Workflow & Business Behavior)

An authorized shop operator (owner or cashier) signs in offline on a Windows shop computer, lands directly on Checkout, searches or scans active cosmetics items, adjusts cart quantities within available stock, enters cash tendered, and completes the sale to receive a durable receipt (`FL-00000001`) with stock automatically deducted—all within a calm, high-contrast, Arabic RTL interface that remains legible and usable on both wide and narrow desktop windows.

**Confirmation Status**: **Confirmed** — Current cash checkout workflow and business rules are approved by the user and MUST be preserved unchanged.

**Independent Test**: On an offline Windows machine, sign in, add an in-stock cosmetics variant to the cart, enter cash tendered (`>= total`), confirm the sale, verify the saved receipt reference (`FL-00000001`), change due, and stock deduction, and look up the receipt by both `1` and `FL-00000001` at both wide (`1280px`) and narrow (`480px`) window widths and `100%`–`130%` zoom.

**Acceptance Scenarios**:

1. **Given** an operator on Checkout with active in-stock variants, **When** the operator searches by name/SKU/barcode or scans a code, **Then** matching items appear clearly with price, stock availability, and `<bdi>`-isolated codes, while out-of-stock items show an explicit `"نفد المخزون"` indicator and cannot be added.
2. **Given** an operator with items in the cart, **When** the operator enters cash tendered, **Then** the cart summary displays the total and live change due (or remaining shortfall) with tabular numeric alignment and clear status contrast before submission.
3. **Given** a completed cash sale, **When** the sale succeeds, **Then** the interface displays an Arabic confirmation banner with receipt reference (`<bdi>FL-...</bdi>`), total, tender, and change due, plus quick actions to view the receipt dialog or start a new sale (`بيع جديد`), and returns focus to the search/scan input.
4. **Given** an operator opening the Receipts dialog, **When** searching by numeric ID (`1`) or formatted reference (`FL-00000001`), **Then** the saved receipt displays immutable line snapshots, totals, and (for Owners) the void option.

---

### User Story 2 - Cosmetics Catalog & Stock Control (Priority: P2 — `[PROVISIONAL — Unconfirmed Workflow]`)

The shop owner manages cosmetics products and their sellable variants (shades/sizes), attaches optional built-in icons or local thumbnails, receives stock deliveries, records reasoned stock adjustments, inspects stock movement history, and monitors low-stock or archived items. Cashiers can view active inventory read-only.

**Confirmation Status**: **Unconfirmed / Provisional** — Workflow scope is pending explicit user confirmation; existing screens and dialogs MUST receive the unified visual redesign without altering data behavior or role permissions.

**Independent Test**: Open Inventory as Owner, browse product cards, open Product Details dialog, inspect variant rows (including low-stock and highlighted states), open Add Product, Edit Variant, Stock Receipt/Adjustment, and Stock History dialogs, and verify consistent styling, clear hierarchy, `<bdi>` isolation, and narrow-window layout.

**Acceptance Scenarios**:

1. **Given** an operator on Inventory, **When** viewing the product catalog at wide or narrow window widths, **Then** the search bar, scan-terminator selector, and product cards align cleanly without overflow or clipped actions.
2. **Given** an Owner opening Product Details, Add Product, Edit Variant, Stock Receipt/Adjustment, or Stock History dialogs, **Then** all modal headers, form grids, image pickers, sticky action footers, and tables share the same visual system, focus rings, and RTL spacing.
3. **Given** a Cashier viewing Inventory, **Then** Owner-only controls (create, edit, receive, adjust, archive, history) remain hidden.

---

### User Story 3 - Owner Controls, Voids, Daily Totals & Backup (Priority: P3 — `[PROVISIONAL — Unconfirmed Workflow]`)

The shop owner configures store identity, reviews daily sales totals, provisions cashier accounts, and exports or restores local backups in Settings, and can void unvoided sales from the Receipts dialog.

**Confirmation Status**: **Unconfirmed / Provisional** — Workflow scope is pending explicit user confirmation; existing Settings sections and dialogs MUST receive the unified visual redesign without altering data behavior or permissions.

**Independent Test**: Sign in as Owner, open Settings, inspect Store Identity, Daily Sales Summary, Cashier Accounts, Backup/Restore, and License Renewal sections, and verify consistent card hierarchy, disclosure toggles, form controls, and status messages.

**Acceptance Scenarios**:

1. **Given** an Owner on Settings, **When** expanding each disclosure section, **Then** summaries, metrics cards, forms, and backup confirmation controls render with consistent spacing, readable contrast, and zero horizontal overflow.
2. **Given** a Cashier signed in, **Then** the Settings navigation item and Settings view remain inaccessible.

---

### User Story 4 - Setup, Sign-In & Offline Licensing Gate (Priority: P4 — `[PROVISIONAL — Unconfirmed Workflow]`)

On first launch or when unactivated/expired, the operator interacts with the offline License Gate; once activated, the operator completes initial Owner setup or signs in via the Auth screen.

**Confirmation Status**: **Unconfirmed / Provisional** — Offline licensing workflow is pending explicit user confirmation; License Gate and Auth screens MUST share the unified visual system rather than appearing as disconnected themes.

**Independent Test**: Inspect License Gate (missing/error/renewal states) and Auth (initial setup and sign-in states) in both Light and Dark themes and at narrow window widths, verifying cohesive branding, readable inputs, clear focus rings, and Arabic RTL alignment.

**Acceptance Scenarios**:

1. **Given** an unactivated or renewing state, **When** viewing the License Gate, **Then** the card, `<bdi>` device ID field, token textarea, error alerts, and action buttons match the unified Flowery visual system.
2. **Given** an unauthenticated state, **When** viewing Initial Owner Setup or Sign-In, **Then** the brand header, form fields, validation alerts, and primary submit button share the unified palette, typography, and spacing.

---

### Edge Cases

- What happens when the desktop window is narrow (`340px`–`672px`) or display zoom is set to `130%`? Navigation, search bars, checkout columns, catalog cards, settings disclosures, and modal dialogs MUST reflow cleanly without horizontal page scrollbars or overlapping controls.
- What happens when Latin SKUs, barcodes, receipt references (`FL-00000001`), brand names, or Windows backup paths appear inside Arabic sentences? `<bdi>` isolation and `dir="ltr"` inputs MUST prevent bidirectional scrambling.
- What happens when switching between Light, Dark, and System themes or changing zoom (`80%`–`130%`)? Every screen—including License Gate, Auth, Checkout, Inventory, Settings, and all `<dialog>` modals—MUST update cohesively with WCAG AA contrast.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 (Unified Original Visual System)**: All application screens (License Gate, Setup/Sign-In, App Shell, Checkout, Inventory, Settings, and all Dialogs) MUST share one coherent, original visual design system (tokens, typography, surfaces, borders, radii, shadows, buttons, inputs, badges, and alerts), eliminating conflicting per-route or layered legacy themes.
- **FR-002 (Arabic RTL Offline Operation)**: The application MUST operate completely offline on Windows with `<html lang="ar" dir="rtl">`, bundled `Cairo Variable` typography, `tabular-nums` for all monetary/quantity/reference values, and `<bdi>` isolation for Latin/alphanumeric/path tokens, following [App Design Instructions](./design-instructions.md).
- **FR-003 (Confirmed Cash Checkout Preservation)**: Existing cash checkout behavior (`US1`—direct landing, search/barcode scan, cart quantity bounds, tender/change calculation, atomic sale & stock deduction, receipt `FL-00000001` generation & lookup, and existing checkout tests) MUST remain intact.
- **FR-004 (Hierarchy, Navigation & Density)**: The sticky app shell MUST clearly separate brand/store identity, primary navigation (`البيع`, `المخزون`, `الإعدادات` for Owner), display preferences (theme + zoom), operator badge, and sign-out, with balanced shop-floor density across all screens.
- **FR-005 (Contrast, Focus & State Feedback)**: All interactive controls MUST meet WCAG AA contrast in both Light and Dark themes, expose a clear `:focus-visible` ring, and provide distinct visual treatments for loading, empty, active/selected, low-stock, out-of-stock, pending, error (`role="alert"`), success (`role="status"`), and voided states.
- **FR-006 (Narrow Window & Zoom Responsiveness)**: All screens and dialogs MUST adapt cleanly down to `340px` viewport width and across `80%`–`130%` in-app zoom without horizontal overflow or clipped buttons.
- **FR-007 (Preserved Data & Permissions)**: All backend commands, SQLite persistence, role-based visibility/authorization (Owner vs. Cashier), and licensing checks MUST remain unchanged.
- **FR-008 (Provisional Scope Flagging)**: Unconfirmed workflows (`US2` Catalog/Stock Control, `US3` Owner Controls/Voids/Reports/Backup, `US4` Offline Licensing/Local Updates) MUST remain flagged as provisional in this specification until explicitly confirmed by the user.

### Key Entities *(unchanged data model)*

- **Store Profile**, **Operator Account** (`Owner` / `Cashier`), **Product & Product Variant**, **Stock Movement**, **Sale & Sale Line**, **Sale Void**, **Backup Snapshot**, **Device License** — all data structures and backend rules remain as implemented in the repository.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: **100%** of application screens and dialogs (License Gate, Setup/Sign-In, Checkout, Inventory, Settings, and 6+ modal dialogs) render from a single unified token and component system with zero per-page theme overrides.
- **SC-002**: **100%** of existing cash checkout behavior and backend tests pass without regression.
- **SC-003**: Primary screens and dialogs render without horizontal overflow or clipped primary actions at both desktop (`1280×800`) and narrow (`480×800` / `360×720`) viewport sizes and at `100%` and `130%` zoom.
- **SC-004**: Interactive controls, status badges, and text meet WCAG AA contrast (`>= 4.5:1` normal text, `>= 3:1` UI/large text) and show visible `:focus-visible` indicators in both Light and Dark modes.
- **SC-005**: TypeScript type-check and production Vite build complete with zero errors and zero new runtime dependencies.

## Assumptions

- **Single-Shop Offline Baseline**: Flowery targets a single Arabic-first cosmetics shop per Windows PC operating offline, using EGP currency and cash-only tender.
- **No Backend or Permission Changes**: This redesign focuses exclusively on specification alignment, visual/UX architecture, and frontend presentation/layout improvements while preserving all existing Rust/SQLite behavior and permissions.
- **Provisional Workflows**: Workflows outside confirmed direct cash checkout (`US2`–`US4`) remain provisional pending user confirmation.
