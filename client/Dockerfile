FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY client/package.json client/
COPY backend/package.json backend/
RUN npm ci -w client
COPY client client
COPY backend/shared backend/shared
RUN npm run build
FROM nginx:alpine
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/client/dist /usr/share/nginx/html