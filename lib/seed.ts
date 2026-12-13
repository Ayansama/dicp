import type { Project, Task } from "./project";

const tasks: Task[] = [
  {
    id: "stripe", title: "Stripe Account Verification", assignee: "giacomo",
    status: "To do", priority: "High", due: "2026-11-20", duration: null, predecessors: [],
    description: "Complete Stripe’s business verification and check that the store can accept live payments.",
  },
  {
    id: "templates", title: "Product Page Templates", assignee: "sofi",
    status: "In progress", priority: "Medium", due: "2026-11-20", duration: null, predecessors: [],
    description: "Finish the product gallery, bike sizing guide and frame color selector.",
  },
  {
    id: "checkout", title: "Checkout Page", assignee: "giacomo",
    status: "In progress", priority: "Medium", due: "2026-11-20", duration: null, predecessors: [],
    description: "Finish the checkout flow for the Black Friday launch, including shipping options, payment and order confirmation.",
  },
  {
    id: "homepage", title: "Homepage Copy", assignee: "giacomo",
    status: "Done", priority: "Low", due: "2026-11-06", duration: null, predecessors: [],
    description: "Finalize the headline and collection descriptions for the Halden Bikes storefront.",
  },
  {
    id: "mobile", title: "Mobile QA", assignee: "alex",
    status: "To do", priority: "Medium", due: null, duration: 2, predecessors: ["checkout"],
    description: "Test the complete checkout flow on iOS and Android.",
  },
  {
    id: "desktop", title: "Desktop QA", assignee: "priya",
    status: "To do", priority: "Medium", due: null, duration: 2, predecessors: ["checkout"],
    description: "Verify cart totals and complete a test order in each supported desktop browser.",
  },
  {
    id: "deployment", title: "Deployment", assignee: "daniel",
    status: "To do", priority: "High", due: null, duration: 1, predecessors: ["mobile", "desktop"],
    description: "Publish the storefront after both QA checks and verify a live order.",
  },
];

export function seed(revision = 0): Project {
  return {
    name: "Halden Bikes Online Store",
    seedVersion: 1,
    revision,
    milestone: { name: "Black Friday Launch", target: "2026-11-27", taskId: "deployment" },
    members: [
      { id: "giacomo", name: "Giacomo", color: "blue" },
      { id: "sofi", name: "Sofi", color: "orange" },
      { id: "alex", name: "Alex", color: "mint" },
      { id: "priya", name: "Priya", color: "violet" },
      { id: "daniel", name: "Daniel", color: "rose" },
    ],
    tasks: structuredClone(tasks),
  };
}
