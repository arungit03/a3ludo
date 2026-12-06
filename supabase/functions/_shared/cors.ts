const DEFAULT_ALLOWED = [
  'http://localhost:5173',
  'http://localhost:4173',
  'capacitor://localhost',
  'http://localhost',
];

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const configured = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowList = configured.length > 0 ? configured : DEFAULT_ALLOWED;

  const allowedOrigin = allowList.includes('*')
    ? '*'
    : allowList.includes(origin)
      ? origin
      : allowList[0] ?? '*';

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

export function jsonResponse(
  req: Request,
  body: unknown,
  status = 200
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}
