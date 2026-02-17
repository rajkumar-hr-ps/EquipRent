#!/bin/bash
# Health Check - Verify server is running

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

echo "==> Health Check"
RESPONSE=$(curl -s "${BASE_URL}/api/health")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  echo "Make sure server is running: npm run dev"
  exit 1
fi

format_json "$RESPONSE"
echo ""
