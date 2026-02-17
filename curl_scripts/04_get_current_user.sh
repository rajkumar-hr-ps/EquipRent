#!/bin/bash
# Get Current User - Retrieve authenticated user's profile

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

TOKEN="${TOKEN:-$(read_arg 'token' '')}"

if [ -z "$TOKEN" ]; then
  echo "Error: TOKEN must be set"
  echo "Run ./03_login.sh first"
  exit 1
fi

echo "==> Get Current User"
RESPONSE=$(curl -s -X GET "${BASE_URL}/api/v1/users/me" \
  -H "Authorization: Bearer ${TOKEN}")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"
echo ""
