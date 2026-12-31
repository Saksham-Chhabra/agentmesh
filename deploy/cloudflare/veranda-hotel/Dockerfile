FROM node:22-slim
WORKDIR /app

RUN npm init -y >/dev/null 2>&1 \
 && npm install --no-audit --no-fund tsx@4.19.3

COPY apps/veranda-hotel/backend ./backend

ENV VERANDA_HOST=0.0.0.0
ENV VERANDA_PORT=6103
EXPOSE 6103
CMD ["node", "--import", "tsx", "backend/server.ts"]
