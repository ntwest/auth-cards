import { defineConfig } from "eslint/config";

export default defineConfig({
  files: ["plugin/*.js", "eslint.config.mjs"],
  languageOptions: {
    sourceType: "module",
    globals: {
      module: "readonly", require: "readonly", console: "readonly",
      process: "readonly", __dirname: "readonly"
    }
  },
  rules: {
    "no-constant-binary-expression": "error",
    "no-dupe-keys": "error",
    "no-undef": "error",
    "no-unreachable": "error"
  }
});
