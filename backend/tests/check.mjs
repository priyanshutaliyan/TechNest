import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const child = spawn(process.execPath, ["backend/src/server.js"], {
  stdio: "inherit",
  env: {
    ...process.env,
    PORT: "5069",
    NODE_ENV: "test",
    EMAIL_DRIVER: "test",
    MONGODB_URI: "",
  },
});
try {
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw Error("Startup failed");
    const response = await fetch("http://127.0.0.1:5069/api/v1/health").catch(
      () => null,
    );
    if (response) {
      assert.equal((await response.json()).data.status, "up");
      console.log("Startup OK");
      break;
    }
    if (i === 99) throw Error("Timeout");
    await new Promise((r) => setTimeout(r, 200));
  }
} finally {
  child.kill();
}
