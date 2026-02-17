#!/bin/bash
# List Maintenance - List maintenance records for equipment

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

TOKEN="${TOKEN:-$(read_arg 'token' '')}"
EQUIPMENT_ID="${EQUIPMENT_ID:-$(read_arg 'equipment_id' '')}"

if [ -z "$TOKEN" ]; then
  echo "Error: TOKEN must be set"
  exit 1
fi

if [ -z "$EQUIPMENT_ID" ]; then
  echo "Error: EQUIPMENT_ID must be set"
  exit 1
fi

echo "==> List Maintenance Records"
echo "Equipment: $EQUIPMENT_ID"
echo ""

RESPONSE=$(curl -s -X GET "${BASE_URL}/api/v1/equipment/${EQUIPMENT_ID}/maintenance" \
  -H "Authorization: Bearer ${TOKEN}")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"
echo ""
