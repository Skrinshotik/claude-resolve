# Claude Resolve (v0.9.1-beta)

**AI Motion Graphics Generator for DaVinci Resolve Studio**
*by Oleg Kupshukov*

Claude Resolve is a Workflow Integration Plugin that brings AI-powered motion graphics generation directly into DaVinci Resolve Studio. Describe what you want in plain text, and the selected AI provider generates the animation code; the plugin renders it to ProRes 4444 with alpha transparency and imports it to your timeline.

<img src="screenshots/welcome_screen.png" alt="Welcome screen" width="600">

<img src="screenshots/ready-to-render.png" alt="Render card with result" width="600">

## Requirements

- **DaVinci Resolve Studio** — the free edition can't load Workflow Integration Plugins, so Studio is required. Built and tested against **Studio 21**; the installer confirms Resolve is present but does not check its version, so 19/20 Studio may work (untested).
- **Codex CLI** (default) or **Claude Code CLI**, signed in through the provider's own login. The plugin never reads or stores an API key.
- **Node.js 18+** — used during installation and by CLI/rendering dependencies. Frame rendering runs on Resolve's bundled Electron.
- **ffmpeg** — a separate tool, not bundled. The installer auto-installs it (winget on Windows, Homebrew on macOS) and verifies it runs; if neither package manager is available it finishes with the exact command to run. Rendering needs it.
- **Windows** or **macOS**

The installer auto-installs Node, Codex CLI, Claude Code CLI, Playwright Chromium, and ffmpeg when they're missing, then verifies them and ends with a clear summary of anything left to fix — see [Installation](#installation). For step-by-step setup and fixes, see [docs/INSTALL.md](docs/INSTALL.md).

## Installation

### Windows
1. Download or clone the repo
2. Double-click `install.bat`
3. Restart DaVinci Resolve

### macOS
1. Download or clone the repo
2. Double-click `install.command`
   - **"unidentified developer"?** Right-click `install.command` → **Open**, then confirm.
   - **Double-click does nothing / "permission denied"?** A ZIP download strips the executable bit. Open Terminal in the repo folder and run `bash install.command` (it restores the bit), or `chmod +x install.command`.
   - **Still blocked by Gatekeeper?** Clear the quarantine flag in the repo folder: `xattr -dr com.apple.quarantine .`
3. Restart DaVinci Resolve

The installer checks for DaVinci Resolve and Node.js, installs the provider CLIs and renderer dependencies (Playwright + Chromium), and copies the plugin into Resolve. After installing, open the plugin from **Workspace > Workflow Integration > Claude Resolve**.

## Usage

1. Open the plugin in DaVinci Resolve
2. Type a prompt describing the motion graphic you want. Press **Shift+Enter** for a new line and **Enter** to send.
3. Optional: set timeline In/Out points and click the captions button beside the prompt to attach that range and its first enabled subtitle track.
4. Choose a **Brand style** above the composer. The list updates from your local style-packs folder; use the folder button to open it.
5. Preview the result in the built-in player.
6. Click **Render .mov** to render it and import it to your timeline.

Attached timeline context is sent once, then remains the active duration and placement for follow-up revisions until you clear it. The selected range may be up to 120 seconds; ranges over 30 seconds show a render-time warning but remain usable. If it contains no subtitle items, the range still works and the plugin shows a warning.

The selected brand style also remains active for revisions. Its full instructions and reference images are sent only when the style is first selected or its files change; follow-ups reuse the same style without duplicating the whole pack.

## Brand style packs

Brand styles live in a user-editable folder and appear automatically in the dropdown:

- Windows: `%APPDATA%\Blackmagic Design\DaVinci Resolve\Claude Resolve\styles`
- macOS: `~/Library/Application Support/Blackmagic Design/DaVinci Resolve/Claude Resolve/styles`

Each subfolder is one pack with a required `style.json`. It can contain separate Markdown instructions, CSS tokens, JavaScript motion helpers, HTML/SVG examples, raster images under `references/`, and reusable files under `assets/` or `fonts/`. Reference images are attached visually to Codex or Claude; output assets are exposed through safe `style-asset://...` URLs and embedded into both preview and final render by the plugin.

Version 0.9 ships the **Contour** family: six task-specific presets built on one hidden shared core.

- **Contour — Overlay** — transparent compact explanations over footage
- **Contour — Signal Card** — a self-contained rounded editorial panel
- **Contour — Flow** — request/response paths, architecture and block diagrams
- **Contour — Punchline** — one short kinetic phrase or conclusion
- **Contour — Visual** — one image with minimal annotation
- **Contour — Compare** — before/after and A/B explanations

All six use bundled Onest Variable for clean Cyrillic, warm white on near-black matte glass, restrained coral/mint accents, compact protected connectors, rounded silhouettes and readable motion with a long stable hold. They are designed to survive both blurred and sharp moving black-and-white contour footage. The core enforces minimal visible copy, forbids fabricated telemetry, and transliterates only spoken Russian profanity into simple Latin characters. Bundled presets update only when their local copy still exactly matches the previous release; any customized copy remains untouched.

