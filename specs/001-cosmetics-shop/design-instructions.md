# App Design Instructions · Flowery (`001-cosmetics-shop`)

**Status**: Active Redesign Guidance (Updated 2026-12-02)
**Parent Specification**: [spec.md](./spec.md)
**Target Platform**: Offline Windows Desktop (Arabic-First, RTL)

---

## 1. Visual Direction — Warm Atelier & Botanical Rose

Flowery is a dedicated Arabic-first cosmetics shop desktop application. Rather than mixing unrelated themes across screens, the entire program—from License Gate and Sign-In through Checkout, Inventory, Settings, and every modal dialog—uses one cohesive, calm, high-craft visual system.

### Unified Color Tokens (Light & Dark)
- **Light Mode (Default — Warm Linen & Crisp Ivory)**:
  - Page Canvas (`--bg-canvas`): `#f6f2ec` (warm linen, zero harsh pure-white glare)
  - Primary Surface (`--bg-surface`): `#ffffff` (crisp ivory cards and dialogs)
  - Secondary / Recessed Surface (`--bg-subtle`): `#eee8df` (search bars, table headers, media wells, secondary pills)
  - Elevated / Hover Surface (`--bg-hover`): `#f4efe8`
  - Primary Ink (`--ink-primary`): `#231a1f` (deep espresso-plum for effortless reading)
  - Muted Ink (`--ink-muted`): `#5e5058` (WCAG AA `>= 5.5:1` on canvas and surface)
  - Hairline Border (`--border-subtle`): `#dfd6cc`
  - Strong Control Border (`--border-strong`): `#b2a4ac`
- **Dark Mode (Deep Obsidian-Plum)**:
  - Page Canvas (`--bg-canvas`): `#141013`
  - Primary Surface (`--bg-surface`): `#1f191e`
  - Secondary / Recessed Surface (`--bg-subtle`): `#2a2229`
  - Elevated / Hover Surface (`--bg-hover`): `#322931`
  - Primary Ink (`--ink-primary`): `#f5eff2`
  - Muted Ink (`--ink-muted`): `#c2b4bc`
  - Hairline Border (`--border-subtle`): `#3a2f38`
  - Strong Control Border (`--border-strong`): `#61515e`
- **Brand & Semantic Accents**:
  - **Primary Brand Accent (`--accent`)**: Deep Botanical Rose-Burgundy `#7d2948` (light) / `#e38faa` (dark), with high-contrast foreground `#ffffff` (light) / `#1e0d14` (dark). Used for primary CTAs, active navigation tabs, active selection rings, and key price highlights.
  - **Soft Accent Tint (`--accent-soft`)**: `#f6e8ee` (light) / `#3c222e` (dark).
  - **Success / In-Stock / Change Due (`--success-ink`, `--success-bg`)**: Botanical Sage `#1f5c45` on `#e7f4ed` (light) / `#89deb8` on `#183126` (dark).
  - **Warning / Low Stock (`--warning-ink`, `--warning-bg`)**: Warm Amber-Terracotta `#974712` on `#fdf0e5` (light) / `#f5b884` on `#352315` (dark).
  - **Danger / Error / Out of Stock / Void (`--danger-ink`, `--danger-bg`)**: Crimson `#9e2428` on `#fdebec` (light) / `#f7a4a7` on `#381c1f` (dark).

### Typography, Hierarchy & Density
- **Primary Typeface**: `Cairo Variable` (bundled offline via `@fontsource-variable/cairo`), fallback `"Segoe UI", Tahoma, sans-serif`.
- **Numeric Discipline**: `font-variant-numeric: tabular-nums` on all prices, quantities, totals, dates, receipt numbers, and zoom readouts.
- **Scale & Hierarchy**:
  - Page Heading (`h1`): `clamp(1.55rem, 2.8vw, 2.05rem)`, weight `850`, tight line-height `1.22`.
  - Section Heading (`h2`): `1.12rem`, weight `800`.
  - Card / Row Title: `0.98rem`, weight `750`.
  - Metadata / Labels: `0.84rem`, weight `650`.
- **Display Scaling**: In-app zoom stops (`80%`, `90%`, `100%`, `110%`, `120%`, `130%`) persisted locally via `--app-zoom`.

