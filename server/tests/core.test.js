import { execFileSync } from "node:child_process";
import { forms } from "../../shared/validation/account.js";
const base = {
  name: "दीप",
  email: " Test@Example.org ",
  password: "Example@1234",
};
test.each([
  "Example@123",
  "Example 1234",
  "aaaaaaaaaa1!",
  "AAAAAAAAAA1!",
  "Example!!!!!",
  "Aa1!" + "é".repeat(34) + "a",
])("invalid %s", (password) =>
  expect(
    forms.register.safeParse({ ...base, password, confirmPassword: password })
      .success,
  ).toBe(false),
);
test.each([base.password, "Aa1!" + "é".repeat(34)])("valid %s", (password) =>
  expect(
    forms.register.parse({ ...base, password, confirmPassword: password })
      .email,
  ).toBe("test@example.org"),
);
test(
  "MongoDB application workflow",
  () =>
    void execFileSync(process.execPath, ["tests/flow.js"], {
      stdio: "inherit",
      env: {
        ...process.env,
        NODE_ENV: "test",
        EMAIL_DRIVER: "test",
        STORAGE_DRIVER: "local",
        GEMINI_API_KEY: "",
      },
    }),
  90000,
);
