# Meta: let any business connect Facebook ads

**Why other people see "App not active":** the Merismos app on Meta is still in Development mode. In that mode only people who have a role on the app can connect, and right now that's one person: you. Anyone else gets "App not active". Nothing is broken in Merismos; Meta stops them before they reach it.

There are two fixes:

- **Today, for a few named people:** give them a role (part A, 5 minutes).
- **For everyone, for good:** get Meta's approval, then switch the app to Live (part B, about 1–2 weeks).

`npm run check:connect` shows what's still missing on the Meta side.

---

## A. Today: let a specific person connect

1. Go to [developers.facebook.com/apps](https://developers.facebook.com/apps) → **Merismos** → **App roles** → **Roles**.
2. Press **Add People** → choose **Tester** → type their Facebook name or profile ID → **Add**.
3. They open [developers.facebook.com/requests](https://developers.facebook.com/requests) and **Accept**. If Meta asks them to register as a developer first, it's free and takes a minute.
4. They sign in to Merismos and press **Connect** on Facebook & Instagram.

This works for pilots and stays in place after approval. Meta allows a few hundred testers, but each one has to accept an invitation, so it doesn't work for real customers.

---

## B. For everyone: approval, then Live

### Step 1. Fill in App settings → Basic

Meta won't review the app or let it go Live until these are filled in. Today, all of these are empty except the contact email.

| Field | Value |
|---|---|
| App domains | `merismos.io` |
| Privacy policy URL | `https://merismos.io/privacy` |
| Terms of service URL | `https://merismos.io/terms` |
| User data deletion → Data deletion instructions URL | `https://merismos.io/data-deletion` |
| Category | Business and pages |
| App icon (1024 × 1024) | `docs/meta-review/merismos-icon-1024.png` |

Press **Save changes**. Then run `npm run check:connect`: the Facebook lines should all show ✓.

### Step 2. Check the return address

**Facebook Login for Business → Settings → Valid OAuth Redirect URIs** must contain:

```
https://merismos.io/api/connect/meta/callback
```

Press **Save changes**. Live mode stops allowing localhost, so this address is the one that has to be there.

### Step 3. Link the app to your verified business

Your Meta business is already verified.

1. In the app, open **App settings → Basic** and scroll down to **Business portfolio** (on some dashboards it's a separate **Verification** page).
2. Pick the verified portfolio and save.

Meta needs this link before it grants the ads permissions below.

### Step 4. Make a Merismos login for Meta's reviewers

Reviewers sign in to check the app. Create the login yourself:

1. Sign up on merismos.io with an address you control, for example a `review@` mailbox.
2. Finish step 1. **No website? Answer a few questions** is the fastest way.
3. Keep the email and password for step 7.

### Step 5. Record the screencast

The screencast is what Meta judges most. Keep it to 2–4 minutes, with the browser in English, and with no cut during the Facebook sign-in. Say out loud, or caption, which permission each part uses.

1. Open merismos.io and sign in.
2. Go to **Ads** and press **Connect** on **Facebook & Instagram**. Facebook's window opens. Show the permission screen, pick the business and the ad account, then press **Continue**. This shows the login and `business_management`.
3. Back in Merismos, show "Facebook is connected", then the campaigns with spend, clicks and results, the Facebook/Instagram split and the daily chart. This shows `ads_read`.
4. If the login sees more than one ad account, open **Switch ad account** to show that the person chooses.
5. Open a campaign's suggestion, press **Pause** or change the budget, then press **Yes**. Show the change in Merismos, then the same campaign in Ads Manager. This shows `ads_management`.
6. Press **Disconnect** to show that people can remove access, then open merismos.io/data-deletion.

Use a campaign you don't mind pausing for a moment, and turn it back on afterwards.

### Step 6. Ask for advanced access

Go to **App Review → Permissions and features**. On newer dashboards it's **Use cases → Create & manage ads with Marketing API → Customize**.

Press **Request advanced access** on each of these permissions. For each one, paste its text below and attach the screencast.

**ads_read**
> Merismos shows a business owner how each of their own Facebook and Instagram campaigns is doing: spend, impressions, clicks and results for the last 30 days, the split between Facebook and Instagram, and a daily trend. It compares each campaign with the account's own averages and suggests whether to keep, pause, revise or scale it. We only read the ad accounts the person picks in the Facebook Login for Business window.

**ads_management**
> When Merismos suggests a change, the owner can apply it from Merismos: pause a campaign, turn a paused campaign back on, or change its daily budget by at most half at a time. Nothing changes until the person presses Yes on that one change, and every change is logged. Merismos doesn't create campaigns or ads.

**business_management**
> Most businesses keep their ad accounts inside a business portfolio. Through Facebook Login for Business, the person picks the portfolio and the ad account that belong to the business they are setting up in Merismos. We use this permission to list the ad accounts that portfolio shared with Merismos.

**public_profile**
> Used only to identify which Facebook login made the connection, so it can be shown and removed.

### Step 7. Answer the data questions and submit

- **App verification / test instructions:** give the reviewer login from step 4. Then write: "Sign in → Ads → Connect on Facebook & Instagram → sign in with a Facebook account that has an ad account."
- **Data handling:**
  - Data is stored with Supabase (database) and Vercel (hosting).
  - When someone asks for new ad text, a campaign's name and a one-line result go to our AI provider.
  - Nothing is sold or shared for advertising.
  - Disconnect deletes the stored access at once, and merismos.io/data-deletion explains the rest.
- Press **Submit for review**. Meta usually answers within 3–7 business days. If something is rejected, Meta says why; fix that one thing and submit again.

### Step 8. Switch to Live

Once the permissions are approved:

1. Use the **App Mode** switch at the top of the App Dashboard. On newer dashboards, use **Publish** in the left menu.
2. Test it: someone with **no role** on the app presses Connect on merismos.io. They should get Facebook's permission screen, not "App not active".

### Step 9. Upgrade the Marketing API access tier

Meta treats the default tier ("Limited access") as for development only. Businesses' live ad accounts need **Full access**:

- Find **Marketing API Access Tier** under App Review → Permissions and features and press **Upgrade**.
- Meta grants Full access once the app has made **at least 500 Marketing API calls in the last 15 days, with under 15% errors**. The page shows your progress.
- Calls are made when anyone opens Ads or Home with Facebook connected (about 4 per page), and the daily connection check adds a few more. Using it every day, with your testers, gets you there.

---

## How long a Facebook connection lasts

A Facebook login lasts about 60 days. After that it has to be reconnected, which takes one click. Merismos checks every connection each morning:

- **10 days before a Facebook connection stops,** its box on the Ads page says when, and the workspace's owners get one email.
- **If a connection breaks** (password change, access removed, ad account gone), the box says "Needs attention" or "Stopped working", and the owners get one email naming the reason.
