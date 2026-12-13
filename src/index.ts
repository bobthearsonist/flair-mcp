import { config } from "./config.js";

// The HTTP server starts listening as a side effect of being imported, so load it only when
// that transport is selected.
if (config.transport === "stdio") {
  const { startStdioServer } = await import("./stdioServer.js");
  await startStdioServer();
} else {
  await import("./httpServer.js");
}
