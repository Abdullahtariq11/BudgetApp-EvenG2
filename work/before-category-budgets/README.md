# Budget App for Even G2

Set a monthly limit and record expenses in the phone interface. The glasses show the current month's balance, spending gauge, and six category totals. Double-tap on the glasses to open the system exit confirmation.

## Run locally

```sh
cd budget-app
npm install
npm run dev
```

Open the Vite URL in a browser to use the phone interface by itself. For the glasses display, run `npm run simulate` in a second terminal. The simulator uses its own WebView, so enter test expenses in that window to see them on the simulated glasses.

For a paired G2, run `npx evenhub qr --url http://<your-lan-ip>:5173` and scan the QR in the Even Realities App's developer preview. Open the plugin in the phone app to manage the budget and expenses.

Budgets are in CAD and set separately for each month. The phone's month picker opens past budgets and expenses. The glasses always show the current month. Data is saved locally through the Even Hub SDK when running in Even Hub and through browser storage in standalone preview. Browser and Even Hub records are separate.

## Build and package

```sh
npm run build
npm run pack
```

The package command creates `out.ehpk` for local/private distribution. `src/budget.ts` owns amounts, dates and totals, `src/main.ts` drives the phone UI and persistence, and `src/glasses.ts` handles the G2 display.
