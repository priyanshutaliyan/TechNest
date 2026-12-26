import { scoped, id } from "./core.js";
export const Conflict = scoped(
  "KnowledgeConflict",
  {
    left: Object,
    right: Object,
    severity: String,
    title: String,
    resolution: String,
    state: { type: String, default: "Open" },
    assignee: id,
    history: [String],
    key: String,
  },
  [[{ workspace: 1, key: 1 }, { unique: true }]],
);
