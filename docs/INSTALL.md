# Install Claude Resolve

A Workflow Integration Plugin for **DaVinci Resolve Studio** (the free edition can't load plugins).

## Before you start

- **DaVinci Resolve Studio** installed (tested on Studio 21; the installer checks Resolve is present but not its version).
- A signed-in **Codex** or **Claude Code** account. Authentication stays in the selected CLI; no API key is read or stored by the plugin.
- Internet access for the first install (it downloads provider CLIs and Playwright Chromium).

The installer handles the rest: it auto-installs **Node.js 18+**, **Codex CLI**, **Claude Code CLI**, **Playwright Chromium**, and **ffmpeg** (winget on Windows, Homebrew on macOS) if missing, verifies them, and ends with a clear summary of anything left to fix. If a package manager is unavailable, it prints the exact command to run instead of failing silently.

## Windows

1. Download or clone the repo.
2. Double-click **`install.bat`**. Approve the admin prompt when it copies the plugin into Resolve (only that step needs admin).
3. **ffmpeg** is installed automatically via winget (no admin needed). If winget is unavailable, the end summary tells you to run `winget install Gyan.FFmpeg` yourself.
4. Restart DaVinci Resolve.

## macOS

1. Download or clone the repo.
2. Double-click **`install.command`**.
   - *"unidentified developer"?* Right-click `install.command` → **Open**, then confirm.
   - *Double-click does nothing / "permission denied"?* A ZIP download strips the executable bit — run `bash install.command` in Terminal (it restores the bit).
   - *Still blocked?* Clear quarantine in the repo folder: `xattr -dr com.apple.quarantine .`
3. **ffmpeg** is installed automatically via Homebrew. If Homebrew isn't installed, the end summary tells you to run `brew install ffmpeg` yourself.
4. Restart DaVinci Resolve.

## Sign in to Codex

Codex is the default provider. If the installer reports "not logged in," run `codex login` in a terminal (or use the plugin's login button) and finish the browser sign-in.

## Sign in to Claude

If you select Claude Code and the installer reports "not logged in," run `claude login` in a terminal (or use the plugin's login button) and finish the browser sign-in with your Pro/Max account.

## Permissions

Codex uses its `read-only` sandbox because it only generates HTML text. Rendering, ffmpeg encoding, and Resolve timeline import are performed by the plugin itself, so the model does not need write or shell access. The Codex provider also disables globally configured MCP servers for its ephemeral thread without editing the user's Codex configuration. Claude Code keeps the upstream plugin's original `acceptEdits` mode.

## Open the plugin

In Resolve: **Workspace > Workflow Integration > Claude Resolve**.

For subtitle-aware motion graphics in Resolve 21, create subtitles on the timeline, set In/Out (maximum 120 seconds; ranges over 30 seconds warn that rendering may take longer), then use the captions button next to the plugin prompt. The plugin reads the first enabled subtitle track directly and does not alter Deliver settings or automatically create subtitles.

## Fixes for common failures

**Installer hangs/fails at "Downloading Playwright Chromium" (Windows).**
Antivirus (usually Defender) is blocking the extract. Add `%LOCALAPPDATA%\ms-playwright` to your exclusions (**Settings → Privacy & security → Virus & threat protection → Manage settings → Add or remove exclusions**), then re-run `install.bat`. To retry just this step:
```
set PLAYWRIGHT_BROWSERS_PATH=%LOCALAPPDATA%\ms-playwright
cd plugin\renderer
npx playwright install chromium
```

**Rendering fails with "FFmpeg failed to spawn."**
ffmpeg isn't on `PATH`. Install it (`winget install Gyan.FFmpeg` / `brew install ffmpeg`), reopen Resolve, and confirm with `ffmpeg -version`.

**Plugin doesn't appear in Resolve.**
Fully quit and reopen Resolve. Confirm the plugin was copied to:
- Windows: `%ProgramData%\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\com.clauderesolve.plugin`
- macOS: `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins/com.clauderesolve.plugin`
