FROM oven/bun:1.3.9

WORKDIR /app

COPY frontend/package.json frontend/bun.lock ./
RUN bun install

COPY frontend ./
RUN bun run build

EXPOSE 4173

CMD ["bun", "run", "preview", "--", "--host", "0.0.0.0"]
