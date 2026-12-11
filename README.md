# PaneSnap — Multi-Monitor Split-Screen & Viewport Resizer

> Snap your active tab into clean 50/50, 70/30, Top/Bottom, or responsive Mobile/Tablet windows on any monitor—and merge back in 1 click.

**Manifest V3 (`v1.0.0`)** · Local-First · Zero Login · Zero Tracking

![PaneSnap Preview](docs/preview.png)

## Overview
Snap tabs into pixel-perfect 50/50, 70/30, or mobile/tablet layouts on any monitor and merge back in 1 click. Built using `Toolbar Action Popup, Background Service Worker` with `chrome.storage.local` persistence and zero external dependencies.

## Features
- Multi-monitor workArea-aware via `chrome.system.display` (respects taskbars/docks)
- 1-click 50/50, 70/30, 30/70, and Top/Bottom split-screen layouts keeping the active tab in the primary pane
- **Merge Split Pair**, **Merge All Windows**, and **Restore Previous Window** bounds recovery
- Responsive developer viewport presets (`390`, `768`, `1280`, `1440`) + live window dimensions readout + exact `390×844` Popup Preview bypassing OS minimum normal-window widths
- Race-safe un-maximize & bounds verification retry

## Reset & Data Controls
Dedicated recovery and reset actions are built into the UI so you can clear state cleanly at any point:

- `Restore Prev`

## Permissions & Privacy
**Permissions declared in `manifest.json`:** `tabs, storage, system.display`

- **`tabs`**: Reads/manages open browser tabs, URLs, or titles only when performing user-initiated tab actions.
- **`storage`**: Persists user preferences, rules, and local data inside `chrome.storage` without external servers.
- **`system.display`**: Used locally to support PaneSnap functionality.

All data stays inside your browser profile. See [PRIVACY.md](PRIVACY.md).

## Install Locally (Developer Mode)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/parthwagh9999/panesnap.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned `panesnap` folder.

## Project Structure
```text
panesnap/
.gitignore
LICENSE.md
PRIVACY.md
README.md
background.js
manifest.json
docs/
  preview.png
icons/
  icon128.png
  icon16.png
  icon48.png
popup/
  popup.css
  popup.html
  popup.js
```

## License
Source-Available for **Personal, Non-Commercial Use Only**. See [LICENSE.md](LICENSE.md).
