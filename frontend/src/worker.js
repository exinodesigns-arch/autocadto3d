import { parseDrawing } from '../../backend/parse.js';
self.onmessage = ({ data }) => {
  try {
    self.postMessage(parseDrawing(data));
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
