#!/bin/bash
# Schedule Maintenance - Schedule maintenance for equipment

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

START_DATE="${START_DATE:-$(future_date 15)}"
END_DATE="${END_DATE:-$(future_date 20)}"
REASON="${REASON:-Scheduled service}"
UNITS="${UNITS:-1}"

echo "==> Schedule Maintenance"
echo "Equipment: $EQUIPMENT_ID"
echo "Period: $START_DATE to $END_DATE | Units: $UNITS"
echo ""

RESPONSE=$(curl -s -X POST "${BASE_URL}/api/v1/equipment/${EQUIPMENT_ID}/maintenance" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN}" \
  -d "{
    \"start_date\":\"${START_DATE}\",
    \"end_date\":\"${END_DATE}\",
    \"reason\":\"${REASON}\",
    \"units_affected\":${UNITS}
  }")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"

MAINT_ID=$(extract_json_value "$RESPONSE" "_id")

echo ""
if [ -n "$MAINT_ID" ]; then
  write_arg "maintenance_id" "$MAINT_ID"
  echo "✓ Maintenance ID saved to arguments.json"
else
  echo "✗ Maintenance scheduling failed"
fi
