# Testing Merismos for launch

Run the remaining checks in batches. Use the numbered cases below when something fails or when a provider needs a more detailed check.

## Remaining live checks

1. **Core workspace.** Finish fact approval and reload, then run Customers, Competitors, AI search and Website check in one session (5–9). Confirm an email report arrives, check Home on phone and laptop, and try Search for “business facts” (10–11).
2. **Live accounts and controls.** For each ads provider included in the launch, connect a test account, confirm its numbers, and test one reversible change with approval (12–20, 44). For Outreach, use an inbox and recipients you control. Check draft, send, reply, unsubscribe and the Agent stop control (21–33). Confirm scheduled jobs from their normal runs or deployment logs.
3. **Other launch features.** Check the tools included in the release together (34–47). For publishing and automation, use a test landing page and an address you control. Record unavailable integrations as pending or outside the release scope.

Before releasing, check that the build and automated suite pass, then confirm the live account flows included in the release. A signed-out endpoint check verifies access control, while real delivery, account data and scheduled runs need their own checks. Fixes go live after deployment approval.

Mark each one as you go: **Result: ☐ Pass ☐ Fix needed**.

## What each side covers

**You test the real thing**: your real logins, your real ad accounts, real emails arriving in real inboxes, and the scheduled runs. Only merismos.io can do these, because the ad platforms only send logins back to merismos.io.

**I test what's hard to make happen for real**: a second business trying to see the first one's data, 4% of emails bouncing, 50 sends of each version, a reply in every category at once, a booking, a token that expired. I do these with a local copy of Merismos and a local database. For Instantly, Cal.com, Apollo and the ad platforms I use stand-ins on this computer that answer exactly like the real services. So nothing I do sends real email or touches your ad accounts. The AI steps I run for real with the Grok key, at a few cents each. Emails I send locally go to Resend's test address, not to people.

## Costs while testing

- AI steps: a few cents each, at most about 40 cents (Content). Both of us use the same xAI account.
- Apollo: about one credit per email found (test 22, optional).
- Instantly, Cal.com and HubSpot: nothing extra.
- Ad platforms: only what your test campaigns spend anyway. Use a small or test campaign.

---

## The key parts of Merismos

| # | Part | What it does |
|---|---|---|
| **A** | **Foundations** | |
| 1 | The deploy | Database updates apply themselves; the scheduled jobs are protected |
| 2 | Landing page and early access | One-screen homepage, waiting list, privacy and terms pages |
| 3 | Accounts and businesses | Sign in, sign out, who may sign up, several businesses in one account, each walled off |
| **B** | **The six steps** | |
| 4 | Your business | Reads the website (or four questions) and writes a profile |
| 5 | Approving facts | Only facts you approve are ever stated |
| 6 | Customers | What customers love and dislike, from reviews and notes |
| 7 | Competitors | Finds the right competitors and the angles they leave open |
| 8 | AI search | How often AI assistants name you, who they name instead, and page fixes |
| 9 | Website check | Are the tracking tags on your site sound |
| 10 | Weekly summary | One report every Monday, to email, Slack, Teams or Google Chat |
| 11 | Home | The next step, and the last 30 days in pictures |
| **C** | **Ads** | |
| 12 | Connect Facebook & Instagram | Your own login, your own ad account |
| 13 | Connect Google Ads | Including manager accounts |
| 14 | Connect TikTok | |
| 15 | Connect X | |
| 16 | Numbers and decisions | Spend, results, cost per result, and one decision per campaign |
| 17 | New ad wording | Replacement ads for tired campaigns, new ad ideas |
| 18 | Approved changes | Pause, turn on and budget changes, only after "Yes, do it" |
| 19 | HubSpot | Ad spend per new customer, from won deals |
| 20 | Daily connection check | An email when a connection stops working or is about to |
| **D** | **Outreach** | |
| 21 | Connect Instantly, Apollo and Cal.com | Your own accounts, by key |
| 22 | Who to email | Find people, paste a list, do-not-email list |
| 23 | Writing the emails | Three emails from approved facts, plus a version B |
| 24 | Checks and start sending | The checklist, the HubSpot check, then "Yes, start sending" |
| 25 | Campaign numbers | Emailed, replied, bounced, a decision, pause and resume |
| 26 | Replies | Sorted replies, a draft answer for each, stop requests honoured |
| 27 | Meetings | Who booked, from Cal.com |
| **E** | **The agent** | |
| 28 | Agent controls | Run now, Stop the agent, the rules |
| 29 | Replies on its own | Reads replies and drafts or sends answers |
| 30 | Follow-ups on the day asked | "Try me in March" gets an email in March |
| 31 | Ads tasks | Each ad decision becomes a task; limits on what it does alone |
| 32 | Mailbox protection | Pauses a campaign that's hurting your mailboxes |
| 33 | The daily email | One email when there's something new |
| **F** | **Growth** | |
| 34 | Content | What's trending in your market, and a week of posts |
| 35 | Best-seller plan | Eight readiness checks and a plan |
| 36 | Help and the test calculator | Plain answers; is my A/B test big enough |
| **G** | **Trust** | |
| 37 | Limits, costs and the audit log | Costs shown first, 40 runs a day, every change recorded |
| **H** | **Landing pages and conversions** | |
| 38 | Landing pages | Two versions from approved facts, a lead form, and which version wins |
| 39 | Server-side conversions | Leads and sales sent to Meta and TikTok from the server |
| 40 | Follow-up emails | Emails to new leads until they buy, with 1 in 10 held back to prove they work |
| **I** | **More tools** | |
| 41 | Competitors' ads | Their live Facebook and Instagram ads, and what none of them say |
| 42 | Video ads | Three short scripts, edited, played and saved as an MP4, with an optional voiceover |
| 43 | SEO pages | Checked rows, written and checked pages, CSV and sitemap, and 60 days of Search Console |
| 44 | LinkedIn and Microsoft Ads | Connect, see the numbers and decisions, and change a campaign after Yes |
| 45 | Make one like this | Which viral and competitor posts to copy, and your own versions |
| 46 | Brand kit | Colours, fonts, logo and tone of voice, from your website or by hand |
| 47 | Publicity | Press release, journalists with pitches, and a media kit page |

