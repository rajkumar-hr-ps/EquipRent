#!/bin/bash
# Create Equipment - Add new equipment to inventory

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

TOKEN="${TOKEN:-$(read_arg 'token' '')}"
CATEGORY_ID="${CATEGORY_ID:-$(read_arg 'category_id' '')}"

if [ -z "$TOKEN" ]; then
  echo "Error: TOKEN must be set"
  echo "Run ./03_login.sh first"
  exit 1
fi

if [ -z "$CATEGORY_ID" ]; then
  echo "Error: CATEGORY_ID must be set"
  echo "Run ./05_create_category.sh first"
  exit 1
fi

EQUIP_NAME="${EQUIP_NAME:-CAT 320 Excavator}"
DAILY_RATE="${DAILY_RATE:-100}"
WEEKLY_RATE="${WEEKLY_RATE:-500}"
QUANTITY="${QUANTITY:-3}"
CONDITION="${CONDITION:-good}"
YEAR="${YEAR:-2023}"
MANUFACTURER="${MANUFACTURER:-Caterpillar}"
MODEL_NUMBER="${MODEL_NUMBER:-320GC}"
LOCATION="${LOCATION:-Warehouse A}"

echo "==> Create Equipment"
echo "Name: $EQUIP_NAME | Qty: $QUANTITY | Daily: \$$DAILY_RATE | Weekly: \$$WEEKLY_RATE"
echo ""

RESPONSE=$(curl -s -X POST "${BASE_URL}/api/v1/equipment" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN}" \
  -d "{
    \"name\":\"${EQUIP_NAME}\",
    \"category_id\":\"${CATEGORY_ID}\",
    \"daily_rate\":${DAILY_RATE},
    \"weekly_rate\":${WEEKLY_RATE},
    \"total_quantity\":${QUANTITY},
    \"condition\":\"${CONDITION}\",
    \"year\":${YEAR},
    \"manufacturer\":\"${MANUFACTURER}\",
    \"model_number\":\"${MODEL_NUMBER}\",
    \"location\":\"${LOCATION}\"
  }")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"

EQUIPMENT_ID=$(extract_json_value "$RESPONSE" "_id")

echo ""
if [ -n "$EQUIPMENT_ID" ]; then
  write_arg "equipment_id" "$EQUIPMENT_ID"
  echo "✓ Equipment ID saved to arguments.json"
  echo "✓ You can now run: ./08_list_equipment.sh or ./10_create_rental.sh"
else
  echo "✗ Equipment creation failed"
fi
