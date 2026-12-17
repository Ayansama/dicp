export const example = "Move checkout to November 26 and assign it to Daniel.";
export const scenarioIds = ["example", "owner", "duplicate", "stripe"] as const;
export type Scenario = typeof scenarioIds[number];
export const scenarios = {
  example: { title: "Checkout handoff", detail: "Review Daniel’s Nov 26 deadline." },
  owner: { title: "Competing owner", detail: "Choose between Sofi and Alex." },
  duplicate: { title: "Duplicate proposal", detail: "Check an already applied change." },
  stripe: { title: "Delayed Stripe", detail: "See why checkout slips to Nov 25." },
};
