const { spawn } = require("child_process");
const path = require("path");

const electronBin = require("electron");
const appDir = path.resolve(__dirname, "..");

const child = spawn(electronBin, [appDir], {
  stdio: "inherit",
  env: {
    ...process.env,
    CORPORATEMART_APP_URL: process.env.CORPORATEMART_APP_URL || "http://localhost:5173",
  },
});

child.on("close", (code) => {
  process.exit(code ?? 0);
});
