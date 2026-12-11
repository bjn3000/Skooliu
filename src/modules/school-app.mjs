// Public installation metadata only. No user, session, student or grade data.
export function schoolAppManifest(tenant) {
  if (!['school', 'legacy'].includes(tenant.mode)) return null;
  const name = tenant.school?.name || 'سكوليو — النسخة المحلية';
  return {
    id: '/school-app/' + (tenant.school?.id || 'local'),
    name, short_name: name, lang: 'ar', dir: 'rtl',
    description: 'تطبيق المدرسة للطلاب والدرجات مع مساحة عمل تحفظ على الجهاز وتزامن عند الاتصال.',
    start_url: '/login?source=school-app', scope: '/', display: 'standalone',
    background_color: '#f3f6fa', theme_color: '#184d43',
    icons: [{src: '/platform-symbol.png', sizes: '1024x1024', type: 'image/png', purpose: 'any'}]
  };
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function schoolOfflinePage(tenant) {
  const name = escapeHtml(tenant.school?.name || 'سكوليو — النسخة المحلية');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#184d43"><title>${name} — الاتصال</title><link rel="stylesheet" href="/school-app.css"><script defer src="/school-offline.js"></script><link rel="stylesheet" href="/platform-branding.css"><script defer src="/platform-branding.js"></script></head><body class="school-offline"><main><img src="/platform-symbol.png" width="72" height="72" alt="سكوليو"><h1>${name}</h1><p class="school-app-label">تطبيق المدرسة • العمل دون اتصال</p><h2>تعذّر الوصول إلى المدرسة</h2><p>إذا جهّزت بيانات الجهاز مسبقًا، افتح مساحة العمل للطلاب والدرجات لتواصل الإدخال دون اتصال.</p><p><a class="school-app-primary" href="/school-workbench">الطلاب والدرجات دون اتصال</a></p><a class="school-app-primary" href="/login?source=school-app">إعادة الاتصال</a><p id="school-offline-status" role="status">سنتحقق من الاتصال عند عودته. يمكنك أيضًا إعادة المحاولة بالزر.</p></main></body></html>`;
}
