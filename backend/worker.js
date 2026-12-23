import { parentPort, workerData } from 'node:worker_threads';
import { parseDrawing } from './parse.js';

try {
  parentPort.postMessage(parseDrawing(workerData));
} catch (e) {
  parentPort.postMessage({ error: e.message });
}
