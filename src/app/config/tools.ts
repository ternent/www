export const toolLinks = [
  {
    id: "notes",
    label: "Notes",
    description: "Write, switch readers, inspect",
    path: "/examples",
    exact: true,
  },
  {
    id: "inspector",
    label: "Inspect a document",
    description: "Browse JSON and check history",
    path: "/inspect",
    exact: false,
  },
  {
    id: "seal",
    label: "Verify content",
    description: "Try a signed-file proof",
    path: "/examples/seal",
    exact: false,
  },
  {
    id: "identity",
    label: "Identity",
    description: "Create, recover or unlock keys",
    path: "/demo/identity",
    exact: false,
  },
] as const;
