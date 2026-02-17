#!/bin/bash
# Register User - Create a new user account

source "$(dirname "$0")/common.sh"

BASE_URL="${BASE_URL:-http://localhost:5000}"

if [ -z "$EMAIL" ]; then
  if command -v python3 &> /dev/null; then
    MILLIS=$(python3 -c "import time; print(int(time.time() * 1000))")
  else
    MILLIS="$(date +%s)${RANDOM}"
  fi
  EMAIL="testuser_${MILLIS}@example.com"
fi

PASSWORD="${PASSWORD:-$(read_arg 'password' 'TestPass123!')}"
NAME="${NAME:-$(read_arg 'name' 'Test User')}"

echo "==> Register User"
echo "Name: $NAME"
echo "Email: $EMAIL"
echo ""

RESPONSE=$(curl -s -X POST "${BASE_URL}/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"${NAME}\",\"email\":\"${EMAIL}\",\"password\":\"${PASSWORD}\"}")

if [ -z "$RESPONSE" ]; then
  echo "Error: Cannot connect to server"
  exit 1
fi

format_json "$RESPONSE"

ERROR=$(extract_json_value "$RESPONSE" "error")
if [ -n "$ERROR" ]; then
  echo ""
  echo "✗ Registration failed: $ERROR"
  exit 1
fi

USER_ID=$(extract_json_value "$RESPONSE" "user._id")
TOKEN=$(extract_json_value "$RESPONSE" "token")

if [ -z "$TOKEN" ]; then
  echo ""
  echo "✗ Registration failed - missing token in response"
  exit 1
fi

write_arg "email" "$EMAIL"
write_arg "password" "$PASSWORD"
write_arg "name" "$NAME"
write_arg "user_id" "$USER_ID"
write_arg "token" "$TOKEN"

echo ""
echo "✓ Credentials saved to arguments.json"
echo "✓ You can now run: ./03_login.sh"
