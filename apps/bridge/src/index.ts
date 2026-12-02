import { reportStartFailure, startBridge } from './start.js'

void startBridge().catch((error: unknown) => {
  reportStartFailure(error)
})
