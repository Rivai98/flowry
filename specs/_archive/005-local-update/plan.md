# Plan · Local Windows update

1. Build a versioned Windows x64 NSIS setup file with the same product name, application identifier and current-user scope. Keep downgrade prevention enabled.
2. Bundle no updater artifacts. Use the WebView2 runtime already installed on the computer.
3. Back up shop data, close Flowery and run the newer installer as the same Windows user. Keep the same production public key as the previous customer build. See [activation](../004-activation/spec.md).
4. Verify preservation of the application data and open the upgraded app on an activated test installation before releasing to shops. See the [operator instructions](../../README.md#update-flowery-on-windows).
