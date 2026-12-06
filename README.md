<div align="center">

# 📝 Smart Notes

**A free, offline-first notes app — notes, to-dos, voice notes & reminders, all on your device.**

[![Version](https://img.shields.io/badge/version-v1.1.0-blue)](https://github.com/NayonCodeX/SMART-NOTES/releases/tag/v1.1.0)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![PWA](https://img.shields.io/badge/PWA-installable-purple)](https://nayoncodex.github.io/SMART-NOTES/)
[![Platform](https://img.shields.io/badge/platform-Web-lightgrey)](https://nayoncodex.github.io/SMART-NOTES/)

[🌐 **Live Demo**](https://nayoncodex.github.io/SMART-NOTES/) &nbsp;·&nbsp; [⬇️ **Download Smart Notes (ZIP)**](https://github.com/NayonCodeX/SMART-NOTES/archive/refs/heads/main.zip)

![Smart Notes preview](og-image.png)

</div>

> স্মার্ট নোটস — অফলাইনে চলে, আপনার নোট আপনার ডিভাইসেই থাকে। কোনো অ্যাকাউন্ট লাগে না।

Write notes, make to-do checklists, record voice notes, set reminders — all on your device, no account needed. Clean, simple design with voice-add: tap the mic and speak your note.

## ✨ Features

- **Notes** — create, edit and delete notes
- **Pin & Favourite** — keep important notes on top
- **Archive** — hide notes without deleting them
- **Search** — instant search across titles, text, tags and to-dos
- **Categories & Tags** — Personal, Work, Study, Shopping, Ideas + custom tags
- **Colour labels** — yellow, green, blue, pink, purple
- **✅ To-do checklists** — checkboxes inside any note
- **⏰ Reminders** — date/time reminder per note (browser notification when allowed)
- **🎙 Voice notes** — record audio with your microphone, play it back, saved with the note
- **🎤 Voice-to-text dictation** — speak and your words become text (Web Speech API, Chrome supported; clear message where not supported)
- **📊 Note stats** — live note count and total word count on the home screen, word & character count while writing
- **🌙 Dark / Light mode** — follows your system theme until you choose
- **📴 Works offline** — notes saved in IndexedDB (localStorage fallback), PWA manifest + service worker, installable on phone and desktop
- **⬇ Export / ⬆ Import** — backup and restore all notes as JSON
- **↗ Share** — share a note via the system share sheet or copy it
- **📱 Mobile-first, responsive** — designed for phones first, works on desktop too
- **🌐 Bangla + English** — UI text in both languages where sensible

## 📸 Preview

The banner above is the app's preview image. The best way to see Smart Notes is the **[live demo](https://nayoncodex.github.io/SMART-NOTES/)** — it runs entirely in your browser, no download needed.

## 🚀 Install & Use

No build step, no install, no server — anyone can download and use it:

1. **Download:** click the green **Code** button on GitHub → **Download ZIP** (or use the [direct ZIP link](https://github.com/NayonCodeX/SMART-NOTES/archive/refs/heads/main.zip)), then unzip it.
   Or clone it:
   ```bash
   git clone https://github.com/NayonCodeX/SMART-NOTES.git
   cd SMART-NOTES
   ```
2. **Open:** double-click `index.html` — the app opens in your browser.
3. **Install on your phone (optional):** in Chrome/Edge on Android or desktop, use the **Install** button in the app (or the browser's "Install app" menu) to add it to your home screen. It then works offline.
4. **Use:** tap **＋ New Note**, write, add checklists, record a voice note, set a reminder — everything is saved automatically on your device.

## 🗂 Files

| File | What it does |
|---|---|
| `index.html` | App UI + SEO meta / Open Graph tags |
| `styles.css` | Mobile-first design, dark/light theme |
| `app.js` | All logic: notes, checklists, voice, reminders, offline storage |
| `manifest.json` | PWA manifest (installable) |
| `sw.js` | Service worker (offline cache) |
| `icon.svg` / `icon-180.png` / `icon-192.png` / `icon-512.png` | App icons |
| `og-image.png` | Preview / social-sharing image |
| `sitemap.xml` / `robots.txt` | Search-engine discoverability |
| `LICENSE` | MIT License |

## 🔒 Privacy

Your notes, voice recordings and reminders are stored **only on your device** (IndexedDB / localStorage). Nothing is uploaded to any server. Export JSON only when you choose to.

## 🛠 Built with

Plain HTML, CSS and JavaScript — no framework, no build step, no dependencies.

## 👤 Credit

<div align="center">

**Made by Nayon Ahamed · NayonCodeX**

[GitHub](https://github.com/NayonCodeX) · [Facebook](https://facebook.com/NayonAhamedOfficial)

</div>

## 📄 License

Free to use and share under the **MIT License** — see [LICENSE](LICENSE).
