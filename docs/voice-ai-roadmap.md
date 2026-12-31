# Voice and AI audit

Date: 2026-12-31

## What exists today

- Even AI does speech-to-text and text-to-speech. Bitanry Budget does not run its own STT/TTS model.
- `budget-app/voice/server.ts` is a local Vite dev-server plugin exposing an OpenAI-compatible `/v1/chat/completions` endpoint for Even AI custom agents.
- `budget-app/voice/parse.ts` is deterministic local parsing, no AI model, no API key:
  - add expense: amount in digits or words, category keywords, note from keyword
  - afford check: remaining minus amount
  - remaining/status by category or all categories
  - undo last voice expense
  - two-minute draft follow-up when amount or category is missing
- The phone app syncs balances and collects voice entries only in dev/QR mode (`import.meta.env.DEV` in `src/main.ts`). The Even Hub store build cannot receive voice expenses today.
- Data is local-first: budget data stays in Even app local storage on the phone; voice token/history stay in `~/.budget-app-voice` on the user's computer. No account, bank connection, ads, or analytics.
- Constraints: G2 display is glanceable text/bars with tap/swipe/double-tap; category rows are narrow, so days-left belongs once next to the total, not on every row. Voice needs the computer awake, same Wi-Fi, trusted network, and the custom agent selected. While selected, that agent answers everything asked to Even AI.

## Gaps

1. Voice is dev-only. Store users cannot use it, and setup needs a computer, URL, token, same Wi-Fi, and QR build.
2. Parser is keyword-based. It misses new merchants, multi-item sentences, dates other than today, corrections like "no, dining not shopping", split expenses, refunds, and recurring bills.
3. No confirmation step for ambiguous or large voice expenses. Undo exists, but only for voice-added expenses.
4. Balances reported to the voice server are category remaining/limit only. That is good for privacy, but limits summaries: no notes, dates, merchants, or history are available to voice.
5. No per-day pace yet. Days-left helps, but "$42 left, 4 days to go" could also become "$10.50/day pace" on phone/voice, not glasses rows.
6. Security note already in README: on a trusted network only; other LAN devices can open the dev page and read reported category balances while `npm run dev` runs.

## Ranked improvements

| Rank | Idea | Impact | Effort | Privacy / cost / latency |
|---:|---|---|---|---|
| 1 | Days-left + daily pace in voice/phone: "Dining has $42 left, with 4 days to go — about $10.50 a day." | High: answers coffee question directly | Low | Local deterministic, no cost, instant |
| 2 | Voice confirmation for ambiguity/large amounts: "Add $89 to Shopping? Say yes or change category." | High: prevents wrong entries | Low-medium | Local, no cost; one extra turn |
| 3 | Better deterministic parser: merchant aliases learned locally from notes, correction intents, yesterday/date parsing, refund/negative amounts, split "12 lunch and 5 coffee" | High | Medium | Local-first if aliases stay on device; no API cost |
| 4 | Monthly summary generated locally: top category, pace vs month elapsed, categories over, biggest expense, days left | Medium-high | Medium | Local templates, no AI needed; needs history passed to voice or computed on phone |
| 5 | Category suggestion from note/merchant using local history first; only ask when unsure | Medium | Medium | Private if on-device; avoid sending notes out |
| 6 | Optional AI fallback for messy natural language only, with explicit opt-in, redacted/minimal payload, structured JSON output, and local validation before saving | Medium-high for voice quality | High | Sends transcript + maybe category names to provider; API cost per request, latency, privacy policy/store disclosure, key management. Never send full budget history by default |
| 7 | Receipt/photo or bank import AI | Medium | High | High privacy risk, storage, cost; conflicts with current no-bank/no-account positioning |
| 8 | Proactive nudges/anomaly alerts | Medium | High | Needs background execution/notifications Even Hub may not allow; risk of nagging |

## Recommendation

Do not add cloud AI yet. The differentiator is private, local, glanceable. First make voice usable beyond dev if Even Hub allows a hosted/local relay safely, then add pace, confirmation, corrections, and local summaries. If AI is added later, make it optional, off by default, transcript-only, structured-output, locally validated, and clear in store privacy text. A small model is enough for parsing; the app should still compute money math deterministically.
