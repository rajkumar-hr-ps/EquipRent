#!/bin/bash
# Common functions for curl scripts

ARGS_FILE="$(dirname "$0")/arguments.json"

# Read value from arguments.json
read_arg() {
  local key=$1
  local default=$2

  if [ ! -f "$ARGS_FILE" ]; then
    echo "$default"
    return
  fi

  local value=$(jq -r ".$key // empty" "$ARGS_FILE" 2>/dev/null)
  if [ -z "$value" ] || [ "$value" = "null" ]; then
    echo "$default"
  else
    echo "$value"
  fi
}

# Write value to arguments.json
write_arg() {
  local key=$1
  local value=$2

  if [ ! -f "$ARGS_FILE" ]; then
    echo "{}" > "$ARGS_FILE"
  fi

  local temp_file=$(mktemp)
  jq --arg key "$key" --arg val "$value" '.[$key] = $val' "$ARGS_FILE" > "$temp_file" && mv "$temp_file" "$ARGS_FILE"
}

# Extract value from JSON response
extract_json_value() {
  local json=$1
  local key=$2
  echo "$json" | jq -r ".$key // empty" 2>/dev/null
}

# Format JSON output
format_json() {
  local json=$1
  if command -v jq &> /dev/null; then
    echo "$json" | jq .
  elif command -v python3 &> /dev/null; then
    echo "$json" | python3 -m json.tool
  else
    echo "$json"
  fi
}

# Generate a future ISO date (days from now)
future_date() {
  local days=$1
  if command -v python3 &> /dev/null; then
    python3 -c "from datetime import datetime,timedelta; print((datetime.utcnow()+timedelta(days=$days)).strftime('%Y-%m-%dT00:00:00Z'))"
  else
    date -u -d "+${days} days" '+%Y-%m-%dT00:00:00Z' 2>/dev/null || date -u -v+${days}d '+%Y-%m-%dT00:00:00Z'
  fi
}