---

## A. Foundations

### 1. The deploy

*Needs: nothing. merismos.io already has everything up to the 16 December work (brand kit, publicity, make one like this).*

**You**
1. In Vercel, open the latest production deploy and check it says Ready.
2. Open merismos.io/agent.
3. Open merismos.io/api/cron/daily in a private window.

**Me**
- Run all automated checks, the type check and a production build.
- Apply every database update to an empty local database, twice, the way the deploy does.

**Pass when**
- The deploy is Ready. A failed database update would have stopped it.
- The Agent page opens with no "the database needs an update" notice.
- The cron address answers `{"error":"Not allowed."}`. Only Vercel's scheduler can run it.

Result: ☐ Pass ☐ Fix needed

### 2. Landing page and early access

**You**
1. Open merismos.io signed out, on a laptop and on a phone.
2. Enter an email you own in the early-access box.
3. Open Privacy and Terms from the footer, then **Delete your data** at the bottom of either page.

**Me**
- The same on the local copy, at phone and laptop widths.
- Check the request is saved and that no one signed out can read the list.

**Pass when**
- On a laptop: one screen, footer included, with no scrolling.
- On a phone: the email box and **Get early access** show without scrolling, and nothing scrolls sideways. The picture, the data note and the footer are a short scroll below.
- "Get early access" thanks you, and the notification reaches your contact address.
- All three legal pages open and name your company.

Result: ☐ Pass ☐ Fix needed

### 3. Accounts and businesses

**You**
1. In Vercel, add a second email of yours to `ALLOWED_EMAILS` and redeploy (Deployments → newest → ⋯ → **Redeploy**).
2. Create an account with it in a private window. Type a different password in **Confirm password** first, then the same one. Press the eye in each box to see what you typed.
3. Open the email from Merismos, press **Confirm email**, then **Confirm email** on the page it opens.
4. Try to create one with an email that isn't on the list.
5. Press **Finish later**, then **Sign out** at the bottom of the menu. Press **Forgot your password?** with the second email. Open the email, choose a new password, and sign in with it. Sign out and try the old password.
6. Sign back in with your main account.
7. Press your business name at the top of the menu → **Add a business**. Type a test name → **Add business**.
8. Press **Finish later**, then switch back and forth between the two from your business name at the top of the menu, on Home, Ads and Outreach.
9. In the test business: menu → **Your business** → **Business settings and people** → rename it, then invite your second email as an Editor.
10. Open the invite email with the second account, press **Join**. Then, as the owner, make them an Owner, then an Editor again, then **Remove** them.
11. **Remove this business** on the test business: type its name, confirm.

**Me**
- The sign-in emails: Supabase's signature check, links that can only open merismos.io, and each kind of email (confirm, reset, email change, code), by automated tests. Both forms and the emails checked by eye at phone and laptop widths.
- Invites: a link used by the wrong email, an expired link, a cancelled link, an editor trying owner actions, and the last owner trying to leave. Each must be refused.
- Make two people locally, one with two businesses. Try, as each, to read and change the other's facts, campaigns, connections and agent tasks, both through the app and straight against the database.
- Switch business while a platform sign-in is open in another tab, and check the connection lands where Connect was pressed.

**Pass when**
- Different passwords are caught before anything is sent.
- The confirm and reset emails come from your `EMAIL_FROM` address with the Merismos logo and red button, not from Supabase.
- Confirming opens **Step 1 of 6 · Business profile**, with no menu. The other email is refused.
- The new password works, and the old one doesn't.
- The second account starts empty, with none of your first account's data.
- **Add business** opens step 1 for the new business, and it starts empty.
- Switching shows each business's own data, and nothing typed in one shows up in the other.
- The invite arrives; joining opens the test business for the second account; after **Remove** it's gone from their list.
- Removing the test business takes you back to your main business, and it's gone from the list.
- Locally, every attempt to see or change someone else's business is refused.

Live result: Pass, confirmed 27 December 2026.

---

## B. The six steps

### 4. Your business

**You**
1. Step 1: type your website, press **Read my website**. It takes about a minute. Setup shows one step at a time with no menu: the bar at the top says **Step 1 of 6**.
2. Read the profile. Open **More detail** and follow a source link to check a fact. If the profile is right, press **Looks right, save it**. If it needs another pass, press **Start again** and try a page that better describes the offer, or use **Answer a few questions**.
3. Press **Next: Customers** at the bottom. On the next steps you can also press **Skip this step**, or **Finish later** at the top for the full menu.

**Me**
- Read two websites (one small, one large), plus one business with no website through **No website? Answer a few questions**.
- Check every quote against the page it came from.

