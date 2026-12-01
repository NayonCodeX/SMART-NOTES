# 📝 Smart Notes

**Smart Notes** is a free, offline-first notes app by [Nayon Ahamed — NayonCodeX](https://github.com/NayonCodeX).
Write notes, make to-do checklists, record voice notes, set reminders — all on your device, no account needed.

> স্মার্ট নোটস — অফলাইনে চলে, আপনার নোট আপনার ডিভাইসেই থাকে। কোনো অ্যাকাউন্ট লাগে না।

## ⬇️ Download

**[⬇️ Download Smart Notes (ZIP)](https://github.com/NayonCodeX/SMART-NOTES/archive/refs/heads/main.zip)** — one click, the whole app downloads as a ZIP file. Unzip it and double-click `index.html`.

Or on GitHub: click the green **Code** button → **Download ZIP**.

**🌐 Use it online (no download needed):** https://nayoncodex.github.io/SMART-NOTES/

## ✨ Features

- **Notes** — create, edit and delete notes
- **Pin & Favourite** — keep important notes on top
- **Archive** — hide notes without deleting them
- **Search** — instant search across titles, text and tags
- **Categories & Tags** — Personal, Work, Study, Shopping, Ideas + custom tags
- **Colour labels** — yellow, green, blue, pink, purple
- **✅ To-do checklists** — checkboxes inside any note
- **⏰ Reminders** — date/time reminder per note (browser notification when allowed)
- **🎙 Voice notes** — record audio with your microphone, play it back, saved with the note
- **🎤 Voice-to-text dictation** — speak and your words become text (Web Speech API, Chrome supported; clear message where not supported)
- **🌙 Dark / Light mode**
- **📴 Works offline** — notes saved in IndexedDB (localStorage fallback), PWA manifest + service worker, installable on phone and desktop
- **⬇ Export / ⬆ Import** — backup and restore all notes as JSON
- **↗ Share** — share a note via the system share sheet or copy it
- **📱 Mobile-first, responsive** — designed for phones first, works on desktop too
- **🌐 Bangla + English** — UI text in both languages where sensible

## 🚀 How to use (download & run)

Anyone can download and use it — no build step, no install, no server:

1. **Download:** Click the green **Code** button on GitHub → **Download ZIP**, unzip it.
   Or clone it:
   ```bash
   git clone https://github.com/NayonCodeX/SMART-NOTES.git
   cd SMART-NOTES
   ```
2. **Open:** Double-click `index.html` — the app opens in your browser.
3. **Install (optional):** In Chrome/Edge on Android or desktop, use the **Install** button in the app (or the browser's "Install app" menu) to add it to your home screen. It then works offline.
4. **Use:** Tap **＋ New Note**, write, add checklists, record a voice note, set a reminder — everything is saved automatically on your device.

> **Live app:** https://nayoncodex.github.io/SMART-NOTES/ — the app runs directly in your browser via GitHub Pages, no download needed.

## 🗂 Files

| File | What it does |
|---|---|
| `index.html` | App UI + SEO meta / Open Graph tags |
| `styles.css` | Mobile-first design, dark/light theme |
| `app.js` | All logic: notes, checklists, voice, reminders, offline storage |
| `manifest.json` | PWA manifest (installable) |
| `sw.js` | Service worker (offline cache) |
| `icon.svg` | App icon |
| `sitemap.xml` / `robots.txt` | Search-engine discoverability |

## 🔒 Privacy

Your notes, voice recordings and reminders are stored **only on your device** (IndexedDB / localStorage). Nothing is uploaded to any server. Export JSON only when you choose to.

## 🛠 Built with

Plain HTML, CSS and JavaScript — no framework, no build step, no dependencies.

## 👤 Author

**Nayon Ahamed — NayonCodeX**
- GitHub: https://github.com/NayonCodeX
- Email: treadingnayon@gmail.com
- Company: NayonCodeX Technologies, Bangladesh

## 📄 License

Free to use and share. See the app for details.
