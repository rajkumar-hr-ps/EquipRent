#!/bin/bash
# Create Coupon - Create a new discount coupon

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

TOKEN="${TOKEN:-$(read_arg 'token' '')}"

if [ -z "$TOKEN" ]; then
  echo "Error: TOKEN must be set"
  exit 1
fi

CODE="${CODE:-SUMMER20}"
DISCOUNT_TYPE="${DISCOUNT_TYPE:-percentage}"
DISCOUNT_VALUE="${DISCOUNT_VALUE:-20}"
MAX_USES="${MAX_USES:-100}"
MIN_RENTAL_DAYS="${MIN_RENTAL_DAYS:-0}"
VALID_FROM="${VALID_FROM:-$(future_date 0)}"
VALID_TO="${VALID_TO:-$(future_date 90)}"

echo "==> Create Coupon"
echo "Code: $CODE | Type: $DISCOUNT_TYPE | Value: $DISCOUNT_VALUE | Max Uses: $MAX_USES"
echo ""

RESPONSE=$(curl -s -X POST "${BASE_URL}/api/v1/coupons" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${TOKEN}" \
  -d "{
    \"code\":\"${CODE}\",
    \"discount_type\":\"${DISCOUNT_TYPE}\",
    \"discount_value\":${DISCOUNT_VALUE},
    \"max_uses\":${MAX_USES},
    \"min_rental_days\":${MIN_RENTAL_DAYS},
    \"valid_from\":\"${VALID_FROM}\",
    \"valid_to\":\"${VALID_TO}\"
  }")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"

COUPON_ID=$(extract_json_value "$RESPONSE" "_id")

echo ""
if [ -n "$COUPON_ID" ]; then
  write_arg "coupon_code" "$CODE"
  echo "✓ Coupon code saved to arguments.json"
  echo "✓ Use COUPON_CODE=$CODE with ./10_create_rental.sh"
else
  echo "✗ Coupon creation failed"
fi