See [docs/STYLE_PACKS.md](docs/STYLE_PACKS.md) for the package format, limits, and a copyable example.

## How it works

Generates one-off HTML animations rendered frame-by-frame to ProRes 4444 .mov with alpha transparency via Playwright + ffmpeg. Full creative freedom: CSS animations, SVG, Canvas, filters, blur, backdrop-filter. Normally the rendered .mov is imported on an empty track at the playhead. With In/Out context attached, the plugin reads subtitle items directly through Resolve's API, renders the exact selected frame count, and places the result at In without changing Deliver settings or exporting a temporary SRT/video.

**Use it for:** title cards, text reveals, glitch effects, lower thirds, transitions — any specific animation for the project at hand.

## Settings

Open the sidebar (gear icon) to configure:

- **Provider**: Codex or Claude Code
- **Model**: provider-aware list, including GPT-5.6 Sol, Terra, and Luna for Codex
- **Effort**: reasoning level supported by the selected provider/model
- **FPS**: 24, 25, 30, or 60
- **Resolution**: 1920×1080, 3840×2160, 1080×1920, 1080×1350, or 1080×1080
- **Assets**: Manage rendered .mov files (sync to Media Pool, delete)
- **Brand style**: persistent local preset selected above the composer

## Bundled Fonts

The plugin ships with a curated set of fonts so generated animations look consistent across machines without extra installs:

- **Onest Variable** — primary Cyrillic/Latin face for the Contour family
- **Bricolage Grotesque**
- **Fraunces**
- **JetBrains Mono**

## Known Limitations

- Timeline subtitle context requires Resolve Studio 21 scripting APIs; it reads existing subtitles and does not create them automatically
- Claude reference-image transport is implemented with Claude's stream-JSON image blocks but needs a logged-in Claude CLI for live verification; Codex local-image attachment is live-verified against the installed CLI schema
- Complex prompts can be slower at higher reasoning-effort levels
- The plugin spawns the selected provider CLI as a subprocess — first response may take a few seconds to warm up
- This is a beta — expect rough edges; please report issues on GitHub or Discord

## Provider security

Codex runs with `read-only` sandboxing and approvals disabled. This is sufficient by design: the model only returns the HTML animation source; the plugin's own trusted renderer performs Playwright capture, ffmpeg encoding, and DaVinci Resolve import. Codex MCP servers configured elsewhere on the machine are disabled for this ephemeral generation thread without changing the user's global Codex configuration. Claude Code retains the original `acceptEdits` permission mode used by the upstream plugin.

Tested on Windows and macOS (Apple Silicon).

## Troubleshooting

**Windows: the installer hangs or fails at "Downloading Playwright Chromium."**
Antivirus — usually Windows Defender — can block Chromium while it extracts. Add the browser-cache folder to your exclusions, then re-run the install:
1. **Settings → Privacy & security → Virus & threat protection → Manage settings → Add or remove exclusions**, and add the folder `%LOCALAPPDATA%\ms-playwright`.
2. Re-run `install.bat`. To retry just this step manually:
   ```
   set PLAYWRIGHT_BROWSERS_PATH=%LOCALAPPDATA%\ms-playwright
   cd plugin\renderer
   npx playwright install chromium
   ```

**Rendering fails with "FFmpeg failed to spawn."**
ffmpeg isn't installed or isn't on `PATH`. Install it — `winget install Gyan.FFmpeg` (Windows) or `brew install ffmpeg` (macOS) — then reopen Resolve. Verify with `ffmpeg -version`.

**The plugin doesn't appear in Resolve.**
Fully quit and reopen Resolve, then look under **Workspace > Workflow Integration > Claude Resolve**. Confirm the plugin copied to:
- Windows: `%ProgramData%\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\com.clauderesolve.plugin`
- macOS: `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins/com.clauderesolve.plugin`

**"Claude Code is not logged in."**
Run `claude login` in a terminal (or use the plugin's login button) and complete the browser sign-in with your Pro or Max account.

**"Codex is not logged in."**
Run `codex login` in a terminal (or use the plugin's login button) and complete the browser sign-in.

## Links

- [This Codex + brand-styles fork](https://github.com/Skrinshotik/claude-resolve)
- [Original upstream project](https://github.com/olegkupshukov/claude-resolve)
- [Discord](https://discord.gg/95YrCyMgsK)
- [Instagram](https://instagram.com/olegkupshukov)

## License

MIT License. See [LICENSE](LICENSE) for details.

## Built With

- [Codex CLI](https://developers.openai.com/codex/cli/) and [Claude Code](https://claude.ai/claude-code) — selectable AI providers
- [DaVinci Resolve Scripting API](https://www.blackmagicdesign.com/products/davinciresolve) — Resolve integration
- [React](https://react.dev) — Plugin UI
- [Playwright](https://playwright.dev) — Frame-perfect rendering
- [ffmpeg](https://ffmpeg.org) — ProRes 4444 encoding
