// npm run test:db
const base = require("./jest.config.js");

/** @type {import("jest").Config} */
module.exports = {
  ...base,
  roots: ["<rootDir>/tests/database", "<rootDir>/tests/api"],
  setupFiles: ["<rootDir>/tests/database/setup.ts"],
  testPathIgnorePatterns: ["/node_modules/"],
  testTimeout: 30_000,
  maxWorkers: 1,
};
