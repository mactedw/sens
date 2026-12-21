import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Local dev plugin that mounts Vercel Serverless API routes (/api/*)
 * directly inside Vite dev server so admin & storage work locally.
 */
function localApiPlugin(): Plugin {
  const routes: Record<string, string> = {
    '/api/events': 'api/events.mjs',
    '/api/cover': 'api/cover.mjs',
    '/api/track': 'api/track.mjs',
    '/api/admin/event': 'api/admin/event.mjs',
    '/api/admin/admins': 'api/admin/admins.mjs',
    '/api/admin/rules': 'api/admin/rules.mjs',
    '/api/admin/themes': 'api/admin/themes.mjs',
    '/api/admin/stats': 'api/admin/stats.mjs',
    '/api/sync': 'api/sync.mjs',
  };

  return {
    name: 'local-api-middleware',
    configureServer(server) {
      if (!process.env.DEV_LOCAL_ADMIN) {
        process.env.DEV_LOCAL_ADMIN = '1';
      }
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '';
        const pathname = rawUrl.split('?')[0];
        const relFile = routes[pathname];
        if (!relFile) return next();

        try {
          const absUrl = pathToFileURL(path.resolve(process.cwd(), relFile)).href;
          const mod = await import(/* @vite-ignore */ absUrl);
          return await mod.default(req, res);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Dev API error' }));
        }
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), localApiPlugin()],
  server: {
    host: true,
    port: 5173,
  },
});
