#!/bin/bash
# List Equipment - Get all equipment (public, cached)

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

CATEGORY_ID="${CATEGORY_ID:-$(read_arg 'category_id' '')}"

echo "==> List Equipment"

URL="${BASE_URL}/api/v1/equipment"
if [ -n "$CATEGORY_ID" ]; then
  URL="${URL}?category_id=${CATEGORY_ID}"
  echo "Filter: category_id=$CATEGORY_ID"
fi
echo ""

RESPONSE=$(curl -s -X GET "$URL")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"
echo ""
