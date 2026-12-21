# YouTube Feed Filter

YouTube Feed Filter is a free, open-source Chrome extension for personalizing YouTube. It helps reduce unwanted recommendations, customize the viewing experience, and manage YouTube watch time.

 ## Download from Mozila Addons now: https://addons.mozilla.org/en-US/firefox/addon/youtube-feed-filter200/ 

## Features

- Filter recommendations by category, keyword, language, Shorts, and watched status.
- Customize video layout, font, text size, and card appearance.
- Use Picture-in-Picture controls on supported videos.
- Block supported video, banner, and network ads.
- Enable performance options and add custom CSS.
- Create profiles and use Focus Mode to temporarily apply a profile.
- Track daily watch time and watched videos.
- Get extension updates, changelog entries, and notifications.

## Install

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome or a Chromium-based browser.
3. Enable **Developer mode**.
4. Select **Load unpacked** and choose the `Chrome` folder containing `manifest.json`.
5. Open YouTube and use the extension icon to configure the extension.

No build step or package installation is required.

## Notifications

Click the bell in the extension popup to open the notification center. Notifications support text and one-time images:

- `type: 1` — text message.
- `type: 2` — image bundled with the extension; provide `imagePath` relative to the extension folder.
- `type: 3` — HTTP/HTTPS image URL; provide `imageUrl`.

Optional `from`, `date` (`YYYY-MM-DD`), and `time` (`HH:mm`) fields identify the sender and display the notification timestamp. Each notification also needs a unique string `id`.

```json
{
  "id": "announcement-001",
  "type": 1,
  "from": "YouTube Feed Filter",
  "date": "2026-12-20",
  "time": "18:13",
  "title": "Welcome",
  "message": "Thanks for using YouTube Feed Filter."
}
```

## Privacy

Settings and watch-time data are stored in browser storage. The extension does not require an account or a separate backend for its core features. Update checks and remote notifications use the project's GitHub repository.

## License

Released under the [MIT License](LICENSE).
