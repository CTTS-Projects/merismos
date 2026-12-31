# What Merismos can do (as of 15 December 2026)

Merismos is a marketing assistant for small businesses. It studies the business, its customers, its competitors and its ads, then tells the owner the one thing to do next, in plain words. It suggests; the owner decides. Nothing is posted, sent or changed in an ad account until the owner presses **Yes**.

This document walks through everything that works today, as user stories, in the order a new customer meets it. Each story says who wants what and why, what they do on screen, and what Merismos does behind it.

**Who's who**

- **The owner**: runs a small business and does their own marketing. No marketing background is assumed.
- **A team member**: someone the owner works with in the same workspace.
- **You**: the person running Merismos (the platform owner).

---

## 1. Finding Merismos and getting in

**Story 1.1: See what it is in one screen**
*As an owner, I want to understand what Merismos does in a few seconds, so I can decide whether to try it.*

- merismos.io is one screen: "Know your next marketing move", one line explaining it, and the Merismos mark building itself from small squares, with example "next moves" rotating beside it.
- Privacy, Terms and Contact are in the footer. Google and Meta check for these.

**Story 1.2: Join the waiting list**
*As an owner, I want to leave my email, so I'm told when I can start.*

- While sign-ups are limited (`ALLOWED_EMAILS` set), the page shows one email box and "Get early access".
- The request is saved privately in the database, and an email notification goes to your contact address.
- When sign-ups are open, the box becomes a "Get started" button.

**Story 1.3: Sign in**
*As an owner, I want my own account, so my business's data is private.*

- Email and password. Each person belongs to a workspace (their business). Everything below is saved to that workspace and only its members can see it. The database enforces this.

**Story 1.4: Run several businesses from one account**
*As an owner of more than one business, I want them all under one login, so I don't juggle accounts.*

- The business name at the top of the menu lists every business in the account. Pressing one switches to it; every page then shows that business only.
- **Add a business** asks for its name and opens step 1 for it. Each business has its own facts, ad connections, Outreach keys, agent and weekly summary, and its own daily limits.
- Up to 10 businesses per account. A platform sign-in always lands in the business where Connect was pressed.

**Story 1.5: Bring my team in**
*As an owner, I want my colleagues in the same business, so we work from the same facts and they get the alerts too.*

- **Business settings and people** (in the business list at the top of the menu): rename the business, see who's in it, invite someone by email as an **owner** or an **editor**, change roles, remove people, or leave.
- The invite email has a link that works for 14 days, and only with that email address. It lets them create an account even while sign-ups are limited. If email isn't set up, the owner copies the link instead.
- Owners can do everything; editors can do everything except manage people and remove the business. Both get the agent's emails and connection alerts. A business always keeps at least one owner.
- **Remove this business** deletes everything in it, including stored logins, after typing its name. It waits while an email campaign is still sending.

---

## 2. Home: the picture at a glance

**Story 2.1: Know what to do next**
*As an owner, I want the next step in front of me, so I never wonder where to start.*

- A red banner shows the next unfinished step (1 of 6), why it matters, and a Start button.

**Story 2.2: See how my marketing is doing**
*As an owner, I want my last 30 days in pictures, so I can tell in seconds if things are getting better or worse.*

- **Four tiles**: money spent, results (leads or conversions), cost per result, and how often AI assistants name the business. Each shows the change against last week and a small trend line.
- **Spend and results per day**: a chart of the last 30 days across every connected ad platform. Hover, or use the arrow keys, to read any day; "Show the numbers" opens the table.
- **Where the money goes**: spend per platform, or the biggest campaigns, with the cheapest results in red.
- **What to do with your ads**: how many campaigns to pause, revise or give more money, and the top three.
- **Best-seller readiness**: eight checks of what's in place (see section 7).
- **Trending in your market** and **Why customers buy**: the latest from Content and Customers.

Before anything is connected, Home shows clearly labelled example numbers.

---

## 3. The six steps

### Step 1: Your business

**Story 3.1: Get a business profile without writing one**
*As an owner, I want Merismos to learn my business from my website, so I don't fill in forms.*

- The owner types their website address. Merismos reads the site (about a minute, 5–15 cents) and writes a short profile: what it sells, who buys it, their problem, what they get, how it's sold, and the best customer groups to go after.

**Story 3.2: Approve the facts Merismos may use**
*As an owner, I want to confirm every fact before it's used in marketing, so nothing untrue goes out under my name.*

- Every fact comes with the page it was found on and the exact quote. The owner marks each one approved or "Not true".
- **Only approved facts are ever stated** in ads, content or plans. Anything else is written as a question or in customers' own words.
- "We'll never say this about you" lists claims to avoid (for example "guaranteed payment").

### Step 2: Customers

**Story 3.3: Learn what customers love and what annoys them**
*As an owner, I want to see patterns in my reviews and notes, so I fix the right things and use customers' own words.*

