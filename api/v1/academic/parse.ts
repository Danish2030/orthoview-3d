import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleParseEngineeringQuestion } from '../../../src/api/handlers';
import { dispatchApiRequest } from '../../../src/api/httpAdapter';

export const config = { api: { bodyParser: false } };

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  await dispatchApiRequest(req, res, {
    methods: ['POST'],
    jsonHandler: ({ body }) => handleParseEngineeringQuestion(body),
  });
}
