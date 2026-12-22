# Ad platform access checklist

This document has four parts:

- what to set up once, before any platform
- the steps for each ad platform: Google, Meta, LinkedIn, TikTok, X and Microsoft, then HubSpot and where the weekly summary is sent
- exactly what to send back when each one is done
- how long each approval takes

Approvals take days to weeks and need no code, so start them now. Facts were checked on 19 Nov 2026. Platforms rename buttons often, so if a label differs slightly, look for the nearest match.

**Where the values go:** put each value in Vercel (Project → Settings → Environment Variables) and in `.env.local` under the name shown. Never paste values into a chat. When this document says "send me", it means the IDs and statuses marked *not secret*. Secrets only go in the env files.

## 0. Before any platform (once)

| You need | Why | How |
|---|---|---|
| **A live address for Merismos** | Every platform asks for your app's website and a "redirect URL" to send people back to after they connect. | **merismos.io**. In Vercel: Project → Settings → Domains → add `merismos.io`, then set `APP_URL=https://merismos.io` (Vercel only, not `.env.local`). |
| **Privacy policy and terms pages** | Google brand verification and Meta's app settings refuse to proceed without them. | Built: `/privacy`, `/terms` and `/data-deletion`. Set `COMPANY_LEGAL_NAME` and `CONTACT_EMAIL` so they show your details. |
| **Your domain verified with Google** | Google brand verification only accepts domains you've proven you own. | [search.google.com/search-console](https://search.google.com/search-console) → Add property → follow the DNS steps. |
| **`CONNECTOR_ENCRYPTION_KEY`** | Login tokens from ad platforms are encrypted before they're stored. | Already in your `.env.local`. Copy the same value into Vercel; a different value means everyone reconnects. |
| **Supabase sign-in addresses** | Sign-up confirmation emails must link to the live address, not localhost. | Supabase → Authentication → URL Configuration: **Site URL** = your live address; **Redirect URLs** → add `https://merismos.io/**` and `https://www.merismos.io/**`. Then Authentication → Hooks → **Send Email hook** to `https://www.merismos.io/api/auth/email-hook`, with its secret in `SEND_EMAIL_HOOK_SECRET`. |

**Redirect URLs**: register these exactly wherever a platform asks for them. Replace `<platform>` with `google`, `meta`, `linkedin`, `tiktok`, `x`, `microsoft` or `hubspot`.

```
https://merismos.io/api/connect/<platform>/callback
http://localhost:3000/api/connect/<platform>/callback
```

If a platform rejects the `http://localhost` address, register only the https one. We'll test that platform on the deployed site.

