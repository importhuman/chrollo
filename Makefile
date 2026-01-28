.PHONY: help install lint format test clean

# Default target
help:
	@echo "Available targets:"
	@echo "  install   Install/sync backend dependencies using uv"
	@echo "  lint      Lint backend code using uvx ruff"
	@echo "  format    Format backend code using uvx ruff"
	@echo "  test      Run backend tests using pytest"
	@echo "  clean     Clean up temporary files"

install:
	uv sync

lint:
	uvx ruff check --fix backend

format:
	uvx ruff format backend

test:
	uv run pytest backend/tests -v

db-init:
	@mkdir -p data data/uploads
	@sqlite3 data/library.db < backend/sql/schema.sql

clean:
	rm -rf .pytest_cache .ruff_cache .venv
	find . -type d -name "__pycache__" -exec rm -rf {} +
