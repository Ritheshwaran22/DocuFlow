#!/usr/bin/env bash
set -euo pipefail

# Build a Linux x86_64 AWS Lambda deployment ZIP for Python 3.11.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
BUILD_DIR="${SCRIPT_DIR}/build"
OUTPUT_ZIP="${SCRIPT_DIR}/lambda_package.zip"

# Prefer the repository virtualenv (Python 3.12), then python3.12/python3.11/python3.
PYTHON_BIN=""
for candidate in \
  "${REPO_ROOT}/.venv/bin/python" \
  "${REPO_ROOT}/.venv/Scripts/python.exe" \
  "$(command -v python3.12 || true)" \
  "$(command -v python3.11 || true)" \
  "$(command -v python3 || true)"; do
  if [[ -n "${candidate}" && -x "${candidate}" ]]; then
    if "${candidate}" -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 11) else 1)" >/dev/null 2>&1; then
      PYTHON_BIN="${candidate}"
      break
    fi
  fi
done

if [[ -z "${PYTHON_BIN}" ]]; then
  echo "Error: Could not find Python >= 3.11 (checked ../.venv, python3.12, python3.11, python3)." >&2
  exit 1
fi

echo "Using Python $("${PYTHON_BIN}" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}")') (${PYTHON_BIN})"

rm -rf "${BUILD_DIR}" "${OUTPUT_ZIP}"
mkdir -p "${BUILD_DIR}"

"${PYTHON_BIN}" -m pip install \
  --platform manylinux2014_x86_64 \
  --implementation cp \
  --python-version 3.11 \
  --only-binary=:all: \
  --upgrade \
  --target "${BUILD_DIR}" \
  -r "${SCRIPT_DIR}/requirements.txt"

cp "${SCRIPT_DIR}/handler.py" "${SCRIPT_DIR}/schema.py" "${BUILD_DIR}/"

(
  cd "${BUILD_DIR}"
  zip -r9 "${OUTPUT_ZIP}" .
)

echo "Built ${OUTPUT_ZIP}"
