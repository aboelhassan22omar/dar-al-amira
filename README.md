# محجبات الأميرة — Mohajabat Al‑Amira

منصة تجارة إلكترونية عربية RTL للأزياء الإسلامية المحتشمة. المستودع يحتوي متجر Next.js، لوحة إدارة Next.js، API Fastify، PostgreSQL/Prisma، Redis، MinIO، اختبارات، Docker، وGitHub Actions.

## المتطلبات

- Node.js 22 LTS (Node 24 يعمل محليًا لكن صورة الإنتاج تعتمد 22)
- pnpm 10.17.1 عبر Corepack
- PostgreSQL 17، أو Docker Desktop مع Compose

## تشغيل سريع محلي

```bash
corepack enable
pnpm install
cp .env.example .env
docker compose up -d postgres redis minio mailpit
pnpm db:generate
pnpm --filter @amira/database migrate:dev
pnpm dev
```

العناوين: المتجر `http://localhost:3000`، الإدارة `http://localhost:3001`، API `http://localhost:4000`، MinIO `http://localhost:9001`، Mailpit `http://localhost:8025`.

مفيش seed. أول ما الـAPI يشتغل بيعمل الأقسام التلاتة (الخمارات، النقابات، الطُرح) لو مش موجودة، وبيعمل حساب صاحب المتجر مرة واحدة بس لو مفيش ولا حساب، بكلمة المرور اللي في `ADMIN_BOOTSTRAP_PASSWORD`. الدخول للإدارة بكلمة المرور بس، وتتغيّر من الإعدادات. المنتجات بتتضاف من `catalog/<slug>` بـ`import-product.ts`.

## التشغيل بـDocker (الطريقة العادية)

كل حاجة شغالة في Docker وبتقوم لوحدها أول ما Docker Desktop يفتح (`restart: unless-stopped`):

- المتجر: http://localhost:3100
- الإدارة: http://localhost:3101 (الدخول بكلمة المرور بس)
- الـAPI: http://localhost:4100 — قاعدة البيانات على المنفذ `POSTGRES_PORT` في `.env`

أول مرة، أو بعد أي تعديل في الكود أو إضافة منتجات جديدة (صور المنتجات بتتحط في صورة المتجر وقت البناء):

```powershell
pnpm docker:up
```

السكريبت ده بيبني الصور ويشغّلها. لازم هو بالذات مش `docker compose up --build` مباشرة، لأن Docker بيقع في البناء من فولدر اسمه عربي، والسكريبت بيوصّل الفولدر بحرف درايف مؤقت.

لبناء جزء واحد بس: `pnpm docker:up -- -Service storefront` (أو `admin` أو `api`).

حاوية `db-init` بتشغّل الـmigrations بس.

## الأوامر

`pnpm lint`، `pnpm typecheck`، `pnpm test`، `pnpm build`، `pnpm e2e`. استخدم `pnpm format:check` في CI. ترحيلات الإنتاج عبر `pnpm db:migrate` فقط، بعد نسخة احتياطية ومراجعة SQL.

## البيئة

كل المتغيرات موثقة في `.env.example`. `SESSION_SECRET` إلزامي وطويل؛ إعدادات S3 تقبل MinIO وأي مزود متوافق. `PAYMENT_PROVIDER=cod` هو المزود المنفذ حاليًا، وPaymob/Stripe نقاط توصيل اختيارية لا تعمل دون مفاتيح. لا تضع رقم WhatsApp إلا بعد التحقق منه.

التواصل مع العميلات واتساب بس (رقم أساسي ورقم تاني اختياري من الإعدادات، بيتكتب بالطريقة المصرية `01027106957`). إشعار الطلب الجديد لنظام «زحزح» بيشتغل لو `ZAHZAH_ORDER_WEBHOOK_URL` متحدد.

## تدفق الأعمال

العميل يتصفح ويختار متغيرًا؛ API يعيد قراءة الأسعار، يرفض أي لون أو منتج صاحب المتجر خفاه (اللون «خلصان» أو المنتج متأرشف)، يحسب الخصم والشحن في transaction `Serializable`، ثم ينشئ الطلب وتاريخه. مفيش عدّ مخزون: لما حاجة تخلص صاحب المتجر بيخفيها بنفسه. لا تُقبل أسعار من المتصفح. الإدارة تستخدم جلسة cookie `httpOnly` وصلاحيات roles وسجل audit للأحداث الحساسة.

## الاستيراد والوسائط

نموذج CSV في `docs/sample-product-import.csv`. التدفق المقصود: upload → mapping → dry run → تقرير أخطاء → confirm. الصور ترفع عبر رابط مؤقت بعد تحقق MIME والحجم، ثم تُسجل كـMediaAsset: على S3 لو `S3_BUCKET` متحدد، وإلا على ديسك الـAPI (`MEDIA_DIR`، volume في الإنتاج) وبتتعرض على `/media/...`؛ معالجة AVIF/WebP يمكن إسنادها إلى worker دون تغيير العقود.

ترتيب الألوان (`packages/commerce/src/colors.ts`): الألوان الهادية الأول بترتيب صاحبة المتجر (بني، بني غامق، كافيه…)، بعدها أي لون مش في القائمة، والألوان الصارخة (نبيتي، لافندر، زهري…) في الآخر. الـAPI بيرتّب بيه صور وألوان كل منتج وقت العرض، فأول صورة (الغلاف والكارت والقسم وصورة المشاركة) دايمًا لون هادي، حتى للمنتجات اللي بتتضاف من الإدارة. صور المصادر اللي عليها علامة محل تاني بتتكتب في `watermarked` جوه `product.json`، و`process-photos.py` و`import-product.ts` بيرفضوها.

## الاختبار والبناء

Vitest يغطي التسعير والكوبونات والشحن والـslugs. Playwright يغطي مسار العميل COD ومسار بدء المنتج في الإدارة والهاتف. يلزم PostgreSQL لاختبارات التكامل الموسعة. بعد التغييرات شغّل quality gates كاملة، ثم `docker compose build`.

## النشر

Workflow الحاويات يدفع صورًا إلى GHCR بعلامة SHA غير قابلة للتغيير. Workflow النشر محايد للمزود ويستخدم GitHub Environments. راجع `docs/CI_CD.md` و`docs/PRODUCTION_CHECKLIST.md` قبل أول نشر.

## النسخ الاحتياطي واستعادة البيانات

`scripts/backup.ps1 -OutputDirectory <مسار صريح>` ينشئ dump مخصصًا. الاستعادة في بيئة فارغة: `pg_restore --clean --if-exists --no-owner -d <database> backup.dump` بعد اختبار النسخة. فعّل versioning وlifecycle في bucket وانسخ الأصول إلى حساب/منطقة ثانية. اختبر الاستعادة ربع سنويًا.

## استكشاف الأعطال

- فشل Prisma: تحقق من `DATABASE_URL` وصحة PostgreSQL ثم `pnpm db:generate`.
- صور لا تُرفع: من غير S3 تأكد إن `MEDIA_DIR` قابل للكتابة وإن nginx بيوصّل `/media/` و`/v1/` للـAPI؛ مع S3 أنشئ bucket وتحقق من CORS وبياناته.
- WebGL غير متاح: يظهر fallback تلقائيًا؛ لا يمنع التسوق.
- CORS: يجب أن تطابق `STOREFRONT_URL` و`ADMIN_URL` العناوين الفعلية.
- Docker على Windows: تحذير `config.json access denied` يحتاج إصلاح صلاحيات Docker Desktop خارج المشروع.