- The owner uploads review exports (CSV or text) or pastes notes. Merismos finds the top reasons to buy, the top complaints with how many mention each, quotes checked word for word against the source, and ready-to-use lines for ads.
- 1–3 minutes, 5–50 cents.

### Step 3: Competitors

**Story 3.4: Find the right competitors**
*As an owner, I want to find the competitors that matter to me, so I'm not compared with the wrong companies.*

- **Find competitors**, with filters:
  - **Where they sell**: a country, region or city.
  - **Size**: any, about my size, or the big names.
  - **Kind**: the same kind of product, other ways to solve the same problem, or both.
- Merismos searches the web and returns up to eight, each with a name and a one-line reason. The owner ticks the ones to compare (up to four) or types their own.

**Story 3.5: See where I can stand out**
*As an owner, I want to know how competitors sell themselves and what they don't say, so I can claim an angle they've left open.*

- For each competitor: how they describe themselves, who they sell to, pricing, strengths, what they don't say, and the proof they show (quotes checked against their site).
- **How you can stand out**: angles to own, each with the reason, plus a list of what not to copy.
- About 2 minutes, 5–40 cents.

**Story 3.5b: See the ads my competitors are running**
*As an owner, I want to see the Facebook and Instagram ads my competitors keep running, so I know what works for them and what nobody is saying.*

- On the same page, **Look at their ads** looks up the competitors from 3.5 in Meta's public Ad Library, using the owner's own Facebook connection.
- For each competitor: up to 8 of their own live ads (not ads from other pages that mention them), longest-running first, with how many days each has run, the headline, the text, where it shows, and a link to the ad in the Ad Library.
- What each one keeps saying, and **what none of them say, and you can**, using only approved facts.
- About a minute, about 1 cent. The newest result is kept and shown on the page.

### Step 4: AI search

**Story 3.6: Find out if AI assistants recommend me**
*As an owner, I want to know whether ChatGPT-style assistants mention my business when buyers ask, because more buyers ask them than search.*

- Merismos writes the questions buyers ask (editable), asks Grok (and Claude, when that key is set) with live web search, and reports:
  - how often the business is named;
  - which competitors are named instead;
  - which websites the answers rely on;
  - the questions where the business is missing.
- Cost is shown before running, usually around 20 cents.

**Story 3.6b: Make my pages easy for AI to quote**
*As an owner, I want to know what to change on my website so AI assistants quote it, without making anything up.*

- On the same page, **Write page fixes** takes up to 10 pages read in step 1, the approved facts and the latest check's missing questions. For each page it writes:
  - the buyer question the page should answer;
  - a new opening of two sentences that answers it directly, using only approved facts (a page with no approved fact behind it is marked **Approve facts first**);
  - up to three numbers to show, or the number to publish when none is approved yet;
  - whose name and role to show, and one more change.
- It also writes 3 to 6 FAQ answers (kept only when an approved fact backs them) and the schema markup to paste into the page (who you are, plus the FAQ). The markup is built by Merismos, not by the AI, so it is always valid.
- About a minute, 5–15 cents. The newest result is kept and shown on the page.
- The llms.txt summary file sits under it, ready to copy.

### Step 5: Website check

**Story 3.7: Make sure my numbers can be trusted**
*As an owner, I want to know my website records visits and sign-ups correctly, before I spend on ads.*

- Merismos loads the site and checks the tracking tags (Google tag, Meta pixel, TikTok pixel, consent and others). It lists what's missing, duplicated or broken, most serious first. About 30 seconds, free.

**Story 3.7b: Let my ad platforms count the results pixels miss**
*As an owner, I want Meta and TikTok to count every lead and sale, even when a browser blocks their pixel, so their ads learn who buys.*

- On the same page, the owner adds the Meta pixel ID and a Conversions API access token (made in Events Manager), and/or the TikTok pixel code and an Events API access token. Tokens are encrypted; only their last four characters are shown again.
- Every lead from a Merismos landing page is then sent to both as a lead (switchable). It includes the hashed email, the visitor's IP address and browser, and the ad click id when there is one.
- The business's own website, shop or Zapier can report sales and sign-ups to `/api/events` with a site key. Merismos sends each one on. The key is shown once and stored only as a hash. Making a new key stops the old one.
- **Send a test** sends a made-up lead with the platform's test code, so it shows under Test events and doesn't count. The platform's reply is shown.
- Email and phone are normalised and hashed before they leave. Merismos keeps only a log: the event, its value, where it came from, and what each platform said. The same event id is never sent twice.
- At most 120 events a minute per business from the website.

### Step 6: Weekly summary

**Story 3.8: One short report every Monday**
*As an owner, I want a weekly summary in the place I already read, so I keep up without logging in.*

- The summary pulls everything together:
  - what changed in AI search;
  - customers and competitors;
  - ad spend and results on every connected platform;
  - sales from HubSpot;
  - tracking problems;
  - one thing to try next.
