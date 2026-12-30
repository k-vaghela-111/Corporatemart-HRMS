# CorporateMart HRMS — Desktop App (Electron)

A lightweight, auto-updating desktop wrapper (**Windows `.exe`** and **macOS `.dmg`/`.zip`**) for the CorporateMart HR, Attendance & Payroll Suite.

- **Web / API changes** deployed to Vercel appear **instantly** inside the desktop app — no reinstall needed.
- **Desktop shell changes** (icon, menus, native features, Electron version, default URL) are delivered via **GitHub Releases + `electron-updater`**. Clients automatically get prompted to download and restart whenever you publish a new release!

---

## 1. Set Your Live Server URL

[`config.json`](./config.json) is already configured with your live Vercel URL:

```json
{
  "appUrl": "https://corporatemart-hrms.vercel.app",
  "appName": "CorporateMart HRMS",
  "checkUpdatesOnLaunch": true,
  "updateCheckIntervalHours": 4
}
```

*(Users can also change it anytime via **File → Change Server URL…**.)*

---

## 2. Run Locally (Development)

1. Start the web app & API from the repo root:
   ```bash
   npm run dev
   ```
2. In another terminal, install desktop deps and launch Electron against `http://localhost:5173`:
   ```bash
   cd desktop
   npm install
   npm run dev
   ```

*(Auto-update checks are automatically disabled in dev mode.)*

---

## 3. Build Windows Installer Locally

```bash
npm --prefix desktop run build:win
```

Output is created in `desktop/dist/CorporateMart HRMS-Setup-1.0.0.exe`.

*(Note: macOS `.dmg` / `.zip` installers must be built on macOS — use the included GitHub Actions workflow below!)*

---

## 4. Publish an Update (Auto-Update for All Clients)

Whenever you update anything inside `desktop/`:

1. Bump `"version"` in `desktop/package.json` (e.g., `1.0.0` → `1.0.1`).
2. Commit and push to GitHub, then push a matching `desktop-v*` tag:
   ```bash
   git add desktop
   git commit -m "chore(desktop): release v1.0.1"
   git push origin main
   git tag desktop-v1.0.1
   git push origin desktop-v1.0.1
   ```
3. **GitHub Actions** ([`.github/workflows/desktop-release.yml`](../.github/workflows/desktop-release.yml)) automatically builds **Windows (`.exe` + `latest.yml`)** and **macOS (`.dmg` + `.zip` + `latest-mac.yml`)** and publishes them to **GitHub Releases**.
4. Next time any client opens the app (or every 4 hours, or via **Updates → Check for Updates Now**), `electron-updater` detects `v1.0.1`, prompts **Download & Update**, displays taskbar progress, and restarts to install cleanly!

### Important Notes on Public vs Private GitHub Repo & Code Signing
- **Public repo (recommended for auto-update):** `electron-updater` downloads updates with zero extra configuration.
- **Private repo:** Unauthenticated clients cannot fetch releases from a private GitHub repo. Either make a separate public releases-only repo for installers or move `publish` in `desktop/package.json` to a public S3 / Cloudflare R2 / generic HTTPS bucket.
- **First-launch OS warnings (unsigned builds):**
  - **Windows SmartScreen:** Click *More info* → *Run anyway*.
  - **macOS Gatekeeper:** Right-click the app in Applications → *Open* → *Open*.
  *(Adding an EV Windows cert or Apple Developer ID cert removes these warnings.)*
