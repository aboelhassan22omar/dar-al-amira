# المعمارية

## حدود النظام

المتجر والإدارة عملاء مستقلون لـAPI. لا يصل أي منهما إلى قاعدة البيانات مباشرة. API يملك التسعير والمخزون والطلبات والمصادقة. حزم `commerce` و`validation` نقية وقابلة للاختبار، و`storage` و`analytics` adapters قابلة للاستبدال.

## قاعدة البيانات

PostgreSQL يحفظ الأسعار بقروش صحيحة. Product ↔ Variant ↔ Color يفصل معلومات القطعة عن المخزون. OrderItem يحفظ snapshots للاسم وSKU والمتغير والسعر كي لا تتغير الفاتورة بعد تعديل المنتج. OrderStatusHistory إضافي فقط، وAuditLog يسجل الفاعل والهدف وrequest ID. العلاقات والحذف الآمن موضحة في Prisma schema.

## المصادقة والتفويض

كلمات المرور Argon2id، token عشوائي 256-bit لا يُحفظ خامًا، cookie httpOnly/secure/sameSite=strict، وجلسات منتهية الصلاحية. roles: OWNER/MANAGER/FULFILLMENT. يجب تطبيق policy لكل route قبل توسيع الإدارة؛ login rate-limited ولا تُسجل الأسرار.

## الطلب والدفع

COD adapter هو التنفيذ الافتراضي. checkout يتحقق بـZod، يعيد تحميل السلة والمتغيرات والكوبون والإعدادات، يحسب على الخادم داخل transaction Serializable. المخزون مش بيتعد (صاحب المتجر بيخفي اللون أو المنتج اللي خلص بنفسه)، فالطلب بيترفض بس لو اللون «خلصان» أو المنتج مش نشط. adapters المستقبلية تنشئ intent خارج transaction ثم تؤكد webhook موقّع idempotent.

## التخزين والبحث

رفع الصور برابط موقّع صالح خمس دقائق مع allow-list للصور وحد 12MB: S3 لو `S3_BUCKET` متحدد، وإلا ديسك الـAPI (`MEDIA_DIR`) مع فحص magic bytes، والصور بتتعرض على `/media/...`. ينبغي worker لإنشاء AVIF/WebP/thumbnails وفحص magic bytes قبل الإنتاج. البحث الحالي PostgreSQL ويغطي الاسم والفئات والوسوم والألوان؛ يمكن وضع Meilisearch/OpenSearch خلف contract لاحقًا.

## النشر والمراقبة

كل تطبيق صورة OCI منفصلة خلف reverse proxy وTLS. health لا يفحص التبعيات، ready يفحص قاعدة البيانات دون كشف تفاصيل. logs JSON مع request ID وredaction. أما Sentry وOpenTelemetry فمتغيرات اختيارية ونقاط إدماج معزولة.

## الأمن

Helmet، CORS allow-list، validation، parameterized ORM، rate limits، cookies آمنة، وعدم الثقة بالسعر. قبل الإنتاج: CSRF token لعمليات الإدارة، فحص magic bytes/virus للرفع، Redis rate-limit موزع، CSP nonce صارم، تدوير الجلسات، وسياسات backup/retention.
