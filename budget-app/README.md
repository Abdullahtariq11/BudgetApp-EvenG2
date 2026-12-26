# Bitanry Budget for Even G2

Set a monthly limit per category and record expenses in the phone interface. The glasses show what is left in each category with a progress bar, plus the month's total. You can add expenses on the phone or on the glasses. Double-tap the glasses dashboard to open the system exit confirmation.

## Add an expense on the glasses

1. Tap to start, swipe to a category, then tap.
2. Swipe up or down to get close to the amount, in jumps like $10, $15, $20, then tap.
3. Swipe to set the exact amount, $1 at a time, then tap to save.

Double-tap goes back a step. Glasses expenses are whole dollars dated today; edit the cents, date or note on the phone.

## Add an expense by voice with Even AI

`npm run dev` also starts a small voice server on your Mac and prints a URL and token. In the Even App, go to Even AI > Settings > Agent configuration > Custom agent, enter both, save, then tap the agent to select it. Open Bitanry Budget once so it can report your balances.

Then ask Even AI things like "add 12 dollars for lunch", "can I afford 89 dollars of shopping", "how much is left for dining" or "undo".

Your phone and Mac must be on the same Wi-Fi, with the Mac awake. Use this on a network you trust. The token and voice history are in `~/.budget-app-voice`; delete that folder to get a new token. While this agent is selected it answers everything you ask Even AI, so switch back in the same menu for normal questions. `voice/parse.ts` decides what each sentence means, without an AI model or API key.

## Run locally

```sh
cd budget-app
npm install
npm run dev
```

Open the Vite URL in a browser to use the phone interface by itself. For the glasses display, run `npm run simulate` in a second terminal. The simulator uses its own WebView, so enter test expenses in that window to see them on the simulated glasses.

For a paired G2, run `npx evenhub qr --url http://<your-lan-ip>:5173` and scan the QR in the Even Realities App's developer preview. Open the plugin in the phone app to manage the budget and expenses.

Limits are in CAD. A month without its own limits uses the most recent earlier ones. The phone's month picker opens past budgets and expenses. The glasses always show the current month. Data is saved locally through the Even Hub SDK when running in Even Hub and through browser storage in standalone preview. Browser and Even Hub records are separate.

## Build and package

```sh
npm run build
npm run pack
```

`npm run pack` creates `budget-app.ehpk` to upload at hub.evenrealities.com. Raise `version` in `app.json` for every new upload. The voice server is only for development and isn't in the package. `store/` has the icon, screenshots and listing text. `src/budget.ts` owns amounts, dates and totals, `src/main.ts` drives the phone UI and persistence, and `src/glasses.ts` handles the G2 display.
