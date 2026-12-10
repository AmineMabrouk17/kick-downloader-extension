<p align="center">
  <img src="icons/logo.png" width="112" alt="Stream Grabber logo">
</p>

# Stream Grabber

![Stream Grabber popup](docs/popup-preview.png)

## Demo

https://github.com/user-attachments/assets/6241eec0-8e1b-4731-a488-6827e9c3b9a0

A Chrome (Manifest V3) extension that watches Kick stream pages for HLS master playlists, reads the current YouTube video, and generates ready-to-paste `yt-dlp` PowerShell commands with selectable quality (720p / 1080p / best) and optional subtitles.

## How it works

1. `background.js` listens to `webRequest.onBeforeRequest` and records any URL whose path ends in `master.m3u8`, including Kick's `/media/hls/kick-master.m3u8?aws.sessionId=...` form.
2. `content.js` runs on `kick.com` and scrapes the stream title and channel name, sending them to the background worker (with a debounced `MutationObserver` so it stays current on Kick's SPA navigation).
3. `popup.js` shows the detections for the active tab. On `youtube.com/watch`, `youtu.be` and Shorts pages it builds a YouTube entry directly from the tab, so no network capture is needed.
4. The popup lets you pick:
   - **Quality** — 360p, 480p, 720p, 1080p or best available.
   - **Kick source URL** — the clean page URL (`https://kick.com/<channel>` or a VOD page such as `https://kick.com/<channel>/videos/<id>`) by default, or the raw master `.m3u8` as a fallback.
   - **YouTube subtitles** — none, embedded in the MP4, or as separate `.srt` files, plus the subtitle languages.
   - **Update yt-dlp before Kick download** — prepends `& '<yt-dlp.exe>' -U` to each Kick command (off by default). The **Update yt-dlp** footer button copies that command on its own.

Kick commands also include `-N 8` (`--concurrent-fragments 8`) so HLS segments download in parallel.

Detections are stored in `chrome.storage.local` (last 100 kept), and closed tabs have their context cleaned up automatically. Popup settings are persisted too.

## Install

1. Clone the repo.
2. Open `chrome://extensions`, enable **Developer mode**.
3. Click **Load unpacked** and select this folder.

## Usage

1. Kick: open a live stream or a VOD page, let the player start. Click the extension icon, choose quality, then copy the command for the detection.
2. YouTube: open a video, click the extension icon, choose quality and subtitle options, then copy the command.
3. Paste the command into PowerShell. It assumes `yt-dlp.exe` lives at `C:\Users\Admin\Documents\yt-dlp.exe` and writes the `.mp4` next to it. Adjust `YT_DLP_PATH` and `OUTPUT_DIR` in `popup.js` if your setup differs.

Generated command shapes:

```powershell
# Kick, clean page URL, 1080p
& 'C:\Users\Admin\Documents\yt-dlp.exe' -f 'bestvideo[height<=1080]+bestaudio/best[height<=1080]' -N 8 --remux-video mp4 -o 'C:\Users\Admin\Documents\<title>_1080p.mp4' 'https://kick.com/<channel>/videos/<id>'

# Kick, update first (popup option enabled), then download
& 'C:\Users\Admin\Documents\yt-dlp.exe' -U ; & 'C:\Users\Admin\Documents\yt-dlp.exe' -f 'bestvideo[height<=1080]+bestaudio/best[height<=1080]' -N 8 --remux-video mp4 -o 'C:\Users\Admin\Documents\<title>_1080p.mp4' 'https://kick.com/<channel>'

# YouTube, 720p, embedded French + English subtitles
& 'C:\Users\Admin\Documents\yt-dlp.exe' -f 'bestvideo[height<=720]+bestaudio/best[height<=720]' --remux-video mp4 --write-subs --write-auto-subs --sub-langs 'fr.*,en.*' --embed-subs -o 'C:\Users\Admin\Documents\<title>_720p.mp4' 'https://www.youtube.com/watch?v=<id>'
```

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | MV3 manifest, permissions, content script wiring |
| `background.js` | Master playlist detection + tab context storage |
| `content.js` | Title/channel scraping on Kick pages |
| `popup.html` / `popup.css` / `popup.js` | Popup UI, settings, command generation |

## Troubleshooting

### Kick: `HTTP Error 405: Method Not Allowed`

Kick changed its API and older yt-dlp builds send the wrong method to `kick:vod`:

```
ERROR: [kick:vod] ... Unable to download JSON metadata: HTTP Error 405: Method Not Allowed
```

Update the exact executable the extension uses (Kick VOD extraction needs **yt-dlp 2026.10.26 or newer**):

```powershell
& 'C:\Users\Admin\Documents\yt-dlp.exe' -U
```

Use **Update yt-dlp** in the popup footer to copy this command, or enable **Update yt-dlp before Kick download** so it runs before each Kick download.

Do **not** use a bare `yt-dlp --update`: if another yt-dlp was installed with `pip` and comes earlier in `PATH`, that copy is updated instead and PowerShell fails with `ERROR: You installed yt-dlp with pip...`. Always call the executable by full path to update the binary the generated commands actually use.

## Notes

- Requires `yt-dlp` and `ffmpeg` (`--remux-video` and subtitle embedding need ffmpeg).
- The raw Kick master URL is signed (`aws.sessionId`) and expires; the clean page URL is the default. If `yt-dlp` cannot resolve a Kick page, switch **Kick source URL** to **Master .m3u8**. URLs are always wrapped in single quotes, so the `?`/`&`/`=` characters are safe in PowerShell.
- YouTube subtitles use `--write-auto-subs`, so auto-generated captions are included when no manual subtitles exist.
- Streams must be publicly accessible; this tool does not bypass any access controls.
- Respect the streamer's terms and the platform's rules when downloading content.
