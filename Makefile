.PHONY: help install lint format test \
	backend-install backend-lint backend-format backend-test \
	frontend-install frontend-lint frontend-format frontend-test \
	db-init clean

# Default target
help:
	@echo "Available targets:"
	@echo "  install          Install backend + frontend dependencies"
	@echo "  lint             Lint backend + frontend sources"
	@echo "  format           Format backend + frontend sources"
	@echo "  test             Run backend + frontend tests"
	@echo "  backend-install  Install backend dependencies (uv sync)"
	@echo "  backend-lint     Lint backend with uvx ruff"
	@echo "  backend-format   Format backend with uvx ruff"
	@echo "  backend-test     Run backend pytest suite"
	@echo "  frontend-install Install frontend dependencies (npm install)"
	@echo "  frontend-lint    Lint frontend with npm run lint (skips if missing)"
	@echo "  frontend-format  Placeholder until frontend format scripts exist"
	@echo "  frontend-test    Run frontend tests with npm run test"
	@echo "  db-init          Initialize the SQLite database"
	@echo "  clean            Remove temporary build artifacts"

install: backend-install frontend-install

lint: backend-lint frontend-lint

format: backend-format frontend-format

test: backend-test frontend-test

BACKEND_DIR := backend
FRONTEND_DIR := frontend

backend-install:
	uv sync

backend-lint:
	uvx ruff check --fix $(BACKEND_DIR)

backend-format:
	uvx ruff format $(BACKEND_DIR)

backend-test:
	uv run pytest $(BACKEND_DIR)/tests -v

# Integration run for the optional OpenLibrary checks
backend-test-integration:
	@OPENLIBRARY_NETWORK=1 uv run pytest backend/tests/test_enrichment_integration.py -v

frontend-install:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		npm --prefix "$(FRONTEND_DIR)" install; \
	else \
		echo "Skipping frontend-install: $(FRONTEND_DIR) directory does not exist."; \
	fi

frontend-lint:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		npm --prefix "$(FRONTEND_DIR)" run lint; \
	else \
		echo "Skipping frontend-lint: $(FRONTEND_DIR) directory does not exist."; \
	fi

frontend-format:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		echo "Frontend format is not configured yet; add Prettier and update this target."; \
	else \
		echo "Skipping frontend-format: $(FRONTEND_DIR) directory does not exist."; \
	fi

frontend-test:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		npm --prefix "$(FRONTEND_DIR)" run test; \
	else \
		echo "Skipping frontend-test: $(FRONTEND_DIR) directory does not exist."; \
	fi

db-init:
	@mkdir -p data data/uploads
	@sqlite3 data/library.db < backend/sql/schema.sql

clean:
	rm -rf .pytest_cache .ruff_cache .venv
	find . -type d -name "__pycache__" -exec rm -rf {} +
