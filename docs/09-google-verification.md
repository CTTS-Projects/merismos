# Google verification, step by step

Why: until Google approves the app, only people on your test-user list can connect Google Ads, and their connection stops every 7 days. After approval, any business can connect, with no warning screen.

The Google Ads permission (`https://www.googleapis.com/auth/adwords`) is a "sensitive" scope. That means two reviews: **branding** (minutes, or 2–3 business days if a person checks it) and **data access** (Google says up to 10 days). No paid security audit is needed; that's only for "restricted" scopes.

## Already done on merismos.io

| Google checks | Where |
|---|---|
| Home page says what Merismos does with ad account data and links to the privacy policy | Line above the footer on https://www.merismos.io |
| Privacy policy says what Google data is read, why, who else gets it, how it's protected, how long it's kept, and that it follows the Google API Services User Data Policy and Limited Use | https://www.merismos.io/privacy → "Google user data" |
| Terms | https://www.merismos.io/terms |
| Square 120 × 120 logo | `docs/google-verification/merismos-logo-120.png` |
| Only one scope requested | The code asks for `auth/adwords` and nothing else |

## Step 1. Get it working in Testing first

The video in step 7 has to show a real connection, so this comes first.

1. [console.cloud.google.com/auth/audience](https://console.cloud.google.com/auth/audience) → **Test users** → **+ Add users** → your Gmail → **Save**.
2. [console.cloud.google.com/apis/library/googleads.googleapis.com](https://console.cloud.google.com/apis/library/googleads.googleapis.com) → **Enable** (skip if it says "API enabled").
3. In the same project, **Google Ads API → Overview → Apply for Explorer access** if you haven't. It's usually approved within minutes.
4. On merismos.io: Ads → **Connect** on Google Ads → pick your ad account. You should see your campaigns.

The video is much better with at least one campaign in the account. A paused one is fine.

## Step 2. Prove you own merismos.io (about 10 minutes)

Use the **same Google account that owns the Cloud project**.

1. [search.google.com/search-console](https://search.google.com/search-console) → **Add property** → the **Domain** box on the left (not "URL prefix") → type `merismos.io` → **Continue**.
2. Copy the TXT value it shows. It starts `google-site-verification=`.
3. [vercel.com](https://vercel.com) → the team that has merismos.io (henrys-projects) → **Domains** → **merismos.io** → **DNS Records** → add:
   - Type: `TXT`
   - Name: leave empty (or `@`)
   - Value: paste the TXT value
   - **Add**
4. Back in Search Console → **Verify**. If it says it can't find it, wait 10 minutes and press Verify again.

## Step 3. Fill in Branding

[console.cloud.google.com/auth/branding](https://console.cloud.google.com/auth/branding)

| Field | Put exactly |
|---|---|
| App name | `Merismos` (if it says `merismos.io`, change it) |
| User support email | Your Gmail (Google only lets you pick your own address or a Google Group you manage). People see it on the consent screen. |
| App logo | `docs/google-verification/merismos-logo-120.png` |
| Application home page | `https://www.merismos.io` |
| Application privacy policy link | `https://www.merismos.io/privacy` |
| Application terms of service link | `https://www.merismos.io/terms` |
| Authorized domains | `merismos.io` (only this one) |
| Developer contact information | An email you read every day. Google's reviewers write to it. |

Then **Save**.

Use the `www` addresses: `merismos.io` forwards to `www.merismos.io`, and Google wants addresses that don't forward.

## Step 4. Tidy up

1. [console.cloud.google.com/auth/clients](https://console.cloud.google.com/auth/clients): delete any OAuth client you don't use. Keep the one whose ID ends `…dmp8.apps.googleusercontent.com`. Google asks for unused clients to be removed before review.
2. [console.cloud.google.com/auth/scopes](https://console.cloud.google.com/auth/scopes) (Data access): the only scope listed should be `…/auth/adwords`, under "Your sensitive scopes". Remove anything else, then **Save**.

## Step 5. Verify and publish the branding

1. Branding page → **Verify branding**. The automatic check usually takes minutes.
2. If it flags something, send me the message. Either we fix it, or you press **Request manual review** (2–3 business days).
3. When it says **Ready to publish** → **Publish branding**. Do it within 7 days, or it has to be checked again.
4. Optional, now allowed: Google Ads API → Overview → **Apply for Basic** (15,000 operations a day instead of 2,880).

## Step 6. Publish the app

[console.cloud.google.com/auth/audience](https://console.cloud.google.com/auth/audience) → **Publish app** → **Confirm**. Publishing status becomes **In production**.

What changes straight away:

- No more 7-day expiry, and no test-user list.
- Until data access is approved, people see "Google hasn't verified this app" and must click through it (**Advanced → Go to Merismos**). At most 100 people can connect this way.

## Step 7. Record the demo video (3–5 minutes)

Before you start:

- Google's page must be in English.
- In Merismos, **Disconnect** Google Ads.
- At [myaccount.google.com/connections](https://myaccount.google.com/connections), remove Merismos, so Google shows the full consent screen again.
- Zoom the browser to 125% so the text is easy to read.
- Mac: QuickTime → File → New Screen Recording.

Record, in this order, without cuts:

1. Open `https://www.merismos.io`. Scroll to the line about connecting ad accounts. Click **How we use your data** and scroll to "Google user data". Pause there.
2. Sign in to Merismos and open **Ads**.
3. Click **Connect** on the Google Ads box. Google opens in a new tab.
4. Click into the address bar and move through the address slowly until `client_id=813371823502-2cjbdtp1ifol4a7d065sbfrjbrb7dmp8.apps.googleusercontent.com` is fully visible. Hold it for 3 seconds. **Reviewers reject videos that skip this.**
5. Show the language menu at the bottom-left of Google's page reading **English**.
6. Choose your Google account. If the unverified warning appears, click through it. On the consent screen, hold for 5 seconds so "Merismos" and the Google Ads permission line are clearly visible. Click **Allow** (or **Continue**).
7. The Google tab closes by itself. Back in Merismos, pick the ad account. Show the campaign table: daily budget, spent, results.
8. On one campaign, click **Pause**, read the confirmation, and press Yes. Show that it now says Paused. Then click **Turn on** and confirm, to put it back.
9. Optional: show a suggestion with **Change budget**, open it, and cancel.
10. Show the **Disconnect** option for Google Ads.

Upload to YouTube → **Visibility: Unlisted** → copy the link. Talking is optional. On-screen captions such as "Reading campaign results" and "Change made only after the user confirms" help reviewers.

## Step 8. Submit data access

[console.cloud.google.com/auth/verification](https://console.cloud.google.com/auth/verification) (Verification Center) → data access → fill in:

- **Scope justification** for `https://www.googleapis.com/auth/adwords`. Paste:

> Merismos (https://www.merismos.io) helps small businesses decide their next marketing move. A business owner can choose to connect their own Google Ads account from the Ads screen in Merismos.
>
> We use the https://www.googleapis.com/auth/adwords scope with the Google Ads API to:
> 1. Read the campaigns, daily budgets and results (cost, clicks and conversions) of the one ad account the user picks, and show them on the Merismos Ads screen and in the user's weekly summary, with a suggested next step for each campaign (for example, pausing a campaign that spent money and brought no conversions).
> 2. Pause a campaign, turn it back on, or change its daily budget, only after the user presses Yes on that specific change and confirms it. Merismos never changes a campaign on its own.
>
> The adwords scope is the only OAuth scope the Google Ads API accepts. There is no narrower or read-only scope, so it is the smallest scope that supports these features. We request no other Google scopes.
>
> The data is used only for these user-facing features. If the user asks Merismos to write new ads for a campaign, that campaign's name and a one-line note on how it is doing are sent to our AI provider to write them. We don't sell the data, use it for advertising or use it to train AI models. Users can disconnect at any time from the Ads screen, which deletes the stored token straight away.

- **Demo video**: the unlisted YouTube link.
- **Documentation links** (if asked): `https://www.merismos.io/privacy` and `https://www.merismos.io/terms`.

Then **Submit**.

## Step 9. While Google reviews

- Watch the developer contact inbox, including spam. Reply in the same email thread. Paste their email to me and I'll draft the reply.
- **Don't change** Branding, scopes, redirect URIs or clients while it's under review. Google blocks branding edits during review, and other changes can restart it. If something must change, ask me first.
- Google says up to 10 days. Some take longer.

## After approval

- Anyone can connect Google Ads with no warning screen, and the 100-person limit is gone.
- When you have many customers, apply for **Standard** access on Google Ads API → Overview (about 10 business days).
- If you later add a Google scope, a redirect URI, or change the app name, Google may ask for verification again.

## Sources

- [Google: verification requirements](https://support.google.com/cloud/answer/13464321)
- [Google: sensitive scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification)
- [Google: brand verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification)
- [Google: demo video](https://support.google.com/cloud/answer/13804565)
- [Google: unverified apps](https://support.google.com/cloud/answer/7454865)
