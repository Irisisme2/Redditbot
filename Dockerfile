# Używamy oficjalnego obrazu Node z Puppeteer
FROM node:20-slim

# Instalujemy zależności potrzebne dla Chromium
RUN apt-get update && apt-get install -y \
  wget \
  ca-certificates \
  fonts-liberation \
  libasound2 \
  libatk-bridge2.0-0 \
  libatk1.0-0 \
  libcups2 \
  libdbus-1-3 \
  libdrm2 \
  libxkbcommon0 \
  libxcomposite1 \
  libxdamage1 \
  libxfixes3 \
  libxrandr2 \
  libgbm1 \
  libgtk-3-0 \
  libnss3 \
  libx11-xcb1 \
  xvfb \
  && rm -rf /var/lib/apt/lists/*

# Ustawiamy katalog roboczy
WORKDIR /usr/src/app

# Kopiujemy package.json i instalujemy zależności
COPY package*.json ./
RUN npm install

# Kopiujemy resztę plików
COPY . .

# Uruchamianie skryptu
CMD ["node", "account_creator.js"]
