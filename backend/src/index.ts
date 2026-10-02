import "dotenv/config";

import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 3000);
const app = createApp();
const demoMode = process.env.NODE_ENV !== "production" && process.env.AI_AGENT_DEMO_MODE === "true";

app.listen(port, () => {
  console.log(`AI Agent Personal Productivity API listening on port ${port} (AI demo mode: ${demoMode ? "on" : "off"})`);
});
