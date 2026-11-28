// For businesses without a website: a few questions instead of reading a site.
// Shared by the onboarding screen and the analysis API (no server-only imports).

export type AnswerKey =
  | "name"
  | "offer"
  | "location"
  | "customers"
  | "problem"
  | "selling"
  | "prices"
  | "proof"
  | "different"
  | "competitors"
  | "links"
  | "avoid";

export type BusinessAnswers = Record<AnswerKey, string>;

export type AnswerQuestion = {
  key: AnswerKey;
  label: string;
  hint?: string;
  placeholder: string;
  required?: boolean;
  /** One line instead of a text box. */
  short?: boolean;
  /** Quick picks that add themselves to the answer. */
  picks?: string[];
};

export const ANSWER_STEPS: { title: string; questions: AnswerQuestion[] }[] = [
  {
    title: "Your business",
    questions: [
      { key: "name", label: "Business name", placeholder: "Ada’s Kitchen", required: true, short: true },
      { key: "offer", label: "What do you sell?", hint: "Your main products or services.", placeholder: "Lunch boxes delivered to offices, and catering for small events.", required: true },
      { key: "location", label: "Where are you, and where do you serve customers?", placeholder: "Based in the city centre. We deliver within 10 km and cater events anywhere in the region." },
    ],
  },
  {
    title: "Your customers",
    questions: [
      { key: "customers", label: "Who buys from you?", placeholder: "Office managers at companies with 20 to 100 staff, and parents planning birthday parties.", required: true },
      { key: "problem", label: "Why do they buy from you?", hint: "The problem you solve, or what they get.", placeholder: "They want good food at work without anyone having to cook or order every day.", required: true },
      {
        key: "selling",
        label: "How do customers find you and buy today?",
        placeholder: "Mostly referrals. People message us on WhatsApp to order.",
        picks: ["Word of mouth", "Instagram", "Facebook", "WhatsApp", "TikTok", "Walk-ins", "Online marketplace", "Phone calls", "Events and markets"],
      },
    ],
  },
  {
    title: "Proof and prices",
    questions: [
      { key: "prices", label: "What do you charge?", placeholder: "Lunch boxes from 8 a person. Event catering from 300." },
      { key: "proof", label: "What shows you’re good at it?", hint: "Years in business, number of customers, reviews, awards or well-known clients.", placeholder: "Running since 2019. About 40 regular office clients. 4.8 stars from 120 Google reviews." },
      { key: "different", label: "Why do people pick you over others?", placeholder: "We change the menu every week and always deliver before 12." },
    ],
  },
  {
    title: "Last few",
    questions: [
      { key: "competitors", label: "Who else do your customers consider?", placeholder: "Other caterers nearby, delivery apps, or the office canteen." },
      { key: "links", label: "Where can people see you online?", hint: "Instagram, Facebook, WhatsApp Business, a Google profile or a marketplace page.", placeholder: "instagram.com/adaskitchen" },
      { key: "avoid", label: "Anything we should never promise for you?", placeholder: "We don’t take same-day orders. We’re not halal certified." },
    ],
  },
];

export const ANSWER_QUESTIONS: AnswerQuestion[] = ANSWER_STEPS.flatMap((step) => step.questions);

export const MAX_ANSWER_CHARS = 1500;

export function emptyAnswers(): BusinessAnswers {
  return Object.fromEntries(ANSWER_QUESTIONS.map((question) => [question.key, ""])) as BusinessAnswers;
}

/** Stands in for a page address on facts taken from the owner's answers. */
export const ANSWERS_SOURCE = "answers:owner";

export function isAnswersSource(url: string | null | undefined): boolean {
  return url === ANSWERS_SOURCE;
}

/** The answers as one document, so facts can be quoted and checked word for word like a web page. */
export function answersToText(answers: BusinessAnswers): string {
  return ANSWER_QUESTIONS.filter((question) => answers[question.key]?.trim())
    .map((question) => `${question.label}\n${answers[question.key].trim()}`)
    .join("\n\n");
}
