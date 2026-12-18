'use strict';

function monitor({ db, log, mailer }) {
  const status = { mail: mailer ? 'configured' : 'unconfigured', events: 'starting', outbox: 'starting' };
  let total = 0, failures = 0, elapsed = 0;
  function report(service, ok) {
    if (!ok && status[service] !== 'error') log({ level: 'error', service, event: 'unavailable' });
    status[service] = ok ? 'ok' : 'error';
  }
  function observe(req, res) {
    const start = performance.now();
    const path = req.url.split('?')[0];
    // Somente categorias. URLs podem conter links de convite, tokens ou códigos OAuth.
    const service = path.startsWith('/api/platform/auth/') ? 'auth' : path === '/api/platform/events' ? 'events' :
      path.startsWith('/api/') ? 'api' : 'http';
    res.once('finish', () => {
      const ms = Math.round(performance.now() - start);
      const status = res.statusCode;
      if ((service === 'api' || service === 'auth') && path !== '/api/health') {
        total++;
        elapsed += ms;
        if (status >= 500) failures++;
      }
      if (req.method !== 'GET' || status >= 400) log({ level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info', service, method: req.method, status, ms });
    });
  }
  function check({ sockets, events, shuttingDown }) {
    const start = performance.now();
    const query = (sql) => {
      try { db.prepare(sql).get(); return true; } catch { return false; }
    };
    let database = query('SELECT 1 FROM server_secrets LIMIT 1') && !db.isTransaction;
    // Verifica a possibilidade de gravar sem mudar a base nem tocar numa transação da aplicação.
    if (database) {
      try { db.exec('BEGIN IMMEDIATE; UPDATE server_secrets SET secret=secret WHERE 0; ROLLBACK;'); }
      catch {
        if (db.isTransaction) db.exec('ROLLBACK');
        database = false;
      }
    }
    const auth = database && query('SELECT s.expires_at, s.absolute_expiry, s.remember, p.verified_at FROM account_sessions s JOIN profiles p ON p.id=s.profile_id LIMIT 1');
    const room = database && query('SELECT version FROM encounters LIMIT 1');
    const ready = auth && !shuttingDown;
    const realtime = room && status.outbox === 'ok' && status.events === 'ok' && sockets < 250 && events < 150;
    return {
      service: 'limiar', ready, status: !ready ? 'unavailable' : realtime && ['ok', 'configured'].includes(status.mail) ? 'ok' : 'degraded',
      api: shuttingDown ? 'stopping' : 'ok', database: database ? 'ok' : 'error', auth: auth ? 'ok' : 'error',
      mail: status.mail, multiplayer: realtime ? 'ok' : 'degraded', outbox: status.outbox, events: status.events,
      connections: { websocket: sockets, events },
      metrics: { requests: total, errors5xx: failures, errorRate: total ? failures / total : 0,
        meanResponseMs: total ? Math.round(elapsed / total) : 0, probeMs: Math.round((performance.now() - start) * 100) / 100 },
    };
  }
  return { check, observe, report };
}

module.exports = { monitor };
