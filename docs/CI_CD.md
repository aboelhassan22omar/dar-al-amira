# CI/CD

## المسارات

- `ci.yml`: كل PR وpush إلى main/develop؛ تثبيت مقفل، Prisma generate، format، lint، typecheck، unit، build مع PostgreSQL صحي.
- `e2e.yml`: PR إلى main وتشغيل يدوي؛ Chromium، مسارات العميل والإدارة، ورفع التقرير دائمًا.
- `docker.yml`: main/tags؛ buildx cache، login إلى GHCR، وصورتان بعلامة commit SHA. لا يعتمد النشر على `latest`.
- `security.yml`: audit عالي الشدة وCodeQL في PR وأسبوعيًا.
- `deploy.yml`: تشغيل يدوي ببيئة وSHA؛ GitHub Environment يفرض الموافقات ثم ينادي adapter النشر.

## الأسرار والحماية

أنشئ بيئتي `staging` و`production`. أسرارهما: `DATABASE_URL`, `DEPLOY_WEBHOOK`، وأسرار المنصة/registry عند الحاجة. أسرار runtime مثل SESSION_SECRET وS3/payment لا تمر في build args، بل تُحقن من secret manager. فعّل required reviews للإنتاج، منع self-review، branch protection، secret scanning وpush protection.

## استراتيجية الفروع والإصدارات

فروع قصيرة → PR إلى `develop`/`main`. main قابل للنشر دائمًا. الصورة `ghcr.io/<owner>/<repo>-<app>:<sha>`. staging ينشر SHA المصادق عليه؛ production يعيد استخدام الصورة نفسها دون rebuild. tags `vX.Y.Z` للإصدارات البشرية.

## الترحيلات

1. نسخة احتياطية واختبار restore.
2. راجع SQL المولّد بحثًا عن locks/data loss.
3. نفّذ expand migration متوافقة مع النسخة القديمة.
4. `prisma migrate deploy` كـone-off job وحيد.
5. انشر التطبيقات ثم health/smoke.
6. contract cleanup في إصدار لاحق.

لا تشغّل `db push` أو seed في production. لا تُعد migration destructive تلقائيًا.

## rollback

أعد SHA السابق من GHCR، ثم health/smoke. لا تعكس schema عشوائيًا؛ استخدم forward fix. إذا كانت migration غير متوافقة، أوقف المرور، استعد النسخة في قاعدة منفصلة، تحقق، ثم بدّل وفق runbook المنصة.
