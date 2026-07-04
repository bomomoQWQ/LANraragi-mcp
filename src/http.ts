#!/usr/bin/env node
import { createServer as createHttpServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { createServer } from "./index.js";
import { setApiKey } from "./client.js";

const PORT = parseInt(process.env.MCP_PORT || "3001", 10);
const HOST = process.env.MCP_HOST || "0.0.0.0";

const mcpServer = createServer();

createHttpServer(async (req: IncomingMessage, res: ServerResponse) => {
  const key = (req.headers["lrr-api-key"] as string) || "";
  setApiKey(key);

  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await mcpServer.connect(transport);
  await transport.handleRequest(req, res);
}).listen(PORT, HOST, () => {
  console.error(`LANraragi MCP server listening on http://${HOST}:${PORT}/mcp`);
});
