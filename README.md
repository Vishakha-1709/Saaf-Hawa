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
Set `PROVIDER=groq|gemini|anthropic` if you add more than one key.

## Notes
- Location and microphone need https or localhost. Voice needs Chrome or Edge.
- Free tiers have rate limits; when exceeded the page falls back to built-in tips.
- The rate limit in api/chat.js is best-effort per server instance.
