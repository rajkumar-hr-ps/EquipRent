#!/bin/bash
# Validate Coupon - Check if a coupon code is valid

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

TOKEN="${TOKEN:-$(read_arg 'token' '')}"
COUPON_CODE="${COUPON_CODE:-$(read_arg 'coupon_code' '')}"

if [ -z "$TOKEN" ]; then
  echo "Error: TOKEN must be set"
  exit 1
fi

if [ -z "$COUPON_CODE" ]; then
  echo "Error: COUPON_CODE must be set"
  echo "Run ./15_create_coupon.sh first or set: COUPON_CODE=SUMMER20 ./16_validate_coupon.sh"
  exit 1
fi

echo "==> Validate Coupon"
echo "Code: $COUPON_CODE"
echo ""

RESPONSE=$(curl -s -X GET "${BASE_URL}/api/v1/coupons/${COUPON_CODE}/validate" \
  -H "Authorization: Bearer ${TOKEN}")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"
echo ""
