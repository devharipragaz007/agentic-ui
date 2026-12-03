import { VERSION } from '@agentic-ui/shared';
import Fastify from 'fastify';
export function buildApp() {
    const app = Fastify({ logger: false });
    app.get('/healthz', () => ({
        ok: true,
        version: VERSION,
    }));
    return app;
}
