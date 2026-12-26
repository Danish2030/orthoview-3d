import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleGetProjectSchema } from '../../src/api/handlers';
import { dispatchApiRequest } from '../../src/api/httpAdapter';

export const config = { api: { bodyParser: false } };

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  await dispatchApiRequest(req, res, {
    methods: ['GET', 'POST'],
    jsonHandler: ({ body, query, req: rawReq }) => {
      if ((rawReq.method ?? 'GET').toUpperCase() === 'GET') {
        const section = query.get('section') ?? undefined;
        return handleGetProjectSchema(section ? { section } : {});
      }
      return handleGetProjectSchema(body);
    },
  });
}
