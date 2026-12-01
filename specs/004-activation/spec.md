# Feature Specification · Offline Activation

**Feature** `004-activation`
**Status** Implemented. Customer release provisioning remains open.

## Scope

Flowery uses an independent Windows issuer and a Flowery-specific license. A shop operator shares the device ID displayed by Flowery and receives a signed token. The Windows client validates the token locally and unlocks shop setup and operations while the license is valid.

## Scenarios

1. The issuer operator selects an external private key, supplies the shop's device ID and validity period in days, and issues a token. The graphical issuer displays the token and offers a copy action. The CLI supports issuance, key creation, and public-key export.
2. A valid token for the current device and embedded Flowery public key unlocks the client. Restarting with the same app data directory preserves activation while the token remains valid.
3. An expired, modified, foreign-product, or wrong-device token leaves a fresh installation locked. The activation screen presents an Arabic error.
4. The operator can enter a replacement token before expiry or through the activation screen after expiry. The client verifies a replacement before overwriting the existing token.

## Requirements

- Verify an Ed25519 signature over a versioned, Flowery-specific payload containing a license ID, device ID, UTC issue time, and exclusive UTC expiry.
- Derive the Windows device ID independently of other products. The issuer requires access to the private signing key. The client requires only the corresponding public verification key.
- Keep activation local. Validation relies on the Windows clock. A Windows installation that reports a different device ID requires a license issued for that ID.
- Gate protected desktop commands as well as the main interface. A release without a configured verification key remains locked.
- Keep the license file separate from the shop database. Compatible local updates under `005-local-update` preserve the app identity, key compatibility, and stored token.