**Pass when**
- Until step 1 is saved there's no way on except **Finish later**; after it, **Next: Customers** appears.
- The profile describes your business correctly: what it sells, who buys it and how it's sold.
- Every fact shows the page and the exact quote it came from.
- Locally: every quote is really on its page, and the no-website path works.

Live result: Pass, confirmed by the tester. Local live-AI verification was blocked by the configured xAI key.

### 5. Approving facts

*Needs: 4.*

**You**
1. In **Your business → Business profile**, find **Facts we can use in your marketing**. Press **True** beside any correct facts still marked **Needs your OK**. Facts verified against your site may already be marked **Approved**.
2. If a fact is inaccurate, press **Not true**. If all the facts are correct, try this in a test business or use **Undo** after the check and press **True** to restore it.
3. Reload the page and check that your approval and rejection stayed in place.

**Me**
- Write an email, an ad and a plan with one fact left unapproved. Check that fact is never stated, or is flagged.

**Pass when**
- Approved facts stay approved after the reload. "Not true" is gone from what can be used.
- Locally, nothing unapproved is stated without a flag.

Local result: With a simulated AI response, the email and ad flagged a planted unapproved claim and the Best-seller plan dropped its unsupported proof item. Live approval and reload check pending.

### 6. Customers

**You**
1. Step 2: upload a review export (CSV or text), or paste at least five customer notes, one per paragraph.
2. Press **Find what customers say**.

**Me**
- Run it on a review file with a planted fake quote, and check the fake quote is dropped.

**Pass when**
- Top reasons to buy and top complaints, each with how many mention it.
- Quotes are word for word from what you gave.
- Lines for ads use the customers' own words.

Live result: Pass, confirmed by the tester. A local CSV fixture with a simulated AI response also confirmed that invented quotes, phrases and hooks were excluded.

### 7. Competitors

**You**
1. Step 3: **Find competitors**. Set where they sell to your country and the size to about your size.
2. Tick two, add one by website address, then press **Compare with my business**.

**Me**
- The same for a test business, with each filter changed in turn.
- Check every quote is on the competitor's own site.

**Pass when**
- Up to eight competitors that make sense, each with a reason.
- For each: how they describe themselves, pricing, strengths and what they don't say.
- **How you can stand out** gives angles you could really use.

Live result: Pass, confirmed by the tester. Local checks also verified filter handling and flagged a quote attributed to the wrong competitor.

### 8. AI search

