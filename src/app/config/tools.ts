export const toolLinks = [
  {
    id: "notes",
    library: "concord",
    label: "Notes",
    description: "Write, switch readers, inspect",
    path: "/examples",
    exact: true,
  },
  {
    id: "inspector",
    library: "ledger",
    label: "Inspect a document",
    description: "Browse JSON and check history",
    path: "/inspect",
    exact: false,
  },
  {
    id: "seal",
    library: "seal",
    label: "Verify content",
    description: "Try a signed-file proof",
    path: "/examples/seal",
    exact: false,
  },
  {
    id: "identity",
    library: "identity",
    label: "Identity",
    description: "Create, recover or unlock keys",
    path: "/demo/identity",
    exact: false,
  },
] as const;
