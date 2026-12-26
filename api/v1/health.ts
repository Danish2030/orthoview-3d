import type { IncomingMessage, ServerResponse } from 'node:http';
import { dispatchApiRequest } from '../../src/api/httpAdapter';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  await dispatchApiRequest(req, res, {
    methods: ['GET'],
    publicEndpoint: true,
    jsonHandler: () => ({
      status: 'ok',
      service: 'vectordesk-cad-api',
      version: '1.0.0',
    }),
  });
}
