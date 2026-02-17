#!/bin/bash
# Create Category - Add a new equipment category

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

TOKEN="${TOKEN:-$(read_arg 'token' '')}"
CATEGORY_NAME="${CATEGORY_NAME:-Excavators}"
CATEGORY_DESC="${CATEGORY_DESC:-Heavy digging equipment}"

if [ -z "$TOKEN" ]; then
  echo "Error: TOKEN must be set"
  echo "Run ./03_login.sh first"
  exit 1
fi

echo "==> Create Category"
echo "Name: $CATEGORY_NAME"
echo ""

RESPONSE=$(curl -s -X POST "${BASE_URL}/api/v1/categories" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN}" \
  -d "{\"name\":\"${CATEGORY_NAME}\",\"description\":\"${CATEGORY_DESC}\"}")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"

CATEGORY_ID=$(extract_json_value "$RESPONSE" "_id")

echo ""
if [ -n "$CATEGORY_ID" ]; then
  write_arg "category_id" "$CATEGORY_ID"
  echo "✓ Category ID saved to arguments.json"
  echo "✓ You can now run: ./07_create_equipment.sh"
else
  echo "✗ Category creation failed"
fi
