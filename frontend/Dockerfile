FROM node:22-bookworm-slim AS base

# Install native dependencies:
# - tesseract-ocr + tesseract-ocr-eng: native OCR engine for scanned PDF pages
# - fonts-dejavu-core + fontconfig: font rendering for canvas / pdf
# - ca-certificates: TLS verification for external AI endpoints
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    tesseract-ocr-eng \
    fonts-dejavu-core \
    fontconfig \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Stage 1: Install node dependencies
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

# Stage 2: Build Next.js application
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_BASE_PATH=/proofreader
ENV NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH
ENV NEXT_TELEMETRY_DISABLED=1
ENV PROOFDESK_BUILD_DIR=.next
RUN npm run build

# Stage 3: Production runner (supports both Next.js web server and worker process)
FROM base AS runner
WORKDIR /app

ARG NEXT_PUBLIC_BASE_PATH=/proofreader
ENV NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PROOFDESK_BUILD_DIR=.next
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV TESSERACT_CMD=tesseract
ENV OCR_ENABLED=true

# Create unprivileged system user
RUN groupadd --system --gid 1001 nodejs && \
    useradd --system --uid 1001 -g nodejs nextjs

# Ensure persistent storage directory exists with proper permissions
RUN mkdir -p /app/.data/uploads && chown -R nextjs:nodejs /app/.data

# Standalone server & Next.js assets
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Full node_modules from deps to guarantee worker packages (@google/genai, pdf-lib, mongoose) are present
COPY --from=deps --chown=nextjs:nodejs /app/node_modules ./node_modules

# Application source code, scripts, and feature modules needed by worker.cjs
COPY --from=builder --chown=nextjs:nodejs /app/src ./src
COPY --from=builder --chown=nextjs:nodejs /app/feature ./feature
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
