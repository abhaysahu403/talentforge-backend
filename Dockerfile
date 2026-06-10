# ──────────────────────────────────────────────────────────────────────────────
# Stage 1 – Install production dependencies only
# ──────────────────────────────────────────────────────────────────────────────
FROM node:20-alpine AS deps

WORKDIR /app

# Install dumb-init for proper PID 1 signal handling
RUN apk add --no-cache dumb-init

# Copy manifests first for layer cache
COPY package.json package-lock.json ./

# Install ONLY production dependencies (no devDependencies)
RUN npm install --omit=dev && npm cache clean --force

# ──────────────────────────────────────────────────────────────────────────────
# Stage 2 – Final production image
# ──────────────────────────────────────────────────────────────────────────────
FROM node:20-alpine AS production

# Security: run as non-root
RUN apk add --no-cache dumb-init && \
    addgroup -S appgroup && \
    adduser  -S appuser -G appgroup

WORKDIR /app

ENV NODE_ENV=production \
    PORT=5000

# Copy installed deps from stage 1
COPY --from=deps --chown=appuser:appgroup /app/node_modules ./node_modules

# Copy application source
COPY --chown=appuser:appgroup . .

# Create required runtime directories
RUN mkdir -p uploads/documents uploads/resumes uploads/employees logs && \
    chown -R appuser:appgroup uploads logs

# Drop root privileges
USER appuser

EXPOSE 5000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:5000/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "src/server.js"]
