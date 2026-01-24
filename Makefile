.PHONY: help install lint format test clean

# Default target
help:
	@echo "Available targets:"
	@echo "  install   Install backend dependencies using uv"
	@echo "  lint      Lint backend code using uvx ruff"
	@echo "  format    Format backend code using uvx ruff"
	@echo "  test      Run backend tests using pytest"
	@echo "  clean     Clean up temporary files"

install:
	uv pip install -r backend/requirements.txt

lint:
	uvx ruff check backend

format:
	uvx ruff format backend

test:
	uv run pytest backend/tests -v

clean:
	rm -rf .pytest_cache .ruff_cache
	find . -type d \( -name "__pycache__" -o -name ".venv" \) -exec rm -rf {} +
