import js from "@eslint/js";
import react from "eslint-plugin-react";
import globals from "globals";
export default [
  {
    ignores: [
      "**/dist/**",
      ".local/**",
      "**/node_modules/**",
      "test-results/**",
    ],
  },
  js.configs.recommended,
  {
    files: ["**/*.js", "**/*.jsx", "**/*.mjs"],
    plugins: { react },
    languageOptions: {
      globals: { ...globals.node, ...globals.browser, ...globals.jest },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      "react/jsx-uses-vars": "error",
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
      "no-control-regex": "off",
    },
  },
];
