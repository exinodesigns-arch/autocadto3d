# Build from the repository root with docker build -f backend/Dockerfile .
FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci
COPY backend/ backend/
COPY frontend/ frontend/
COPY samples/ samples/
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
WORKDIR /app
COPY --from=build /app /app
ENV HOST=0.0.0.0
USER node
EXPOSE 5000
CMD ["node", "backend/server.js"]
