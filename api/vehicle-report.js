import { handler as netlifyHandler } from '../netlify/functions/vehicle-report.js';

export default async function handler(req, res) {
  const event = {
    httpMethod: req.method,
    headers: req.headers || {},
    queryStringParameters: req.query || {},
    body: typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}),
  };

  try {
    const result = await netlifyHandler(event);
    const statusCode = result?.statusCode || 200;
    const headers = result?.headers || {};

    Object.entries(headers).forEach(([key, value]) => {
      if (value !== undefined) {
        res.setHeader(key, value);
      }
    });

    if (!headers['Content-Type'] && !headers['content-type']) {
      res.setHeader('Content-Type', 'application/json');
    }

    return res.status(statusCode).send(result?.body ?? '');
  } catch (err) {
    console.error('Vercel API wrapper error:', err);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: err?.message || 'Failed to load vehicle report',
    });
  }
}
