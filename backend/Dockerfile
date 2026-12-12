FROM node:20-alpine
WORKDIR /app
COPY backend/package*.json ./
RUN npm install --omit=dev
COPY backend/src ./src
COPY backend/db ./db
COPY index.html script.js style.css auth.js login.html register.html session.js api.js ./public/
ENV FRONTEND_DIR=/app/public
EXPOSE 3000
CMD ["node", "src/server.js"]
