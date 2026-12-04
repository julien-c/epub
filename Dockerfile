FROM node:24-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY cli.ts epub.ts ./

ENTRYPOINT ["node", "/app/cli.ts"]
