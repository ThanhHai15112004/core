# ==============================================================================
# Stage 1: Build Backend (image này chỉ chạy API, không phục vụ frontend)
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json pnpm-workspace.yaml* ./
COPY backend/package*.json ./backend/

RUN npm --prefix backend install

COPY backend ./backend

RUN npm --prefix backend run build

# Gom module.manifest.json để app biết có những module nào (thiếu thì màn bật/tắt, menu và quyền đều trống)
RUN mkdir /manifests && cd backend/src \
  && find modules project-modules -name module.manifest.json -exec cp --parents {} /manifests \; \
  && test -f /manifests/modules/settings/module.manifest.json

# ==============================================================================
# Stage 2: Production Runner
# ==============================================================================
FROM node:22-alpine AS runner

ARG APP_VERSION="1.0.0"
ARG APP_GIT_COMMIT=""
ARG APP_IMAGE=""
ARG APP_BUILD_TIME=""
ARG APP_SOURCE_URL=""

LABEL org.opencontainers.image.title="core-framework" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${APP_GIT_COMMIT}" \
      org.opencontainers.image.created="${APP_BUILD_TIME}" \
      org.opencontainers.image.source="${APP_SOURCE_URL}"

WORKDIR /app
ENV NODE_ENV=production \
    APP_VERSION=${APP_VERSION} \
    APP_GIT_COMMIT=${APP_GIT_COMMIT} \
    APP_IMAGE=${APP_IMAGE} \
    APP_BUILD_TIME=${APP_BUILD_TIME}

# Công cụ dump/khôi phục database cho chức năng sao lưu
RUN apk add --no-cache mysql-client mariadb-connector-c postgresql-client

COPY package.json pnpm-workspace.yaml* ./
COPY backend/package*.json backend/project.manifest.json ./backend/
COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /manifests ./backend/src
COPY docker/entrypoint.prod.sh /app/docker/entrypoint.prod.sh

RUN npm --prefix backend install --omit=dev && chmod +x /app/docker/entrypoint.prod.sh

# Chỗ lưu file khi STORAGE_DRIVER=local (server nhỏ không dùng S3), user node phải ghi được
RUN mkdir -p uploads && chown node:node uploads

EXPOSE 3005

USER node

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3005/api/v1/health >/dev/null || exit 1

ENTRYPOINT ["/app/docker/entrypoint.prod.sh"]
