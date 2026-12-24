<img src="static/icons/128.png" width="64" alt="">

# Calm Chat: readable chat for Twitch and Kick

[![Test](https://github.com/creyz3e/twitch-kick-calm-chat/actions/workflows/test.yml/badge.svg)](https://github.com/creyz3e/twitch-kick-calm-chat/actions/workflows/test.yml)

A free, open source browser extension that makes Twitch and Kick chat readable. It stops animated emotes, slows down fast chat, folds repeated spam into one line, and lets you choose the font, size and colours.

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/calm-chat-readable-chat-f/gkjgahmigjbjbfbpajfannaaofcobfak)**

![The same made-up chat side by side. Without Calm Chat, messages rush past with moving emotes. With it, repeats become one line with a count and emotes stay still.](docs/demo.gif)

<sub>Recorded with simulated chat. Every name and message is made up.</sub>

## Who it is for

- Anyone who finds a busy chat impossible to read
- People who are sensitive to flashing or constant motion
- People with dyslexia or low vision
- Screen reader users who want names and messages without the clutter

## What it does

| | |
|---|---|
| **Still emotes** | Shows the first frame, and plays an emote when you point at it. You can also show emote names as text. |
| **A steady pace** | You pick the speed, from one message every two seconds to no limit. If chat gets more than about 8 seconds ahead, the oldest waiting messages are skipped and counted at the bottom. |
| **Folded spam** | "LETS GOOO", "lets gooooo" and the next 40 like it become one line with a count. |
| **Clear text** | Atkinson Hyperlegible or OpenDyslexic, 12 to 32 px, with light, dark and high contrast themes. Hard-to-read name colours are adjusted for contrast. |
| **Live preview** | The settings popup shows a sample chat that changes as you adjust things. |
| **Highlights** | Messages with your name or chosen words are marked, and never folded or skipped. The streamer's messages are not skipped either. |
| **Keyboard and screen readers** | Move through messages with the arrow keys. New messages can be read aloud, at the pace you set. |

Press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd> to switch to the original chat and back, or use the button in the corner of the chat.

## Install

Works in Chrome, Edge, Brave and other Chromium browsers, version 123 or later.

**[Add Calm Chat from the Chrome Web Store](https://chromewebstore.google.com/detail/calm-chat-readable-chat-f/gkjgahmigjbjbfbpajfannaaofcobfak)**, then open any live channel on Twitch or Kick. Updates arrive on their own.

<details>
<summary>Install the newest version by hand</summary>

The store can be a little behind, because Google reviews each update.

1. Download [calm-chat.zip](https://github.com/creyz3e/twitch-kick-calm-chat/releases/latest/download/calm-chat.zip) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the `calm-chat` folder.

</details>

To build it yourself, run `npm install` and `npm run build`, then load the `dist` folder instead.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/settings-dark.png">
  <img src="docs/settings-light.png" width="360" alt="The settings popup: a live sample chat at the top, then controls for emotes, speed, font, theme, text size, badges and highlighted words, and a credit to Crey at the bottom">
</picture>

## Privacy

Calm Chat reads the chat that is already on your page. It has no server, no account and no tracking, and it asks for one permission, `storage`, to remember your settings. Read the [privacy policy](PRIVACY.md).

## Known limits

- Replying from a message is only possible in the original chat for now. Typing new messages works as usual.
- Chat replay on past broadcasts is not covered yet.
- Twitch and Kick change their pages now and then, which can break the extension. Please open an issue if chat looks wrong.
- 7TV support is written from its source code and has not been tried with 7TV installed.

## How it works

The site's own chat list keeps running, hidden, underneath. Calm Chat watches it and draws its own copy.

| File | Job |
|---|---|
| `src/sites.ts` | Everything specific to Twitch or Kick. If a site changes, look here first. |
| `src/feed.ts` | Works out which rows are new, edited or deleted by a moderator. |
| `src/engine.ts` | Pace, folding and skipping. No page code, so it is easy to test. |
| `src/view.ts` | Draws the chat. |

```sh
npm run watch      # rebuild on change
npm test           # unit tests
npm run test:e2e   # loads the extension in Chromium against mock Twitch and Kick pages
```

The end-to-end tests need Chromium. Install it once with `npx playwright install chromium`.

## License

[MIT](LICENSE). The bundled fonts are under the SIL Open Font License, and their license files ship in `dist/fonts`.

Made by [Crey](https://github.com/creyz3e). Calm Chat is not affiliated with Twitch or Kick.
