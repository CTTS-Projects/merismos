import type { MediaListResult, PressReleaseResult } from "./rules.ts";

export function samplePressRelease(): PressReleaseResult {
  return {
    mode: "development",
    createdAt: new Date().toISOString(),
    saved: null,
    news: "We're opening a second studio in Manchester in January.",
    kind: "launch",
    release: {
      headline: "Acme Studio opens a second studio in Manchester",
      subhead: "The new studio brings its brand design work to businesses across the North West from January.",
      dateline: "MANCHESTER, 16 December 2026",
      paragraphs: [
        "Acme Studio, the brand design studio for small businesses, will open its second studio in Manchester in January.",
        "The studio will work with local businesses on logos, websites and packaging, alongside the team's existing London clients.",
        "Bookings for first meetings open on the studio's website this week.",
      ],
      quote: { text: "Many of the businesses we work with are in the North West, and they want to meet in person. Now they can.", by: "Sam Lee, founder of Acme Studio" },
      about: "Acme Studio designs brands for small businesses: logos, websites and packaging, from first sketch to launch.",
      contact: "Sam Lee, press@acme-studio.example",
      claimsUsed: [],
      unapproved: [],
    },
  };
}

export function sampleMediaList(): MediaListResult {
  return {
    mode: "development",
    createdAt: new Date().toISOString(),
    saved: null,
    news: "",
    sources: [],
    journalists: [
      {
        name: "Alex Morgan",
        outlet: "Small Business Weekly",
        kind: "journalist",
        covers: "How small firms grow and the tools they use.",
        recentTitle: "Why small brands are redesigning less and testing more",
        recentLink: null,
        whyThem: "Writes about small businesses changing how they design and market.",
        contactLink: null,
        pitch: { subject: "A studio opening in Manchester for small brands", body: "Hi Alex,\n\nI read your piece on small brands testing more. We're opening a second studio in Manchester in January, so local businesses can work with a designer in person.\n\nHappy to share details or arrange a visit.\n\nSam, Acme Studio" },
        claimsUsed: [],
        unapproved: [],
      },
    ],
  };
}
