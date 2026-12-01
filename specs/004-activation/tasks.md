# Tasks · Offline Activation

- [x] A01 Implement Flowery-specific Ed25519 token signing and verification with a version, device binding, and expiry.
- [x] A02 Implement the Windows activation service, atomic token persistence, command checks, and Arabic activation and renewal screens.
- [x] A03 Build the standalone issuer CLI and graphical Windows issuer, including a separate x64 installer.
- [x] A04 Exercise valid, expired, modified, wrong-product, and wrong-device tokens in automated tests. Exercise new token issuance for renewal.
- [x] A05 Verify the CLI key and issue commands, signed Windows activation, restart persistence, and owner setup with disposable test data.
- [x] A06 Launch the graphical issuer release executable and confirm the native key picker opens.
- [x] A07 Complete the native graphical issue-and-copy smoke with a disposable external key.
- [x] A08 Verify through the Windows renewal screen that an invalid replacement preserves the active token and a valid replacement updates it.
- [ ] A09 Provision the production Flowery key, rebuild the customer installer with the verification key, and verify installer activation with a matching license.
- [x] A10 Verify that a compatible local update preserves activation using the package and acceptance procedure in `005-local-update`.

On Windows, the graphical issuer loaded a disposable key, issued a license, and copied the exact code accepted by Flowery. An invalid renewal left the current license unchanged. A valid renewal replaced it.
