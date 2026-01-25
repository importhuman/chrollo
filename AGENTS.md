# Chrollo

A local-first library organization application.

## General
- For python, use uv to manage the project.
- Ensure `make lint` and `make format` always pass.
- Always use skills when applicable, especially superpowers.

## Core Features
- Upload photos of bookshelves or individual books.
- Automated book detection using Multimodal LLMs (Gemini, Claude, etc.).
- Manual verification and editing of detected book lists.
- Local SQLite database for persistent storage.
- Local filesystem storage for uploaded images.

## Tech Stack
- **Backend:** FastAPI, LiteLLM, Pydantic, Raw SQL (SQLite).
- **Frontend:** React, Vite, TypeScript, Tailwind CSS.
