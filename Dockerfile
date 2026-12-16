FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node client ./client
COPY --chown=node:node src ./src
COPY --chown=node:node db ./db
ENV NODE_ENV=production
USER node
EXPOSE 4173
CMD ["node", "src/server.js"]
