FROM node:22-slim
WORKDIR /app

RUN npm init -y >/dev/null 2>&1 \
 && npm install --no-audit --no-fund tsx@4.19.3 mongodb@7.10.1

COPY apps/restaurant/backend ./backend

ENV RESTAURANT_HOST=0.0.0.0
ENV RESTAURANT_PORT=6101
EXPOSE 6101
CMD ["node", "--import", "tsx", "backend/server.ts"]
