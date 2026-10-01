const { existsSync } = require("node:fs");
const { resolve } = require("node:path");
const { spawn } = require("node:child_process");

const certificatePath = resolve(__dirname, "../certs/avg-web-mail-shield-root.pem");
const childEnvironment = { ...process.env };

if (!childEnvironment.NODE_EXTRA_CA_CERTS && existsSync(certificatePath)) {
  childEnvironment.NODE_EXTRA_CA_CERTS = certificatePath;
}

const child = spawn(process.execPath, process.argv.slice(2), {
  env: childEnvironment,
  stdio: "inherit",
});

child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
