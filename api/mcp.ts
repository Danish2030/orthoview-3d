import type { IncomingMessage, ServerResponse } from 'node:http';
import { dispatchApiRequest } from '../src/api/httpAdapter';
import { handleStatelessMcpRequest } from '../src/api/mcpServer';
import { HttpApiError } from '../src/api/security';

function assertValidMcpJsonRpcEnvelope(body: unknown): void {
  if (Array.isArray(body)) {
    throw new HttpApiError(
      400,
      'INVALID_JSONRPC_BATCH',
      'JSON-RPC batch arrays are not supported on the MCP endpoint.'
    );
  }
  if (!body || typeof body !== 'object') {
    throw new HttpApiError(400, 'INVALID_JSONRPC', 'Request body must be a JSON-RPC 2.0 object.');
  }
  const msg = body as Record<string, unknown>;
  if (
    msg.jsonrpc !== '2.0' ||
    typeof msg.method !== 'string' ||
    msg.method.length === 0 ||
    msg.method.length > 128
  ) {
    throw new HttpApiError(
      400,
      'INVALID_JSONRPC',
      'JSON-RPC 2.0 requests require jsonrpc: "2.0" and a valid method string.'
    );
  }
}

export const config = { api: { bodyParser: false } };

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  await dispatchApiRequest(req, res, {
    methods: ['GET', 'POST', 'DELETE'],
    enforceMcpOrigin: true,
    rawHandler: async ({ req: rawReq, res: rawRes, body }) => {
      if ((rawReq.method ?? 'GET').toUpperCase() === 'POST') {
        assertValidMcpJsonRpcEnvelope(body);
      }
      await handleStatelessMcpRequest(rawReq, rawRes, body);
    },
  });
}
