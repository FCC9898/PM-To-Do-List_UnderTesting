FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir data && chown node:node data
COPY server.js queue.js vault.js ./
COPY public/ public/
ENV HOST=0.0.0.0 PORT=3000
USER node
CMD ["node","server.js"]
