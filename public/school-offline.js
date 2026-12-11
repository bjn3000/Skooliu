'use strict';
(() => {
  let checking = false;
  async function reconnect() {
    if (checking || document.hidden) return;
    checking = true;
    try {
      const response = await fetch('/api/health', {cache: 'no-store', signal: AbortSignal.timeout(4000)});
      if (response.ok && (await response.json()).status === 'ok') location.replace('/login?source=school-app');
    } catch { /* Keep the fallback and its manual retry link available. */ }
    finally { checking = false; }
  }
  window.addEventListener('online', reconnect);
  document.addEventListener('visibilitychange', reconnect);
  setInterval(reconnect, 15000);
  reconnect();
})();
