import "dotenv/config";

import { createApp } from "./app.js";
import { readRuntimeConfig } from "./config/runtimeConfig.js";

const config = readRuntimeConfig();
const port = config.PORT;
const app = createApp();
const demoMode = config.NODE_ENV !== "production" && config.AI_AGENT_DEMO_MODE;

app.listen(port, () => {
  console.log(`AI Agent Personal Productivity API listening on port ${port} (AI demo mode: ${demoMode ? "on" : "off"})`);
});
