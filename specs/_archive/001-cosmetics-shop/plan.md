# Implementation Plan: Flowery — App-Wide Visual & UX Redesign

**Branch**: `001-flowery-core` (working in place) | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)
**Design Guidance**: [design-instructions.md](./design-instructions.md)

## Summary

Replace Flowery's fragmented multi-theme CSS (three conflicting layered themes across Auth/Settings/License vs. Checkout/Inventory) with a single, original, cohesive **"Warm Atelier & Botanical Rose"** visual system across the entire Windows desktop app (`LicenseGate`, `AuthPages`, `App` shell & `StoreSettings`, `CheckoutPage`, `CatalogPage` + `CatalogOperations` + `ProductEditor`, and `AdministrationPage`). All confirmed cash checkout behavior, backend Rust/SQLite commands, role permissions, and existing checkout tests are preserved unchanged.

## Technical Context

- **Desktop Stack**: Tauri 2 (`src-tauri/Cargo.toml`), React 19, TypeScript `~6.0.3`, Vite `^8.0.16`, Tailwind CSS `^4.3.3`, `@fontsource-variable/cairo`, `lucide-react`. No new dependencies.
- **Key Frontend Files**:
  - `src/styles.css`: Consolidated single-source design tokens (Light & Dark), typography, logical RTL layout, header/nav, cards, forms, tables, badges, alerts, dialogs, and narrow-window responsive rules.
  - `src/features/licensing/license.css` & `src/features/licensing/LicenseGate.tsx`: Aligned to unified design tokens, focus rings, and alert/button styles.
  - `src/app/App.tsx`: Refined sticky shell, store/operator hierarchy, navigation, settings disclosure layout, and non-Tauri fallback card.
  - `src/features/auth/AuthPages.tsx`: Refined setup/sign-in card hierarchy and brand lockup.
  - `src/features/checkout/CheckoutPage.tsx`: Preserved confirmed cash checkout logic; refined visual hierarchy, cart/tender feedback, receipt lookup & voiding dialog presentation.
  - `src/features/catalog/CatalogPage.tsx`, `CatalogOperations.tsx`, `ProductEditor.tsx`, `CatalogImages.tsx`: Unified card/dialog/badge/history-table styling and narrow-window responsiveness.
  - `src/features/administration/AdministrationPage.tsx`: Unified daily report metrics, cashier form, and backup/restore card layout.

## Constitution Check

- **I. Serve the shop floor**: Arabic-first RTL desktop UI with unified visual system, high contrast, and narrow-window ergonomics; confirmed checkout behavior preserved and unconfirmed workflows flagged provisional in `spec.md`. **PASS**
- **II. Keep the shop operational offline**: Bundled `Cairo Variable` font and local assets only; zero network calls. **PASS**
- **III. Keep stock and money auditable**: Zero changes to `src-tauri/` Rust domain/SQLite logic or checkout tests. **PASS**
- **IV. Maintain independent licensing**: `LicenseGate` behavior untouched; only visual tokens unified. **PASS**
- **V. Validate complete workflows**: Verify via `pnpm build` (`tsc --noEmit && vite build`), `git diff` review, and rendered UI checks across screens/states if browser runtime is available. **PASS**
