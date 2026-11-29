"use strict";
const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
  { ignores: ["node_modules/**", "coverage/**"] },
  js.configs.recommended,
  {
    files: ["js/*.js"],
    ignores: ["js/i18n.js"],
    languageOptions: {
      sourceType: "script",
      globals: { ...globals.browser, AirQ: "readonly", claude: "readonly", LANGS: "readonly", TR: "readonly" }
    },
    rules: {
      // the page is split into classic scripts that share one global scope, so cross-file names are expected
      "no-undef": "off",
      "no-unused-vars": "off",
      "no-empty": ["error", { allowEmptyCatch: true }]
    }
  },
  {
    files: ["js/i18n.js"],
    languageOptions: { sourceType: "script", globals: { module: "writable" } },
    rules: { "no-redeclare": "off", "no-unused-vars": "off" }
  },
  {
    files: ["api/**/*.js", "lib/**/*.js", "tests/**/*.js", "dev-server.js", "eslint.config.js"],
    languageOptions: { sourceType: "commonjs", globals: { ...globals.node, ...globals.browser } },
    rules: {
      "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }],
      "no-empty": ["error", { allowEmptyCatch: true }]
    }
  }
];
