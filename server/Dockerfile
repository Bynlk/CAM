FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

RUN mkdir -p /app/data /app/logs

EXPOSE 3900

ENV CAM_BIND=0.0.0.0
ENV CAM_PORT=3900
ENV CAM_DB_PATH=/app/data/cam.db

CMD ["node", "src/app.js"]
