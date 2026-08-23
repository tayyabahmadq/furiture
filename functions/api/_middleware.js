import { parseToken, readCookie } from './_auth';

const PUBLIC_ROUTES = new Set(['/api/login']);

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  if (PUBLIC_ROUTES.has(url.pathname)) return next();

  const token = readCookie(request);
  const adminName = await parseToken(token, env);

  if (!adminName) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  context.data = context.data || {};
  context.data.adminName = adminName;

  const response = await next();
  response.headers.set('X-Content-Type-Options', 'nosniff');
  return response;
}