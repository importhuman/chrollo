.PHONY: help install lint format test check type-check dev prod \
	backend-install backend-lint backend-format backend-test backend-dev backend-prod \
	frontend-install frontend-lint frontend-format frontend-test frontend-dev frontend-build frontend-prod frontend-typecheck \
	compose-dev compose-prod \
	backend-coverage frontend-coverage coverage coverage-baseline \
	db-init clean

# Default target
help:
	@echo "Available targets:"
	@echo "  install          Install backend + frontend dependencies"
	@echo "  lint             Lint backend + frontend sources"
	@echo "  format           Format backend + frontend sources"
	@echo "  test             Run backend + frontend tests"
	@echo "  check            Run all checks (lint + type-check + test)"
	@echo "  type-check       Run static type checks"
	@echo "  dev              Run backend + frontend dev servers"
	@echo "  prod             Run backend + frontend local preview"
	@echo "  backend-install  Install backend dependencies (uv sync)"
	@echo "  backend-lint     Lint backend with uvx ruff"
	@echo "  backend-format   Format backend with uvx ruff"
	@echo "  backend-test     Run backend pytest suite"
	@echo "  backend-dev      Run backend FastAPI server with reload"
	@echo "  backend-prod     Run backend FastAPI server"
	@echo "  frontend-install Install frontend dependencies (bun install)"
	@echo "  frontend-lint    Lint frontend with bun run lint (skips if missing)"
	@echo "  frontend-format  Format frontend with Prettier"
	@echo "  frontend-test    Run frontend tests with bun run test"
	@echo "  frontend-typecheck Run TypeScript compiler checks"
	@echo "  frontend-dev     Start Vite dev server"
	@echo "  frontend-build   Build frontend production bundle"
	@echo "  frontend-prod    Build and serve production bundle locally"
	@echo "  compose-dev      Run backend + frontend in Docker (dev)"
	@echo "  compose-prod     Run backend + frontend in Docker (prod)"
	@echo "  db-init          Initialize the SQLite database"
	@echo "  coverage         Run tests with coverage and compare to baseline"
	@echo "  coverage-baseline Save current coverage as baseline"
	@echo "  backend-coverage Run backend tests with coverage"
	@echo "  frontend-coverage Run frontend tests with coverage"
	@echo "  clean            Remove temporary build artifacts"

install: backend-install frontend-install

lint: backend-lint frontend-lint

format: backend-format frontend-format

test: backend-test frontend-test

type-check: frontend-typecheck

check: format lint type-check test

dev:
	@$(MAKE) -j2 backend-dev frontend-dev

prod:
	@$(MAKE) -j2 backend-prod frontend-prod

BACKEND_DIR := backend
FRONTEND_DIR := frontend
BUN ?= bun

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
		"$(BUN)" install --cwd "$(FRONTEND_DIR)"; \
	else \
		echo "Skipping frontend-install: $(FRONTEND_DIR) directory does not exist."; \
	fi

frontend-lint:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		"$(BUN)" run --cwd "$(FRONTEND_DIR)" lint; \
	else \
		echo "Skipping frontend-lint: $(FRONTEND_DIR) directory does not exist."; \
	fi

frontend-format:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		"$(BUN)" run --cwd "$(FRONTEND_DIR)" format; \
	else \
		echo "Skipping frontend-format: $(FRONTEND_DIR) directory does not exist."; \
	fi

frontend-test:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		"$(BUN)" run --cwd "$(FRONTEND_DIR)" test -- --run; \
	else \
		echo "Skipping frontend-test: $(FRONTEND_DIR) directory does not exist."; \
	fi

frontend-typecheck:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		"$(BUN)" run --cwd "$(FRONTEND_DIR)" type-check; \
	else \
		echo "Skipping frontend-typecheck: $(FRONTEND_DIR) directory does not exist."; \
	fi

backend-dev:
	uv run uvicorn backend.app.main:app --reload --port 8000 --log-level $${LOG_LEVEL:-debug}

backend-prod:
	uv run uvicorn backend.app.main:app --port 8000 --log-level $${LOG_LEVEL:-info}

frontend-dev:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		LOG_LEVEL=$${LOG_LEVEL:-debug} "$(BUN)" run --cwd "$(FRONTEND_DIR)" dev; \
	else \
		echo "Skipping frontend-dev: $(FRONTEND_DIR) directory does not exist."; \
	fi

frontend-build:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		"$(BUN)" run --cwd "$(FRONTEND_DIR)" build; \
	else \
		echo "Skipping frontend-build: $(FRONTEND_DIR) directory does not exist."; \
	fi

frontend-prod:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		LOG_LEVEL=$${LOG_LEVEL:-info} "$(BUN)" run --cwd "$(FRONTEND_DIR)" build && \
		LOG_LEVEL=$${LOG_LEVEL:-info} "$(BUN)" run --cwd "$(FRONTEND_DIR)" preview; \
	else \
		echo "Skipping frontend-prod: $(FRONTEND_DIR) directory does not exist."; \
	fi

compose-dev:
	docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build

compose-prod:
	docker compose -f docker-compose.yml up --build

# ── Coverage ──────────────────────────────────────────────────

COVERAGE_BACKEND_JSON := .coverage-output/backend.json
COVERAGE_FRONTEND_JSON := .coverage-output/frontend/coverage-summary.json

backend-coverage:
	@mkdir -p .coverage-output
	uv run pytest $(BACKEND_DIR)/tests -v \
		--cov=$(BACKEND_DIR)/app \
		--cov-report=term \
		--cov-report=json:$(COVERAGE_BACKEND_JSON)

frontend-coverage:
	@if [ -d "$(FRONTEND_DIR)" ]; then \
		mkdir -p .coverage-output/frontend && \
		"$(BUN)" run --cwd "$(FRONTEND_DIR)" test -- --run \
			--coverage \
			--coverage.reporter=text \
			--coverage.reporter=json-summary \
			--coverage.reportsDirectory=../.coverage-output/frontend; \
	else \
		echo "Skipping frontend-coverage: $(FRONTEND_DIR) directory does not exist."; \
	fi

coverage: backend-coverage frontend-coverage
	@./scripts/coverage-diff.sh $(COVERAGE_BACKEND_JSON) $(COVERAGE_FRONTEND_JSON)

coverage-baseline: coverage
	@mkdir -p .coverage-baseline
	@cp $(COVERAGE_BACKEND_JSON) .coverage-baseline/backend.json
	@cp $(COVERAGE_FRONTEND_JSON) .coverage-baseline/frontend.json
	@echo "Baseline saved to .coverage-baseline/"

db-init:
	@mkdir -p data data/uploads
	@sqlite3 data/library.db < backend/sql/schema.sql

clean:
	rm -rf .pytest_cache .ruff_cache .venv
	find . -type d -name "__pycache__" -exec rm -rf {} +
