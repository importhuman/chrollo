# Library Organizer Project Structure

This document outlines the proposed structure for the library organization application, which uses a FastAPI backend and a React/Vite/TypeScript frontend.
**This is a rough document and not necessarily to be followed as-is!**

## Directory Structure

```text
chrollo/
├── backend/
│   ├── app/
│   │   ├── main.py             # FastAPI entry point & routes
│   │   ├── database.py         # Raw SQL logic (sqlite3 connection/queries)
│   │   ├── schemas.py          # Pydantic models for API request/response
│   │   ├── services/
│   │   │   ├── detection.py    # LiteLLM logic for book extraction
│   │   │   └── storage.py      # Local filesystem image management
│   │   └── skills/
│   │       └── detect_books.md # System prompt for the Vision LLM
│   ├── uploads/                # Local directory for stored book images
│   ├── requirements.txt        # fastapi, uvicorn, litellm, pydantic, python-multipart
│   └── .env                    # User API keys (Gemini, Claude, etc.)
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ImageUploader.tsx
│   │   │   ├── BookList.tsx    # Editable list for verification
│   │   │   └── CameraCapture.tsx
│   │   ├── App.tsx             # Main layout and state management
│   │   └── main.tsx
│   ├── index.html
│   ├── tailwind.config.js
│   ├── package.json            # react, vite, tailwindcss, typescript
│   └── tsconfig.json
├── data/
│   └── library.db              # SQLite database file
├── AGENTS.md                   # Project information
├── LICENSE.md                  # AGPL v3 license
├── Makefile                    # Task automation
└── README.md
```

## Tech Stack Summary

- **Backend**: FastAPI (Python 3.11+)
- **LLM SDK**: LiteLLM (Universal provider support)
- **Validation**: Pydantic
- **Database**: SQLite (via standard `sqlite3` library, no ORM)
- **Frontend**: React + Vite
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Storage**: Local filesystem for images
