#!/bin/bash
# Check Availability - Check equipment availability for a date range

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
  echo "Run ./07_create_equipment.sh first"
  exit 1
fi

START_DATE="${START_DATE:-$(future_date 1)}"
END_DATE="${END_DATE:-$(future_date 11)}"

echo "==> Check Availability"
echo "Equipment: $EQUIPMENT_ID"
echo "Period: $START_DATE to $END_DATE"
echo ""

RESPONSE=$(curl -s -X GET "${BASE_URL}/api/v1/equipment/${EQUIPMENT_ID}/availability?start_date=${START_DATE}&end_date=${END_DATE}" \
  -H "Authorization: Bearer ${TOKEN}")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"
echo ""
