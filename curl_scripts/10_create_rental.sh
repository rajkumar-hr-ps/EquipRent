#!/bin/bash
# Create Rental - Book equipment for a date range

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

TOKEN="${TOKEN:-$(read_arg 'token' '')}"
EQUIPMENT_ID="${EQUIPMENT_ID:-$(read_arg 'equipment_id' '')}"
COUPON_CODE="${COUPON_CODE:-$(read_arg 'coupon_code' '')}"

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
DELIVERY_DATE="${DELIVERY_DATE:-$(future_date 1)}"
END_DATE="${END_DATE:-$(future_date 11)}"

echo "==> Create Rental"
echo "Equipment: $EQUIPMENT_ID"
echo "Period: $START_DATE to $END_DATE"

# Build JSON body
BODY="{\"equipment_id\":\"${EQUIPMENT_ID}\",\"start_date\":\"${START_DATE}\",\"delivery_date\":\"${DELIVERY_DATE}\",\"end_date\":\"${END_DATE}\""
if [ -n "$COUPON_CODE" ]; then
  BODY="${BODY},\"coupon_code\":\"${COUPON_CODE}\""
  echo "Coupon: $COUPON_CODE"
fi
BODY="${BODY}}"

echo ""

RESPONSE=$(curl -s -X POST "${BASE_URL}/api/v1/rentals" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN}" \
  -d "$BODY")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"

RENTAL_ID=$(extract_json_value "$RESPONSE" "_id")

echo ""
if [ -n "$RENTAL_ID" ]; then
  write_arg "rental_id" "$RENTAL_ID"
  echo "✓ Rental ID saved to arguments.json"
  echo "✓ You can now run: ./11_list_rentals.sh, ./13_return_rental.sh, or ./14_cancel_rental.sh"
else
  echo "✗ Rental creation failed"
fi
