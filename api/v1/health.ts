import type { IncomingMessage, ServerResponse } from 'node:http';
import { createArtifactStore } from '../../src/api/artifactStore';
import { dispatchApiRequest } from '../../src/api/httpAdapter';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  await dispatchApiRequest(req, res, {
    methods: ['GET'],
    publicEndpoint: true,
    jsonHandler: () => {
      const configuredKeys = (process.env.VECTORDESK_API_KEYS ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const store = createArtifactStore('auto');

      return {
        status: 'ok',
        service: 'vectordesk-cad-api',
        version: '1.0.0',
        appVersion: process.env.npm_package_version || '4.1.5',
        storageMode: store.mode,
        authConfigured: configuredKeys.length > 0,
      };
    },
  });
}
