# Kick HLS Downloader Assistant

A Chrome (Manifest V3) extension that watches the network requests of a Kick stream page, captures the HLS master playlist URL, and generates a ready-to-paste `yt-dlp` command so you can download the stream locally.

## How it works

1. `background.js` listens to `webRequest.onBeforeRequest` and records any URL whose path ends in `/master.m3u8`.
2. `content.js` runs on `kick.com` and scrapes the stream title and channel name, sending them to the background worker (with a debounced `MutationObserver` so it stays current on Kick's SPA navigation).
3. `popup.js` shows the detections for the active tab and copies either a single command or all of them.

Detections are stored in `chrome.storage.local` (last 100 kept), and closed tabs have their context cleaned up automatically.

## Install

1. Clone the repo.
2. Open `chrome://extensions`, enable **Developer mode**.
3. Click **Load unpacked** and select this folder.

## Usage

1. Open a live Kick stream and let the player start.
2. Click the extension icon — the detected master playlist(s) appear under **Current tab detections**.
3. Hit **Copy PowerShell command** (or **Copy all commands**).

The command assumes `yt-dlp.exe` lives at `C:\Users\Admin\Documents\yt-dlp.exe` and writes the `.mp4` next to it. Adjust `ytDlpPath` and `outputPath` in `popup.js` if your setup differs.

Generated command shape:

```powershell
& 'C:\Users\Admin\Documents\yt-dlp.exe' -f 'bestvideo[height<=720]+bestaudio/best[height<=720]' --remux-video mp4 -o 'C:\Users\Admin\Documents\<title>.mp4' '<master.m3u8 url>'
```

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | MV3 manifest, permissions, content script wiring |
| `background.js` | Master playlist detection + tab context storage |
| `content.js` | Title/channel scraping on Kick pages |
| `popup.html` / `popup.css` / `popup.js` | Popup UI and command generation |

## Notes

- Only master playlists are captured (`/master.m3u8`), so sub-playlists and segments are ignored.
- Streams must be publicly accessible; this tool does not bypass any access controls.
- Respect the streamer's terms and the platform's rules when downloading content.
