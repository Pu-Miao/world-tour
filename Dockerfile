FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY game.js server.js tables.js expedition.js event-writer.js fishing.js ./
COPY public ./public
ENV HOST=0.0.0.0 PORT=3080 DATA_DIR=/data
USER node
EXPOSE 3080
CMD ["node","server.js"]
