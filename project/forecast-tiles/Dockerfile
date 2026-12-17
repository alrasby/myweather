FROM node:24-bookworm

WORKDIR /app
COPY package.json package-lock.json ./
COPY vendor/ vendor/
RUN npm ci
RUN npx playwright install --with-deps chromium

COPY forecast-tiles/ forecast-tiles/
COPY src/weather/ecmwfRasterPalette.ts src/weather/
RUN npx vite build --config forecast-tiles/vite.config.ts

ENV TILE_CACHE_DIR=/var/cache/myweather-tiles
CMD ["node", "forecast-tiles/server.mjs"]
