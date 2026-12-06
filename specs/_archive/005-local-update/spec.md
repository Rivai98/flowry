# 005 · Local Windows update

## User story

A shop owner uses a versioned Windows setup file to update Flowery on an offline computer.

## Acceptance criteria

- The owner can copy the setup file to the shop computer, close Flowery and install the newer version using the same Windows account.
- The upgrade retains the existing shop database and activation file. A valid license continues to work when the release uses the same Flowery production public key and device identity.
- Routine updates use the existing WebView2 runtime. Windows computers missing WebView2 need the separate offline runtime installer.
