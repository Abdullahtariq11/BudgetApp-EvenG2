# Development notes

For what the app does, setup and voice, see the [main README](../README.md).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app and the voice server on port 5173 |
| `npm run simulate` | Opens the glasses simulator (run `npm run dev` first) |
| `npm run build` | Checks types and builds to `dist/` |
| `npm run pack` | Builds, then creates `budget-app.ehpk` for Even Hub |

## Data

- Limits and expenses are saved with the Even Hub SDK's storage. Opened in a normal browser, the phone page uses that browser's storage instead, so the two don't share data.
- Limits belong to a month. A month without its own limits uses the most recent earlier ones.
- The glasses always show the current month. The phone can open past months.
- Data from version 0.1, which had one total per month, is converted on first launch. Expenses carry over, and limits need to be set again.

## Glasses display

- The screen is 576 x 288 pixels in one colour. Text is sent as text, and the progress bars are sent as two small images.
- Only the parts that changed are sent. Messages go one at a time, time out after 8 seconds and are retried.
- The glasses create a page only once per launch. If the phone reloads the app, it replaces the existing page.
- The simulator doesn't match the hardware exactly, so test on real glasses before releasing.

## Voice

- `voice/server.ts` is a Vite plugin that runs only with `npm run dev`. It isn't in the store package.
- It accepts OpenAI-style requests at `/v1/chat/completions`, protected by a token.
- `voice/parse.ts` uses keywords and rules, not an AI model. Add words to `keywords` to teach it new ones.

## Release

1. Raise `version` in `app.json` and `package.json`.
2. Run `npm run pack`.
3. Upload `budget-app.ehpk` at [hub.evenrealities.com](https://hub.evenrealities.com), promote it to Beta and test it on glasses.
4. Submit it for review. The store text and images are in `store/`.
