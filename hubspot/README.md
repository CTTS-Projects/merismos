# Merismos HubSpot app

This folder is the HubSpot app that lets each business press **Connect HubSpot**
in Merismos. It reads contacts and won deals only.

1. `npm install -g @hubspot/cli@latest`
2. `hs account auth` (opens HubSpot so you can create a personal access key; it stays on your computer)
3. From this folder: `hs project upload`
4. HubSpot → Development → Projects → merismos → Merismos → **Auth** tab → copy the
   Client ID and Client secret into `HUBSPOT_CLIENT_ID` and `HUBSPOT_CLIENT_SECRET`
   (in `.env.local` and in Vercel).
5. **Distribution** tab → Begin publishing → sign the Acceptable Use Policy. Up to 25
   businesses can connect before HubSpot reviews and lists the app.

If `hs project upload` complains about `platformVersion`, run `hs project create --help`
to see the versions your CLI supports and change it in `hsproject.json`.
Change `supportEmail` in `src/app/app-hsmeta.json` if contact@merismos.io isn't your inbox.
