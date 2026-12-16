FROM node:24-bookworm-slim

ENV NODE_ENV=production CHROMIUM_PATH=/usr/bin/chromium HOME=/tmp
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium fonts-liberation fonts-noto-core fonts-noto-color-emoji ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --chown=node:node src/ ./src/
COPY --chown=node:node docs/mockups/*.css docs/mockups/lens.js ./docs/mockups/
COPY --chown=node:node docs/mockups/assets/*.woff2 docs/mockups/assets/icons.json docs/mockups/assets/*-license.txt ./docs/mockups/assets/

RUN install -d -m 0700 -o node -g node /app/data
USER node
CMD ["node", "src/index.js"]
