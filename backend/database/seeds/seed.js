import { env } from "../../src/config.js";
import { connect, close, User, Space, Member } from "../db.js";
import { Folder, saveFile } from "../../src/files.js";
import { ai } from "../../src/ai.js";
import { Message } from "../../src/chat.js";
import { Task } from "../../src/tasks.js";
import { scan } from "../../src/knowledge.js";
import bcrypt from "bcrypt";
import { pathToFileURL } from "node:url";
export async function seed() {
  if (
    !["development", "test", undefined].includes(env.NODE_ENV) ||
    env.STORAGE_DRIVER === "s3" ||
    env.GEMINI_API_KEY ||
    (env.MONGODB_URI &&
      !/^mongodb:\/\/(localhost|127\.0\.0\.1|mongo)(:27017)?\/cloudnest$/.test(
        env.MONGODB_URI,
      ))
  )
    throw Error(
      "Use only an isolated local cloudnest database and local files without Gemini.",
    );
  const email = "priyanshu@demo.invalid";
  if (await User.exists({ email })) return;
  const users = await Promise.all(
    ["Priyanshu Taliyan", "Mira Das", "Arun Shah"].map(async (name, i) =>
      User.create({
        name,
        email: i ? "member" + i + "@demo.invalid" : email,
        emailVerifiedAt: new Date(),
        password: await bcrypt.hash(
          i ? crypto.randomUUID() : "CloudDemo!2026",
          11,
        ),
      }),
    ),
  );
  const user = users[0].id,
    space = await Space.create({
      name: "Frigga Engineering Demo",
      owner: user,
    }),
    workspace = space.id;
  await Member.insertMany(
    users.map((u, i) => ({
      workspace,
      user: u.id,
      role: i ? "Member" : "Admin",
    })),
  );
  const folder = await Folder.create({ workspace, user, name: "Engineering" });
  for (const [name, text] of [
    [
      "README.md",
      "Node.js 22 is required.\nThe Aurora gateway listens on port 8012.\nUse the staging cluster for release rehearsals.",
    ],
    [
      "Deploy.md",
      "Node.js 18 is required.\nRun the integration suite before the release.",
    ],
  ])
    await saveFile(workspace, user, name, "md", folder.id, Buffer.from(text));
  await scan(workspace, user);
  for (const [i, title] of [
    "Review runtime requirements",
    "Check gateway readiness",
    "Draft release notes",
  ].entries())
    await Task.create({
      user,
      workspace,
      title,
      status: ["In Review", "In Progress", "Completed"][i],
      priority: "Normal",
      assignee: users[i].id,
    });
  for (const [i, text] of [
    "Please review the runtime mismatch.",
    "/decision Use staging for the release rehearsal.",
  ].entries())
    await Message.create({
      workspace,
      user: users[i + 1].id,
      text,
      channel: "general",
      clientId: crypto.randomUUID(),
    });
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  ai();
  if (
    env.MONGODB_URI &&
    !/^mongodb:\/\/(localhost|127\.0\.0\.1|mongo)(:27017)?\/cloudnest$/.test(
      env.MONGODB_URI,
    )
  )
    throw Error("Local only");
  await connect();
  try {
    await seed();
    console.log("Fictional demo available");
  } finally {
    await close();
  }
}
