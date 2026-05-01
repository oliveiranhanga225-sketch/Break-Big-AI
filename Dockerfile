FROM node:20

RUN apt-get update && apt-get install -y \
    g++ \
    python3 \
    make \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

RUN node build.js

EXPOSE 3747

CMD ["node", "server.js"]