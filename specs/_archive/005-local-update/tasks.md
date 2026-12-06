# Tasks · Local Windows update

- [x] Build the offline 0.1.1 Windows setup file.
- [x] Verify a 0.1.0 → 0.1.1 install-over on Windows with an isolated identifier and sample database and activation files.
- [x] Verify a customer-equivalent upgrade with an actual shop database and valid license under an unchanged trust key.
- [ ] Build the production update with the existing Flowery production public key.

The isolated NSIS 0.1.0 → 0.1.1 upgrade used the current source in both versioned packages and the same disposable trust key. The installer preserved the byte hashes of the actual SQLite database and license file. On reopening, Flowery stayed activated and retrieved the saved receipt. Earlier historical builds and production credentials were outside this test.
