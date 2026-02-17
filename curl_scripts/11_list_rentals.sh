#!/bin/bash
# List Rentals - Get current user's rentals

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

TOKEN="${TOKEN:-$(read_arg 'token' '')}"

if [ -z "$TOKEN" ]; then
  echo "Error: TOKEN must be set"
  exit 1
fi

echo "==> List My Rentals"
RESPONSE=$(curl -s -X GET "${BASE_URL}/api/v1/rentals" \
  -H "Authorization: Bearer ${TOKEN}")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"
echo ""