The live site always sends `https://merismos.io/...` as the return address, even when someone opened `www.merismos.io` (it uses `APP_URL`, or Vercel's main domain when `APP_URL` is empty). Adding the `https://www.merismos.io/...` version as well does no harm.

**Check before testing in the browser**: `npm run check:connect` tests the Google, TikTok and X keys in `.env.local` from your computer, and says which Google return addresses are registered and whether X accepts its return address. It never prints a key.

---

## 1. Google Ads (built)

**What changed this year:** Google retired developer tokens on 9 Sept 2026. Access now belongs to your Google Cloud project.

**In Merismos:** Ads → **Connect** on the **Google Ads** box at the top. It reads campaign numbers through Google Ads API v26 and can pause, turn on or change a budget after you press Yes, by at most half at a time. Accounts under a manager (MCC) account are listed automatically. While the Google app is in Testing, the connection lasts 7 days, then needs one click to reconnect.

**First, the ad account** (skip if you have one: the 10-digit ID shows top right in Google Ads):

- Go to [ads.google.com](https://ads.google.com) → **Start now** → sign in with the Google account you'll use for work.
- When it asks you to make a campaign, choose **Switch to Expert Mode** at the bottom, then **Create an account without a campaign**.
- Confirm billing country, time zone and currency → **Submit**. These can't be changed later; a mistake means a new account.

**Steps**

1. Go to [console.cloud.google.com](https://console.cloud.google.com) → project picker → **New project**. Name it "Merismos".
2. **APIs & Services → Library** → search "Google Ads API" → **Enable**. This gives Test access automatically.
3. **Google Auth Platform → Get started** (this used to be called the OAuth consent screen):
   - App name "Merismos" and your support email.
   - Audience: **External**.
   - Contact email.
4. **Google Auth Platform → Data access → Add or remove scopes.** Add `https://www.googleapis.com/auth/adwords`.
5. **Google Auth Platform → Audience → Test users.** Add the Google account that can see your Google Ads account.
   - While the app is in "Testing", only test users can connect.
   - Their connection expires every 7 days and needs reconnecting. That's normal for a pilot.
6. **Google Auth Platform → Clients → Create client:**
   - Type: **Web application**, name "Merismos web".
   - Under **Authorized redirect URIs**, add both redirect URLs, with `google` as the platform.
   - Click Create and copy the **Client ID** and **Client secret**.
7. **Google Ads API → Overview** (in the same project) → **Apply for Explorer access**. It's usually approved automatically within minutes. Explorer can read live accounts (2,880 operations a day), which is enough to build and test.
8. **Brand verification**, which unlocks Basic:
   - Google Auth Platform → **Branding**: add logo, home page, privacy policy and terms URLs, and your authorized domain (it must be verified in Search Console). Then **Submit for verification**.
   - Once that's approved, go back to Google Ads API → Overview → **Apply for Basic**. That gives 15,000 operations a day, and Google says it's reviewed within minutes.
9. *Later, before outside customers connect:* the adwords scope needs Google's OAuth app verification (from a few days to several weeks). Standard access needs a manual review of about 10 business days and Google's required minimum features.
10. **For SEO pages (Search Console, read-only)**, in the same project:
    - **APIs & Services → Library** → search "Google Search Console API" → **Enable**.
    - **Google Auth Platform → Data access → Add or remove scopes.** Add `https://www.googleapis.com/auth/webmasters.readonly`.
    - **Google Auth Platform → Clients → Merismos web → Authorized redirect URIs**: add the two redirect URLs again with `search_console` as the platform, e.g. `https://merismos.io/api/connect/search_console/callback` and `http://localhost:3000/api/connect/search_console/callback`.
    - No new keys: it uses `GOOGLE_ADS_CLIENT_ID` and `GOOGLE_ADS_CLIENT_SECRET`.

**Send back**

| Item | Where it goes | Secret? |
|---|---|---|
| Client ID | `GOOGLE_ADS_CLIENT_ID` | No, but keep it in env |
| Client secret | `GOOGLE_ADS_CLIENT_SECRET` | **Yes** |
| Access level granted (Explorer or Basic) | Tell me | No |
| The Google Ads customer ID(s) to test with (top right of Google Ads, `123-456-7890`) | Tell me | No |

---

## 2. Meta: Facebook and Instagram (Phase 3)

**Steps**

1. **Business portfolio.** Go to [business.facebook.com](https://business.facebook.com). Create a portfolio if you don't have one, and make sure your ad account sits inside it (Settings → Accounts → Ad accounts).
2. **Business verification.** It's the slowest step, so start now.
   - Go to Settings → **Security Center** → **Start verification**.
   - You'll need your legal company name, address, phone, website and a document such as a registration certificate or utility bill.
   - A verified domain helps: Settings → Brand safety → Domains.
3. **Create the app:**
   - Go to [developers.facebook.com](https://developers.facebook.com) → **My Apps → Create app**.
   - For the use case, choose **"Create & manage ads with Marketing API"**. Also add **"Create and manage ads with ads MCP server"** if it's offered.
   - App type: **Business**. Connect it to your business portfolio.
4. **App settings → Basic.** Add app domains, the privacy policy URL, the terms URL, an icon and a category. Save. Copy the **App ID** and **App secret** (click Show).
5. **Add product → Facebook Login for Business → Configurations → Create configuration:**
   - Login variation: General.
   - Token type: **User access token** for the pilot. Not "System-user access token": Meta offers that one only to Tech Providers connecting *other* businesses (the client's business portfolio must be separate from the one that owns the app), and it needs Advanced Access through App Review. Add a second, system-user configuration later if Merismos onboards client businesses.
   - Token expiration: if asked, pick the longest option.
   - Assets: **Ad accounts** (and Pages if you run page ads).
   - Permissions: `ads_read`, `ads_management`, `business_management`.
   - Save, then copy the **Configuration ID**.
6. **Facebook Login for Business → Settings → Valid OAuth Redirect URIs.**
   - Localhost needs nothing while the app is in development mode: Meta allows it automatically. When you open the app at 127.0.0.1, Merismos sends Facebook to localhost and back for you.
   - Once deployed, add `https://merismos.io/api/connect/meta/callback` and set `APP_URL` to that address. Do this before switching the app to Live, because Live mode stops allowing localhost.
   - From another computer on your network (for example `http://10.53.251.251:3000`), Facebook won't connect, because it only returns people to https addresses or localhost. Connect once on the computer running Merismos. The connection belongs to the workspace, so the ads then show on every computer.
7. **App roles.** Make sure your personal Facebook account is an admin of the app. In development mode, only people with a role on the app can connect; anyone else sees "App not active". To let a pilot customer in before approval, add them as a Tester (docs/10, part A).
8. **Ad Library API** (competitor ads, Phase 3):
   - Confirm your identity at [facebook.com/ID](https://facebook.com/ID).
   - Then open [facebook.com/ads/library/api](https://www.facebook.com/ads/library/api) and accept the terms.
   - It returns ads that reached the EU or UK, without spend figures.
9. **Before outside customers connect:** follow docs/10-meta-app-review.md: fill in App settings → Basic, App Review for advanced access to `ads_read`, `ads_management`, `business_management` and `public_profile` (with a screencast), switch to Live, then upgrade the Marketing API access tier to Full (500+ calls in 15 days, under 15% errors).

**Send back**

| Item | Where it goes | Secret? |
|---|---|---|
| App ID | `META_APP_ID` | No |
| App secret | `META_APP_SECRET` | **Yes** |
| Facebook Login for Business configuration ID | `META_LOGIN_CONFIG_ID` | No |
| Business portfolio ID (Settings → Business info) | Tell me | No |
| Ad account ID(s) to test with (`act_` followed by digits) | Tell me | No |
| Business verification status | Tell me | No |

---

## 3. LinkedIn (built)

**In Merismos:** Ads → **Connect** on the **LinkedIn** box at the top. It reads campaign numbers (spend, clicks, form fills and website conversions) and can pause, turn on or change a daily budget after you press Yes. LinkedIn asks people to sign in again every 60 days; the morning check emails you 10 days before. It only works once LinkedIn approves the Advertising API (step 4).

**Steps**

1. You need a **LinkedIn Company Page** you're an admin of, and an ad account:
   - LinkedIn home → **For Business → Advertise**.
   - Choose your own profile as the owner (or your Business Manager, if you're its admin).
   - Check the suggested account name, Company Page and currency. The Page and currency can't be changed later.
   - Tick the Ads Agreement → **Create account**. You become its account manager and billing admin.
2. Go to [linkedin.com/developers/apps](https://www.linkedin.com/developers/apps) → **Create app**:
   - Name "Merismos" and your Company Page.
   - Privacy policy URL and logo.
   - Agree to the terms.
3. **Settings tab → Verify.** LinkedIn gives you a link. Open it as the Page admin and approve.
4. **Products tab → Advertising API → Request access.** Fill in the form:
   - Use case: managing and reporting on your own company's campaigns with Merismos.
   - Describe what Merismos does.
   - Approval takes days to a few weeks, and gives the **Development tier**: read any number of ad accounts and edit up to 5.
   - LinkedIn refuses requests that are for reporting only, so say Merismos also creates and edits campaigns.
5. Also request **Conversions API** if it's listed separately. It's used for sending qualified leads back in Phase 4.
6. **Auth tab:**
   - Copy the **Client ID** and **Primary Client Secret**.
   - Under **Authorized redirect URLs**, add the redirect URLs with `linkedin`, e.g. `https://merismos.io/api/connect/linkedin/callback` and `http://localhost:3000/api/connect/linkedin/callback`.
   - Merismos asks for the scopes `r_ads`, `r_ads_reporting` and `rw_ads`. They appear once the Advertising API is approved.
7. In **Campaign Manager**, make sure your LinkedIn account has the Account Manager or Campaign Manager role on the ad account.
8. *Later, for more than 5 accounts:* the Standard tier needs an application with a demo video.

**Send back**

| Item | Where it goes | Secret? |
|---|---|---|
| Client ID | `LINKEDIN_CLIENT_ID` | No |
| Primary Client Secret | `LINKEDIN_CLIENT_SECRET` | **Yes** |
| *(Optional)* API version, as YYYYMM | `LINKEDIN_API_VERSION` (default `202611`; LinkedIn retires each version after about a year) | No |
| Advertising API approved? (Development tier) | Tell me | No |

---

## 4. TikTok (built)

**In Merismos:** Ads → **Connect** on the **TikTok** box at the top. It reads campaign numbers and can pause, turn on or change a daily budget after you press Yes. TikTok only returns people to an https address, so connect it on merismos.io. The **App ID** is a long number (not the 40-character Secret).

**Steps**

1. **Ad account.** Go to [ads.tiktok.com](https://ads.tiktok.com) → **Sign up**:
   - Use a work email (or phone) and a password, accept the terms and enter the code TikTok sends.
   - Fill in country, time zone, billing currency, legal business name and industry → **Register**.
   - TikTok usually approves it within 24 hours. Payment can wait until you run ads. A Business Center helps if you'll have more than one ad account.
2. **Become a developer:**
   - Go to [business-api.tiktok.com/portal](https://business-api.tiktok.com/portal) and sign in with the same TikTok for Business login → **Become a Developer**.
   - Fill in your company details, website and how you'll use the API.
   - Approval usually takes a few business days.
3. **My Apps → Create new app:**
   - App name "Merismos", description.
   - **Advertiser redirect URL:** the https redirect URL with `tiktok`. TikTok requires https.
   - **Scope of permission:** Ad Account Management, Ad Management, Reporting, Audience Management and Pixel/Events Management.
   - Submit for review. Expect 2–7 business days; some reviews stall for weeks.
4. **Build while you wait.** In the portal, create a **Sandbox** ad account. It lets us build and test the connection before approval.
5. After approval, open the app and copy the **App ID** and **Secret**.
6. *Phase 4, server-side conversions:* in Ads Manager go to Tools → **Events** → your pixel → Settings → **Generate access token**. That token is separate from the app.

**Send back**

| Item | Where it goes | Secret? |
|---|---|---|
| App ID | `TIKTOK_APP_ID` | No |
| Secret | `TIKTOK_APP_SECRET` | **Yes** |
| Advertiser ID(s) (Ads Manager, top right account menu) | Tell me | No |
| Sandbox advertiser ID (while waiting) | Tell me | No |
| Approval status | Tell me | No |

---

## 5. X (built)

**In Merismos:** Ads → **Connect** on the **X** box at the top. It reads 30 days of campaign numbers and can pause, turn on or change a daily budget after you press Yes. The keys must be the **OAuth 1.0a API Key and Secret** (Keys and tokens → Consumer Keys), not the OAuth 2.0 Client ID and Secret. The X login you connect with needs the Account administrator or Ad manager role on the ads account.

**Steps**

1. **Ads account.** Go to [ads.x.com](https://ads.x.com), signed in as your company's X account → choose country and time zone → add a payment method. X only grants Ads API access to accounts in good standing, so add the card now even if you don't spend yet.
2. **Developer account.** Sign up at [console.x.com](https://console.x.com).
   - The general X API moved to pay-per-use in February 2026.
   - The Ads API is approved separately for each app.
3. **Create a Project and an App** inside it.
4. **App → User authentication settings → Set up:**
   - Type: **OAuth 1.0a**. The Ads API uses it.
   - App permissions: **Read and write**.
   - Callback URI: the https redirect URL with `x`. Website URL: your Merismos address.
   - Save.
5. **App → Keys and tokens.** Generate the **API Key and Secret** (also called consumer key and secret) and copy both.
6. **Apply for Ads API access** using the Ads API access form linked from [docs.x.com/x-ads-api/getting-started](https://docs.x.com/x-ads-api/getting-started):
   - Give your App ID.
   - Choose **read and write** access for your own ads accounts.
   - Describe Merismos.
   - Approval can take weeks, and X decides case by case.
7. *Phase 4:* X's Conversions API, for sending conversions server-side, uses the same app.

**Send back**

| Item | Where it goes | Secret? |
|---|---|---|
| API Key (consumer key) | `X_ADS_CONSUMER_KEY` | No |
| API Key Secret (consumer secret) | `X_ADS_CONSUMER_SECRET` | **Yes** |
| App ID (number on the app page) | Tell me | No |
| Ads account ID(s) (the ID in the ads.x.com URL) | Tell me | No |
| Ads API approval status | Tell me | No |

---

## 6. Microsoft Ads (built)

**In Merismos:** Ads → **Connect** on the **Microsoft Ads** box at the top. Sign in with the login you use at ads.microsoft.com and pick the account. It reads campaign numbers (one daily report gives the campaigns and the chart) and can pause, turn on or change a daily budget after you press Yes. Campaigns that share a budget are changed in Microsoft Ads itself.

**Steps**

1. **Ads account.** Go to [ads.microsoft.com](https://ads.microsoft.com) → **Sign up** → sign in with a Microsoft account (Outlook or work; you can create one there) → enter your business details and website → **Create account**. Billing can wait. Later you can choose **Import from Google Ads** to copy your Google campaigns in a few clicks.
2. **Developer token.** Go to [developers.ads.microsoft.com](https://developers.ads.microsoft.com) → sign in with the same login → **Account → Request token**. It's issued immediately.
3. **App registration:**
   - Go to [portal.azure.com](https://portal.azure.com) → **Microsoft Entra ID → App registrations → New registration**.
   - Supported account types: "Accounts in any organizational directory and personal Microsoft accounts".
   - Redirect URI: **Web**, the redirect URL with `microsoft`, e.g. `https://merismos.io/api/connect/microsoft/callback`. Register, then under **Authentication** add `http://localhost:3000/api/connect/microsoft/callback` too.
   - Copy the **Application (client) ID**.
   - Then go to **Certificates & secrets → New client secret** and copy the **Value**. It's only shown once.

**Send back**

| Item | Where it goes | Secret? |
|---|---|---|
| Developer token | `MICROSOFT_ADS_DEVELOPER_TOKEN` | **Yes** |
| Application (client) ID | `MICROSOFT_ADS_CLIENT_ID` | No |
| Client secret value | `MICROSOFT_ADS_CLIENT_SECRET` | **Yes** |

---

## 7. HubSpot

**Your own account (done).** `HUBSPOT_SERVICE_KEY` works, but it is one key for the whole app: every workspace would see your HubSpot. It needs these read scopes:

- `crm.objects.contacts.read`
- `crm.objects.companies.read`
- `crm.objects.deals.read`
- `crm.schemas.deals.read`

**For customers: a HubSpot app with a Connect button (built).** The Ads screen has a **Connect HubSpot** card, and the app's settings are in the `hubspot/` folder (read-only scopes, return addresses for merismos.io and localhost). Since 23 June 2026 HubSpot only creates new apps through its command-line tool (the old "public apps" are gone), and a free HubSpot account is enough: separate developer accounts were merged into normal accounts in March 2026. Once `HUBSPOT_CLIENT_ID` is set, the service key above stops being used. You do the parts that need your login:

1. Make sure you're a **Super Admin** of your HubSpot account.
2. In Terminal: `npm install -g @hubspot/cli@latest`, then `hs account auth`. It opens HubSpot so you can create a **personal access key**; paste it back into Terminal. (That key stays on your computer; don't send it to me.)
3. In Terminal, from the `hubspot/` folder: `hs project upload`. (Or tell me it's done and I'll run it.)
4. In HubSpot: **Development → Projects → Merismos →** the app **→ Auth** tab → **Client credentials**: copy the **Client ID** and **Client secret**.
5. **Distribution** tab → **Begin publishing** → sign the Acceptable Use Policy. Until you do, only test accounts can install it.
6. Limits: up to **25 customer accounts** until HubSpot's quality team reviews the app and lists it on the HubSpot Marketplace, then unlimited. Apply for the listing from the same tab when you're near 25.

Phase 4 adds write scopes, so it can record outcomes and the lists of people to exclude.

**Send back**

| Item | Where it goes | Secret? |
|---|---|---|
| Client ID | `HUBSPOT_CLIENT_ID` | No |
| Client secret | `HUBSPOT_CLIENT_SECRET` | **Yes** |
| Which deal stage counts as "qualified" and which as "won" in your pipeline | Tell me | No |

---

## 8. Where the weekly summary goes (instead of, or as well as, Slack)

Built: each workspace picks its own on the **Weekly summary** screen, under "Where it's sent", and can press **Send a test**. The old app-wide `SLACK_WEBHOOK_URL` is no longer used. Email is the obvious default because everyone has it and the customer sets up nothing.

**Email, set up once by you.** Merismos sends through [Resend](https://resend.com), which has a free tier.

1. Sign up at resend.com.
2. **Domains → Add domain.** Use a subdomain such as `mail.merismos.io`, so your normal email isn't affected. Add the DNS records it shows at your domain provider and wait for **Verified**.
3. **API Keys → Create API key**, with **Sending access** only.

| Item | Where it goes | Secret? |
|---|---|---|
| API key (starts `re_`) | `RESEND_API_KEY` | **Yes** |
| From address, e.g. `Merismos <reports@mail.merismos.io>` | `EMAIL_FROM` | No |

**Chat apps, set up by each customer in a minute.** They paste a link into Merismos.

- **Microsoft Teams:** in the channel, **⋯ → Workflows** → search "webhook" → choose the template that sends webhook alerts to a channel → pick the team and channel → copy the link. (Teams' old "Incoming Webhook" connectors stopped working in May 2026; Workflows replaced them.)
- **Google Chat:** in a browser (not the phone app), open the space → the arrow next to its name → **Apps & integrations → Add webhooks** → name it → copy the link. Paid Google Workspace only, and their admin must allow webhooks.
- **Slack:** api.slack.com/apps → Create New App → From scratch → Incoming Webhooks → On → Add New Webhook → choose a channel → copy the link.

WhatsApp is possible later, but it needs a WhatsApp Business setup with Meta, message templates approved in advance, and a fee per message.

---

## How long each one takes (realistic)

| Platform | Pilot on your own accounts | Before outside customers |
|---|---|---|
| Google Ads | Minutes (Explorer); Basic after brand verification | OAuth verification (days to weeks) and Standard (about 10 business days) |
| Meta | Same day (development mode) | Business verification (days) and App Review (days to weeks) |
| LinkedIn | Advertising API approval (days to weeks) | Standard tier application with video |
| TikTok | Developer approval and app review (about 1–2 weeks); sandbox right away | Same app |
| X | Ads API approval (weeks, case by case) | Partner-level access is a separate request |
| Microsoft | Same day | Same |
| HubSpot | Same day | Up to 25 accounts straight away; Marketplace listing review for more |
| Email (Resend) | Same day, once DNS updates | Same |

Sources:

- [Google: new onboarding for the Ads API](https://developers.google.com/ads/blog/posts/2026/09/new-onboarding-experience-for-google-ads-api)
- [Google Ads API access levels](https://developers.google.com/google-ads/api/docs/access-levels?hl=en)
- [Meta access-tier update](https://developers.meta.com/blog/updates-to-ads-management-standard-access-feature/)
- [Meta Marketing API authorization](https://developers.facebook.com/docs/marketing-api/get-started/authorization)
- [LinkedIn Marketing API tiers](https://learn.microsoft.com/en-us/linkedin/marketing/integrations/marketing-tiers)
- [X Ads API getting started](https://docs.x.com/x-ads-api/getting-started)
- [Microsoft Advertising API get started](https://learn.microsoft.com/en-us/advertising/guides/get-started)
- [TikTok API approval guide](https://bundle.social/blog/tiktok-api-approval) (third-party)
- [Google Ads: create an account without a campaign](https://support.google.com/adwords/answer/6366720?hl=en-AU)
- [LinkedIn: create an ad account in Campaign Manager](https://www.linkedin.com/help/lms/answer/5749)
- [TikTok: set up an Ads Manager account](https://ads.tiktok.com/help/article/create-tiktok-ads-manager-account)
- [Microsoft Advertising: sign up](https://help.ads.microsoft.com/apex/index/3/en/53090)
- [HubSpot: manage apps and install limits](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/manage-apps-in-hubspot)
- [HubSpot: create an app with the CLI](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/create-an-app)
- [Teams connectors retirement (Microsoft)](https://devblogs.microsoft.com/microsoft365dev/retirement-of-office-365-connectors-within-microsoft-teams/)
- [Google Chat webhooks](https://developers.google.com/workspace/chat/quickstart/webhooks)
