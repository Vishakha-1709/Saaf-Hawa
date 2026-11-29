# Saaf Hawa

Live air quality + atmosphere assistant you can talk to. Files:

- `index.html`: the whole app
- `api/chat.js`: backend that calls an AI (Groq or Gemini are free; Claude optional)
- `dev-server.js`: tiny local server for testing (not used on Vercel)

## Test locally in VS Code (free)

1. Install Node.js LTS (nodejs.org). Needs Node 20.6 or newer.
2. Get a FREE key: Groq (console.groq.com -> API Keys) or Google Gemini (aistudio.google.com -> Get API key).
3. Copy `.env.example` to a new file named `.env` and paste the key after the matching name, e.g. `GROQ_API_KEY=gsk_...`
4. In the VS Code terminal: `npm run dev`
5. Open http://localhost:3000 . Check http://localhost:3000/api/chat shows `{"ai":true,...}`.

## Deploy on Vercel

1. Push to GitHub (never commit `.env`; it is in .gitignore).
2. vercel.com -> Add New -> Project -> import the repo -> Deploy.
3. Project -> Settings -> Environment Variables: add the same key (e.g. `GROQ_API_KEY`). Redeploy.

## Model names

Free-model names change often. If you see "AI service error", set an override in `.env` / Vercel:

- `GROQ_MODEL` (default openai/gpt-oss-120b)
- `GEMINI_MODEL` (default gemini-flash-latest)
  You can add several keys (for example Groq AND Gemini). If one is busy or fails, the next is tried automatically. Set `PROVIDER=groq|gemini|anthropic` to choose which goes first.

## Notes

- Location and microphone need https or localhost. Voice needs Chrome or Edge.
- Free tiers have rate limits; when exceeded the page falls back to built-in tips.
- The rate limit in api/chat.js is best-effort per server instance.

## Project layout

| Path                          | Purpose                                                                                         |
| ----------------------------- | ----------------------------------------------------------------------------------------------- |
| `index.html`, `css/style.css` | Page shell and styles (skip link, ARIA tabs, live regions, focus styles, reduced motion)        |
| `js/core.js`                  | Shared helpers, language lookup, state and scenario maths                                       |
| `js/live.js`                  | Live air quality and weather, city search, presets                                              |
| `js/content.js`               | Today, Indoor, Swaps and What-if tabs                                                           |
| `js/community.js`             | Pledges, pollution reports, school toolkit                                                      |
| `js/render.js`                | Hero banner, form wiring, tab keyboard navigation                                               |
| `js/translate.js`             | Automatic AI translation of detail text, label linking for accessibility                        |
| `js/chat.js`                  | AI chat, voice input and the hands-free voice assistant                                         |
| `js/app.js`                   | Start-up, runs last                                                                             |
| `js/i18n.js`                  | All interface text in six languages                                                             |
| `lib/airquality.js`           | AQI, exposure and dispersion maths shared by the page, the API and the tests                    |
| `api/chat.js`                 | Serverless AI proxy (Groq, Gemini, Claude) with live-data tool, rate limit and language control |
| `vercel.json`                 | Security headers and Content-Security-Policy                                                    |

## Language behaviour

Every AI request carries the chosen language and the server tells the model to answer only in it. Detail tips and built-in answers are translated automatically and cached on the device. If the AI is not connected, the page says so in your language.

## Quality checks

```
npm install
npm run check        # lint + formatting + all tests
npm run test:coverage
```

50 tests cover the AQI maths, the API handler and all three providers' tool-calling loops, translation completeness, the dev server's file whitelist, and the page itself, including an automatic accessibility audit (axe-core) of every tab in English and Tamil. CI runs lint, formatting, coverage and `npm audit` on every push.

Design and security rules are enforced by tests too: colour contrast (WCAG AA), no inline styles (so the Content-Security-Policy can forbid them), a strict CSP, and no key-like strings in source.
