# Bitanry Budget

**Your budget, at a glance.** An app for [Even Realities G2](https://www.evenrealities.com) smart glasses that shows what you have left in each spending category, before you buy.

![Adding a $150 expense on the glasses. Shopping drops from $192 left to $42 left.](docs/add-expense.gif)

[![MIT License](https://img.shields.io/badge/license-MIT-2ea44f)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6)
![Even Hub SDK](https://img.shields.io/badge/Even%20Hub%20SDK-0.0.16-555)

**[Get it on Even Hub](https://hub.evenrealities.com/catalogue/com.abdullahtariq.budgetapp)**, or search for "Bitanry Budget" in Even Hub, inside the Even Realities App. You can also run it from this repo, with or without glasses.

## Features

- **Budgets by category.** Set a monthly limit for groceries, dining, shopping, utilities, transport and other.
- **One glance.** Progress bars and the amount left for every category, on one screen.
- **Add expenses on the glasses.** Tap, swipe to a category, swipe to an amount and save.
- **Check before you spend.** See what you would have left before you save an expense.
- **Manage it on your phone.** Edit, delete, add notes and look back at past months.
- **Ask by voice (optional).** "Can I afford 89 dollars of shopping?" through Even AI and a small server on your own computer.
- **Private.** Your data stays in the Even Realities App on your phone. There is no account, bank connection, ads or analytics.

<img src="docs/phone.png" alt="The phone page, with $600 left in total and a progress bar for each category" width="300">

## Quick start

You don't need glasses to try it. You need [Node.js](https://nodejs.org) 22.13 or later.

```sh
git clone https://github.com/Abdullahtariq11/BudgetApp-EvenG2.git
cd BudgetApp-EvenG2/budget-app
npm install
npm run dev
```

In a second terminal, from the same `budget-app` folder, open the glasses simulator:

```sh
npm run simulate
```

Set your limits in the simulator's phone window, and they appear on the simulated glasses.

## Run it on your glasses

1. Keep `npm run dev` running, with your phone and computer on the same Wi-Fi.
2. Make a QR code with your computer's IP address:

   ```sh
   npx evenhub qr --url http://YOUR-IP:5173
   ```

3. In the Even Realities App, open the **Even Hub** tab and tap **Scan QR** in the developer section at the top right.

If you don't see **Scan QR**, sign in at [hub.evenrealities.com](https://hub.evenrealities.com) with the same account, then close and reopen the app.

### Controls

| Gesture | Main screen | While adding an expense |
|---|---|---|
| Tap | Start adding an expense | Next step, then save |
| Swipe | | Change the category or amount |
| Double-tap | Exit | Go back a step |

## Talk to it with Even AI

Even AI can send what you say to a custom agent. This repo includes one that runs on your computer. It needs no AI model, API key or paid service.

```mermaid
flowchart LR
    You([You speak]) --> AI[Even AI<br/>turns speech into text]
    AI --> Server[Voice server<br/>on your computer]
    Server -->|answer| AI
    Server -->|new expense| App[Bitanry Budget<br/>phone and glasses]
```

### Set it up

1. Run `npm run dev`. It prints a **URL** and a **token**.
2. On your phone, open **Even AI > Settings > Agent configuration > Custom agent**. Enter a name, the URL and the token, then save.
3. Go back to **Agent configuration** and tap your new agent to select it.
4. Open the app from the QR code above and set your limits.

The version from the Even Hub store can't receive voice expenses, so use the one from the QR code.

### What to say

| Say | Example answer |
|---|---|
| "How much is left for shopping?" | Shopping has $42 left, with 4 days to go. |
| "Can I afford 89 dollars of shopping?" | No. Shopping has $42 left, with 4 days to go. You'd be $47 over. |
| "Add 12 dollars for lunch" | Added $12 to Dining. Dining has $53 left, with 4 days to go. |
| "Undo" | Removed $12 from Dining. |

While this agent is selected, it answers everything you ask Even AI. Switch back in the same menu for normal questions.

### Troubleshooting

| Problem | Try this |
|---|---|
| Even AI says it can't do that | Your agent isn't selected. Tap it in **Agent configuration**. |
| "Enter a valid URL" | Copy the whole URL, from `http://` to `/v1/chat/completions`. |
| Connection or network error | Open `http://YOUR-IP:5173/v1/models` in your phone's browser. "Wrong token" means the connection works, so check the token. If the page doesn't load, turn off any VPN and mobile data, use the same Wi-Fi, and allow Node through your computer's firewall. |
| "Open Bitanry Budget once" | Open the app from the QR code and wait a few seconds. |
| Still blocked | Some routers keep devices apart. Connect your computer to your phone's hotspot, restart `npm run dev` and use the new URL. |

### Security

Only run the voice server on a network you trust. While `npm run dev` is running, other devices on the network can open the app's page and read the category balances it reports.

Keep your token private. The token and voice history are stored in `~/.budget-app-voice`. Delete that folder and restart to get a new token.

## How it's built

The app is plain TypeScript with [Vite](https://vite.dev) and the Even Hub SDK. It runs as a web page inside the Even Realities App, which sends text and images to the glasses over Bluetooth.

```
budget-app/
  src/budget.ts     Amounts, dates, limits and totals
  src/glasses.ts    The glasses screen, taps, swipes and reconnecting
  src/main.ts       The phone page and saving
  src/voice.ts      Collects voice expenses during development
  voice/parse.ts    Works out what a spoken sentence means
  voice/server.ts   Receives messages from Even AI
  store/            Icon, screenshots and store text
```

See [budget-app/README.md](budget-app/README.md) for building, packaging and development notes.

## Limitations

- Amounts are in Canadian dollars, and the interface is in English.
- The six categories are fixed.
- Expenses added on the glasses are whole dollars. Set the cents on your phone.
- Voice needs your computer to be on and on the same network.

## Contributing

Bug reports and ideas are welcome in [Issues](https://github.com/Abdullahtariq11/BudgetApp-EvenG2/issues). For a bug, include your phone model, the version at the bottom of the phone page, and what you did just before it happened.

## About

Made by [Abdullah Tariq](https://github.com/Abdullahtariq11) at [Bitanry](https://bitanry.com). I share how I build things like this on [YouTube](https://www.youtube.com/@bitanry).

Released under the [MIT License](LICENSE). This is an independent project and isn't affiliated with Even Realities. It doesn't give financial advice.
