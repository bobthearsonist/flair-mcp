import pino from "pino";
import { config } from "./config.js";

const options = {
  level: config.logLevel,
  ...(config.logFile
    ? {
        transport: {
          target: "pino/file",
          options: {
            destination: config.logFile,
            mkdir: true
          }
        }
      }
    : {})
};

// In stdio mode stdout carries the MCP protocol, so logs must go to stderr.
export const logger =
  config.transport === "stdio" && !config.logFile ? pino(options, pino.destination(2)) : pino(options);
