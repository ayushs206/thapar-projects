import { createApp } from './app.js';

const { app, config, logStore } = createApp();

await logStore.ensureInitialized();

app.listen(config.port, () => {
  console.log(
    `[intratunnel-server] Listening on http://localhost:${config.port} ` +
      `(upstream=${config.upstreamBaseUrl}, mode=${config.useMockUpstream ? 'mock' : 'live'})`
  );
});
