# ==========================================
# DockTab - Multi-Stage Dockerfile
# ==========================================

# Stage 1: Build Frontend
FROM node:24-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
# Clean any stale dist and ensure executable permissions on node_modules binaries
RUN rm -rf dist && (chmod -R +x node_modules/.bin || true)
RUN npm run build

# Stage 2: Production Server Runtime
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3777
ENV MODE=master

# Install server dependencies
COPY server/package*.json ./server/
WORKDIR /app/server
RUN npm install --omit=dev

# Copy server code
COPY server/ ./

# Copy built frontend into client/dist
COPY --from=client-builder /app/client/dist /app/client/dist

# Expose Web & WebSocket port
EXPOSE 3777

# Volume for persistent SQLite DB & configs
VOLUME ["/app/server/data"]

CMD ["node", "src/index.js"]
