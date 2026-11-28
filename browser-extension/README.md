# nickel.tools browser extension

Adds a toolbar button that downloads Twitter/X media (as-is, as a GIF, or
rendered into a tweet card) and, on a second tab, the video or audio on
any page as MP4 (with a resolution picker), or extracts audio as MP3, M4A, Opus,
OGG, FLAC, ALAC or WAV, tagged with title, artist and cover art. Works on any site [yt-dlp](https://github.com/yt-dlp/yt-dlp)
supports (well over a thousand), not just YouTube, though YouTube is the
only one this has actually been tested against; other sites are "should
work, tell me if it doesn't" rather than verified. Estimated file size is
shown for each option before you download. Windows only, for now --
supports Firefox, Chrome, Edge, and Brave.

## Installing (Windows)

1. Close whichever of Firefox, Chrome, Edge, and Brave you have installed,
   if open. The installer needs this for Firefox specifically (see below)
   and will prompt you to close it if you forget; closing the Chromium
   browsers first just avoids needing to restart them afterward.
2. Download `nickel-tools-setup.exe` from the
   [latest release](https://github.com/teamuhi/nickel-tools/releases/latest).
3. Run it. Windows will show a SmartScreen warning ("Windows protected your
   PC") because the installer isn't code-signed; click "More info", then
   "Run anyway". This is expected, not a sign of anything wrong; see
   "Why the SmartScreen warning" below.
4. Approve the admin prompt (UAC). Admin rights are needed because the
   installer writes to Program Files and to each detected browser's own
   configuration; see "What the installer actually does" below for exactly
   what it changes. One installer handles every browser you have -- it
   detects which of Firefox/Chrome/Edge/Brave are actually installed and
   only touches those.
5. On the finish page, leave "Launch Firefox now" checked (or open it
   yourself afterward) if you use Firefox. For Chrome/Edge/Brave, no launch
   step is needed -- the extension appears the next time you open the
   browser. Open a YouTube video and click the extension's toolbar icon (it
   may be tucked under the puzzle piece icon; click it, then optionally pin
   the extension).

That's it. No Python install, no separate ffmpeg download, no manual
browser configuration; the installer bundles everything the extension
needs.

Why Firefox has to be closed: it only reads its extension configuration at
startup, so installing (or upgrading) while it's already running would
leave the extension not actually appear until some later restart you might
not think to make. For Chrome/Edge/Brave, closing first (or just restarting
after) is the safest bet too, until/unless you confirm on your own setup
that a running instance picks up the new policy on its own.

### Why the SmartScreen warning

The installer and the bundled program it installs (`host.exe`) aren't
signed with a code-signing certificate (those cost money on an ongoing
basis; this is a personal, free project). Unsigned Windows executables
routinely trigger SmartScreen and occasionally third-party antivirus,
regardless of what they actually do; it's a reputation heuristic, not a
detection of anything specific in this code. If you want to verify the
installer yourself before running it, the full source for everything it
contains is this repository; see "Building from source" below.

### What the installer actually does

Everything happens under a single admin prompt, for every browser it finds
installed:

- Copies the bundled program (a native Python runtime plus yt-dlp plus
  ffmpeg, packaged together so nothing separate needs installing) to
  `Program Files\nickel-tools\`. The same program serves every
  browser -- only how each browser is told to find it differs.
- Registers that program as a native messaging host for each browser it
  detects, at `HKLM\SOFTWARE\Mozilla\NativeMessagingHosts\...` for Firefox,
  and the equivalent `...\Google\Chrome\...`, `...\Microsoft\Edge\...`, and
  `...\BraveSoftware\Brave-Browser\...` keys for the others. This is what
  lets each browser launch it on demand instead of you having to start
  anything by hand.
- **Firefox**: installs the extension via Firefox's enterprise policy
  mechanism (a `distribution\policies.json` file next to `firefox.exe`).
  The extension is signed by Mozilla (through their unlisted/
  self-distribution channel, not a public Add-ons store listing), since
  regular release Firefox refuses to install an unsigned extension even via
  this mechanism; see "Why isn't the extension in an official store" below.
  If Firefox already has a `distribution\policies.json` (uncommon, usually
  only on managed/enterprise machines), the installer leaves it alone
  rather than risk overwriting it, and shows you the few lines to add by
  hand instead.
- **Chrome/Edge/Brave**: installs the extension via each browser's own
  `ExtensionInstallForcelist` enterprise policy, pointed at a small
  self-hosted update manifest (published alongside each GitHub release)
  rather than a store listing; see "Why isn't the extension in an official
  store" below. If that policy key already has unrelated entries from other
  software, the installer only ever adds its own entry alongside them, and
  removes only that one entry on uninstall.

Uninstalling (via Windows Settings, like any other program) reverses all of
the above, for whichever browsers were touched at install time.

### Why isn't the extension in an official store

**Firefox**: it *is* signed by Mozilla, just not publicly listed. Getting an
unlisted, self-distributed signed copy is a quick one-time setup (a free
Mozilla add-on developer account and API credentials) repeated for every
release; a full public listing adds a review/discovery process on top of
that, which isn't needed for a tool distributed via its own GitHub
releases. The enterprise policy install above is a real Firefox feature for
installing a signed-but-unlisted extension outside the store, not a
workaround; what it cannot do is skip signing entirely -- regular release
Firefox enforces that regardless of installation method.

**Chrome/Edge/Brave**: unlike Firefox, Chromium has no unlisted-but-signed
middle ground -- an extension is either in the Chrome Web Store (with its
own review process and a one-time developer fee) or self-hosted via
enterprise policy, which is what this installer does instead. The
extension is still cryptographically signed (with a private key held only
by the project maintainer), just verified via the self-hosted update
manifest rather than a store's signature.

## Using it

Open a page with video or audio, click the toolbar icon and pick **Video**
(MP4, with resolution) or **Audio**, each showing an estimated file size, and
click Download. Not every site has both: an audio-only page (a podcast, a
SoundCloud track) won't have any video resolutions, for instance. Video has an
**Include audio** switch (on by default); switch it off to save a silent video.

Dedicated **Instagram** and **TikTok** tabs download individual posts/reels
and TikTok videos. Instagram offers the same resolution and include-audio
choices as the YouTube video view. TikTok offers resolution and a watermark
toggle (watermark removal depends on what the site extractor provides).

**Clip** cuts a snippet out of the video. Drag the two handles on the
timeline (or type the Start / End times, e.g. `1:02.5`); it starts at the point
the video is currently playing (0:00 if that can't be read) and runs 10 seconds.
The Start / End boxes also take operands that move the current value:
`+1000` / `-250` add or subtract centiseconds (`+1000` is 10 s), `+10s` seconds,
`+500ms` milliseconds, `+1:30` minutes:seconds. This works for the X GIF trim
boxes too. Pick the resolution (sizes shown are for the clip, not the whole
video) and MP4, MKV or WebM; **Include audio** works here too. Only the chosen
part is downloaded, then re-encoded so the cut is frame-accurate (H.264 + AAC,
or VP9 + Opus for WebM), so a clip takes a little longer than its length would
suggest, and the preferred-codec row is hidden. It needs the current native host
(older hosts show the tab disabled) and a video whose length is known; sites
that serve segmented streams yt-dlp can't hand to ffmpeg are told to download
the whole video instead.

**Audio** has its own music-style layout: a "now playing" card (cover, title,
artist, album, year), a grid of formats (MP3, M4A, Opus, OGG, FLAC, ALAC, WAV;
formats the bundled ffmpeg can't encode are hidden) and a bitrate picker for
the lossy ones. Title, artist, album, date, genre, track number, the video's
link and the thumbnail as cover art are filled in **automatically** (an
"Artist - Title" video title is split, and "(Official Video)" style noise is
dropped). Turn on **Edit metadata before downloading** to change any field or
replace/remove the cover; **Square cover** crops 16:9 thumbnails to a square,
and **Embed tags & cover art** switches tagging off. Track metadata is
cross-checked against a public music catalog, with the song title used as the
album fallback when no album is found. The **Integrate lyrics** switch is
available but off by default. Lyrics are accepted only when LRCLIB's track
duration is within five seconds of the video's runtime; otherwise the finished
download shows **no suitable lyrics found**.

The filename box is pre-filled with the video's own title as gray
placeholder text; type over it to save under a different name.

Progress shows in the popup. If you close it, the toolbar icon keeps showing
the export: a badge with the percentage (alternating with `+N` while N more
downloads wait in the queue, then a check or `!`), with the title and the
queue length in the icon's tooltip. You also get
a desktop notification when it starts and when it finishes or fails, since a
background script tracks the job independently. Click a finished-download
notification to open its folder in Explorer with the file selected.

Downloads run **one at a time**. Click Download again (on any tab, or from
another browser tab) while one is running and the new one joins a queue; the
button then reads **Queue MP4** (or the chosen format) and its hint says how
many downloads are ahead. A collapsible **Downloads** panel above the button
shows what is running and waiting, each with a progress bar, and opens by
itself when a download starts. A running download has **Pause / Resume** and
**Cancel** buttons (Cancel needs a second click and deletes the partial file);
waiting items have a remove button. Repeating an identical download that is
already queued or running is ignored.

Pause and cancel are handled by the native host (the `controlJob` message): the
popup asks the background script, which writes a small control file
(`%LOCALAPPDATA%\nickel-tools\jobs\<id>.ctl`) that the process running the
download checks at every progress report. Going through a file means it also
works after Chrome restarts its service worker and reconnects to a new host
process. Notes:

- Only the download stage can be paused (the network read blocks until resumed).
  A conversion, merge or card render in progress can be cancelled, not paused;
  a cancel that arrives while yt-dlp is merging takes effect when the merge
  ends, or the file is simply kept if it was already done.
- A paused download keeps the queue slot (the next one doesn't start) and is
  cancelled automatically after an hour. A very long pause can also make the
  server drop the connection, in which case the download fails and must be
  restarted.
- Cancelling a Web download keeps files already saved earlier in the same job;
  only the half-written one is removed.
- While the browser retries blocked Web files (see below) a download can only
  be cancelled, not paused.

Web files a site refuses to the native host (HTTP 401/403 from hotlink
protection, bot checks or cookie-only CDNs, or any other non-local failure)
are first retried without a Referer, then downloaded by the browser itself
through the `downloads` API (the same request as right-click > Save as, with
your cookies). The browser saves each one to its own download folder; the host
(`importFile`) then moves it into your Web save location and converts it like
any other download, and the entry is removed from the browser's download list.
Embedded players (YouTube, Vimeo, ...) still go through yt-dlp only.
- Needs the updated native host; an older one never answers `controlJob`, and
  the panel then says the host needs reinstalling.

By default the finished file lands in `Downloads
ickel-tools\` in
your user folder. Click the gear icon in the popup to set a different
default location -- click **Browse...** to pick a folder instead of typing a
path. This opens the normal Windows folder dialog (shown by the native host,
since a web page can't see the filesystem; use its **Make New Folder** button
to create one). The popup may close while the dialog has focus; the
background script finishes the job. The YouTube,
Twitter and Web tabs each have their own location; until you set one for
Twitter or Web it simply uses the YouTube one. To save just one download
somewhere else without changing any default, click the small folder icon
next to the Download button instead. Requires native host 0.8.0 or newer
(reinstall nickel.tools to update it); with an older host you can still type
a path into the browser's path box and confirm it.

### Settings

The gear icon opens the settings. Each category (Save locations, YouTube, Notifications & badge, Appearance & startup, X account, History, Maintenance) is a dropdown: click its heading to expand or collapse it, or use the **Expand all / Collapse all** button at the top.

- **Save locations** per tab, each with Browse and Open buttons. Browsing or typing a path (Enter or leaving the field) saves it right away; there is no Save button.
- **YouTube**: default video format (MP4, MKV or WebM). The same choice is on
  the YouTube tab as **Format**; WebM only offers VP9/AV1 and falls back to
  MP4 when the video has neither.
- **Notifications & badge**: progress on the toolbar icon, notify on start,
  finish and failure, and show the finished file in its folder.
- **Appearance & startup**: theme (System, Light or Dark), the popup font
  (System default, Easy to read, Serif or Monospace), which tab opens
  first, and whether your last-used options are remembered.
- **X account**: use your x.com login for sensitive or protected tweets.
- **History**: the last 20 downloads (5 shown, **Show all** for the rest) with
  source, format and time. Per entry: show in folder, open the source page
  (not available for entries saved by older versions) and remove; plus a
  clear button. Below it, the **System log**: the last 200 errors, warnings
  and browser-retry steps (5 shown) with their full detail (code, hint, page,
  URL, raw message or stack). Click one to expand it; **Copy** copies the whole
  log, **Host log** shows `%LOCALAPPDATA%
ickel-tools\host.log` (the native
  host's own log with full tracebacks), **Clear** empties it.
- **Maintenance**: extension, host and yt-dlp versions, and a reset button.

If a file with the resulting name already exists (re-downloading the same
video, or two videos ending up with the same name), the saved file gets
" (2)", " (3)", and so on appended, the same way a browser's own download
manager avoids overwriting.

Click the sun/moon icon to switch between light and dark mode; your choice
is remembered.

### The Twitter tab

The popup has two tabs, **YouTube** (everything above) and **Twitter**. On a
tweet link (`x.com/<user>/status/<id>`) it opens on the Twitter tab by
itself; you can switch tabs by hand at any time. A tweet with several media
items shows a thumbnail strip to pick which one to download.

- **Media only** saves the tweet's own file: the video as MP4 (pick a
  resolution; sizes X doesn't serve, such as 480p, are downscaled with ffmpeg
  and marked "scaled"; an **Include audio** switch, on by default, can drop the sound), a photo at Original, Large, Medium or Small size, saved as **PNG (default), JPG, WebP or GIF** (Image format row; transparency is flattened onto white for JPG), or a
  video/GIF **converted to a GIF**. For GIF you can set the frame rate, speed, resolution (width),
  and an optional clip: switch on **Trim clip** to choose start/end points
  with the timeline handles or the time boxes (leave it off to convert the whole
  video). A looping preview plays the chosen clip, and the card shows the
  estimated GIF size and length. The default frame rate is 30 fps.
- **Tweet card** renders the tweet like a card: profile picture, name, @handle,
  and (each with its own checkbox) the tweet text, date/time and verified
  badge, in a **light or dark card theme** (independent of the popup's
  theme). A video or GIF tweet becomes an MP4 with the card around the
  video; a photo tweet becomes a PNG (up to four photos in a grid). The
  **Resolution** row renders the card at 1x, 2x (default) or 3x width (video
  cards stop at 2x).

A **quote post** (a tweet that embeds another tweet) is rendered the way X
shows it: the quoting tweet, then the quoted tweet in a bordered box with its
own avatar, name, date, text and media (a **Quote** checkbox turns that off).
The quoted post is also previewed in Media only mode, above the picture. The
quoted post's media also appears in the thumbnail strip, marked **QT**, and
can be downloaded or turned into a GIF like any other. Whichever video you
select plays in its own spot in the card, and the other post's media is shown
as a still. A plain *repost* has no link of its own (copying its link gives
the original post's URL), so a copied repost link produces the card of the
original post.

The card's **Translate** row picks a language (Off by default). The tweet text,
and the quoted post's text, are machine-translated into it (the source language
is detected automatically) and the card shows a "Translated from Russian"
line above each translated text, like X does. Text already in the chosen
language is left alone. @handles are never translated. Translation sends the tweet text to Google Translate's
public web endpoint through the native host, and needs an internet connection;
if it fails the card keeps the original text. Translation needs the updated
native host (reinstall after updating).

Sensitive or protected tweets need a logged-in account. With **Use my x.com
login** on (settings, on by default) the extension reads your browser's
x.com cookies and hands them to the local program for that one request,
nothing else; turn it off to never do that, at the cost of those tweets
failing with `E_AUTH_REQUIRED`.

When something fails, the popup and the notification show a short code and
a plain-language reason with a hint, e.g. `E_EXTRACTOR_BROKEN` (yt-dlp
probably outdated; the settings panel shows the bundled yt-dlp version and
age), `E_AUTH_REQUIRED`, `E_NOT_FOUND`, `E_NO_MEDIA`, `E_FORMAT` (different
format than expected), `E_RATE_LIMITED`, `E_NETWORK`, `E_FFMPEG_FAILED`.
The raw error is under "Details". The full list is in
`backend/errors.py`.

## Notes and limitations

- Any site yt-dlp supports is attempted; only YouTube has actually been
  tested, though. A page yt-dlp doesn't recognize shows an "Unsupported
  URL" style error rather than pretending to work.
- Playlist URLs aren't supported yet: a `watch?...&list=...`-style link
  downloads just that one video, and a bare playlist link is rejected with
  a message rather than silently doing the wrong thing. This applies on
  every site, not just YouTube.
- Chrome/Edge/Brave update the extension itself automatically (the same
  mechanism any enterprise-managed extension uses); the native host program
  behind it still needs the installer re-run for a new version, same as
  Firefox. Firefox has no auto-update for either part -- a new release
  means downloading and running the new installer, which upgrades
  everything in place.
- Respect copyright and each site's Terms of Service when downloading; this
  tool doesn't grant any rights to content you don't already have.

## Licensing note on the bundled ffmpeg

The installer bundles an ffmpeg build sourced from
[BtbN/FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds), configured for
LGPL rather than GPL licensing, so redistributing it doesn't carry GPL's
source-offer obligations. See `native-host/vendor/README.md` for the exact
version and build configuration used. yt-dlp itself is a separate pip
dependency (Unlicense, same as this repository), not vendored here; see the
top-level `LICENSE` file for this repository's own code.

## Uninstalling

Uninstall "nickel.tools" from Windows Settings > Apps, same as any
other program. This removes the installed files, every native messaging
registry entry it created, the Firefox policy entry, and the
`ExtensionInstallForcelist` entry for each Chromium browser it was
installed into (leaving any unrelated entries in that same policy list
untouched). You may also want to remove the extension from each browser's
own extensions page, though the uninstaller already prevents it from being
reinstalled automatically on next launch.

## Building from source

See `installer/README.md` for building the Windows installer from scratch
(PyInstaller bundling, sourcing ffmpeg, compiling with Inno Setup, packing
and signing the Chromium `.crx`), or `native-host/README.md` for a lighter
local development setup that skips packaging entirely (register the native
host against a plain Python script, reload the unpacked extension via
Firefox's `about:debugging` or Chrome/Edge/Brave's "Load unpacked").
`backend/server.py` is a separate, plain HTTP version of the same
download/convert logic (sharing `backend/core.py` with the native host),
kept around as a faster curl-testable loop while developing; it's not part
of the installed extension's runtime path.
