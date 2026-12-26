# Bitanry Budget

Your budget, at a glance. An app for Even Realities G2 smart glasses that shows what you have left in each spending category.

![Budget screen on the glasses](budget-app/store/screenshot-1-budget.png)

- Set a monthly limit for each category on your phone
- See what's left, with progress bars, on your glasses
- Add expenses with taps and swipes, on your phone, or by talking to Even AI

Your limits and expenses stay in the Even Realities App on your phone. There is no account and no bank connection. Amounts are in Canadian dollars.

## Try it without glasses

You need [Node.js](https://nodejs.org) 20.19 or later.

```sh
git clone https://github.com/Abdullahtariq11/BudgetApp-EvenG2.git
cd BudgetApp-EvenG2/budget-app
npm install
npm run dev
```

In a second terminal, start the glasses simulator:

```sh
cd BudgetApp-EvenG2/budget-app
npm run simulate
```

Set your limits in the simulator's window.

## Run it on your glasses

Keep `npm run dev` running, with your phone and computer on the same Wi-Fi. Then run this with your computer's IP address, and scan the code with the Even Realities App:

```sh
npx evenhub qr --url http://YOUR-IP:5173
```

## Talk to it with Even AI

Even AI can send what you say to your own agent. Here, that agent runs on your computer. It needs no AI model, API key or paid service.

1. Run `npm run dev`. It prints a URL and a token.
2. On your phone, open Even AI > Settings > Agent configuration > Custom agent. Enter a name, the URL and the token, then save.
3. Go back to Agent configuration and tap your new agent to select it.
4. Open the app on your glasses from the QR code above. The version from the Even Hub store can't receive voice expenses.

Then try:

- "How much is left for shopping?"
- "Can I afford 89 dollars of shopping?"
- "Add 12 dollars for lunch"
- "Undo"

If Even AI says it can't do that, your agent isn't selected. If you see "Network error", your phone can't reach your computer.

**Only use this on a Wi-Fi network you trust.** While `npm run dev` is running, other devices on the network can open the app's page and read the category balances it reports. Keep your token private. It's stored in `~/.budget-app-voice`, and deleting that folder creates a new one.

## Code

| File | What it does |
|---|---|
| `budget-app/src/budget.ts` | Amounts, dates, limits and totals |
| `budget-app/src/glasses.ts` | The glasses screen, taps and swipes |
| `budget-app/src/main.ts` | The phone page and saving |
| `budget-app/voice/parse.ts` | Works out what a spoken sentence means |
| `budget-app/voice/server.ts` | Receives messages from Even AI |

More detail is in [budget-app/README.md](budget-app/README.md).

This is an independent project and isn't affiliated with Even Realities. MIT License.
