import type { DailyPoint } from "../ads/types.ts";
import type { BestSellerPlan, ContentResearch } from "./types.ts";

/** Made-up results for Example mode. Every screen labels them as examples. */

export function sampleDaily(days = 30, today = new Date().toISOString().slice(0, 10)): DailyPoint[] {
  const end = Date.parse(`${today}T00:00:00Z`);
  // A gentle, deterministic wave so the example chart looks like real data without random noise.
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(end - (days - 1 - index) * 86_400_000).toISOString().slice(0, 10);
    const weekday = new Date(date).getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    const spend = Math.round((118 + 22 * Math.sin(index / 3.1) + index * 0.9 - (weekend ? 26 : 0)) * 100) / 100;
    const results = Math.max(0, Math.round(spend / 58 + (index % 5 === 0 ? 1 : 0) - (weekend ? 1 : 0)));
    return { date, spend, results };
  });
}

export function sampleContent(): ContentResearch {
  return {
    mode: "development",
    createdAt: new Date().toISOString(),
    saved: null,
    company: "Example Co",
    focus: "",
    trends: [
      { title: "“Show me your invoice follow-up” threads", platform: "X", what: "Agency owners are sharing the exact message they send when a client pays late, and asking others to rate it.", whyItWorks: "It's practical, a little awkward, and everyone has a version.", link: null, fit: "make", borrow: "Share your own real message and ask people to rate it." },
      { title: "Before-and-after cash flow screenshots", platform: "LinkedIn", what: "Founders post their bank balance curve before and after changing how they invoice.", whyItWorks: "A simple picture of a painful problem getting better.", link: null, fit: "maybe", borrow: "A before-and-after picture of one number your customers care about." },
      { title: "30-second ‘what I'd do differently’ videos", platform: "TikTok", what: "Small business owners list one money mistake from their first year.", whyItWorks: "Short, honest and easy to relate to.", link: null, fit: "make", borrow: "One honest lesson in under 30 seconds, straight to camera or as words on screen." },
    ],
    competitorPosts: [
      { competitor: "Rival One", platform: "LinkedIn", what: "A carousel listing ten features, each with a screenshot.", angle: "Feature tour", whyItWorks: "Looks thorough, but says little about the buyer's problem.", link: null, fit: "skip", borrow: "" },
      { competitor: "Rival Two", platform: "Instagram", what: "A customer story video with the founder of a design studio.", angle: "Customer story", whyItWorks: "A real face and a real result build trust.", link: null, fit: "maybe", borrow: "A short story told by a real customer, once you have their permission." },
    ],
    formats: [
      { name: "Fill-in-the-blank posts", why: "People reply with their own version, which spreads the post." },
      { name: "Short screen recordings", why: "Show the product doing one thing in under 20 seconds." },
    ],
    hero: {
      title: "The late-payment message we never have to send",
      channel: "LinkedIn",
      format: "Post with one image",
      hook: "We used to dread one email every month.",
      body: "We used to dread one email every month: the “just following up on that invoice” email.\n\nNow reminders go out on their own, politely, on the schedule we set. Nobody on the team has to chase.\n\nWhat's the message you send when a client pays late? Share yours below.",
      callToAction: "Ask readers to share their own follow-up message.",
      ridesOn: "“Show me your invoice follow-up” threads",
      whyItShouldWork: "It joins a conversation buyers are already having, and only states an approved fact.",
      claimsUsed: ["Sends payment reminders automatically"],
      unapproved: [],
    },
    pieces: [
      { channel: "X", format: "Post", title: "Rate my reminder", body: "Rate this late-payment reminder from 1 to 10:\n\n“Hi Sam, a friendly nudge that invoice #204 was due on Friday. Here's the link to pay.”\n\nWhat would you change?", claimsUsed: [], unapproved: [] },
      { channel: "Instagram", format: "Carousel, 5 slides", title: "5 ways agencies get paid on time", body: "1. Send the invoice the day the work is done\n2. Put the due date in the subject line\n3. Remind before the due date, not after\n4. Make paying one click\n5. Let reminders go out on their own", claimsUsed: ["Sends payment reminders automatically"], unapproved: [] },
      { channel: "Email", format: "Newsletter", title: "The email nobody likes sending", body: "Subject: The email nobody likes sending\n\nMost agencies we talk to have one. Here's how to stop writing it.", claimsUsed: [], unapproved: [] },
    ],
    plan: [
      { day: "Monday", channel: "LinkedIn", piece: "The late-payment message we never have to send" },
      { day: "Tuesday", channel: "X", piece: "Rate my reminder" },
      { day: "Thursday", channel: "Instagram", piece: "5 ways agencies get paid on time" },
      { day: "Friday", channel: "Email", piece: "The email nobody likes sending" },
    ],
    sources: [],
  };
}

export function samplePlan(): BestSellerPlan {
  return {
    mode: "development",
    createdAt: new Date().toISOString(),
    saved: null,
    company: "Example Co",
    promise: { line: "Get paid on time without chasing anyone.", why: "Late payment is the top complaint in customer reviews, and no competitor leads with it." },
    bestCustomers: { who: "Design agencies with 10–50 staff", why: "They send many small invoices and have no finance team; reviews from them mention chasing most often." },
    offer: [
      { idea: "Free first month for agencies that switch mid-year", why: "Customers say switching feels risky in the middle of client work." },
      { idea: "Set-up done for you in one call", why: "“Took ages to set up” is the second most common complaint." },
      { idea: "Lead with the reminder feature, not the full feature list", why: "It's the reason to buy customers mention most." },
    ],
    proof: [
      { what: "Plans start at $29 a month", source: "Approved fact" },
      { what: "“I haven't chased an invoice since March”", source: "Customer review" },
    ],
    objections: [
      { objection: "Will clients find automatic reminders pushy?", answer: "Show the actual reminder wording, and that you choose the schedule." },
      { objection: "We already use our accounting tool for invoices.", answer: "Explain that reminders work alongside it, without moving everything." },
    ],
    channels: [
      { channel: "Facebook and Instagram", why: "Your cheapest leads, at $30 each on “Demo requests · Founders”.", nextStep: "Give that campaign 20% more budget." },
      { channel: "AI assistants", why: "You're named in 1 of 3 answers; competitors are named for pricing questions.", nextStep: "Publish a clear pricing page answer." },
      { channel: "LinkedIn content", why: "Invoice follow-up threads are trending with agency owners.", nextStep: "Post the hero piece from Content." },
    ],
    pricing: [
      { idea: "Show the monthly price on the homepage", why: "Competitors hide pricing; buyers ask AI about it." },
      { idea: "Test an annual plan with two months free", why: "Steadier income for you, and a reason to commit for them." },
    ],
    thisWeek: [
      { action: "Pause “Webinar sign-ups”", why: "$690 spent and no leads.", where: "Ads" },
      { action: "Post the late-payment hero piece", why: "Rides the trend agency owners are engaging with.", where: "Content" },
      { action: "Approve “Used by more than 2,000 agencies”", why: "It's strong proof, but it can't be used until you confirm it.", where: "Your business" },
    ],
    basedOn: ["Your business profile", "120 customer reviews and notes", "2 competitors compared", "Facebook and Instagram ad results"],
  };
}
