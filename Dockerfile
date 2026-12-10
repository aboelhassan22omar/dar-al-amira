# The storefront and the admin (APP=storefront | admin). Built once, then `next start` serves it.
FROM node:25-alpine AS base
# openssl: Prisma's engine needs it on Alpine.
RUN apk add --no-cache openssl && corepack enable
WORKDIR /app
ENV CI=true NEXT_TELEMETRY_DISABLED=1
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* turbo.json tsconfig.base.json ./
RUN pnpm fetch
COPY apps ./apps
COPY packages ./packages
RUN pnpm install --offline --frozen-lockfile=false
ARG APP=storefront
# Browser-side addresses are written into the bundle at build time.
ARG NEXT_PUBLIC_API_URL=http://localhost:4100
ARG NEXT_PUBLIC_STOREFRONT_URL=http://localhost:3100
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} NEXT_PUBLIC_STOREFRONT_URL=${NEXT_PUBLIC_STOREFRONT_URL}
RUN pnpm --filter @amira/database generate && pnpm --filter @amira/${APP} build

FROM node:25-alpine AS runner
RUN apk add --no-cache openssl tzdata && corepack enable
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 TZ=Africa/Cairo
COPY --from=base /app ./
ARG APP=storefront
ENV APP_NAME=${APP}
CMD ["sh","-c","pnpm --filter @amira/${APP_NAME} start"]
