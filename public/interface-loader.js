'use strict';
(() => {
  // The real UI starts hidden in HTML, even if this script cannot be downloaded.
  const panel = document.getElementById('interface-loading');
  const status = document.getElementById('interface-loading-status');
  const loaded = new Set();
  let failed = false, parsed = false, ready = false, observer;
  const fail = () => {
    if (ready) return;
    failed = true;
    panel.dataset.state = 'error';
    status.textContent = 'تعذر إكمال تحميل واجهة المنصة. تحقق من الاتصال ثم أعد المحاولة.';
  };
  const onError = event => {
    const el = event.target;
    if (el instanceof HTMLElement && el.hasAttribute('data-interface-optional')) return;
    if (el instanceof HTMLScriptElement || (el instanceof HTMLLinkElement && el.rel === 'stylesheet') || event instanceof ErrorEvent) fail();
  };
  const onLoad = event => {
    if (event.target instanceof HTMLScriptElement) loaded.add(event.target);
  };
  const check = () => {
    if (!parsed || failed || ready) return;
    const scripts = [...document.querySelectorAll('script[defer][src]')];
    const styles = [...document.querySelectorAll('link[rel="stylesheet"]:not([data-interface-optional])')];
    if (scripts.some(script => !loaded.has(script)) || styles.some(link => !link.sheet) ||
        !document.getElementById('workspace-groups-nav') || !document.getElementById('shell-dashboard-content') ||
        !document.getElementById('school-help-toggle')) {
      console.warn('Interface initialization incomplete', scripts.filter(script => !loaded.has(script)).map(script => script.getAttribute('src')));
      fail(); return;
    }
    const screens = ['auth', 'workspace', 'first-login'].map(id => document.getElementById(id));
    if (screens.every(screen => !screen || screen.hidden)) return;
    ready = true;
    clearTimeout(slowTimer);
    observer?.disconnect();
    window.removeEventListener('error', onError, true);
    document.removeEventListener('error', onError, true);
    document.removeEventListener('load', onLoad, true);
    document.getElementById('interface-content').hidden = false;
    panel.hidden = true;
    document.documentElement.dataset.interfaceReady = 'true';
  };
  window.addEventListener('error', onError, true);
  document.addEventListener('error', onError, true);
  document.addEventListener('load', onLoad, true);
  const slowTimer = setTimeout(() => {
    if (ready || failed) return;
    panel.dataset.state = 'slow';
    status.textContent = 'يستغرق تحميل الواجهة وقتًا أطول. يمكنك الانتظار أو إعادة المحاولة.';
  }, 15000);
  document.addEventListener('DOMContentLoaded', () => {
    parsed = true;
    observer = new MutationObserver(check);
    for (const id of ['auth', 'workspace', 'first-login']) observer.observe(document.getElementById(id), {attributes:true, attributeFilter:['hidden']});
    check();
  }, {once:true});
})();
