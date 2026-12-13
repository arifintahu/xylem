# Stage 1: Build the application
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

RUN npm run build

# Stage 2: Serve with Nginx
FROM nginx:alpine

# Copy custom nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Remove default nginx static assets
RUN rm -rf /usr/share/nginx/html/*

# Copy built assets from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Writes /usr/share/nginx/html/config.json from XYLEM_* env at start.
# /artifacts is deliberately not created: its absence means nothing is mounted.
COPY docker/40-xylem-config.sh /docker-entrypoint.d/40-xylem-config.sh
RUN chmod +x /docker-entrypoint.d/40-xylem-config.sh

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
