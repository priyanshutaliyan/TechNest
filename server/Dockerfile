FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci -w server --omit=dev && mkdir -p .local && chown node:node .local
COPY server server
COPY shared shared
USER node
RUN node server/scripts/check-pdf.js
EXPOSE 5000
CMD ["node","server/src/server.js"]