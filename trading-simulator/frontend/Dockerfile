FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
# Verify that npm installed the native modules used by the CSS build.
RUN npm ci --include=optional && node -e "require('lightningcss'); require('@tailwindcss/oxide')"
COPY . .
ARG VITE_BACKEND_URL=http://localhost:5000
ENV VITE_BACKEND_URL=$VITE_BACKEND_URL
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