**You**
1. In the menu, open **Your business → AI search → Start** (or **Open** if you’ve run it before). You can also open [AI search](https://www.merismos.io/visibility) directly.
2. Under **Set up the check**, click **Write questions for me**. Open **See or edit the questions**, change one question, review the cost beside the button, and click **Run the check**.
3. Open **See every answer and the websites AI used**. Check the mentions, competing brands and sources.
4. Scroll to **Page fixes for AI search** and click **Write page fixes**. Under **Schema markup**, click **Copy** and paste the result into the [Schema Markup Validator](https://validator.schema.org/). Reload Merismos to confirm the fixes stayed saved.
5. Open **How to make this update** under a page. Copy or download its update prompt. After publishing the change on your site, click **Check published page** on the same card. The check shows which saved wording and markup it found.

**Me**
- Run it for a business that AI knows well and one it doesn't. Check the two results differ the way they should.

**Pass when**
- How often you were named, who was named instead, and the websites the answers relied on.
- The questions where you were missing are listed.
- Page fixes: each page shows the question it should answer, a new opening, numbers to show and whose name to show. Openings with no approved fact behind them say **Approve facts first**.
- No made-up numbers: every number is in your approved facts, or starts with "Publish:".
- The schema markup copies. Paste it into https://validator.schema.org and it shows no errors.
- Refresh the page: the fixes are still there.

Live result: Pass, confirmed by the tester before the publishing workflow was added.

### 9. Website check

**You**
1. Open **Your business → Website check → Start**, or go directly to [Website check](https://www.merismos.io/tracking).
2. Check the address in **Your website**, then click **Check my website**. If you don’t have a website, use **Skip this step** in setup.

**Me**
- Check a site with Google tag and Meta pixel, one with a pixel added twice, and one with none.

**Pass when**
- What's in place, what's missing and what's duplicated, most serious first.
- It matches what you know is on your site.

Live result: Pass, confirmed by the tester.

### 10. Weekly summary

**You**
1. Open **Your business → Weekly summary → Start**, or go directly to [Weekly summary](https://www.merismos.io/reports).
2. Scroll to **Where it’s sent**. Select **Email**, enter an address you control, and click **Add Email**. If your address is already listed, use that row.
3. Click **Send a test** beside the address and check your inbox.
4. Return to **This week’s summary** at the top and click **Write it and send it**. If multiple destinations are configured, the button says **Write it and send to all … places** and sends to every listed destination.

**Me**
- Write a summary with every source filled in, and with nothing connected. Check neither breaks.

**Pass when**
- The test arrives from your report.merismos.io address, and in Slack, Teams or Google Chat if added.
- The summary covers AI search, customers, competitors, ads, sales, tracking and one thing to try.
- Your Monday run arrives at about 08:00 UTC, which you see next Monday.

Live result: Pass, confirmed by the tester.

### 11. Home and the menu

*Landing pages, Content, Brand kit, Publicity and Best-seller plan are under **More** in the menu.*

**You**
1. Click **Home** in the sidebar, or open [Home](https://www.merismos.io/). If setup opens, click **Finish later** in the top-right corner. On a phone, tap the menu icon in the top-left corner to open the sidebar.
2. Expand **More** in the sidebar. Check that Landing pages, Content, Brand kit, Publicity and Best-seller plan appear. Open [Your business](https://www.merismos.io/your-business) from the sidebar and check the six step statuses.
3. Return to **Home** and expand **Show more** below the main results. With ads connected, hover or tap a point on the daily chart, then click **Show the numbers** below it. Check that the numbers agree. Check the same layout on your phone.
4. Open **Ads → Show more** to check that the secondary tools are easy to find. Open **Outreach** and **Agent** from the sidebar and check their main actions are easy to spot.

**Me**
- Check Home with nothing done, with half the steps done and with everything done, at phone and laptop widths.
- Check setup mode: no menu until **Finish later** or the last step, back and next skip a step that doesn't apply, and **Finish later** is remembered for each business.

**Pass when**
- The red banner shows the next unfinished step, and on Your business only that step's button is red.
- **More** opens Landing pages, Content, Brand kit, Publicity and Best-seller plan.
- Each page shows one main thing first. Its label says what **Show more** opens.
- With `SHOW_EXAMPLES` off, a new account sees no made-up numbers anywhere: Home says the numbers come once ads are connected, and tools say to set up the business first. With it on, they show, clearly marked as examples.
- The chart, tiles and table agree with each other.

Result: ☐ Pass ☐ Fix needed

---

## C. Ads

For tests 12 to 15, use a small or test campaign. Google needs your sign-in email on the Google test-user list. TikTok and X need their approvals first. Skip a platform until it's ready and come back to it.

### 12. Connect Facebook & Instagram

**You**
1. **Ads** → the Facebook & Instagram box → **Connect**.
2. Sign in, pick the ad account and come back.
3. Then **Disconnect**, and connect again.

**Me**
- Check the sign-in link the app builds: the right app, permissions and return address.
- Against the stand-in, check an expired login and a removed ad account each show plainly.

**Pass when**
- The box says Connected. Campaigns and numbers show.
- The Spent tile splits Facebook and Instagram.
- Disconnect removes it at once, and connecting again works.

Result: ☐ Pass ☐ Fix needed

### 13. Connect Google Ads

**You**
- The same as 12, with the Google Ads box. If you use a manager account, pick an account under it.

**Me**
- The same checks, including a manager account and a Google account with no ads access.

**Pass when**
- Connected, with numbers.
- An account with no ads access gets a plain reason, not "expired".

Result: ☐ Pass ☐ Fix needed

### 14. Connect TikTok

**You**
- The same as 12, with the TikTok box.

**Me**
- The same checks against the TikTok stand-in.

**Pass when**
- Connected, with numbers.

Result: ☐ Pass ☐ Fix needed

### 15. Connect X

**You**
- The same as 12, with the X box.

**Me**
- The same checks against the X stand-in. X sends numbers in 7-day pieces, so I check 30 days add up.

**Pass when**
- Connected, with numbers.

Result: ☐ Pass ☐ Fix needed

### 16. Numbers and decisions

*Needs: at least one of 12 to 15.*

**You**
1. Compare spend, results and cost per result for two campaigns with the platform's own Ads Manager, for the same 30 days.
2. Read each campaign's decision and its reasons.

**Me**
- Give the stand-in a campaign that fits each decision: Pause, Revise, Give it more, Keep going, Too early, Paused. Check each gets the right one and true reasons.

**Pass when**
- The numbers match Ads Manager. Small timezone differences on the last day are fine.
- Every reason is true when you check it.

Result: ☐ Pass ☐ Fix needed

### 17. New ad wording

**You**
1. On a campaign marked Revise, press **Write new versions**. If none is marked Revise, use **New ad ideas** at the bottom.
2. Copy one.

**Me**
- The same for each platform's format, and check the length limits: Google 30 and 90 characters, X post length.

**Pass when**
- Six versions in the right shape for the platform.
- They use only approved facts.

Result: ☐ Pass ☐ Fix needed

### 18. Approved changes

**You**
1. On a test campaign: **Pause this campaign** → **Yes, do it**. Check Ads Manager.
2. **Turn back on** → **Yes, do it**.
3. **Change budget** by a small amount.

**Me**
- Try a budget change of more than half, and a campaign from another account. Both must be refused.
- Check each change is in the audit log.

**Pass when**
- Each change shows in Ads Manager within seconds.
- Nothing happens until **Yes, do it**.

Result: ☐ Pass ☐ Fix needed

### 19. HubSpot

**You**
1. **Ads** → **Connect HubSpot**, and sign in.

**Me**
- Check with no deals, and with won deals.

**Pass when**
- HubSpot shows Connected.
- With won deals, the fourth tile becomes **Ad spend per new customer**.
- Nothing in HubSpot changes.

Result: ☐ Pass ☐ Fix needed

### 20. Daily connection check

**You**
1. The morning after you connect, look at the Ads boxes.
2. Optional: remove Merismos from your Facebook business integrations, and wait a morning.

**Me**
- Against the stand-ins, break each platform's login in turn.
- Check one email per new problem, none for a problem already reported, and a warning 10 days before a Facebook login ends.

**Pass when**
- A healthy connection stays quiet.
- A broken one shows **Stopped working** on Ads, and you get one email about it.

Result: ☐ Pass ☐ Fix needed

---

## D. Outreach

For tests 22 to 27 use 5 inboxes you control, **each on a different domain**: Gmail, Outlook, Yahoo, a work address and one more. Don't use your workspace's own domain; it's left out on purpose.

### 21. Connect Instantly, Apollo and Cal.com

**You**
1. **Outreach**: paste your Instantly API key (scope all:all).
2. Optional: paste an Apollo key.
3. Paste a Cal.com key. It's under Settings → Security in Cal.com and starts `cal_`.

**Me**
- The same against the stand-ins, plus a wrong key, an expired key and a mailbox with paused warm-up.

**Pass when**
- Your mailboxes show with warm-up scores. Any that can't send say why.
- Apollo and Cal.com show Connected.
- A wrong key gets a plain message.

Result: ☐ Pass ☐ Fix needed

### 22. Who to email

**You**
1. **New campaign** → **Paste my own list**: your 5 test addresses, one per line, with first names.
2. Add a repeat of one, and an address at your own domain.
3. Optional, with Apollo: **Find people**, tick two, **Get emails**.

**Me**
- Paste 500 people in CSV form with mistakes in it. Check repeats, your own domain and anyone on the do-not-email list are removed.
- Reload part way and check nothing is lost.

**Pass when**
- 5 people on the list. The repeat and your own domain are gone.
- With Apollo, only people with verified emails show.

Result: ☐ Pass ☐ Fix needed

### 23. Writing the emails

**You**
1. **Write my emails**.
2. **Test a version B**.
3. Edit one line in each.

**Me**
- Plant a placeholder Instantly can't fill and an unapproved fact. Check both are flagged.
- Check a half-written version B blocks starting.

**Pass when**
- Three short emails and a version B with a different subject and opening.
- Your name, postal address and the opt-out line are under each email.

Result: ☐ Pass ☐ Fix needed

### 24. Checks and start sending

*Needs: 21 to 23. If HubSpot is connected, make one test address a customer in HubSpot first.*

**You**
1. Pick one mailbox, 10 a day, your time zone. Tick the permission box.
2. **Check and start** → **Start sending** → **Yes, start sending**. Do this on a weekday, between 9 and 5 in that time zone.
3. In Instantly, open the new campaign.

**Me**
- Start against the stand-in with every check failing in turn, and check each one blocks.
- Check what Instantly receives: the schedule is Monday to Friday, both versions are there, and tracking is off.

**Pass when**
- "Sending has started". If you set up a HubSpot customer, it says 1 was left out because of HubSpot.
- In Instantly: Monday to Friday, 9 to 5, two variants on step 1, open and click tracking off.
- During the sending hours, version A or B arrives in each inbox, with your name, address and opt-out line underneath.

Result: ☐ Pass ☐ Fix needed

### 25. Campaign numbers

**You**
1. Compare the campaign's emailed count with Instantly's.
2. **Pause** → confirm, then **Resume**.
3. **Pause all sending**, then resume.

**Me**
- Feed the stand-in each situation: too early, over 3% bounced, over 2% asked to stop, under 1% replies, 5% or more replies, Instantly stopped it. Check the line Merismos shows for each.

**Pass when**
- The numbers match Instantly.
- Pause and resume show in Instantly too.

Result: ☐ Pass ☐ Fix needed

### 26. Replies

*Needs: 24. Leave the agent rules on Ask me for this test.*

**You**
1. Reply from the test inboxes:
   - **Inbox 1:** "Sounds good, can we talk Thursday?"
   - **Inbox 2:** "How much does it cost?"
   - **Inbox 3:** "Not now, try me on" a date 2 days from now.
   - **Inbox 4:** "Please remove me"
   - **Inbox 5:** an out-of-office reply.
2. A few minutes later, press **Check for new replies** on the campaign.
3. Edit the answer to inbox 1 and **Send this answer**.

**Me**
- All seven reply kinds at once against the stand-in, including a reply in another language and a long thread.
- Check a stop request goes on the do-not-email list and Instantly's block list.

**Pass when**
- Each reply is sorted right: inbox 1 Interested, 2 Has a question, 3 Not now, 4 Asked to stop, 5 Out of office.
- Inbox 1 gets your answer in the same thread.
- Inbox 4 is on the do-not-email list.

Result: ☐ Pass ☐ Fix needed

### 27. Meetings

*Needs: 21 (Cal.com) and 24.*

**You**
1. From inbox 1, book a meeting through your Cal.com link.
2. Press **Run now** on the Agent page, or wait for the next scheduled run.

**Me**
- Bookings from people not emailed, cancelled bookings, and bookings from before the campaign. None should count.

**Pass when**
- The campaign shows **Meetings 1** and who booked.
- Anything waiting for inbox 1 is closed.

Result: ☐ Pass ☐ Fix needed

---

## E. The agent

### 28. Agent controls

**You**
1. **Agent** → **Run now**.
2. **Stop the agent**, then **Turn it on**.
3. Switch one rule between Off, Ask me and On its own, and reload.

**Me**
- Press Run now twice at once and check only one run happens.
- Check a stopped agent does nothing on a scheduled run.

**Pass when**
- The run finishes and says what it did.
- The status changes each time. While stopped, Run now is replaced by Turn it on.
- The rule keeps its setting after the reload.

Result: ☐ Pass ☐ Fix needed

### 29. Replies on its own

*Needs: 26.*

**You**
1. Set **Answer questions** to On its own.
2. Ask another question from inbox 2.
3. Open the Agent page, and reload after a minute.

**Me**
- 25 questions in one day. Check it sends 20 on its own and asks you about the rest.
- Check nothing is sent twice when two runs overlap.

**Pass when**
- The answer arrives in inbox 2 by itself.
- It shows in **Done lately** as sent on its own.
- With HubSpot connected and allowed to add contacts: inbox 1 (interested) is now a HubSpot contact, with the first name you gave.

Result: ☐ Pass ☐ Fix needed

### 30. Follow-ups on the day asked

*Needs: 26, inbox 3.*

**You**
1. Check the date from inbox 3 shows under **Coming up** on the Agent page.
2. On that morning, look under **Waiting for you**.

**Me**
- Dates in many forms ("March", "after the holidays", a date in the past, nothing at all). Check each lands on a sensible day.
- Check someone who asked to stop in the meantime gets nothing.

**Pass when**
- On the day, a follow-up draft is waiting for you, or it's sent if that rule is On its own.
- **Don't follow up** removes it.

Result: ☐ Pass ☐ Fix needed

### 31. Ads tasks

*Needs: 16.*

**You**
1. **Run now**. Look at **Waiting for you** for Pause, Give it more, Turn back on or New wording.
2. **No, dismiss** one, then **Run now** again.
3. On a test campaign, press **Yes** on one.

**Me**
- Four pauses and three raises suggested in one day, with both rules On its own. Check it does 3 and 2 and asks about the rest.
- Check a raise twice in 3 days is refused, and a dismissed task stays quiet for a week.

**Pass when**
- Each task has its reasons.
- A dismissed one doesn't come back.
- **Yes** makes the change in Ads Manager and moves the task to **Done lately**.

Result: ☐ Pass ☐ Fix needed

### 32. Mailbox protection

Hard to cause for real: it needs 30 emails sent with more than 3% bounced, or more than 2% asking to stop.

**You**
- Nothing to do. If it ever happens, you'll see it in **Done lately** and in the daily email.

**Me**
- Push a stand-in campaign over each limit. Check it's paused in "Instantly", the task says why, and it's not paused twice.

**Pass when**
- Locally, both limits pause the campaign, and nothing below them does.

Result: ☐ Pass ☐ Fix needed

### 33. The daily email

**You**
- After a scheduled run that found something new, check your inbox.

**Me**
- Runs with nothing new, with new things, and with the same problem two days running. Check there's an email only when something's new.

**Pass when**
- One email to owners and editors, listing what's waiting, what it did and what it couldn't do.
- The button opens the Agent page.
- If the weekly summary goes to Slack, Teams or Google Chat, the same note appears there.

Result: ☐ Pass ☐ Fix needed

---

## F. Growth

### 34. Content

**You**
1. **Content**: pick two competitors and two places to look, last 30 days.
2. Press **Find what's working and make my content**.
3. Open three of the links.

**Me**
- Check every link was really returned by the search, and that the posts are recent.

**Pass when**
- Trending posts and competitor posts, each with why.
- **Your piece for this week**, and five to seven pieces around it with a posting plan.
- The links open real, recent posts.

Result: ☐ Pass ☐ Fix needed

### 35. Best-seller plan

**You**
1. **Best-seller**: read the eight readiness checks.
2. **Write my plan**.
3. Press one of the "This week" buttons.

**Me**
- The plan for a business with only step 1 done and one with everything done. Check the second is clearly sharper.

**Pass when**
- The checks match what you've done.
- The plan only states approved facts, and each button opens the right page.

Result: ☐ Pass ☐ Fix needed

### 36. Help and the test calculator

**You**
1. Open **Help** and read two answers.
2. Open the test calculator: 500 visitors a day, 2% sign up, hoping for 20% better.

**Me**
- Check the calculator against a standard sample-size formula for a range of inputs.

**Pass when**
- The answers are clear and current.
- The calculator gives a number of days to run and a plain verdict.

Result: ☐ Pass ☐ Fix needed

---

## G. Trust

### 37. Limits, costs and the audit log

**You**
1. Before any paid step, check the time and cost are shown before you press it.
2. Look at the costs of the runs you did today.

**Me**
- Run 41 research jobs in one day for one business. Check the 41st is refused with a plain message.
- Check every change from tests 18, 24, 25, 26, 29 and 31 is in the audit log, with who did it: you or the agent.
- Check a disconnected platform's stored login is really gone.

**Pass when**
- The cost shows first every time.
- Locally, the limit and the audit log hold.

Result: ☐ Pass ☐ Fix needed

---

## H. Landing pages and conversions

### 38. Landing pages

**You**
1. Open **Landing pages**. Type what visitors should do (for example "Book a free call") and press **Write it for me**.
2. Read both versions. Change a headline, press **Save changes**, then **Preview** each version.
3. Add your privacy policy link and save. Press **Put it live**.
4. Open the address in a private window. Fill in the form with an email you can check.
5. Open it again in another private window (or another browser) and fill it in with a second email.
6. Back on the page in Merismos: check the visitors, the leads and where they came from. Press **Download all (CSV)**.
7. Open the address with `?utm_source=test&utm_campaign=may` on the end and send the form once more.
8. Press **Turn off**, then open the address again.

**Me**
- On the test database: drafts can't be seen from outside, the same email on the same page isn't saved twice in a day, more than 5 tries in 15 minutes from one place are refused, and someone outside the business can't read the pages, numbers or leads.
- The A/B maths: no verdict before 50 visitors on each version and 10 leads; a clear difference is called; a small one says how many more visitors would settle it.

**Pass when**
- Every number and promise on the page is in your approved facts, or you wrote it.
- Each visitor counts once, and a preview isn't counted.
- Each lead shows in Merismos, with "test · may" for step 7. The owners get an email for each new lead (when email is set up).
- The CSV opens in a spreadsheet with every lead.
- After **Turn off**, the address shows "not found" and the form can't be sent.

Result: ☐ Pass ☐ Fix needed

---

### 39. Server-side conversions

**You**
1. Open **Website check**. Under "Send leads and sales to your ad platforms from the server", add your Meta pixel ID and a Conversions API access token from Events Manager. Press **Save**.
2. In Events Manager, open **Test events** and copy the test code. Paste it in Merismos and press **Send a test to Meta**. Check it shows in Events Manager.
3. Do the same for TikTok if you use it.
4. Leave a lead on your live landing page (test 38). Check "Recent events" shows a lead sent to Meta, and that it shows in Events Manager → Overview within an hour.
5. Press **Make a site key** and copy it. Run the example from "For your developer" with your key (or ask me to). Check the sale shows in Recent events.
6. Press **Make a new key**, then run the example again with the old key. It should be refused.

**Me**
- The hashing and normalising rules, the Meta and TikTok event shapes, and the site key format (tests).
- On the test database: another business can't see your settings or events, and the same event id is only logged once.

**Pass when**
- The test events show on the platforms, and real leads and sales show as "Sent".
- A wrong token or pixel shows the platform's reason in Recent events.
- The old site key stops working as soon as a new one is made.

Result: ☐ Pass ☐ Fix needed

### 40. Follow-up emails

**You**
1. Open **Landing pages → Follow-up emails**. Press **Write them for me** (or edit the starter emails). Set **Replies go to** to your email and press **Save emails**.
2. Press **Send me a test** on each email. Check they arrive, show your business's name as the sender, and that replying goes to your address.
3. Press **Turn on**. Leave a lead on your live landing page with an email you can check.
4. Next afternoon (after 15:00 UTC), check the lead got email 1 (unless it landed in the 1 in 10, shown on the lead as "Gets no follow-ups").
5. On that lead, press **Became a customer**. Check no more emails arrive and **Do the emails work?** counts them.
6. Leave a second lead and click **Unsubscribe** in its first email. Then leave a third lead with the same email: it shouldn't get emails.

**Me**
- On the test database: about 1 in 10 of 400 new leads went to the no-email group; leads from before the emails were on aren't enrolled; unsubscribing stops every email to that address in that business; owners can mark a customer but can't change a lead's email.
- The timing, the name filling, the unsubscribe footer and the comparison maths (tests).

**Pass when**
- Emails arrive on the right days, only to leads in the email group, and stop on customer, unsubscribe or **Stop emails**.
- Every email has the unsubscribe line.

Result: ☐ Pass ☐ Fix needed

## I. More tools

### 41. Competitors' ads

Needs test 7 (competitors found) and test 12 (Facebook connected).

**You**
1. Open **Competitors**. Under **Their ads on Facebook and Instagram right now**, press **Look at their ads**.
2. If Meta asks you to confirm your identity, the card says so. Do it at facebook.com/ID, wait a few minutes, and press **Look again**.
3. Press **See it** on one ad. It should open that ad in Meta's Ad Library.

**Me**
- Advertiser matching, longest-running first, repeats removed, and that Meta's own snapshot link (which carries the login token) is never kept (tests).
- The card without a Facebook connection and without competitors: the button is off and the reason is shown.

**Pass when**
- Each competitor shows their own ads (not ads from pages that only mention them), with days running, or "No live ads found" when they have none in the EU or UK.
- **What none of them say, and you can** uses only facts you approved.
- Reload the page: the result is still there.

Result: ☐ Pass ☐ Fix needed

### 42. Video ads

**You** (in Chrome, Edge or Safari on a computer)
1. Open **Ads → Video ads**. Type what viewers should do (e.g. "Book a call") and press **Write 3 scripts**.
2. Pick a script, change the words of one scene, pick **Feed (4:5)**, and press **Play**.
3. Press **Make the video** and keep the tab in front until it finishes. Press **Download** and play the file.
4. If you've added `ELEVENLABS_API_KEY` in Vercel: tick **Add the voiceover**, press **Play**, then **Make the video** again. The download should have the voice.

**Me**
- Timing, stretching scenes to the voice, fitting words on screen, file names and colour contrast (tests).
- A real MP4 recorded in Chrome from the example scripts: H.264, 1080 by 1350, the right length.
- The voice route only reads words from a saved script in your own business, and each voiceover counts towards the 40 runs a day.

**Pass when**
- The words are big and readable on a phone, every scene shows long enough to read, and the last card shows your name, the call to action and your website.
- The file plays and Meta or TikTok Ads Manager accepts it.
- No script states anything you haven't approved, or it says **Check before using**.

Result: ☐ Pass ☐ Fix needed

### 43. SEO pages

Before: in Google Cloud, turn on the Search Console API and add the redirect URL and scope (docs/07, section 1, step 10).

**You**
1. Open **Landing pages → SEO pages**. Name a set, write a title like "Invoice reminders for {industry}", and paste 5 to 10 rows from a spreadsheet with at least 4 columns. Add one row that copies another row's details. Check the line under the box says which rows pass and why one doesn't. Press **Save and check the rows**.
2. Press **Write N pages**. Read two of them with **Read it**. Approve the good ones; press **Write again** on any marked **Blocked**.
3. Type the folder the pages would live in on your website, press **Save**, then **Download** the CSV and the sitemap. Open the CSV in a spreadsheet: one row per approved page, with the HTML.
4. Press **Connect Google Search Console** and sign in with the login that has your website. Back on the set, the property is picked for you.
5. Optional, only if you really put a page live: press **They're live on my website**, then **Check now** a few days later.

**Me**
- The checks before and after writing, reading pasted tables and CSV files, the export, the sitemap and the watch states (tests).
- On the test database: another business can't see, add or change your sets or pages, can't put a page into your set, and visitors can't read them at all.
- The screens on a computer and a phone.

**Pass when**
- No two pages in a set read like copies, and each uses its own row's details.
- The CSV opens cleanly, and the sitemap lists the approved pages at your folder's address.
- Search Console connects and shows your property.

Result: ☐ Pass ☐ Fix needed

### 44. LinkedIn and Microsoft Ads

Needs the LinkedIn app with the Advertising API approved, and the Microsoft app and developer token (docs/07, sections 3 and 6), with their keys in Vercel. Either one can be tested on its own.

**You**
1. Open **Ads**. The boxes at the top now include **LinkedIn** and **Microsoft Ads**. Without keys, each says "Not set up yet".
2. Press **Connect** on **LinkedIn**, sign in, and allow access. Pick the ad account if you have more than one.
3. Press **Connect** on **Microsoft Ads**, sign in with the login you use at ads.microsoft.com, and pick the account.
4. On each platform's page, check the numbers against Campaign Manager or Microsoft Ads for the same 30 days.
5. Optional, only on a campaign you don't mind changing: **Pause this campaign**, then **Yes, do it**. Check it's paused on the platform, then **Turn back on**.

**Me**
- Reading LinkedIn's and Microsoft's answers: campaigns joined to their numbers, Microsoft's zipped report, error messages that say when to reconnect, shared budgets left alone (tests).
- The Ads page with six boxes, on a computer and a phone.

**Pass when**
- Spend, clicks and results match the platform (LinkedIn's results are lead form fills plus website conversions; Microsoft's are conversions).
- The day-by-day chart fills in.
- A change only happens after **Yes, do it**, and shows up on the platform.

Result: ☐ Pass ☐ Fix needed

### 45. Make one like this

Needs test 34 (a Content run).

**You**
1. Open **Content**. Each trending and competitor post has a tag: **Worth making yours**, **Could work** or **Not for you**, and a **Borrow** line. The ones worth making come first.
2. Press **Make one like this** on a competitor post marked **Worth making yours**.
3. Reload the page: the three versions are still there.

**Me**
- The ordering, the "repeats their wording" check (8 words in a row), and that the post is taken from the saved run, never from the browser (tests).

**Pass when**
- Three versions: one on the same platform and format, two with a different hook or channel.
- None uses the competitor's name, slogan or wording, and each says what it borrows.
- Facts are only approved ones, or marked.

Result: ☐ Pass ☐ Fix needed

### 46. Brand kit

**You**
1. Select your business, then open **More → Brand kit**. Press **Read from my website**. If your site has a dedicated guide, also try pasting its address into **Brand page URL** and reading again. Use **View source** beside the imported colours, fonts and logo to compare them against the published values. Press **Save brand kit**, then reload and check that the values and links are still there.
2. Press **Write it for me** under Tone of voice, edit it, and save.
3. Try a text logo: **Use this** on one, save, then **Download as PNG**.
4. Open **Ads → Video ads**: the colours start as your brand's. Open one of your live landing pages: your logo is at the top and the button is in your main colour.
5. Make new content or ads: they should sound like your tone of voice.

**Me**
- Reading colours, fonts and logos from a page; refusing SVGs with scripts or outside links; the palettes' contrast; the text logos (tests).
- On the test database: another business can't see or change your kit, visitors can't read it, and a landing page shows your brand only once it's live.
- The screens on a computer and a phone.

**Pass when**
- The colours and logo match your website (or what you set).
- Landing pages, video ads and new writing use them.

Result: ☐ Pass ☐ Fix needed

### 47. Publicity

**You**
1. Open **Publicity**. Write a real piece of news, fill in the quote and contact, and press **Write the press release**.
2. Press **Find journalists**. Open two of their recent pieces.
3. On one, type your own email address as theirs and press **Open in my email**: the pitch opens in your email app. Don't send it to a journalist yet.
4. Press **Put it on my media kit**, fill in the media kit, **Save**, then **Publish the page**. Open the page in a private window, then **Hide the page**.

**Me**
- The newswire format, the email links, approved facts only on the media kit, its address (tests).
- On the test database: another business can't see, change or publish your media kit; visitors only see it once it's published.

**Pass when**
- The release states only your news and approved facts.
- Every journalist's recent piece opens and is about your market.
- The media kit shows your logo and colours, and disappears when hidden.

Result: ☐ Pass ☐ Fix needed

---

## Not testable yet

- **Adding interested people to HubSpot**: built, but waits on the one-time HubSpot setup step (see docs/08, section 11).
- **Customers outside your test lists on Facebook, Google, TikTok, X and LinkedIn**: waits on each platform's app approval.
