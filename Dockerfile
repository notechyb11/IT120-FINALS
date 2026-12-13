# 1. Base image: small official Node.js image (Alpine Linux)
FROM node:20-alpine

# 2. Run in production mode
ENV NODE_ENV=production

# 3. Working folder inside the image
WORKDIR /app

# 4. Copy only the dependency list first and install.
#    Docker caches this layer, so changing the code later
#    does not reinstall the packages on every build.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# 5. Copy the application code
COPY src ./src
COPY public ./public

# 6. Run as the non-root "node" user that the image provides
USER node

# 7. Document the port the app listens on
EXPOSE 3000

# 8. Start the web server
CMD ["node", "src/server.js"]
