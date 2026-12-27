#!/usr/bin/env bash
set -e

ENV_FILE=".env.docker.dev"
COMPOSE_FILES="-p core-framework -f docker-compose.dev.yml --env-file $ENV_FILE"

# Đảm bảo file cấu hình môi trường development tồn tại
check_env_file() {
  if [ ! -f "$ENV_FILE" ]; then
    if [ -f ".env.docker.dev.example" ]; then
      echo "📋 Chưa có [$ENV_FILE], đang khởi tạo từ [.env.docker.dev.example]..."
      cp .env.docker.dev.example "$ENV_FILE"
    else
      echo "❌ Lỗi: Thiếu cả [$ENV_FILE] và [.env.docker.dev.example]."
      exit 1
    fi
  fi
}

# Đọc giá trị một biến trong file môi trường development (bỏ ghi chú "# ..." và khoảng trắng phía sau)
read_env_value() {
  grep -E "^$1=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r"' | sed -E 's/[[:space:]]+(#.*)?$//'
}

# Chỉ dựng MySQL/Redis đi kèm khi env đang trỏ vào chúng; env trỏ nơi khác thì dùng DB/Redis đó
choose_local_databases() {
  COMPOSE_PROFILES=""
  if [ "$(read_env_value DB_HOST)" = "core-mysql-dev" ]; then
    COMPOSE_PROFILES="local-mysql"
  fi
  if [ "$(read_env_value REDIS_HOST)" = "core-redis-dev" ]; then
    COMPOSE_PROFILES="$COMPOSE_PROFILES,local-redis"
  fi
  export COMPOSE_PROFILES
}

# Máy có sẵn mạng Docker chung databases_default thì nối vào để gọi được MySQL/Redis trong đó
join_shared_database_network() {
  if docker network inspect databases_default >/dev/null 2>&1; then
    export DB_NETWORK_NAME="databases_default"
    export DB_NETWORK_EXTERNAL="true"
  fi
}

# Docker không báo được thay đổi file trên ổ đĩa Windows, nên trên Windows container phải tự quét file
poll_files_on_windows() {
  case "$(uname -s)" in
    MINGW* | MSYS*) export DEV_WATCH_POLLING="true" ;;
  esac
}

# Báo cách xem lỗi khi không khởi động được
show_up_failure() {
  echo ""
  echo "❌ Khởi động chưa thành công. Xem lỗi bằng:"
  echo "   ./docker-dev.sh logs db-init     # lỗi tạo bảng / nạp dữ liệu"
  echo "   ./docker-dev.sh logs backend     # lỗi backend"
  exit 1
}

SERVICE="${2:-}"

if [ -n "${1:-}" ]; then
  check_env_file
  choose_local_databases
  join_shared_database_network
  poll_files_on_windows
fi

case "$1" in
  up)
    if [ -n "$SERVICE" ]; then
      echo "🚀 Đang khởi động service [$SERVICE]..."
      docker compose $COMPOSE_FILES up -d --build "$SERVICE" || show_up_failure
    else
      echo "🚀 Đang khởi động toàn bộ Core Framework Development (BE Fastify :3006 + FE Vite :5173)..."
      echo "   Lần đầu mất vài phút để build source, tạo database và nạp dữ liệu mẫu."
      docker compose $COMPOSE_FILES up -d --build backend worker scheduler frontend prometheus || show_up_failure
      echo ""
      echo "✅ Các container đã sẵn sàng:"
      echo "   👉 Backend API (core-backend-dev):   http://localhost:3006/api/v1"
      echo "   👉 Frontend UI (core-frontend-dev):  http://localhost:5173"
      echo "   👉 Ops Registry:                     http://localhost:3006/api/v1/ops/packages"
      if [[ "$COMPOSE_PROFILES" == *local-mysql* ]]; then
        echo "   👉 MySQL (mở bằng DBeaver...):       127.0.0.1:33306"
      fi
      echo ""
      echo "Xem log với:   ./docker-dev.sh logs [backend|worker|scheduler|frontend]"
      echo "Smoke test:    ./docker-dev.sh smoke"
    fi
    ;;
  init-db)
    echo "🗄️ Đang tạo bảng và nạp dữ liệu mẫu (nếu DB còn trống) vào [$(read_env_value DB_HOST)]..."
    docker compose $COMPOSE_FILES run --rm --build --no-deps db-init
    ;;
  build)
    if [ -n "$SERVICE" ]; then
      echo "🔨 Đang build service [$SERVICE]..."
      docker compose $COMPOSE_FILES build "$SERVICE"
    else
      echo "🔨 Đang build toàn bộ services..."
      docker compose $COMPOSE_FILES build
    fi
    ;;
  down)
    echo "🛑 Đang gỡ bỏ toàn bộ Core App Development Containers..."
    docker compose $COMPOSE_FILES --profile "*" down
    ;;
  stop)
    echo "⏸️ Đang tạm dừng toàn bộ Core App Development Containers..."
    docker compose $COMPOSE_FILES --profile "*" stop
    ;;
  start)
    echo "▶️ Đang tiếp tục chạy toàn bộ Core App Development Containers..."
    docker compose $COMPOSE_FILES start
    ;;
  logs)
    if [ -n "$SERVICE" ]; then
      docker compose $COMPOSE_FILES logs -f "$SERVICE"
    else
      docker compose $COMPOSE_FILES logs -f
    fi
    ;;
  restart)
    if [ -n "$SERVICE" ]; then
      echo "🔄 Đang khởi động lại service [$SERVICE]..."
      docker compose $COMPOSE_FILES restart "$SERVICE"
    else
      echo "🔄 Đang khởi động lại toàn bộ containers..."
      docker compose $COMPOSE_FILES restart
    fi
    ;;
  ps)
    docker compose $COMPOSE_FILES ps
    ;;
  smoke)
    bash ./docker/smoke-test.sh dev
    ;;
  bash)
    TARGET="${SERVICE:-backend}"
    echo "🐚 Đang kết nối bash shell vào container [$TARGET]..."
    docker compose $COMPOSE_FILES exec "$TARGET" bash
    ;;
  config)
    docker compose $COMPOSE_FILES config
    ;;
  *)
    echo "Cách dùng: ./docker-dev.sh {up|down|build|stop|start|logs|restart|ps|smoke|bash|config|init-db} [backend|worker|scheduler|frontend]"
    echo ""
    echo "Ví dụ:"
    echo "  ./docker-dev.sh up                  # Khởi động toàn bộ, tự dựng MySQL + Redis nếu env chưa trỏ sang DB khác"
    echo "  ./docker-dev.sh init-db             # Tạo bảng + dữ liệu mẫu cho DB riêng còn trống"
    echo "  ./docker-dev.sh smoke               # Chạy smoke test kiểm tra sức khỏe toàn bộ container"
    echo "  ./docker-dev.sh build               # Build lại toàn bộ images"
    echo "  ./docker-dev.sh build frontend      # Chỉ build image frontend"
    echo "  ./docker-dev.sh up backend          # Chỉ khởi động backend"
    echo "  ./docker-dev.sh logs backend        # Xem log backend"
    echo "  ./docker-dev.sh bash frontend       # Vào shell của frontend"
    exit 1
    ;;
esac
