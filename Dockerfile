# Mergeyard app image. Single stage: db:seed needs tsx, which is a devDependency.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY scripts/setup-hooks.mjs ./scripts/setup-hooks.mjs
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build
ENV NODE_ENV=production
EXPOSE 3000
# Create the schema, seed demo data (idempotent), then serve.
CMD ["sh", "-c", "npm run db:push && npm run db:seed && npm run start -- -H 0.0.0.0"]
