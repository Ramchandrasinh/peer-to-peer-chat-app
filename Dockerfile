# Stage 1: Build the Node.js signaling server
FROM node:18-alpine AS server-builder
WORKDIR /app/server
COPY server/package*.json ./
RUN npm install --production
COPY server/src ./src

# Stage 2: Serve the client static files via Nginx and run Node.js in the same container
FROM nginx:alpine
RUN apk add --no-cache nodejs npm

WORKDIR /app
COPY --from=server-builder /app/server ./server

# Copy client assets to the default Nginx html directory
COPY client/index.html /usr/share/nginx/html/
COPY client/src /usr/share/nginx/html/src
COPY client/nginx.conf /etc/nginx/conf.d/default.conf

# Expose Nginx port (Render will automatically detect this or route requests to it)
EXPOSE 80

# Start both the Node.js signaling server and Nginx
CMD node /app/server/src/server.js & nginx -g "daemon off;"
