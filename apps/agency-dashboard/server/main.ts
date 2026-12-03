import { createDashboard } from "./app";

const port = Number(process.env.UWE_PORT ?? 4300);
createDashboard().listen(port, "127.0.0.1", () => {
  console.log(`Agency dashboard: http://127.0.0.1:${port}/  (private to this computer, Ctrl+C to stop)`);
});
