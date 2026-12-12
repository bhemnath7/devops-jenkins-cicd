ARG NODE_IMAGE=node:24-alpine

FROM ${NODE_IMAGE} AS test
WORKDIR /app
COPY package.json server.js ./
COPY test ./test
CMD ["npm", "test"]

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /app
COPY --chown=node:node package.json server.js ./
USER node
EXPOSE 3000
CMD ["node", "server.js"]
