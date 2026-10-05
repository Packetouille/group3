/** @type {import("jest").Config} */
module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  setupFiles: ["<rootDir>/tests/setup.ts"],
  // Database and API tests run separately: npm run test:db
  testPathIgnorePatterns: ["/node_modules/", "<rootDir>/tests/database/", "<rootDir>/tests/api/"],
  transform: {
    "^.+\\.ts$": ["ts-jest", { tsconfig: "<rootDir>/tests/tsconfig.json" }],
  },
};
