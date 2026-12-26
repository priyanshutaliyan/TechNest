import { publicFiles, files } from "./files.js";
import { webhook, devops } from "./devops.js";
import { mountAuth } from "./auth.js";
import { workspace } from "./workspace.js";
import { chat } from "./chat.js";
import { ai } from "./ai.js";
import { tasks } from "./tasks.js";
import { knowledge } from "./knowledge.js";
import { search } from "./search.js";

// Only capability downloads and signed webhooks precede authentication.
// All feature routes below mountAuth inherit session and workspace guards.
export function mount(server) {
  publicFiles();
  webhook();
  mountAuth();
  workspace();
  files();
  const sockets = chat(server);
  ai();
  tasks();
  knowledge();
  devops();
  search();
  return sockets;
}
