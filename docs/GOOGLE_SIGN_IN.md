# Google sign-in and reliable local startup

## Open the website reliably

Use `RUN_DEMO.cmd` and choose **1**. Keep the original server terminal open. Reopening the launcher will open the existing healthy AccessLearn practice server instead of attempting to open its database a second time. Use one browser origin: `http://127.0.0.1:6810`. Requests to the local `localhost:6810` alias are redirected to that origin. The browser alone cannot serve a website while the local Node server is stopped; after restarting Windows, start the launcher again. Sessions expire after 12 hours, and explicit logout revokes the server session. Clearing browser cookies also requires signing in again.

## Configure Google OAuth (optional)

Email/password accounts remain available even if Google is not configured. A Gemini API key is not a Google OAuth client secret.

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview), choose or create a project, and configure Branding and Audience. If the app is in Testing, add your Google account as a test user.
2. Open **Clients**, choose **Create client**, and select **Web application**.
3. For the local Campus demo, register the exact redirect URI `http://127.0.0.1:6810/api/auth/google/callback`. If configuring a different site, use its HTTPS origin and the same callback path; it must be in `ALLOWED_ORIGINS`. Do not mix localhost and 127.0.0.1.
4. Add these variables to the private server `.env` (do not paste the credentials in chat, commit them, or put them in a frontend `VITE_` variable):

```dotenv
GOOGLE_OAUTH_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
GOOGLE_OAUTH_CLIENT_SECRET=your-client-secret
GOOGLE_OAUTH_REDIRECT_URI=http://127.0.0.1:6810/api/auth/google/callback
```

5. Stop and restart the demo, then use **Continue with Google** on the login or registration page in Chrome or Brave. The button is disabled with an explanation until an appropriate configuration is loaded.

For an existing student account, sign in with its password, open Profile, and choose **Connect Google** using the verified matching Google email. This deliberate step prevents email-only account takeover and preserves the original student ID, courses, and records. New verified Google users become students if registration is open. Google sign-in cannot grant administrator access. Do not share any real OAuth token from the callback or token exchange.

For PostgreSQL deployments, back up the database and run `npm.cmd run db:migrate` before restarting the backend. The local practice demo runs the additive migration automatically, without rewriting existing migration history, resetting accounts, or deleting records. Google sign-in is available in Campus edition 9.

## Verification

`npm.cmd run build`, `npm.cmd test`, and `node scripts/auth-restart-check.mjs` exercise the application. The new automated checks verify signed test ID tokens, the authorization-code exchange contract, account collision/linking protection, logout, browser restart, server restart, and a preferences-service outage. Set `BRAVE_PATH` to a Brave executable if Brave is installed in a nonstandard location. These automated OAuth checks use isolated fixtures, not a production Google account. A real Google sign-in must be verified separately after configuring a client and consent screen.

Official setup: https://developers.google.com/workspace/guides/create-credentials and https://developers.google.com/identity/openid-connect/openid-connect.
