# Saaf Hawa: deploy on Vercel

Files:
- `index.html`  the whole app (static)
- `api/chat.js` serverless backend that calls Claude (key stays on the server)
- `package.json`

## Deploy (about 5 minutes)
1. Get an API key: console.anthropic.com -> API keys -> Create key. Set a monthly spend limit there.
2. Put these files in a GitHub repo (or use the Vercel CLI: `npm i -g vercel`, then run `vercel` inside this folder).
3. On vercel.com: Add New -> Project -> import the repo -> Deploy.
4. Project -> Settings -> Environment Variables: add `ANTHROPIC_API_KEY` = your key (optional: `ANTHROPIC_MODEL` = `claude-sonnet-5-5` for smarter, slower, pricier answers; default is `claude-haiku-5-5`).
5. Deployments -> Redeploy (env vars only apply to new deployments).
6. Open your site. On the "Talk to the air" tab you should read: "I can also look up live air and weather for any other city."

## Check it works
- Open `https://YOUR-SITE.vercel.app/api/chat` in a browser. You should see `{"ai":true}`. `{"ai":false}` means the key is missing or the app wasn't redeployed.
- Ask: "Compare my city with Mumbai." The assistant should quote live numbers.

## Other cities and location
- Type any city in the search box and pick it from the list.
- "Use my location" needs HTTPS (Vercel gives you that) and the browser's permission. If blocked: lock icon in the address bar -> Site settings -> Location -> Allow.
- Voice needs Chrome or Edge, HTTPS, and microphone permission.

## Before a public launch
The rate limit in api/chat.js is per server instance and best-effort. For heavy public use add Vercel's WAF/rate limiting or Upstash Redis.
