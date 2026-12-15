FROM node:22-alpine
RUN apk add --no-cache openssl

EXPOSE 3000

WORKDIR /app

COPY package.json package-lock.json* ./

# Vite is a development dependency, and the production build needs it.
RUN npm ci && npm cache clean --force

COPY . .

RUN npx prisma generate && npm run build

ENV NODE_ENV=production
# Mount a persistent volume here, otherwise uploads are lost on redeploy.
ENV STORAGE_DIR=/data/uploads
RUN mkdir -p /data/uploads

CMD ["npm", "run", "docker-start"]
