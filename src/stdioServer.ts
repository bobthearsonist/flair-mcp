import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { config } from "./config.js";
import { FlairTokenManager } from "./flairAuth.js";
import { FlairApiClient } from "./flairApi.js";
import { logger } from "./logger.js";
import { createFlairMcpServer } from "./mcp.js";

export async function startStdioServer() {
  const flairApi = new FlairApiClient(new FlairTokenManager(config.tokenSkewSec));
  const server = createFlairMcpServer(flairApi);
  await server.connect(new StdioServerTransport());
  logger.info({ writeToolsEnabled: config.writeToolsEnabled }, "Flair MCP running on stdio");
}
