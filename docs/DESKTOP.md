# Windows desktop guide

Install: download the setup file from [Releases](https://github.com/Ry0x7/rolespec-os/releases/latest), run it and finish onboarding. Needs Windows 10 or 11 x64 with WebView2. Node.js and PostgreSQL are bundled. CLI and local AI models are not.

The installer is **unsigned**. See [Windows trust and SmartScreen](#windows-trust-and-smartscreen) and [what has been tested](VERIFICATION.md).

## Your data

| Location | Contents |
| :--- | :--- |
| `%LOCALAPPDATA%\RoleSpecData\data\pg` | PostgreSQL cluster |
| `%LOCALAPPDATA%\RoleSpecData\data\exports` | PDFs and exports |
| `%LOCALAPPDATA%\RoleSpecData\config\secrets.json` | `AUTH_SECRET`, `ENCRYPTION_KEY` |
| `%LOCALAPPDATA%\RoleSpecData\logs` | Logs |

Upgrades keep this folder, and uninstalling does not delete it. Back it up before upgrading. The app refuses to open data created by a newer build.

The executable, install folder and identifier (`com.rolespec.desktop`) keep the older `RoleSpec` name so upgrades find your data. The publisher is Chryypt Inc.

## Build from source

Needs Node.js 22+, Rust stable and the Tauri Windows prerequisites.

```bash
npm install
npm run desktop:postgres   # once, ~250 MB
npm run desktop:build
npm run desktop:run
```

Checks: `npm run desktop:check` and `npm run desktop:test`. Regenerate icons with `npm run desktop:icons`.

To use an existing database, set `DATABASE_URL`, `AUTH_SECRET` and optionally `ENCRYPTION_KEY`. `ROLESPEC_MANAGED_DB=0` forces this.

For an unsigned installer, after `desktop:build`:

```bash
cd desktop/src-tauri
npx @tauri-apps/cli@^2 build --bundles nsis
```

Output: `target/release/bundle/nsis/RoleSpec_<version>_x64-setup.exe`.

## Windows trust and SmartScreen

Windows trusts installers by Authenticode signature, and this repo doesn't configure one. SmartScreen may show "Windows protected your PC", and Smart App Control may block the file. The publisher name in the metadata doesn't change that. Fixing it needs a certificate from a public CA plus reputation.

## Updates

The app checks for a signed update about ten seconds after start, verifies it against the key in `tauri.conf.json`, stops the server and database, installs and relaunches. Settings are under **Settings → Preferences → Desktop updates**.

| Channel | Manifest |
| --- | --- |
| Stable | `releases/latest/download/latest.json` |
| Beta | `releases/download/beta/latest-beta.json` |

Switching from beta to stable doesn't downgrade. A release without a manifest can't auto-update, so install it manually.

Manifests are signed with the `TAURI_SIGNING_PRIVATE_KEY` repository secret. **Back up that key.** Lose it and every user has to reinstall by hand. These signatures are not Authenticode.

To test an update without publishing, build two installers with a `--config` overlay pointing at a local server (`dangerousInsecureTransportProtocol` for `http://`), both signed with the same key.

## Releasing

Bump the version in `package.json` and its lockfile, `desktop/src-tauri/Cargo.toml` and `tauri.conf.json`, then push a matching `v*` tag. A prerelease tag such as `v2.2.0-beta.1` publishes to the beta channel only.

## If startup fails

- The error dialog names the step and log file (`desktop.log`, `postgres.log`).
- If port 3100 is busy, another loopback port is used. Built-in absolute links may still say 3100.
- A `DATABASE_URL` in your environment switches to an external database. Unset it or set `ROLESPEC_MANAGED_DB=1`.
- To start over, close the app and move `RoleSpecData` aside. This discards your database, exports and the keys for saved AI credentials.

## macOS (experimental, not released)

CI builds and smoke-tests an arm64 DMG, uploaded only as the `rolespec-macos-arm64` artifact. It is unsigned, so Gatekeeper blocks it, and it can't self-update. Publishing needs Developer ID signing, notarization and an updater entry.

```bash
npm ci
npm run desktop:postgres   # ~1.4 GB extracted
npm run desktop:build
cd desktop/src-tauri
npx @tauri-apps/cli@^2 build --bundles app,dmg
bash ../../scripts/desktop/smoke-dmg.sh "$(ls target/release/bundle/dmg/*.dmg | head -n 1)"
```

Data lives in `~/.local/share/RoleSpecData`. A force quit can leave the server and database running, so quit normally.
