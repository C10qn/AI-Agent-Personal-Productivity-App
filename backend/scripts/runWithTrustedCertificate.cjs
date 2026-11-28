const { existsSync } = require("node:fs");
const { resolve } = require("node:path");
const { spawn } = require("node:child_process");

const certificatePath = resolve(__dirname, "../certs/avg-web-mail-shield-root.pem");
const childEnvironment = { ...process.env };

if (!childEnvironment.NODE_EXTRA_CA_CERTS && existsSync(certificatePath)) {
  childEnvironment.NODE_EXTRA_CA_CERTS = certificatePath;
}

// Corporate antivirus/proxy certificates are installed in the Windows trust
// store. Node's bundled CA store does not automatically use them, so external
// providers such as OpenAI can otherwise fail TLS validation locally.
const child = spawn(process.execPath, ["--use-system-ca", ...process.argv.slice(2)], {
  env: childEnvironment,
  stdio: "inherit",
});

child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
