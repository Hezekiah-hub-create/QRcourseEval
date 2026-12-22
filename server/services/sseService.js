/**
 * Server-Sent Events (SSE) Broadcast Service (Objective 4)
 *
 * Streams live aggregate feedback, attendance counts, and threshold-based
 * instructional alerts to authenticated lecturer/departmental dashboards.
 * Never transmits individual student identifiers or raw credentials.
 */

const clientsBySession = new Map(); // sessionId -> Set<res>

function subscribe(sessionId, res) {
  if (!clientsBySession.has(sessionId)) {
    clientsBySession.set(sessionId, new Set());
  }
  clientsBySession.get(sessionId).add(res);

  // Heartbeat every 25s to keep connections alive through proxies
  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  res.on('close', () => {
    clearInterval(heartbeat);
    const set = clientsBySession.get(sessionId);
    if (set) {
      set.delete(res);
      if (set.size === 0) clientsBySession.delete(sessionId);
    }
  });
}

function broadcast(sessionId, eventName, payload) {
  const set = clientsBySession.get(sessionId);
  if (!set || set.size === 0) return 0;

  const dataStr = JSON.stringify({ ...payload, serverTimestamp: Date.now() });
  let sent = 0;
  for (const res of set) {
    try {
      res.write(`event: ${eventName}\ndata: ${dataStr}\n\n`);
      sent++;
    } catch {
      set.delete(res);
    }
  }
  return sent;
}

module.exports = { subscribe, broadcast };
