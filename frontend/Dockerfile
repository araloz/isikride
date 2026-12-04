# IşıkRide frontend — iki aşamalı imaj
# 1) Node ile Vite build'i al, 2) çıkan statik dosyaları nginx ile sun.
#
# Build:  docker build -t isikride-frontend ./frontend
# Çalıştır: docker run -p 8080:80 -e BACKEND_URL=http://host.docker.internal:4000 isikride-frontend
# Sonra tarayıcıda http://localhost:8080

# ---- 1. aşama: build ----
FROM node:22-alpine AS build
WORKDIR /app

# Önce sadece paket dosyaları: kod değişse de npm ci katmanı önbellekten gelir.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# ---- 2. aşama: sunucu ----
FROM nginx:1.27-alpine

# Backend adresi. nginx, /api/... isteklerini buraya iletir (geliştirmedeki Vite proxy'sinin karşılığı).
ENV BACKEND_URL=http://backend:4000

# nginx resmi imajı, templates klasöründeki dosyalarda ${BACKEND_URL} gibi
# değişkenleri açılışta doldurup conf.d içine yazar.
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
