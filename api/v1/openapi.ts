import type { IncomingMessage, ServerResponse } from 'node:http';
import { dispatchApiRequest } from '../../src/api/httpAdapter';
import { buildOpenApiSpec } from '../../src/api/openapi';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  await dispatchApiRequest(req, res, {
    methods: ['GET'],
    publicEndpoint: true,
    cacheControl: 'public, max-age=300',
    jsonHandler: () => buildOpenApiSpec(),
  });
}
