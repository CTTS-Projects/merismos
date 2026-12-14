# Testing Merismos, one piece at a time (14 December 2026)

Work down the list. Each step says what to do, what you should see, and what it needs. Tick it off before moving on; most later steps rely on earlier ones.

Test on **merismos.io**. TikTok and X only connect there, and the scheduled runs only happen there.

---

## 0. The deploy

| Do | You should see |
|---|---|
| Push, wait for the Vercel deploy to finish | The deploy passes. It applies database update 0008 first; if that failed, the deploy would fail too |
| Open **Agent** in the menu | The Agent page, with no "the database needs an update" notice |

## 1. Getting in

| Do | You should see |
|---|---|
| Add a tester's email to `ALLOWED_EMAILS` in Vercel, redeploy | They can create an account. Anyone not on the list can't |
| Sign out (bottom of the menu), sign back in | You land on Home. Home shows a line about the agent |

## 2. Your business

The emails and answers only state facts you approved, so do this first.

| Do | You should see |
|---|---|
| **Your business**: approve 5 to 10 facts | They show as approved. Anything you don't approve is never stated in an email |

## 3. Email from Merismos itself

| Do | You should see |
|---|---|
| **Weekly summary**: add your email as a destination, send a test | It arrives from your `updates.merismos.io` address |

The agent's daily email and the connection alerts use the same sender.

## 4. The agent, with nothing connected

| Do | You should see |
|---|---|
| **Agent → Run now** | "Finished. Nothing new needed doing." and a hint to connect ads or Instantly |
| **Stop the agent**, then **Turn it on** | The status changes each time; while stopped, Run now is replaced by Turn it on |
| Switch a rule between Off / Ask me / On its own, reload | The choice is kept |

## 5. Ads, one platform at a time

Use a small or test campaign. "Ask me" is the default for every ad rule, so nothing changes without your yes.

| Do | You should see |
|---|---|
| **Ads**: connect Facebook (you), pick the account | Campaigns, numbers and a decision per campaign |
| **Agent → Run now** | Any "Pause", "Give it more", "Turn back on" or "New wording" decision appears under **Waiting for you**, with its reasons |
| **No, dismiss** on one | It disappears; Run now again doesn't bring it back (quiet for 7 days) |
| **Yes** on a pause, on a test campaign | It's paused on Facebook within seconds; the task moves to **Done lately**; the audit log says "by you" |
| Approve a change on the **Ads** page instead | The matching task in Waiting for you is closed |
| Optional: set **Pause campaigns that waste money** to On its own | On the next run, a qualifying campaign is paused by itself (at most 3 a day) and listed as "on its own" |

Repeat for **Google** (with an account on the Google test-user list), then **TikTok** and **X** once approved.

## 6. Outreach: set up

| Do | You should see |
|---|---|
| Paste your **Instantly** API key (scope all:all) | Your mailboxes, with warm-up scores |
| Optional: paste an **Apollo** key | "Find people" works |
| Paste a **Cal.com** API key (Settings → Security → API keys; starts `cal_`) | Cal.com shows Connected |
| Optional: connect **HubSpot** (on Ads) | Step 3 of a new campaign shows "Checked against HubSpot when you start" |
| Fill in your name, postal address and booking link (step 3) | Every email shows them underneath, with the opt-out line |

## 7. Outreach: a test campaign to your own inboxes

Use 5 inboxes you control, **each on a different domain** (Gmail, Outlook, Yahoo, a work address). Not your workspace's own domain: those are left out on purpose.

| Do | You should see |
|---|---|
| Step 1, **Paste my own list**: the 5 addresses with first names | 5 people on the list |
| If one of them is a customer in HubSpot | At start, the message says 1 was left out because of HubSpot |
| Step 2, **Write my emails** | 3 emails from approved facts; anything unapproved is flagged |
| **Test a version B** | A second first email with a different subject and opening |
| Step 3: one mailbox, 10 a day, tick the box, **Start sending** (a weekday, 9 to 5 in the chosen time zone) | "Sending has started". In Instantly the campaign shows two variants on step 1 |
| Wait for the first emails | Version A or B arrives in each inbox, with your name, address and the opt-out line |

## 8. Replies and the agent

Reply from each test inbox:

| Inbox | Reply with | You should see |
|---|---|---|
| 1 | "Sounds good, can we talk Thursday?" | **Agent → Waiting for you**: "Interested" with a draft offering your booking link |
| 2 | "How much does it cost?" | "Has a question" with a draft that only uses approved facts |
| 3 | "Not now, try me on <a date 2 days from now>" | A "Not now" answer to send, plus that date under **Coming up** |
| 4 | "Please remove me" | Added to the do-not-email list and Instantly's block list; nothing waiting for them |
| 5 | Turn on an out-of-office reply | Sorted as out of office; nothing to answer |

How the replies get read: **Run now**, or open Agent or Outreach (replies older than 30 minutes are read in the background; reload after a minute), or wait for 08:00 / 15:00 UTC.

| Then | You should see |
|---|---|
| Edit draft 1, **Send** → **Yes** | It arrives in inbox 1 in the same thread, from the sending mailbox |
| Set **Answer questions** to On its own; reply with another question from inbox 2 | On the next read, it's answered by itself and listed as "on its own" |
| From inbox 1, book through your Cal.com link | On the next run: the campaign shows **Meetings 1**, and anything waiting for inbox 1 is closed |
| Wait for the date you gave in inbox 3 | That morning a follow-up draft appears in Waiting for you (or is sent, if that rule is On its own) |
| Inboxes that didn't reply | Get follow-up 1 after the days you set; inboxes that replied get nothing more |
| Start a second campaign including inbox 4 | Inbox 4 is left out before anything is sent |

## 9. The daily email and the stop button

| Do | You should see |
|---|---|
| After a scheduled run with something new | One email to owners and editors: waiting, done, couldn't do. Same problems aren't emailed twice |
| **Stop the agent** | No replies read, nothing sent or changed on the next schedule. Instantly campaigns keep sending: pause them on Outreach |

## Hard to test on purpose

- **Pausing a campaign that hurts the mailboxes** needs 30 emails and more than 3% bounced or 2% asked to stop. The rule is covered by automated tests.
- **Version A vs B leader** needs 50 sends of each.
- **Budget raises on their own** need a campaign with 3+ results at 70% of your average cost, and wait 3 days between raises.