- **Where it's sent**: email addresses, Slack, Microsoft Teams or Google Chat (several at once). "Send a test" checks each one.
- It writes itself every Monday at 8:00 UTC, and the owner can also press "Write it and send it" at any time.

---

## 4. Ads

**Story 4.1: Connect my ad accounts myself**
*As an owner, I want to connect my own ad accounts with my own login, so Merismos can read them without me sharing passwords.*

- The top of the Ads page has a box per platform: **Facebook & Instagram**, **Google Ads**, **TikTok**, **X**, **LinkedIn** and **Microsoft Ads**. Each says whether it's connected, and the ones that aren't have a **Connect** button. Clicking a box shows that platform's numbers. The owner signs in on the platform's own page, picks the ad account (Google manager accounts are handled), and returns.
- Connections are encrypted and belong to the workspace. Disconnect deletes the stored access straight away.
- Instagram ads come with Facebook (same ad account). The Spent tile shows the split, for example "Facebook $2,290 · Instagram $1,410".
- **LinkedIn** counts lead form fills and website conversions as results. LinkedIn asks people to sign in again every 60 days; the morning check emails 10 days before.
- **Microsoft Ads** (Bing search, and Microsoft's other networks) signs in with the login used at ads.microsoft.com. A campaign that shares its budget with others has its budget changed in Microsoft Ads itself.

**Story 4.2: See what each campaign costs and brings in**
*As an owner, I want every campaign's spend, results and cost per result in one place, so I can compare them fairly.*

- Tiles for spend, leads or conversions, cost per result, and either click rate or, with HubSpot connected, **ad spend per new customer**.
- A day-by-day chart for that platform, and a table of every campaign (status, daily budget, spend, results, cost per result).

**Story 4.3: Get a clear decision for every campaign**
*As an owner, I want to be told plainly whether to pause, continue or change each campaign, with the reasons, so I stop guessing.*

Each campaign gets one decision, judged against the account's own averages over 30 days:

| Decision | When | What the owner can do |
|---|---|---|
| **Pause** | Spending real money with no results, or results costing over 3× the average | **Pause this campaign** |
| **Revise** | People have seen it 4+ times, about half the usual share click, or results cost 1.5–3× the average | **Write new versions** (below) |
| **Give it more** | The cheapest results, at 3 or more | **Change budget** (+20%) |
| **Keep going** | Results cost about what's expected | Nothing |
| **Too early** | Fewer than 1,000 people have seen it | Wait a few days |
| **Paused** | Already off; "worth turning back on" if it did well | **Turn back on** |

Every decision lists 2–4 reasons with the numbers behind them, for example: "$690 spent in 30 days, 19% of all your ad money. Your other campaigns get a lead for about $55.40, so this has had the money for 12 of them."

**Story 4.4: Revise tired ads with new content**
*As an owner, I want fresh versions of a campaign's ads written for me, so I can fix a tired campaign without starting over.*

- **Write new versions** on a Revise decision writes six replacements aimed at that campaign's problem, in the right format for the platform (Facebook text, Google 30/90-character lines, a TikTok spoken script, an X post, LinkedIn sponsored content, Microsoft search lines). Each uses only approved facts and can be copied in one click. About a minute, 2–5 cents.
- **New ad ideas**, at the bottom of each platform's page, writes six fresh ads for that platform from approved facts and customers' words.

**Story 4.4b: Make short video ads**
*As an owner, I want short video ads for Reels, Stories, TikTok and the feed, without filming anything or hiring an editor.*

- **Ads → Video ads → Write 3 scripts** writes three short videos from different angles: 3 to 5 scenes of big words on screen, a closing card with the business name, the call to action and the website, and a voiceover script. Only approved facts are stated; a script that leans on anything else is marked **Check before using**. About 30 seconds, 1–3 cents.
- The owner can change the words of any scene, pick the shape (9:16, 4:5 or 1:1) and the colours, and press **Play** to watch it.
- **Make the video** records it in the browser and gives an MP4 to download (Chrome, Edge and Safari; Firefox saves WebM). Upload it in Meta, TikTok or X yourself.
- **Add the voiceover** (when Merismos has an ElevenLabs key) has a voice read the script, and stretches the scenes to fit. Each voiceover counts as one of the day's 40 runs and is not stored.
- No people, faces or customer quotes are made up: the FTC's rule on fake reviews and testimonials covers AI-made ones.

**Story 4.5: Approve changes safely**
*As an owner, I want every change to wait for my OK, so Merismos never spends or stops anything on its own.*

- Every button asks "Are you sure?" in plain words first; only **Yes, do it** sends the change.
- A budget can move by at most half up or down at a time. The campaign must belong to the connected account. Every change is recorded in the workspace's audit log.

**Story 4.6: See what a customer really costs**
*As an owner, I want ad spend measured against won deals, not just leads, so I know what a customer actually costs.*

- **Connect HubSpot** (read-only) adds new contacts, contacts from paid social, and won deals. The Ads page and weekly summary then show ad spend per new customer.

---

## 4b. Landing pages

**Story 4.6: A page for my ads that collects leads**
*As an owner, I want a simple page to send ad clicks to, with a form, without building a website.*

- On **Landing pages**, the owner says what visitors should do ("Book a free call"). Merismos writes two versions from approved facts, customers' words and the angles competitors leave open. Each lists the approved facts it uses. Or the owner starts from a blank page.
- The owner edits the headline, the text under it, up to four points and the button, then puts the page live at `merismos.io/p/<name>`. Each version has a preview, which isn't counted.
- The form asks for an email and, optionally, a name, a company and a message. In the visitor's browser, one cookie remembers which version they saw and one stored note stops them being counted twice. Nothing else.
- Each lead shows in Merismos with where it came from (Meta ad, Google ad, or the `utm_source` and `utm_campaign` in the address). The owners get an email for each new lead. All leads download as a CSV.
- Pages stay out of search results; they are for ads.

**Story 4.7: Find out which version brings more leads**
*As an owner, I want to test two versions fairly and know when one has really won.*

- Half of visitors see each version, and a returning visitor sees the same one.
- Merismos waits for at least 50 visitors on each version and 10 leads before saying anything. Then it uses a standard test at 95%: it names the winner when the difference is very unlikely to be chance, and otherwise says how many more visitors would settle it.
- **Show B to everyone** ends the test; **Test both versions again** restarts it.
- Protection: at most 5 leads in 15 minutes from one place, the same email on the same page isn't saved twice in a day, and a hidden field and a timing check stop simple bots.

**Story 4.8: Follow up with new leads, and know it helps**
*As an owner, I want new leads to get a few short emails from me until they buy, and to know whether those emails really make a difference.*

- On **Landing pages → Follow-up emails**, Merismos starts with three plain emails (day 1, day 4, day 10), or **Write them for me** writes them from approved facts. The owner edits them, sets the from name and where replies go, sends themselves a test, then presses **Turn on**.
- From then on, each new lead from a landing page gets the emails, once a day in the afternoon (UTC). About 1 in 10 new leads get none: that's the comparison group.
- The emails stop when the lead becomes a customer (the owner presses **Became a customer**, or the website reports a sale with their email to `/api/events`), unsubscribes, or the owner presses **Stop emails**. Replies go straight to the owner's inbox.
- Every email says why the person got it and has an unsubscribe link. Mail apps get a one-click unsubscribe too. Unsubscribing stops all emails to that address from that business, now and on any later form.
- **Do the emails work?** compares how many leads became customers with and without the emails. It waits for 30 leads in the no-email group and 10 customers, then says plainly whether the emails help, hurt or make no clear difference yet (a standard test at 95%).

**Story 4.9: Pages that bring people from Google, without spam**
*As an owner, I want a useful page for each industry, city or product I serve, built on my own data, so more of the right people find me in Google, without pages Google would treat as copies.*

- On **Landing pages → SEO pages**, the owner names a set, writes the page title with a column in curly brackets (e.g. "Invoice reminders for {industry}"), and pastes their own data from a spreadsheet or picks a CSV file (up to 100 rows, 15 columns).
- **Check before writing**, shown as they type: each row needs at least 3 details of its own besides the title, and must differ from every row above it in at least 2 of them. Rows that would make the same page with a word swapped, or the same address, are listed with the reason and never written.
- **Write the pages** writes 6 at a time from each row's details and approved facts (400 to 700 words: an answer up front, 3 to 5 sections, 2 to 4 questions, a next step). About 1 cent a page; every 6 pages count as one of the day's 40 runs.
- **Check after writing**: a page is marked **Blocked** if it is under 300 words, doesn't use its row's own details, or shares too much text with another page in the set (more than half of its five-word runs). **Write again** rewrites one page. A page that leans on an unapproved fact says so.
- The owner reads each page and approves it, or approves all drafts at once.
- **Put them on your website**: the folder they'll live in (e.g. `https://www.example.com/for/`), then **Download** the approved pages as a CSV (title, description, heading, HTML body and FAQ markup per row, ready for Webflow's CMS import, a WordPress import plugin, or pasting) and a **sitemap** to add in Search Console. Merismos doesn't host these pages: they need to be on the owner's own website to help it.
- **They're live on my website** starts the watch. With **Google Search Console** connected (read-only, with the same Google app as Google Ads), Merismos checks every morning for 60 days and shows, per page: in Google, waiting for Google (first 2 weeks), not in Google after 2 weeks, or **Google dropped it** (shown before, not seen for 10 days), plus times shown, clicks and average position. **Check now** runs it at once. Google's numbers run 2–3 days behind.

