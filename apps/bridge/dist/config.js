export function loadBridgeConfig(env = process.env) {
    const port = Number(env['BRIDGE_PORT'] ?? '8787');
    const host = env['BRIDGE_HOST'] ?? '0.0.0.0';
    if (Number.isNaN(port) || port <= 0) {
        throw new Error('BRIDGE_PORT must be a positive number');
    }
    return { host, port };
}
