FROM node:20-alpine

# Create app directory
WORKDIR /usr/src/app

# Install app dependencies
COPY package*.json ./
RUN npm ci --only=production

# Bundle app source
COPY . .

# Expose port and configure environment
EXPOSE 8080
ENV PORT=8080
ENV NODE_ENV=production

# Run as non-privileged user for security
USER node

CMD [ "npm", "start" ]
