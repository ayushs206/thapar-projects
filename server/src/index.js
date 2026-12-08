import { createApp } from './app.js';

const { app, config, logStore } = createApp();

await logStore.ensureInitialized();

if (!config.adminKey) {
  console.warn(
    '[intratunnel-server] WARNING: ADMIN_KEY is not set. Admin log login (/api/admin/login) will return 503 until ADMIN_KEY is configured in server/.env.'
  );
}

app.listen(config.port, () => {
  console.log(
    `[intratunnel-server] Listening on http://localhost:${config.port} ` +
      `(upstream=${config.upstreamBaseUrl}, mode=${config.useMockUpstream ? 'mock' : 'live'})`
  );
});
