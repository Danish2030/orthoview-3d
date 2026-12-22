import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleGetPresetById, handleListPresets } from '../../src/api/handlers';
import { dispatchApiRequest } from '../../src/api/httpAdapter';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  await dispatchApiRequest(req, res, {
    methods: ['GET'],
    jsonHandler: ({ query }) => {
      const id = query.get('id')?.trim();
      if (id) {
        return handleGetPresetById(id);
      }
      const stream = query.get('stream') ?? undefined;
      const includeRaw = query.get('includePayload');
      const includePayload = includeRaw === '1' || includeRaw === 'true';
      return handleListPresets({
        ...(stream ? { stream } : {}),
        includePayload,
      });
    },
  });
}
