# Security

- API keys live only in server environment variables (`.env` locally, Vercel project settings in production). They are never sent to the browser, never logged and never included in error messages.
- `.env` is git-ignored. If a key is ever exposed, revoke it in the provider's console and create a new one.
- The AI endpoint validates every request (message count, length, roles), applies a per-client rate limit and returns generic errors.
- `vercel.json` sets a strict Content-Security-Policy, HSTS and other protective headers. The page loads no third-party scripts.
- Report a vulnerability by opening a private security advisory on the GitHub repository.
