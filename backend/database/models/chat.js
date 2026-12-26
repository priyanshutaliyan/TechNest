import { scoped, id } from "./core.js";
export const Channel = scoped(
  "Channel",
  { name: String, people: [id], pair: String },
  [
    [
      { workspace: 1, pair: 1 },
      { unique: true, partialFilterExpression: { pair: { $type: "string" } } },
    ],
  ],
);
export const Message = scoped(
  "Message",
  {
    channel: String,
    text: String,
    clientId: String,
    reply: id,
    file: id,
    read: [id],
    reactions: [String],
    pin: Boolean,
    bot: Boolean,
  },
  [
    [{ workspace: 1, channel: 1, createdAt: -1 }],
    [{ workspace: 1, user: 1, clientId: 1 }, { unique: true }],
  ],
);
