# Chrollo

A local-first library organization application.

## General
- For python, use uv to manage the project.
- Ensure the following Makefile targets always pass: `lint, format, test`.
- Always use skills when applicable, especially superpowers.
- Use Indian Standard Time (IST) for PROGRESS.md.

## Core Features
- Upload photos of bookshelves or individual books.
- Automated book detection using Multimodal LLMs (Gemini, Claude, etc.).
- Manual verification and editing of detected book lists.
- Local SQLite database for persistent storage.
- Local filesystem storage for uploaded images.

## Tech Stack
- **Backend:** FastAPI, LiteLLM, Pydantic, Raw SQL (SQLite).
- **Frontend:** React, Vite, TypeScript, Tailwind CSS.
