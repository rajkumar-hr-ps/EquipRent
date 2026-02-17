#!/bin/bash
# Complete Maintenance - Mark maintenance as completed

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

TOKEN="${TOKEN:-$(read_arg 'token' '')}"
MAINTENANCE_ID="${MAINTENANCE_ID:-$(read_arg 'maintenance_id' '')}"

if [ -z "$TOKEN" ]; then
  echo "Error: TOKEN must be set"
  exit 1
fi

if [ -z "$MAINTENANCE_ID" ]; then
  echo "Error: MAINTENANCE_ID must be set"
  echo "Run ./17_schedule_maintenance.sh first"
  exit 1
fi

echo "==> Complete Maintenance"
echo "Maintenance ID: $MAINTENANCE_ID"
echo ""

RESPONSE=$(curl -s -X PATCH "${BASE_URL}/api/v1/maintenance/${MAINTENANCE_ID}/complete" \
  -H "Authorization: Bearer ${TOKEN}")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"
echo ""
