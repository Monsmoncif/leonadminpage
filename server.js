const { createServer } = require('http');
const crypto = require('crypto');
const next = require('next');

const port = parseInt(process.env.PORT || '3000', 10);
process.env.NODE_ENV = process.env.NODE_ENV || 'production';
const dev = process.env.NODE_ENV === 'development';

// Internal per-boot token so server.js can trigger /api/cron/sync-tolls-fines automatically
if (!process.env.INTERNAL_CRON_TOKEN) {
  process.env.INTERNAL_CRON_TOKEN = crypto.randomBytes(24).toString('hex');
}

function hasLivePortalApiKeys() {
  return Boolean(
    (process.env.RTA_TARS_BASE_URL && process.env.RTA_TARS_API_KEY) ||
      (process.env.SALIK_API_BASE_URL && (process.env.SALIK_API_KEY || process.env.SALIK_ACCOUNT_TOKEN)) ||
      (process.env.DARB_API_BASE_URL && process.env.DARB_API_KEY) ||
      (process.env.DUBAI_POLICE_API_BASE_URL && process.env.DUBAI_POLICE_API_KEY)
  );
}

function startAutomaticPortalSyncScheduler() {
  if (!hasLivePortalApiKeys()) return;

  const intervalMin = Math.max(15, parseInt(process.env.AUTO_SYNC_INTERVAL_MINUTES || '60', 10) || 60);
  const runSync = async () => {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/cron/sync-tolls-fines`, {
        method: 'POST',
        headers: { 'x-internal-cron': process.env.INTERNAL_CRON_TOKEN },
      });
      const json = await res.json().catch(() => ({}));
      if (!json.skipped) {
        console.log(
          `[AUTO-SYNC] RTA/Portals synced: inserted=${json.inserted || 0}, matched=${json.matchedCount || 0}, autoInvoiced=${json.autoInvoicedCount || 0}`
        );
      }
    } catch (err) {
      console.error('[AUTO-SYNC] Background portal sync failed:', err?.message || err);
    }
  };

  console.log(`[AUTO-SYNC] Live UAE API keys detected — scheduling automatic sync every ${intervalMin} min.`);
  setTimeout(runSync, 30 * 1000);
  setInterval(runSync, intervalMin * 60 * 1000);
}

const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  createServer((req, res) => {
    handle(req, res);
  }).listen(port, (err) => {
    if (err) throw err;
    console.log(`> Server ready on port ${port} (mode: ${dev ? 'development' : 'production'})`);
    startAutomaticPortalSyncScheduler();
  });
}).catch((err) => {
  console.error('Error starting server:', err);
  process.exit(1);
});
