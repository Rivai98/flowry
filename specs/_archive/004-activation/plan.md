# Implementation Plan · Offline Activation

## Components

| Component | Responsibility |
| --- | --- |
| [Protocol](../../crates/flowery-license-protocol/src/lib.rs) | Define the versioned token and verify its signature, product, device, and validity interval. Enable its signing module in the private issuer. |
| [Issuer CLI and GUI](../../apps/license-issuer/README.md) | Generate and export an independent key pair with the CLI. Issue time-limited tokens through the CLI or a separate Windows graphical app. Keep the selected private key inside the native GUI session. |
| [Windows activation service](../../src-tauri/src/services/licensing.rs) | Derive the device ID from a Flowery domain prefix and the Windows machine identifier. Verify against the embedded public key. Save validated tokens atomically to `license.token` in the app data directory. Recheck before protected operations. |
| [Activation screen](../../src/features/licensing/LicenseGate.tsx) | Display device ID and activation status. Accept tokens and provide a renewal control for active licenses. |

## Release dependency

Provision the production Flowery key pair outside Git on the private issuer workstation. Supply the raw public key as 64 hexadecimal characters through `FLOWERY_LICENSE_PUBLIC_KEY_HEX` when building the customer installer. Follow the issuer README for the exact build commands. The `FLOWERY_ALLOW_DEV_UNLICENSED=1` path applies only to debug builds with no configured public key.

`005-local-update` owns installer compatibility. In-place updates retain the desktop application identifier and data directory. Retain a compatible verification key for already-issued licenses across such updates.

## Validation

- Automated protocol tests exercised valid, expired, changed, wrong-product, wrong-device, and renewed tokens. The issuer CLI created keys, exported the matching public key, and issued a token on Windows.
- A Windows smoke with a disposable key and an isolated app data directory verified signed activation, persistence across restart, and entry into owner setup. The test also created a disposable owner account.
- The separate issuer GUI built and its Windows x64 installer was produced. The release executable selected a disposable key, issued a license and copied it. The desktop accepted valid renewal and preserved activation after an invalid replacement in [Windows testing](tasks.md).
