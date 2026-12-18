export { RoomDurableObject } from './room-durable-object';

interface Env {
  ROOM: DurableObjectNamespace;
  CORS_ORIGIN: string;
}

function corsHeaders(origin: string): HeadersInit {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Upgrade, Connection',
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = env.CORS_ORIGIN || '*';
    const requestOrigin = request.headers.get('Origin');
    if (origin !== '*' && requestOrigin && requestOrigin !== origin) {
      return new Response('Origin not allowed', { status: 403 });
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders(origin) });
    }

    // Route: /room/:roomId — WebSocket upgrade for signaling
    const roomMatch = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]+)$/);
    if (roomMatch) {
      const roomId = roomMatch[1];
      const id = env.ROOM.idFromName(roomId);
      const stub = env.ROOM.get(id);
      return stub.fetch(request);
    }

    // Route: /api/room/:roomId — REST API for room info
    const apiMatch = url.pathname.match(/^\/api\/room\/([a-zA-Z0-9_-]+)$/);
    if (apiMatch) {
      const roomId = apiMatch[1];
      const id = env.ROOM.idFromName(roomId);
      const stub = env.ROOM.get(id);
      const info = await stub.fetch(new Request(`http://internal/info`));
      return new Response(await info.text(), {
        headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' },
      });
    }

    // Health check
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ status: 'ok', service: 'darfinwatch-signaling' }), {
        headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) },
      });
    }

    return new Response('DarfinWatch Signaling Server', { status: 200, headers: corsHeaders(origin) });
  },
};
