import express from 'express';
import multer from 'multer';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { maxBytes } from './parse.js';

export const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
    return res.status(403).json({ error: 'Use the local application.' });
  next();
});
app.use(express.static(fileURLToPath(new URL('../frontend/build/', import.meta.url))));
app.get('/api/health', (req, res) => res.json({ ok: true }));
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxBytes, files: 1, fields: 0, parts: 2 },
});
let busy = 0;
app.post(
  '/api/dxf',
  (req, res, next) => {
    if (busy >= 2) return res.status(429).json({ error: 'Try again shortly.' });
    busy++;
    res.once('close', () => busy--);
    next();
  },
  upload.single('file'),
  (req, res) => {
    if (!req.file || !/\.dxf$/i.test(req.file.originalname))
      return res.status(400).json({ error: 'Attach one ASCII .dxf as file.' });
    const worker = new Worker(new URL('./worker.js', import.meta.url), {
      workerData: req.file.buffer.toString('utf8'),
      resourceLimits: { maxOldGenerationSizeMb: 192 },
    });
    const finish = (data) => {
      if (!res.headersSent && !res.destroyed) res.status(data.error ? 422 : 200).json(data);
    };
    const timer = setTimeout(() => finish({ error: 'DXF timed out. Simplify your plan.' }), 6000);
    res.once('close', () => {
      clearTimeout(timer);
      worker.terminate();
    });
    worker.once('message', finish);
    worker.once('error', () => finish({ error: 'DXF parser failed. Simplify your plan.' }));
  },
);
app.use((err, req, res, next) => {
  const large = err.code === 'LIMIT_FILE_SIZE';
  res.status(large ? 413 : 400).json({ error: large ? 'Limit is 5 MB.' : 'Invalid file upload.' });
});
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 5000),
    host = process.env.HOST || '127.0.0.1';
  app.listen(port, host, () => console.log('Exino CAD Studio • http://' + host + ':' + port));
}
