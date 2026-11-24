# What Merismos can do (as of 24 November 2026)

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
- **Best-seller readiness**: eight checks of what's in place (see section 9).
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

### Step 4: AI search

**Story 3.6: Find out if AI assistants recommend me**
*As an owner, I want to know whether ChatGPT-style assistants mention my business when buyers ask, because more buyers ask them than search.*

- Merismos writes the questions buyers ask (editable), asks Grok (and Claude, when that key is set) with live web search, and reports:
  - how often the business is named;
  - which competitors are named instead;
  - which websites the answers rely on;
  - the questions where the business is missing.
- Cost is shown before running, usually around 20 cents.

### Step 5: Website check

**Story 3.7: Make sure my numbers can be trusted**
*As an owner, I want to know my website records visits and sign-ups correctly, before I spend on ads.*

- Merismos loads the site and checks the tracking tags (Google tag, Meta pixel, TikTok pixel, consent and others). It lists what's missing, duplicated or broken, most serious first. About 30 seconds, free.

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

- The Ads page has a tab per platform: **Facebook & Instagram**, **Google Ads**, **TikTok** and **X**. Each has a Connect button. The owner signs in on the platform's own page, picks the ad account (Google manager accounts are handled), and returns.
- Connections are encrypted and belong to the workspace. Disconnect deletes the stored access straight away.
- Instagram ads come with Facebook (same ad account). The Spent tile shows the split, for example "Facebook $2,290 · Instagram $1,410".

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

- **Write new versions** on a Revise decision writes six replacements aimed at that campaign's problem, in the right format for the platform (Facebook text, Google 30/90-character lines, a TikTok spoken script, an X post). Each uses only approved facts and can be copied in one click. About a minute, 2–5 cents.
- **New ad ideas**, at the bottom of each tab, writes six fresh ads for that platform from approved facts and customers' words.

**Story 4.5: Approve changes safely**
*As an owner, I want every change to wait for my OK, so Merismos never spends or stops anything on its own.*

- Every button asks "Are you sure?" in plain words first; only **Yes, do it** sends the change.
- A budget can move by at most half up or down at a time. The campaign must belong to the connected account. Every change is recorded in the workspace's audit log.

**Story 4.6: See what a customer really costs**
*As an owner, I want ad spend measured against won deals, not just leads, so I know what a customer actually costs.*

- **Connect HubSpot** (read-only) adds new contacts, contacts from paid social, and won deals. The Ads page and weekly summary then show ad spend per new customer.

---

## 5. Content

**Story 5.1: See what's working in my market right now**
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

**Story 5.2: Get one standout piece made for my product**
*As an owner, I want one piece of content tailored to my business that rides what's trending, so I have something worth posting this week.*

- **Your piece for this week**: the hook, the full post or script, the call to action, which trend or competitor gap it rides on, and why it should work. Copy in one click.

**Story 5.3: Get a week of content around it**
*As an owner, I want the same idea adapted for each channel, with a posting plan, so I'm not starting from a blank page every day.*

- **Built around it**: five to seven ready-to-post pieces (for example an X post, a LinkedIn post, an Instagram carousel, a TikTok script, an email, a blog outline and an ad), plus **this week's posting plan** by day.
- Everything states only approved facts; anything that doesn't is flagged before posting.
- About 2 minutes, 20–40 cents. A test run on Merismos itself found real recent posts and three real competitors, for 37 cents.

---

## 6. Best-seller plan

**Story 6.1: Know what's in place to sell well**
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

**Story 6.2: Get a plan to become the product people pick**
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

## 7. Help

**Story 7.1: Get answers without asking anyone**
*As an owner, I want answers to common questions in one place.*

- Help lists the six steps, then plain answers on approvals, connecting each ad platform, costs, Content, the ad decisions and the Best-seller plan. The **test calculator** (is my A/B test big enough?) is linked from there.

---

## 8. Trust, built in

- **Facts**: only approved facts are stated; quotes are checked word for word; anything unapproved is flagged.
- **Changes**: nothing changes in an ad account without "Yes, do it"; budgets move by at most half; every change is logged.
- **Privacy**:
  - Each workspace's data is walled off by the database.
  - Platform connections are encrypted.
  - Disconnecting deletes access straight away.
  - Requests to xAI are sent with storage off.
  - Nothing is sold, and nothing is used to train AI.
- **Legal pages**: privacy, terms and data deletion are live, including Google's Limited Use statement.
- **Costs**: each paid action shows its time and cost before you press it. Each workspace can run up to 40 research jobs a day.

---

## 9. For you, running Merismos

**Story 9.1: Ship without touching the database**
*As the platform owner, I want database changes to apply themselves, so I never paste SQL.*

- Every production deploy runs any new files in `supabase/migrations/` first, once each, in order. Preview deploys skip it. A failure stops the deploy and the live site keeps running.

**Story 9.2: Your keys, and your customers' accounts**
*As the platform owner, I want to know what my keys do, and what my customers bring themselves.*

- **App keys** (Meta, Google, TikTok, X, HubSpot):
  - These identify Merismos to each platform; they don't give access to anyone's ads.
  - Every customer connects their own account through them, with their own login.
  - One set serves all customers.
- **Service keys** (xAI, Firecrawl, Resend):
  - Merismos uses these on your account for everyone, so AI research, website reading and summary emails are billed to you.
  - Price your plans with that in mind.
- **Approvals** decide who can connect. Until each platform approves the app, only people you add as testers can connect: Meta app roles, Google test users, TikTok and X while in review.

---

## 10. Not built yet, and current limits

- **LinkedIn Ads and Microsoft Ads**: waiting on platform approvals. Email outreach (Apollo, Instantly, Cal.com) is planned.
- **Outside customers on ad platforms**: each platform must approve the app first.
  - **Meta**: App Review for advanced access.
  - **Google**: OAuth verification, then Basic or Standard access. Explorer access allows 2,880 operations a day across all customers.
  - **TikTok**: app review.
  - **X**: Ads API access.
- **TikTok and X** only return people to an https address, so they connect on merismos.io, not on a local copy.
- **Google test connections** last 7 days while the Google app is in Testing.
- **Content links** come from live search. Merismos keeps only links the search returned, but posts can still be deleted after the fact.
