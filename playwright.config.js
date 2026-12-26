export default {
  testDir: "./client/e2e",
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: "http://127.0.0.1:5087",
    viewport: { width: 1440, height: 960 },
  },
};
