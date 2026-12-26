FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY client/package.json client/
COPY backend/package.json backend/
RUN npm ci -w backend --omit=dev && mkdir -p .local && chown node:node .local
COPY backend backend
USER node
RUN node backend/scripts/check-pdf.js
EXPOSE 5000
CMD ["node","backend/src/server.js"]