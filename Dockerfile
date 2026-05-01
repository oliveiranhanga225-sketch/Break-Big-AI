FROM node:20-bullseye

RUN apt-get update && apt-get install -y \
    g++ \
    gcc \
    make \
    python3 \
    python3-pip \
    build-essential \
    nodejs-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./

RUN npm install --ignore-scripts

COPY . .

RUN node build.js

EXPOSE 3747

CMD ["node", "server.js"]
