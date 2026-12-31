FROM node:22-slim
WORKDIR /app

RUN npm init -y >/dev/null 2>&1 \
 && npm install --no-audit --no-fund tsx@4.19.3 mongodb@7.10.1

COPY apps/hotel/backend ./backend

ENV HOTEL_HOST=0.0.0.0
ENV HOTEL_PORT=6102
EXPOSE 6102
CMD ["node", "--import", "tsx", "backend/server.ts"]
