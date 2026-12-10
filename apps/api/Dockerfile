# The API. It runs from source with tsx (the shared packages are TypeScript source), like in development.
# The same image runs db-init: migrations, then the catalogue (catalog/*/product.json + the photo manifests).
FROM node:22-alpine
# openssl: Prisma's engine. tzdata: TZ=Africa/Cairo for day boundaries in the analytics.
RUN apk add --no-cache openssl tzdata && corepack enable
WORKDIR /app
ENV CI=true
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* turbo.json tsconfig.base.json ./
RUN pnpm fetch
COPY apps/api ./apps/api
COPY packages ./packages
RUN pnpm install --offline --frozen-lockfile=false --filter @amira/api... && pnpm --filter @amira/database generate
COPY catalog ./catalog
COPY apps/storefront/public/products ./apps/storefront/public/products
ENV NODE_ENV=production TZ=Africa/Cairo
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=4s --retries=12 CMD wget -qO- http://127.0.0.1:4000/ready >/dev/null || exit 1
CMD ["pnpm","--filter","@amira/api","exec","tsx","src/server.ts"]
