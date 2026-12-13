module.exports = {
  preset: "jest-expo",
  testMatch: ["<rootDir>/src/__tests__/**/*.test.tsx"],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "^@octane/core$": "<rootDir>/../../packages/core/src/index.ts",
    "^@octane/sync$": "<rootDir>/../../packages/sync/src/index.ts",
  },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|lucide-react-native|@octane/.*)",
  ],
};
