// Static assets are served by the platform; this Worker only answers /api/* (see run_worker_first).
interface Env { ASSETS: { fetch(request: Request): Promise<Response> }; CHEAT_IPS?: string }

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/cheat') {
      const ip = request.headers.get('CF-Connecting-IP') ?? '';
      const allowed = (env.CHEAT_IPS ?? '').split(',').map(s => s.trim()).filter(Boolean);
      return Response.json({ cheat: allowed.includes(ip) }, { headers: { 'Cache-Control': 'no-store' } });
    }
    return env.ASSETS.fetch(request);
  },
};
