FROM node:20-bookworm

WORKDIR /app/frontend

COPY frontend/package.json ./
RUN npm install

COPY frontend/index.html frontend/vite.config.ts frontend/tsconfig.json frontend/tailwind.config.js frontend/postcss.config.js ./
COPY frontend/src ./src
COPY remotion/src /app/remotion/src

EXPOSE 5173

CMD ["npm", "run", "dev"]
