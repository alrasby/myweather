FROM node:24-bookworm

WORKDIR /app
COPY project/package.json project/package-lock.json ./
COPY project/vendor/ vendor/
RUN npm ci
RUN npx playwright install --with-deps chromium

COPY project/forecast-tiles/ forecast-tiles/
COPY project/src/weather/ecmwfRasterPalette.ts src/weather/
RUN npx vite build --config forecast-tiles/vite.config.ts

ENV TILE_CACHE_DIR=/var/cache/myweather-tiles TILE_PUBLIC_PORT=8080 TILE_PILOT_WARM=1 TILE_RENDER_ISOLATION=0
CMD ["node", "forecast-tiles/server.mjs"]
