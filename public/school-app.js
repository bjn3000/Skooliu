'use strict';
(() => {
  let promptEvent = null, installed = matchMedia('(display-mode: standalone)').matches;
  let connected = navigator.onLine, ready = false, checking = false, manifest = null;
  let dialog, installButton, connectionStatus, help, menuButton;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); promptEvent = event; render();
  });
  window.addEventListener('appinstalled', () => { installed = true; promptEvent = null; render(); });
  const canUseApp = () => typeof actor !== 'undefined' && actor?.role === 'school_admin' && !document.getElementById('workspace')?.hidden;
  function render() {
    if (!dialog) return;
    const allowed = canUseApp();
    if (menuButton) menuButton.hidden = !allowed;
    if (!allowed && dialog.open) dialog.close();
    installButton.hidden = !allowed || installed;
    installButton.disabled = !allowed || !ready || !connected;
    installButton.textContent = promptEvent ? 'تثبيت على هذا الجهاز' : 'طريقة التثبيت';
    connectionStatus.textContent = connected ? 'متصل بالموقع' : 'غير متصل • استخدم مساحة العمل المجهزة على الجهاز';
    if (installed) help.textContent = 'التطبيق مثبّت. افتح مساحة الطلاب والدرجات وجهّز الجهاز أثناء الاتصال لتعمل عند انقطاع الإنترنت.';
    if (menuButton) menuButton.textContent = installed ? 'تطبيق المدرسة' : 'تثبيت تطبيق المدرسة';
    document.getElementById('school-app-offline-banner').hidden = connected || !allowed;
  }
  async function checkConnection() {
    if (!manifest || checking || document.hidden) return;
    checking = true;
    try {
      const response = await fetch('/api/health', {cache: 'no-store', signal: AbortSignal.timeout(4000)});
      connected = response.ok && (await response.json()).status === 'ok';
    } catch { connected = false; }
    finally { checking = false; render(); }
  }
  function openDialog() { render(); if (canUseApp() && !dialog.open) dialog.showModal(); }
  async function install() {
    if (!canUseApp()) return;
    if (!promptEvent) {
      help.textContent = 'في Microsoft Edge أو Chrome افتح قائمة المتصفح، ثم خيار تثبيت التطبيق (قد يكون داخل التطبيقات أو الحفظ والمشاركة). إن كان مثبتًا، افتحه من قائمة تطبيقات جهازك. اسم التطبيق هو اسم المدرسة الظاهر هنا.';
      return;
    }
    const event = promptEvent; promptEvent = null;
    try {
      await event.prompt();
      const choice = await event.userChoice;
      help.textContent = choice.outcome === 'accepted' ? 'تم قبول التثبيت. يمكنك فتح التطبيق من قائمة تطبيقات جهازك.' : 'لم يُثبّت التطبيق. يمكنك المحاولة لاحقًا من قائمة المتصفح.';
    } catch { help.textContent = 'تعذر فتح نافذة التثبيت. جرّب خيار التثبيت من قائمة المتصفح.'; }
    render();
  }
  async function start() {
    try {
      const response = await fetch('/school-app.webmanifest', {cache: 'no-store'});
      if (!response.ok) return;
      manifest = await response.json();
      const link = document.createElement('link'); link.rel = 'manifest'; link.href = '/school-app.webmanifest'; document.head.append(link);
      dialog = document.createElement('dialog'); dialog.id = 'school-app-dialog'; dialog.setAttribute('aria-labelledby', 'school-app-title');
      dialog.innerHTML = '<h2 id="school-app-title">تطبيق المدرسة</h2><strong id="school-app-name"></strong><small id="school-app-origin" dir="ltr"></small><p id="school-app-connection" role="status"></p><p>ثبّت المدرسة لتفتح في نافذة مستقلة من جهازك.</p><p>في مساحة الطلاب والدرجات تُحفظ التعديلات على الجهاز وتُزامن تلقائيًا عند الاتصال أثناء فتحها. جهّز الجهاز مرة واحدة وأنت متصل بحساب مدير النظام. الكتابة تحفظ مسودة درجات؛ زر «حفظ واعتماد» يرسلها للاعتماد.</p><p id="school-app-help" class="school-app-label" role="status">جارٍ تجهيز نافذة التطبيق…</p><div class="school-app-actions"><a class="school-app-primary" id="school-app-workbench" href="/school-workbench">الطلاب والدرجات دون اتصال</a><button type="button" class="school-app-primary" id="school-app-install">تثبيت على هذا الجهاز</button><button type="button" id="school-app-close">إغلاق</button></div>';
      document.body.append(dialog);
      dialog.querySelector('#school-app-name').textContent = manifest.name;
      dialog.querySelector('#school-app-origin').textContent = location.origin;
      installButton = dialog.querySelector('#school-app-install'); connectionStatus = dialog.querySelector('#school-app-connection'); help = dialog.querySelector('#school-app-help');
      installButton.onclick = install; dialog.querySelector('#school-app-close').onclick = () => dialog.close();
      const banner = document.createElement('p'); banner.id = 'school-app-offline-banner'; banner.hidden = true; banner.setAttribute('role', 'status');
      banner.textContent = 'تعذر الاتصال بالموقع. احتفظ بهذه الصفحة إذا فيها إدخال غير محفوظ. العمل دون اتصال متاح من مساحة الطلاب والدرجات المجهزة مسبقًا؛ حقول هذه الصفحة لا تُرسل تلقائيًا.';
      const workbenchLink = document.createElement('a'); workbenchLink.href = '/school-workbench'; workbenchLink.target = '_blank'; workbenchLink.rel = 'noopener'; workbenchLink.textContent = ' فتح مساحة العمل دون اتصال'; banner.append(workbenchLink);
      document.body.append(banner);
      for (const [selector, id] of [['#school-apps-menu', 'school-app-menu-button']]) {
        const parent = document.querySelector(selector); if (!parent) continue;
        const button = document.createElement('button'); button.type = 'button'; button.id = id; button.hidden = true; button.textContent = 'تثبيت تطبيق المدرسة'; button.onclick = openDialog; parent.append(button);
        if (id === 'school-app-menu-button') menuButton = button;
      }
      render();
      if (!isSecureContext || !('serviceWorker' in navigator)) { help.textContent = 'التثبيت يحتاج رابط HTTPS أو التشغيل على localhost ومتصفحًا يدعم التطبيقات.'; return; }
      try {
        await navigator.serviceWorker.register('/school-app-sw.js', {scope: '/', updateViaCache: 'none'});
        await navigator.serviceWorker.ready;
        ready = true; help.textContent = 'ملفات التطبيق جاهزة. افتح مساحة الطلاب والدرجات ثم اختر «تجهيز هذا الجهاز» لتنزيل بيانات فرعك وعامك الدراسي.';
      } catch { help.textContent = 'تعذر تجهيز التطبيق. أعد فتح الصفحة عند استقرار الاتصال.'; }
      render(); checkConnection();
      setInterval(checkConnection, 30000);
    } catch { /* Installing must never interrupt the school application. */ }
  }
  window.addEventListener('online', checkConnection);
  window.addEventListener('offline', () => { connected = false; render(); });
  document.addEventListener('visibilitychange', checkConnection);
  // Refresh the entry point on account changes, including logout in the same tab.
  const originalWorkspace = showWorkspace;
  showWorkspace = async function(...args) { try { return await originalWorkspace(...args); } finally { render(); } };
  const originalAuth = showAuth;
  showAuth = function(...args) { const result = originalAuth(...args); render(); return result; };
  const originalIdentity = renderSchoolIdentity;
  renderSchoolIdentity = function(...args) { const result = originalIdentity(...args); render(); return result; };
  start();
})();
