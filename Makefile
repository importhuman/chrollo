.PHONY: help install lint format test clean

# Default target
help:
	@echo "Available targets:"
	@echo "  install   Install backend dependencies using uv"
	@echo "  lint      Lint backend code using ruff"
	@echo "  format    Format backend code using ruff"
	@echo "  test      Run backend tests using pytest"
	@echo "  clean     Clean up temporary files"

install:
	uv pip install -r backend/requirements.txt

lint:
	uv run ruff check backend

format:
	uv run ruff format backend

test:
	uv run pytest backend/tests -v

clean:
	rm -rf .pytest_cache .ruff_cache
	find . -type d -name "__pycache__" -exec rm -rf {} +
