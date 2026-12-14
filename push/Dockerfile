FROM node:24-alpine
LABEL org.opencontainers.image.source="https://github.com/LucasCamy/tomo"
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY worker.mjs main.mjs ./
USER 1000:1000
CMD ["node", "main.mjs"]
