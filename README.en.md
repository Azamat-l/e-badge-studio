<h1 align="center">E-badge studio<br>Cheat sheets, photos and videos for Beambox badges</h1>

<p align="center"><a href="README.md">Русский</a> · <strong>English</strong></p>

<p align="center">
  Add text, documents, photos, videos and GIFs to your badge directly from your browser.<br><br>
  <strong><a href="https://azamat-l.github.io/e-badge-studio/">Open E-badge studio ↗</a></strong><br><br>
  <a href="https://azamat-l.github.io/e-badge-studio/guide-en.html">Quick start and FAQ</a> · <a href="#getting-started">Getting started</a> · <a href="#compatibility">Compatibility</a>
</p>

<p align="center">
  <img src="docs/images/nano.png" width="49%" alt="Lime green Nano displaying a pixel heart">
  <img src="docs/images/nikko.png" width="49%" alt="Silver Nikko displaying a pixel art sunset">
</p>

Keep a formula sheet, study notes or a glossary on your badge. Paste text or open a document and the editor will split it into pages that fit the round **360 × 360** display. Send them over Bluetooth and flip through them at your own pace.

## Getting started

1. Open [E-badge studio](https://azamat-l.github.io/e-badge-studio/) in Chrome or Edge.
2. Add text or media and check the preview.
3. Enable Bluetooth on your badge, click the send button and select your device.

**To work offline**, select **Code → Download ZIP**, extract the archive and open `index.html`. On Windows, you can also run `start.cmd`.

![A calculus cheat sheet in the editor and on the round badge display](docs/images/editor-en.png)

## Features

- **Text and documents.** Turn TXT, Markdown, PDF and DOCX files into pages you can advance manually on the badge. Download a single JPEG or a ZIP of all pages.
- **Photos and slideshows.** Crop photos, drag them into the right order and choose how long each slide stays on screen.
- **Videos and GIFs.** Trim a clip to 10 seconds or less and choose the frame rate. The badge receives the animation without audio.
- **Preview.** Check compression and file size, choose a case color and rotate a 3D model of the Nano or Nikko.

Your browser processes files locally. The interface supports 18 languages and remembers your language, theme and case color.

## Compatibility

For direct transfers, try Chrome on Android or Chrome or Edge on a Bluetooth-enabled computer. Safari and Firefox can edit files but do not expose Web Bluetooth by default.

- **iPad and iPhone** — try [beacio](https://apps.apple.com/app/id6761301368) in Safari on iPadOS or iOS 18 or later. Enable the extension in Safari settings and allow access to the editor site.
- **Desktop Firefox** — try [WebBT](https://addons.mozilla.org/firefox/addon/webbt/) with WebBT Server. Save your work before reloading.

These are third-party extensions. Transfers to physical badges through them have not been verified.

Transfers require a browser with Web Bluetooth support and a badge with Bluetooth LE service `01F0`. Animation support depends on the firmware. For a first test, try sending two numbered pages.

If the badge does not report free space, the storage meter counts only files the badge has confirmed receiving in the current session.

---

[Developer on GitHub](https://github.com/Azamat-l) · [Email the developer](mailto:Azamatlepshokov33@gmail.com) · [BadgeUploader protocol](https://github.com/Menrix/BadgeUploader/blob/main/PROTOCOL.md) · [Third-party libraries](vendor/)

E-badge studio is a free, independent project. It is not affiliated with or endorsed by the manufacturer of Beambox devices. All trademarks belong to their respective owners.
