import { reportStartFailure, startBridge } from './start.js';
void startBridge().catch((error) => {
    reportStartFailure(error);
});
