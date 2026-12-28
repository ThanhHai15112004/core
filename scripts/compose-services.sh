#!/usr/bin/env bash
# Danh sách duy nhất các phần tuỳ chọn của bộ Docker và service của từng phần.
# docker-dev.sh, docker-prod.sh, deploy.sh, rollback.sh và smoke test cùng dùng file này.

ALL_PROFILES="worker,monitoring,frontend"

# Service của một phần (khớp với `profiles:` trong các file docker-compose)
profile_services() {
  case "$1" in
    worker) echo "worker scheduler" ;;
    monitoring) echo "prometheus" ;;
    frontend) echo "frontend" ;;
  esac
}

# Đọc một biến trong file env (bỏ ghi chú "# ..." và khoảng trắng phía sau); không có thì trả rỗng
read_env_value() {
  local env_file="$1"
  local key="$2"
  [ -f "$env_file" ] || return 0
  { grep -E "^$key=" "$env_file" || true; } | tail -n 1 | cut -d= -f2- | tr -d '\r"' | sed -E 's/[[:space:]]+(#.*)?$//'
}

# Chọn các phần sẽ chạy: lấy COMPOSE_PROFILES của shell, rồi tới file env; không khai báo thì chạy đủ
choose_profiles() {
  local env_file="$1"
  if [ -z "${COMPOSE_PROFILES+set}" ]; then
    if grep -qE '^COMPOSE_PROFILES=' "$env_file" 2>/dev/null; then
      COMPOSE_PROFILES="$(read_env_value "$env_file" COMPOSE_PROFILES)"
    else
      COMPOSE_PROFILES="$ALL_PROFILES"
    fi
  fi
  export COMPOSE_PROFILES
  choose_sites "$env_file"
}

# Chọn trang web được mở (quản trị, giám sát): lấy biến của shell, rồi tới file env; không khai báo thì mở cả hai
choose_sites() {
  local env_file="$1"
  RUNTIME_ENABLE_ADMIN="${RUNTIME_ENABLE_ADMIN:-$(read_env_value "$env_file" RUNTIME_ENABLE_ADMIN)}"
  RUNTIME_ENABLE_MONITORING="${RUNTIME_ENABLE_MONITORING:-$(read_env_value "$env_file" RUNTIME_ENABLE_MONITORING)}"
  export RUNTIME_ENABLE_ADMIN RUNTIME_ENABLE_MONITORING
}

# Phần này có đang được bật không
has_profile() {
  [[ ",$COMPOSE_PROFILES," == *",$1,"* ]]
}

# Service của những phần đang bật, trong số các phần được hỏi
enabled_services() {
  local profile
  for profile in "$@"; do
    if has_profile "$profile"; then
      profile_services "$profile"
    fi
  done
}
