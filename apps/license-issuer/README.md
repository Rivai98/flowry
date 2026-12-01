# Flowery License Issuer

The private Windows issuer has a graphical application and a command-line tool. Use the CLI to create the signing key and export its public key.

```powershell
cargo build --locked --release --manifest-path apps/license-issuer/Cargo.toml
```

Run the issuer on the private licensing workstation. Create an access-restricted directory outside Git for the private key. On Windows, the private key inherits its directory's permissions. Keep a protected backup of the raw private key. The public key is a separate 32-byte file supplied to the Flowery desktop build.

```powershell
flowery-license-issuer keygen <private-key-file> <public-key-file>
flowery-license-issuer issue <private-key-file> <device-id> <valid-days>
```

Use the 64-character lowercase hexadecimal device ID reported by Flowery and a positive number of 24-hour days. The command prints the signed token for that device. Send the token to the shop operator to import into Flowery. To renew a license, issue another token using the same device ID and the new validity period. The start is the issuer's current UTC time, and the expiry is exclusive.

Recover the public key from an existing private key with the command below. Both key-writing commands refuse to overwrite an existing file.

```powershell
flowery-license-issuer public-key <private-key-file> <public-key-file>
```

Set the desktop build's verification key before compiling the Windows installer. The build expects 64 hexadecimal characters derived from the raw public key file.

```powershell
$env:FLOWERY_LICENSE_PUBLIC_KEY_HEX = [System.Convert]::ToHexString(
  [System.IO.File]::ReadAllBytes((Resolve-Path .\flowery-public.bin).Path)
)
pnpm tauri build
```

A release built without a configured public key blocks activation and business operations. For local development, set `FLOWERY_ALLOW_DEV_UNLICENSED=1` before building a debug executable without a verification key. The release build ignores this setting.

Desktop activation uses the local Windows machine identifier and checks expiry against the Windows clock. It stores the signed token under the application's data directory and verifies it again when Flowery starts and before protected operations. The renewal control accepts a replacement token before or after expiry. The offline check trusts the local clock.

## Graphical issuer

Build the separate Windows installer from the Flowery root.

```powershell
pnpm --dir apps/license-issuer/gui install --frozen-lockfile
pnpm --dir apps/license-issuer/gui tauri build
```

Open Flowery Issuer on the private workstation. Select the external private key file, enter the device ID and validity period, then issue and copy the token. The key stays in the native signing session until the application closes. Shop registration, issuance history, and a graphical key vault are deferred.