---

## 2. RTL & Bidirectional Text Rules

1. **Document-Level RTL**: `<html lang="ar" dir="rtl">`. Use CSS logical properties exclusively (`margin-inline`, `padding-inline`, `inset-inline-start`, `inset-inline-end`, `border-inline-start`, `border-block-end`) so all spacing and alignment mirror cleanly.
2. **Bidirectional (`<bdi>`) Isolation**: Wrap all SKUs, barcodes, receipt references (`FL-00000001`), Latin cosmetic/brand names, Windows file paths, and license tokens in `<bdi>` (and use `dir="ltr"` for numeric/code/money/date inputs).
3. **Currency & Quantities**: Format via `Intl.NumberFormat("ar-EG", ...)` with integer minor-unit math.

---

## 3. Unified Shell, Navigation & Narrow-Window Layout

- **Sticky App Header**:
  - Contains Brand + Store Name (`Flowery` + active shop name), centered segmented navigation (`البيع`, `المخزون`, and `الإعدادات` for Owner only), Display Controls popover (Theme + Zoom), Operator Role Pill (`صاحب المحل` / `كاشير`), and Sign-Out button.
  - **Narrow Window (`<= 44rem`)**: Brand and utility tools stay cleanly on the top row (operator text label hides to keep avatar pill compact), while the navigation bar moves to a full-width, equal-column second row inside the header with `min-height: 2.75rem` tap targets.
- **Checkout (`#sales`)**:
  - Asymmetric two-column desktop grid (`1.25fr 0.95fr`) with catalog lookup/list on the start side and sticky-feeling Sale Cart panel on the end side, collapsing cleanly to a single column with `1rem` gap on narrow windows.
  - Prominent search/barcode input auto-focused on activation and after sale completion, paired with inline scan-terminator selector (`Enter` / `Tab`).
- **Inventory (`#inventory`)**:
  - Clean toolbar with search + scan terminator + Owner actions (`إضافة منتج` + `المزيد` archive filter).
  - Responsive product card grid (`repeat(auto-fill, minmax(min(100%, 15.5rem), 1fr))`) with balanced media wells, clear price/stock summary, and click-to-open Product Details dialog.
- **Settings (`.settings-workspace`)**:
  - Focused `52rem` single-column stack of Store Identity card + accordion `<details>` cards (Daily Sales Summary, Cashier Accounts, Backup/Restore, License Renewal) with smooth chevron rotation and generous internal padding.
- **Auth & License Gate**:
  - Centered `30rem`–`34rem` elevated cards sharing the exact same canvas, surface, rose-burgundy primary CTA, and focus/error tokens as the rest of the app.
- **Modal Dialogs (`.editor`)**:
  - Native `<dialog>` with dark-tinted backdrop blur, crisp `1.1rem` radius, sticky header with close/back button, scrollable body, sticky action footer, and responsive `1fr` form collapse on narrow windows.

---

## 4. Accessibility, Focus & Visual States

- **Focus Ring**: `2px solid var(--accent)` with `3px` offset (`outline-offset: -3px` inside scroll regions/cards).
- **Hit Targets**: Minimum `2.75rem` (`44px`) height for primary buttons, nav tabs, inputs, and header icon buttons; `2.35rem`–`2.6rem` for compact row steppers/actions.
- **Required Visual States**:
  - **Loading**: Inline `role="status"` message with muted styling.
  - **Empty**: Centered dashed-border or subtle-well empty state with icon, guidance, and single next action.
  - **Low Stock (`stock <= reorderLevel`)**: Amber-terracotta badge/ink (`--warning-ink` / `--warning-bg`).
  - **Out of Stock (`stock === 0`)**: Muted row (`opacity: 0.68`) with crimson `"نفد المخزون"` pill badge and disabled add button.
  - **Pending / Submitting**: Disabled primary action with `"جاري الحفظ…"` / `"جاري التنفيذ…"` label.
  - **Error (`role="alert"`)**: Tinted danger banner with `--danger-ink` text and `--danger-bg` fill.
  - **Success (`role="status"`)**: Tinted sage banner with `--success-ink` text and `--success-bg` fill, plus quick receipt/new-sale actions after checkout.
