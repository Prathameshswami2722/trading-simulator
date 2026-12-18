FROM node:22-bookworm-slim
WORKDIR /app
COPY trading-simulator/backend/package*.json ./
RUN npm ci --omit=dev
COPY qa/fixture/feed.cjs .
USER node
CMD ["node", "feed.cjs"]
