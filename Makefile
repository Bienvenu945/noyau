VENV_PYTEST := .venv/bin/pytest
PYTEST := $(if $(wildcard $(VENV_PYTEST)),$(VENV_PYTEST),pytest)

.PHONY: test check

test:
	$(PYTEST)

check:
	$(PYTEST)