## 5. Outreach

**Story 5.1: Send from my own mailboxes**
*As an owner, I want cold emails to go out from my own mailboxes, so replies come to me and my main domain stays safe.*

- The owner connects **their own Instantly** account by pasting an Instantly API key. Merismos checks it, shows every mailbox with its warm-up score, and says plainly which ones can't send and why (for example "Warm-up is paused" or "Too many bounces").
- Instantly does the sending: it warms mailboxes up, protects against bounces and adds the one-click unsubscribe header Gmail and Yahoo require.
- The key is stored encrypted for that workspace only. Disconnect forgets it and changes nothing in Instantly.

**Story 5.2: Find the right people to email**
*As an owner, I want a list of people who match my buyer, so I'm not emailing strangers at random.*

- **Find people** (with the owner's own Apollo account): job titles, seniority (owner, founder, C-suite, VP, head of, director, manager), where they are, company size and what their company does. The buyer from Your business is shown as a reminder.
- Search is free. Only people with a verified email are shown. The owner ticks who they want and presses **Get emails**, about one Apollo credit per email found. Emails Apollo can't verify are dropped.
- **Paste my own list** works without Apollo: one person per line, or a CSV with a header row (email, first name, last name, company, website, title).
- Repeats, anyone on the do-not-email list and the owner's own domain are removed automatically. Up to 500 people per campaign. The list saves as the owner goes, so a reload never wastes credits.

**Story 5.3: Get emails written for me**
*As an owner, I want short, honest emails written from what's true about my business, so I don't sound like spam.*

- **Write my emails** writes a first email and two follow-ups (3 and 4 days later) from approved facts, customers' own words and the angles competitors leave open. About 20 seconds and 1 cent.
- The rules: under 110 words, one small ask, no pretending to know the person, no hype, no tracking links. `{{firstName}}` and `{{companyName}}` are filled in for each person. Follow-ups go as replies in the same thread.
- Every email is editable. Placeholders Instantly can't fill are flagged, and so are any facts that aren't approved.
- Merismos adds the owner's name, company, postal address and "If you'd rather not hear from me, reply \"no\" and I won't email you again." under every email.

**Story 5.4: Check everything, then say yes**
*As an owner, I want a checklist before anything is sent, so I can't send something broken or unlawful by mistake.*

- The owner picks the mailboxes, emails per mailbox a day (10, 20 or 30), and the time zone. Emails go Monday to Friday, 9am to 5pm in that zone. Merismos says how many working days it takes to reach everyone.
- The checklist must pass: Instantly connected; every chosen mailbox able to send; people on the list; the first email has a subject and no broken placeholders; name and postal address present; and a tick for "These are business contacts I'm allowed to email where they live, and I'll honour every request to stop". A cool mailbox (warm-up under 90) and unapproved facts are warnings.
- **Start sending** asks once more in plain words ("Start sending to 48 people from 2 mailboxes? Up to 40 emails a day, on weekdays."). Only **Yes, start sending** creates the campaign in Instantly, adds the people and starts it. Anyone already in that Instantly workspace is skipped, so nobody gets two sequences.
- Open and click tracking stay off (better delivery, more privacy). Sending stops for a person as soon as they reply, and for their whole company once anyone there replies.

**Story 5.5: Know how each campaign is doing, and what to do**
*As an owner, I want each campaign's numbers and a plain next step, so I know when to stop, change or keep going.*

- Each campaign shows people, emailed, replied (with the rate), bounced and asked to stop, read from Instantly every couple of minutes.
- A one-line decision, red when it needs acting on first:

| When | What Merismos says |
|---|---|
| Fewer than 30 people emailed | Too early to judge |
| Over 3% bounced | Pause it: bounces hurt every mailbox you send from |
| Over 2% asked to stop | Pause it and pick people closer to your buyer |
| Under 1% replied after 100 people | Write a new first email or try a different group |
| 5% or more replied | Strong: keep going and add more people like these |
| Instantly stopped it (bounce protection, unhealthy mailboxes) | Open Instantly to fix it |

- **Pause** and **Resume** per campaign, and **Pause all sending** for everything at once. Each asks first and is logged.

**Story 5.6: Answer replies quickly**
*As an owner, I want replies sorted with an answer ready, so interested people hear back the same day.*

- **Replies** reads the campaign's replies from Instantly and sorts them: interested, has a question, not now, wrong person, not interested, asked to stop, out of office. Interested people and questions come first.
- Replies worth answering get a suggested answer, using only approved facts and the owner's booking link. The owner edits it and presses **Send this answer**; it goes from the same mailbox, in the same thread.
- **Anyone who asks to stop is added to the do-not-email list and to Instantly's block list straight away**, so no campaign emails them again.

**Story 5.7: Keep people off every list**
*As an owner, I want a list of people and companies never to email, such as customers and competitors.*

- The **Do-not-email list** takes emails and whole domains. Saving it also adds new entries to Instantly's block list.
- With HubSpot connected, **Start sending** also looks every address up in HubSpot and leaves out customers, anyone in a deal, and anyone unsubscribed there. The result message says how many were left out. Read-only: nothing in HubSpot changes.

**Story 5.8: Test two first emails**
*As an owner, I want to try two openings and keep the one that gets more replies.*

- Under the first email, **Test a version B** writes a second first email with a different subject and opening angle, same offer and same rules (or the owner writes it).
- Instantly sends both, then more of whichever gets more replies. Each campaign shows version A against B: sent, replied and the rate, and calls a leader once each has 50 sends.

**Story 5.9: Count meetings booked**
*As an owner, I want to see which people I emailed booked a meeting.*

- The owner pastes their own **Cal.com** API key (read-only). Each campaign then shows **Meetings** and who booked, matched against the people it emailed. Merismos keeps one-way fingerprints of the addresses for this, not the list itself.
- Once someone books, the agent stops chasing them: any answer or follow-up waiting for them is closed.

---

## 5b. The agent

**Story 5b.1: Let the routine work happen without me**
*As an owner, I want Merismos to read replies and watch my ads every day, so nothing waits on me remembering.*

- The **Agent** page (in the menu, above Ads) runs every morning (08:00 UTC) and afternoon (15:00 UTC), when the owner presses **Run now**, and reads replies when the owner opens Agent or Outreach.
- Each run: reads new replies on every campaign, sorts them and drafts answers; honours every request to stop; pauses a campaign that's hurting the mailboxes; counts meetings from Cal.com; writes the follow-ups people asked for ("try me in March") when the day comes; and turns each ad decision (pause, raise, turn back on, new wording) into a task.
- After a scheduled run with something new, owners and editors get one email: what's waiting, what it did, what it couldn't do. The same note goes to the Slack, Teams or Google Chat channels the weekly summary goes to (**Post its note to your chat channels**, on by default).
- **Add interested people to HubSpot** (on by default): anyone who replies interested or books a meeting is added to HubSpot contacts, with the name and company Instantly holds. It needs HubSpot connected with permission to add contacts; nothing else in HubSpot changes.

**Story 5b.2: Decide what it may do on its own**
*As an owner, I want to start with it asking me, and let it act alone once I trust it.*

- Every rule is **Off**, **Ask me** or **On its own**. Everything starts as Ask me, except pausing a campaign that's hurting the mailboxes, which starts On its own.
- **Waiting for you** lists each task with its reason. Answers are editable before **Send**. Yes does it straight away; **No, dismiss** keeps the agent quiet about it for a week.
- Limits it always keeps: at most 20 emails a day on its own, 3 ad pauses and 2 budget raises a day, raises of 20% at most and not more often than every 3 days per campaign. Turning ads back on and new ad wording always ask.
- **Stop the agent** stops all of it at once. Everything it does, and every decision, is in **Done lately** and the audit log.

---

## 6. Content

**Story 6.1: See what's working in my market right now**
*As an owner, I want to see the posts my buyers are engaging with and what my competitors are posting, so my content rides real interest instead of guesses.*

- Filters:
  - **Competitors to watch**: up to 6. Everyone Merismos already knows is listed, and the owner can add more.
  - **Where to look**: X, LinkedIn, Instagram, TikTok, YouTube, Facebook, blogs and news.
  - **How recent**: 7, 30 or 90 days.
  - An optional product or topic to focus on.
- Grok searches the web and X and returns:
  - **trending posts**, each with why it took off;
  - **what competitors are posting**, each with the angle (to learn from, never to copy);
  - **formats that work right now**.
- Every link was returned by the search itself; Merismos drops any link it can't trace back.

**Story 6.2: Get one standout piece made for my product**
*As an owner, I want one piece of content tailored to my business that rides what's trending, so I have something worth posting this week.*

- **Your piece for this week**: the hook, the full post or script, the call to action, which trend or competitor gap it rides on, and why it should work. Copy in one click.

**Story 6.3: Get a week of content around it**
*As an owner, I want the same idea adapted for each channel, with a posting plan, so I'm not starting from a blank page every day.*

- **Built around it**: five to seven ready-to-post pieces (for example an X post, a LinkedIn post, an Instagram carousel, a TikTok script, an email, a blog outline and an ad), plus **this week's posting plan** by day.
- Everything states only approved facts; anything that doesn't is flagged before posting.
- About 2 minutes, 20–40 cents. A test run on Merismos itself found real recent posts and three real competitors, for 37 cents.

**Story 6.4: Make my own version of what's working**
*As an owner, I want to be told which viral or competitor posts are worth copying, and get my own version of them, so I ride what works without copying anyone.*

- Every trending post and competitor post is marked **Worth making yours**, **Could work** or **Not for you**, with what to borrow (the format, structure or kind of hook, never the words). The ones worth making come first.
- **Make one like this** on any of them writes three of the owner's own posts: one on the same platform and in the same format, and two with a different hook or for another of their channels. Only approved facts; no names, slogans or wording from the original.
- A version that repeats 8 or more words in a row from the original is marked **Repeats their wording too closely**. About 20 seconds, 1–2 cents; the versions are kept with that Content run.

---

## 6b. Brand kit

**Story 6b.1: Keep my brand in one place**
*As an owner, I want my colours, fonts, logo and tone of voice saved once, so everything Merismos makes looks and sounds like my business.*

- Open **More → Brand kit** for the selected business. **Read from my website** checks public brand guidelines first. If you know the exact address, paste it into **Brand page URL**. Use **View source** beside an imported colour, font or logo to check where it came from. Review the values and select **Save brand kit**.
- **No website?** Pick one of eight ready-made palettes (each checked for readable text), upload a logo (PNG, JPG, WebP or SVG, up to 300 KB), or **make a simple text logo** from the name, colours and heading font in one of three styles. Logos can be downloaded, SVGs also as PNG.
- **Tone of voice**: a sentence, tone words, words it uses, what it never does, and example lines. **Write it for me** drafts it from the website and customers' words (about 15 seconds, under 1 cent); the owner edits it.
- **Where it's used**: video ads start in the brand colours; landing pages and the media kit show the logo and main colour; content, "make one like this", ads, video scripts, landing pages, outreach emails and press releases are written in the tone of voice.
- SVG logos with scripts or outside links are refused, so a downloaded logo can't run anything.

---

## 6c. Publicity

**Story 6c.1: Write a press release**
*As an owner, I want a proper press release for my news without hiring a PR agency.*

- **Publicity → Press release**: say the news in a sentence or two, the kind of news, the date, the city (optional), who the quote is from and the media contact. Merismos writes it in the standard newswire format: headline, subhead, dateline, the story, a quote, About and the media contact.
- It states only the owner's news and approved facts. The quote is in the owner's name, so it says to change it to what they'd really say. Copy it or download it as text. About 20 seconds, 1–3 cents.

**Story 6c.2: Find journalists and pitch them**
*As an owner, I want to know who writes about my market and what to send them.*

- **Find journalists** searches the web and X for journalists, newsletters and podcasts that covered the market or the competitors recently, and writes a short pitch for each that mentions their piece. Anyone whose piece can't be traced back to the search is left out.
- Merismos never guesses email addresses. The owner finds the address (their contact page link is shown when the search found one), types it in, and **Open in my email** opens the pitch in their own email app, ready to read and send. About 2 minutes, 20–40 cents.

**Story 6c.3: Give journalists one page with everything**
*As an owner, I want a media kit page to point journalists to.*

- **Media kit**: a one-line description, About, key facts (picked from approved facts only), the founder, the press contact, up to five links and the latest press release. The logo and colours come from the brand kit, with a download button.
- **Publish the page** puts it at merismos.io/m/<business-name>; **Hide the page** takes it down. Until it's published only people in the business can open it, marked as a preview. It needs a one-line description, About and a contact email to publish.

---

## 7. Best-seller plan

**Story 7.1: Know what's in place to sell well**
*As an owner, I want a checklist of what makes a product sell, so I can see the gaps.*

- **Readiness**, eight checks:
  - business profile approved;
  - at least 3 approved facts;
  - why customers buy;
  - an angle competitors don't own;
  - AI assistants name you (30%+);
  - website tracking sound;
  - ads bringing results;
  - content riding a trend.

  Each open check links to the page that fixes it.

**Story 7.2: Get a plan to become the product people pick**
*As an owner, I want a plain plan built from all my evidence, so I know how to make mine the obvious choice.*

The plan covers:
- **Your promise**: one line a buyer would repeat, and why.
- **This week**: three actions, each with a button to the page where it's done.
- **Sell to these people first**, and **proof to show** (only approved facts and customer words).
- **Make the offer easier to say yes to** and **price and packaging**: ideas to test, not promises.
- **Where to sell**, best first, from ad results, AI search and trends.
- **What buyers worry about, and what to say.**
- **Based on**: what the plan was built from.

About a minute, 3–5 cents. It gets sharper as more steps are done.

---

## 8. Help

**Story 8.1: Get answers without asking anyone**
*As an owner, I want answers to common questions in one place.*

- Help lists the six steps, then plain answers on approvals, connecting each ad platform, Outreach, costs, Content, the ad decisions and the Best-seller plan. The **test calculator** (is my A/B test big enough?) is linked from there.

---

## 9. Trust, built in

- **Facts**: only approved facts are stated; quotes are checked word for word; anything unapproved is flagged.
- **Changes**: nothing changes in an ad account without "Yes, do it"; budgets move by at most half; no email is sent without "Yes, start sending"; every change is logged.
- **Email**: your name, postal address and a way to say no on every email; requests to stop are honoured automatically; nobody gets two sequences; only verified emails from Apollo.
- **Privacy**:
  - Each workspace's data is walled off by the database.
  - Platform connections are encrypted.
  - Disconnecting deletes access straight away.
  - Requests to xAI are sent with storage off.
  - Nothing is sold, and nothing is used to train AI.
- **Legal pages**: privacy, terms and data deletion are live, including Google's Limited Use statement.
- **Costs**: each paid action shows its time and cost before you press it. Each workspace can run up to 40 research jobs a day.

---

## 10. For you, running Merismos

**Story 10.1: Ship without touching the database**
*As the platform owner, I want database changes to apply themselves, so I never paste SQL.*

- Every production deploy runs any new files in `supabase/migrations/` first, once each, in order. Preview deploys skip it. A failure stops the deploy and the live site keeps running.

**Story 10.2: Your keys, and your customers' accounts**
*As the platform owner, I want to know what my keys do, and what my customers bring themselves.*

- **App keys** (Meta, Google, TikTok, X, LinkedIn, Microsoft, HubSpot):
  - These identify Merismos to each platform; they don't give access to anyone's ads.
  - Every customer connects their own account through them, with their own login.
  - One set serves all customers.
- **Service keys** (xAI, Firecrawl, Resend):
  - Merismos uses these on your account for everyone, so AI research, website reading and summary emails are billed to you.
  - Price your plans with that in mind.
- **Customers' own keys** (Instantly, Apollo): for outreach there's no Merismos app to approve. Each customer pastes their own Instantly key (and Apollo key if they want it) on the Outreach screen, and pays for those plans themselves. You add nothing.
- **Approvals** decide who can connect. Until each platform approves the app, only people you add as testers can connect: Meta app roles, Google test users, TikTok and X while in review, LinkedIn until the Advertising API is approved.

---

## 11. Not built yet, and current limits

- **Press pitches** open in the owner's own email app one at a time rather than going through Instantly: Instantly's documentation doesn't say how text written for each person is put into an email, and a broken pitch to a journalist can't be taken back.
- **Brand fonts** are saved by name; Merismos's own screens and the media kit don't load them, and video ads use the app's font.
- **Marketing mix modelling** (how much each channel really adds, including what ads don't get credit for) is left for later: it needs about two years of weekly spend and sales per channel to say anything reliable. Until then the follow-up hold-back (1 in 10) and landing page A/B tests measure what works.
- **Outreach**: version B is for the first email only.
- **Adding people to HubSpot** needs a one-time step: upload the HubSpot app (`cd hubspot && hs project upload`, which asks for permission to add contacts as optional), set `HUBSPOT_WRITE_CONTACTS=true` in Vercel, then reconnect HubSpot on Ads.
- **The agent's timing**: on Vercel's Hobby plan the two daily runs can land anywhere within their hour. Replies are also read whenever someone opens Agent or Outreach.
- **Instantly's weekdays**: Instantly numbers days from Sunday; check the schedule on the first campaign in Instantly shows Monday to Friday.
- **Outside customers on ad platforms**: each platform must approve the app first.
  - **Meta**: App Review for advanced access.
  - **Google**: OAuth verification, then Basic or Standard access. Explorer access allows 2,880 operations a day across all customers.
  - **TikTok**: app review.
  - **X**: Ads API access.
  - **LinkedIn**: the Advertising API product (Development tier: edits on up to 5 ad accounts; Standard tier for more).
  - **Microsoft**: a developer token (issued straight away for your own accounts; Microsoft may review it before outside customers use it).
- **TikTok and X** only return people to an https address, so they connect on merismos.io, not on a local copy.
- **Google test connections** last 7 days while the Google app is in Testing.
- **Server-side conversions** go to Meta and TikTok. Google Ads, LinkedIn and X conversions aren't sent yet. TikTok's event format follows its Events API 2.0; send a test first to confirm it on your account.
- **Follow-up emails** are sent through Merismos's email account (Resend), with the business's name as the sender and replies going to the owner. Up to 150 go out a day across all businesses for now; the rest go the next day.
- **Landing page visitor counts** come from the visitor's browser, so someone determined could inflate them. Leads are checked on the server.
- **Page fixes for AI search** are suggestions to copy. Merismos doesn't edit the website; whoever runs it pastes the changes in.
- **SEO pages** are downloaded and added to the owner's website by them (or their web person); Merismos doesn't publish into WordPress, Webflow or Shopify directly yet. Search Console needs its API turned on in the Google Cloud project and its read-only scope added to the Google app (docs/07, section 1); while that app is in Testing, the connection lasts 7 days like Google Ads.
- **Video ads** are words on screen, with an optional voiceover. AI-made footage (Veo, Kling, Seedance) isn't built: it costs dollars per clip and isn't needed to test angles. Videos are recorded in real time in the browser, so the tab must stay in front while it records, and nothing is uploaded to the ad platforms for you.
- **Competitors' ads** come from Meta's Ad Library, which lists everyday ads only when they were shown in the EU or UK (elsewhere it lists only political ads). A competitor who advertises only outside the EU and UK shows no ads. Meta may also ask the owner to confirm their identity at facebook.com/ID before the Ad Library answers; Merismos says so when that happens. Ads are matched to a competitor by page name, so a competitor whose Facebook page has a very different name can be missed.
- **Content links** come from live search. Merismos keeps only links the search returned, but posts can still be deleted after the fact.
