#!/bin/bash
# Cancel Rental - Cancel a pending rental (owner only)

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

TOKEN="${TOKEN:-$(read_arg 'token' '')}"
RENTAL_ID="${RENTAL_ID:-$(read_arg 'rental_id' '')}"

if [ -z "$TOKEN" ]; then
  echo "Error: TOKEN must be set"
  exit 1
fi

if [ -z "$RENTAL_ID" ]; then
  echo "Error: RENTAL_ID must be set"
  echo "Run ./10_create_rental.sh first"
  exit 1
fi

echo "==> Cancel Rental"
echo "Rental ID: $RENTAL_ID"
echo ""

RESPONSE=$(curl -s -X PATCH "${BASE_URL}/api/v1/rentals/${RENTAL_ID}/cancel" \
  -H "Authorization: Bearer ${TOKEN}")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"
echo ""
