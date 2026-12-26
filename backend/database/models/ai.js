import { scoped, id } from "./core.js";
export const Chunk = scoped(
  "DocumentChunk",
  {
    batch: String,
    file: id,
    version: id,
    start: Number,
    end: Number,
    text: String,
    embedding: [Number],
  },
  [[{ workspace: 1, file: 1, version: 1 }]],
);
export const Conversation = scoped("AIConversation", { name: String });
export const Turn = scoped("AIMessage", {
  conversation: id,
  question: String,
  text: String,
  sources: [
    {
      file: id,
      version: id,
      name: String,
      start: Number,
      end: Number,
      text: String,
    },
  ],
  feedback: Number,
  mode: String,
});
