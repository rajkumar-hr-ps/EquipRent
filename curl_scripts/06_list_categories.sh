#!/bin/bash
# List Categories - Get all equipment categories (public)

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

echo "==> List Categories"
RESPONSE=$(curl -s -X GET "${BASE_URL}/api/v1/categories")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"
echo ""
