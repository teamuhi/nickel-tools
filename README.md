# nickel.tools <img src="browser-extension/extension/icons/icon-16.png">
Based on the fork by [leoconnn](https://github.com/leconnn/youtube-dl-extension) which is forked from [youtube-dl](https://github.com/ytdl-org/youtube-dl), heavy references to the web tool [cobalt.tools](https://cobalt.meowing.de/). This fork is for my personal use only, I do not claim anything in these repositories.

<p align="center"><img src="browser-extension/extension/icons/icon-128.png" alt="icon" width="128"></p>

## Image previews <img src="browser-extension/extension/icons/icon-16.png">

<table>
<tr>
<td align="center" valign="top"><img src="browser-extension/extension/asset_images/yt-video.PNG" width="250"><br><sub><b>YouTube · Video</b></sub></td>
<td align="center" valign="top"><img src="browser-extension/extension/asset_images/yt-audio.PNG" width="250"><br><sub><b>YouTube · Audio</b></sub></td>
<td align="center" valign="top"><img src="browser-extension/extension/asset_images/web-media.PNG" width="250"><br><sub><b>Web · Media</b></sub></td>
</tr>
<tr>
<td align="center" valign="top"><img src="browser-extension/extension/asset_images/twt-media.PNG" width="250"><br><sub><b>X / Twitter · Media only</b></sub></td>
<td align="center" valign="top"><img src="browser-extension/extension/asset_images/twt-card.PNG" width="250"><br><sub><b>X / Twitter · Tweet card</b></sub></td>
<td align="center" valign="top"><img src="browser-extension/extension/asset_images/twt-card_preview.PNG" width="250"><br><sub><b>X / Twitter · Card preview</b></sub></td>
</tr>
</table>

## Key features <img src="browser-extension/extension/icons/icon-16.png">

- **YouTube video**: choose resolution (with estimated file size), codec
  (H.264, VP9, AV1) and container (MP4, MKV, WebM). **Include audio** is on by
  default; turn it off for a silent video.

- **YouTube clip**: the **Clip** tab downloads just a piece of a video. Drag
  the timeline handles or type the times; the cut is frame-accurate. A small
  preview of the selected part plays on top, with sound (volume slider + mute), and
  loops inside it.

- **YouTube audio**: extract MP3, M4A, Opus, OGG, FLAC, ALAC or WAV at your
  chosen quality, with cross-checked artist, album, release date and track
  metadata. Album falls back to the song title; featured artists are kept.
  Lyrics can optionally be embedded and are off by default; LRCLIB results
  must be within five seconds of the video's runtime or the download warns
  that no suitable lyrics were found.

- **Instagram and TikTok**: dedicated tabs use the shared yt-dlp downloader.
  Instagram supports resolution and include-audio options; TikTok supports
  resolution selection and a watermark toggle.

- **Twitter/X media**: save a tweet's photos, videos and GIFs. Photos come in
  Original to Small sizes as PNG, JPG, WebP or GIF; videos at your chosen
  resolution, or converted to a GIF (adjustable frame rate, speed, width and
  clip).

- **Twitter/X tweet card**: render a tweet as an image (or MP4 for video/GIF
  tweets) in a light or dark theme. Toggle the name, @handle, date and
  verified badge, and pick the resolution.

- **Web media**: grab video, audio and HTML-embedded images from other sites.
  Video can be converted to MP4, WebM, MKV, MOV, AVI or GIF and capped at a
  resolution (2160p to 240p, never upscaled).

  > **Disclaimer:** Web media download relies on [yt-dlp](https://github.com/yt-dlp/yt-dlp)
  > and is only tested on YouTube. Other sites may fail, especially DRM-protected
  > or login-gated streams, which are not supported. Only download content you
  > own or have permission to save, and respect copyright and each site's Terms
  > of Service. You are responsible for how you use this tool.

- **Separate save folders**: YouTube, X / Twitter and Web each have their own
  folder in Settings (the latter two follow YouTube's until set). The folder
  button opens it in Explorer.

- **Download queue**: downloads line up and run one at a time. With the popup
  closed, the toolbar badge alternates between progress (`45%`) and the number
  waiting (`+2`).

- **Downloads panel**: a collapsible panel lists running and waiting downloads
  with progress bars. Pause / Resume and Cancel (second click confirms and
  deletes the partial file) apply to the running one; waiting ones can be
  removed. Paused downloads keep their place and auto-cancel after an hour.
  Only the download stage can be paused, not conversion or rendering. Needs the
  updated native host (`controlJob`); reinstall it if the buttons say so.

- **Download history**: Settings lists recent downloads with source, format and
  time. Each can show its file in the folder, reopen its page, or be removed.

- **System log**: Settings > History also keeps a log of every error (with its
  full detail: code, hint, URL and the raw message) and each browser-retry step.
  Open an entry for the full text; **Copy** copies the whole log for a bug
  report, and **Host log** shows the native host's log file (full tracebacks).

## How to Install <img src="browser-extension/extension/icons/icon-16.png">

Windows only. One installer covers every supported browser you have: it
detects Firefox, Chrome, Edge and Brave and only sets up the ones it finds.

1. Close your browsers, then download `nickel-tools-setup.exe` from the
   [latest release](https://github.com/teamuhi/nickel-tools/releases/latest).
2. Run it. If Windows SmartScreen warns about an unknown publisher (the
   installer isn't code-signed), click **More info** > **Run anyway**, then
   approve the admin prompt.
3. Finish setup, then follow the step for your browser:

| Browser | After installing |
| --- | --- |
| **Firefox** | Open Firefox. If the extension doesn't appear, drag `nickel-tools.xpi` (in `C:\Program Files\nickel-tools`) onto the Firefox window and click **Add**. |
| **Chrome** | Open (or restart) Chrome. The extension installs itself, no manual steps. |
| **Edge** | Open (or restart) Edge. The extension installs itself, no manual steps. |
| **Brave** | Open (or restart) Brave. The extension installs itself, no manual steps. |

Then open a page with media and click the toolbar icon (it may be under the
puzzle-piece menu; pin it to keep it visible).

To remove everything, uninstall **nickel.tools** from Windows Settings.

## How to Update <img src="browser-extension/extension/icons/icon-16.png">

Updating is the same as installing: you run the newer installer over the old
one. Your settings and download history are kept, and there's no need to
uninstall first.

1. Check your current version at the bottom of the extension's **Settings**
   (it reads `nickel.tools <version> · host <version>`, or says the host is
   outdated), and compare it with the
   [latest release](https://github.com/teamuhi/nickel-tools/releases/latest).
2. Close all your browsers (Firefox in particular only picks up the new
   extension when it starts).
3. Download the new `nickel-tools-setup.exe` from the latest release and run
   it. The installer replaces the old files in place, so approve the admin
   prompt as before.
4. Open your browser again. In Firefox, the new version is picked up on
   launch; if the old one is still showing, check `about:addons`, or drag the
   updated `nickel-tools.xpi` (in `C:\Program Files\nickel-tools`) onto the
   Firefox window, as in the install steps.

Why use the installer rather than just waiting for the browser to update it:
Chrome, Edge and Brave may fetch a newer extension on their own from the
release's `update.xml`, but that only updates the extension. The bundled
program that does the actual downloading (yt-dlp, ffmpeg) only updates
through the installer, and some releases need both to match. Firefox never
updates the extension on its own, since it isn't on the Add-ons store.

**[See `browser-extension/README.md` for the actual project](browser-extension/README.md):**
what it does, how to install it, and how it works.

## Recent changes <img src="browser-extension/extension/icons/icon-16.png">

- Source tabs are grouped into a compact dropdown in the header, keeping
  YouTube, Instagram, TikTok, X / Twitter and Web behind one control and
  leaving room for all header buttons, including Settings. The dropdown
  expands across the available header width and supports search by typing;
  double-clicking it opens directly in search mode.
- YouTube: heights that have 60 fps streams now list a separate **1080p60**
  entry next to the standard **1080p** (up to 30 fps), with its own size
  estimate. Needs the rebuilt native host.
- Pop-out window: a **follow** button keeps it on whichever tab you are viewing
  (switching tabs, windows or navigating reloads it). It asks once for the optional
  all-sites permission, since reading other tabs needs it. A **pin** button keeps the
  window above all others (Windows only; done by the native host, so it needs the
  rebuilt host).
- Web tab: Shift+click selects a range of items (from the last one you clicked),
  Ctrl/Cmd+click toggles a single item and Ctrl/Cmd+A selects everything the
  current filter shows.
- Web tab: the minimum image size is now a number box (any size in pixels,
  longest side) instead of a dropdown with fixed steps. Empty or 0 shows all.
- Web tab: files a site refuses to the native host (hotlink protection, bot
  checks, cookie-only CDNs) are retried once without a Referer, then downloaded
  by the browser itself (like right-click > Save as) and moved into your Web
  save location and converted as usual. A refusal is now reported as
  `E_BLOCKED` instead of "yt-dlp is outdated". Adds the `downloads` permission;
  needs the rebuilt native host.
- New **System log** in Settings > History with the full detail of every error.
- Clip tab plays a looping preview (144p, with adjustable sound) of the selected part; the tweet card
  preview keeps the tweet's line breaks and blank lines.
- Toolbar icon shows download progress (`42%`, a count, then a check or `!`),
  with the title in its tooltip. A "started" notification is replaced by the
  finished/failed one. Both can be turned off in Settings.
- "Download to a specific folder" and Settings **Browse...** open the normal
  Windows folder dialog. The background script runs it, so it still works
  after the popup closes.
- More settings: notifications and badge, theme, popup font, startup tab,
  remembered options, download history, version info and a reset button.
- YouTube: pick the container (MP4, MKV or WebM) with a default in Settings.
  WebM needs VP9/AV1 and falls back to MP4 without them.
- YouTube: new **Clip** tab (Video / Audio / Clip). Uses the X GIF trim
  timeline, defaults to a 10 s clip from the playhead, and Start/End boxes
  accept nudges like `+10s`, `-500ms` or `+1:30`. Sizes scale to the clip,
  **Include audio** applies. Output is H.264 + AAC or VP9 + Opus (WebM).
  Needs the rebuilt native host.
- YouTube: new "Preferred codec" picker (H.264 + AAC, VP9 + Opus or
  AV1 + Opus). Lists only codecs the video offers and falls back to H.264
  with a notice. Needs the rebuilt native host.
- Web tab detects more: lazy-loaded images, CSS backgrounds, media in iframes
  and shadow DOM, and HLS/DASH streams. If yt-dlp can't handle a page, the
  popup falls back to the Web tab.


## Layout <img src="browser-extension/extension/icons/icon-16.png">

- `browser-extension/`: the actual project. Start with its README.
  - `backend/core.py`: the shared extraction/download logic, a thin layer
    over yt-dlp (installed as a normal pip dependency, not vendored here).
  - `native-host/`: the native messaging host every browser's extension
    talks to (same program for all of them), and the PyInstaller build that
    bundles it with yt-dlp and ffmpeg into a standalone Windows program.
  - `extension/`: the Firefox WebExtension (Manifest V2).
  - `extension-chromium/`: the Chrome/Edge/Brave-specific parts of the
    extension (Manifest V3); shares most of its UI code with `extension/`
    at build time rather than duplicating it.
  - `installer/`: the Windows installer (Inno Setup) that ties all of the
    above together into one `.exe`, for every browser it finds installed.

This repo used to be a full fork of the original youtube-dl CLI project;
that history (its own CLI, docs, packaging, and test suite) has been
removed since none of it applies here, this is a browser extension project
that depends on yt-dlp as a library, not a fork of a CLI tool.

## License <img src="browser-extension/extension/icons/icon-16.png">

Unlicense (public domain), see `LICENSE`. This covers this repository's own
code; yt-dlp is a separate dependency (also Unlicense) installed via pip,
not vendored here.
