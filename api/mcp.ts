import type { IncomingMessage, ServerResponse } from 'node:http';
import { dispatchApiRequest } from '../src/api/httpAdapter';
import { handleStatelessMcpRequest } from '../src/api/mcpServer';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  await dispatchApiRequest(req, res, {
    methods: ['GET', 'POST', 'DELETE'],
    rawHandler: async ({ req: rawReq, res: rawRes, body }) => {
      await handleStatelessMcpRequest(rawReq, rawRes, body);
    },
  });
}
