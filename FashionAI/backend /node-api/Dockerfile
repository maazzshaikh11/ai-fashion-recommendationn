FROM node:18-alpine

WORKDIR /usr/src/app

COPY package*.json ./
RUN npm ci --silent

COPY . .

ENV PORT=3001
EXPOSE 3001

CMD ["npm", "run", "dev"]
