FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG VITE_TOMO_GOOGLE_CLIENT_ID
RUN npm run build:web
RUN if [ -n "$VITE_TOMO_GOOGLE_CLIENT_ID" ]; then \
      sed -i "s|default-src 'self';|default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; connect-src 'self' https://www.googleapis.com https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/;|;s|style-src 'self' 'unsafe-inline';|style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style;|" nginx.conf; \
    fi

FROM nginx:stable-alpine
COPY --from=builder /app/nginx.conf /etc/nginx/nginx.conf
COPY --from=builder /app/dist-web/ /srv/tomo/
USER 101:101
EXPOSE 8080
STOPSIGNAL SIGQUIT
ENTRYPOINT ["nginx", "-g", "daemon off;"]
