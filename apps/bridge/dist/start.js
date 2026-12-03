import { buildApp } from './app.js';
import { loadBridgeConfig } from './config.js';
const defaultListen = (app, host, port) => app.listen({ host, port });
export async function startBridge(listen = defaultListen) {
    const { host, port } = loadBridgeConfig();
    const app = buildApp();
    await listen(app, host, port);
    return app;
}
export function reportStartFailure(error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
}
