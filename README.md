# Flowery

Flowery is an Arabic right-to-left Windows desktop application for cosmetics shops.

## Project specification

The first-release product specification is pending product discovery. Earlier specifications, plans, and verification records are available in the [discovery archive](specs/_archive/README.md).

The project includes the [constitution](.specify/memory/constitution.md), Spec Kit 0.11.3 PowerShell workflows, and Codex skills.

## Run on Windows

From the project directory, run `pnpm install` and `pnpm tauri dev`. For local development without a license, set `$env:FLOWERY_ALLOW_DEV_UNLICENSED = '1'` before starting a debug build. Use `pnpm build` to check the frontend and `cargo test --manifest-path src-tauri/Cargo.toml` to test the desktop backend.

For a licensable release, provision a dedicated Flowery key pair outside the repository, set `FLOWERY_LICENSE_PUBLIC_KEY_HEX` to the 64-character hex public key before building, and run `pnpm tauri build`. Keep the signing key with the issuer operator. See the [issuer instructions](apps/license-issuer/README.md) for key generation and device-bound license issuance.

## Update Flowery on Windows

1. Save a backup from Flowery's settings and close the app.
2. Copy the new `Flowery_<version>_x64-setup.exe` to the shop computer and run it from the Windows account that installed Flowery. Choose **Do not uninstall** if the installer asks how to handle the existing installation.
3. Open Flowery again. The installer upgrades the application in place. The shop database and activation are stored separately under `%APPDATA%\com.flowery.desktop`.

The setup file works offline. Microsoft Edge WebView2 Runtime is a prerequisite for a new Windows computer. If it is missing, use Microsoft's standalone offline WebView2 installer before opening Flowery.

For updates, keep the installer product name, application identifier, Windows install scope, and Flowery production public key consistent. Publish a higher version of the same Windows setup file.
