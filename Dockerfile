FROM node:22-slim
ENV NODE_ENV=production HOTE=0.0.0.0 PORT=5340
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY public ./public
# La base et le lien secret vivent ici : à monter sur un stockage persistant
RUN mkdir data && chown node:node data
USER node
VOLUME /app/data
EXPOSE 5340
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/icone.svg').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--no-warnings", "src/server.js"]
