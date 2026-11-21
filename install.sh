#!/bin/sh
set -eu

if ! command -v node >/dev/null 2>&1; then
    printf '%s\n' '未找到 Node.js。请安装 Node.js 22 或更新版本，然后重新运行本脚本。' >&2
    exit 1
fi
node_major=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null) || node_major=
case "$node_major" in
    ''|*[!0-9]*) node_major=0 ;;
esac
if [ "$node_major" -lt 22 ]; then
    printf '%s\n' '需要 Node.js 22 或更新版本。请切换版本后重新运行本脚本。' >&2
    exit 1
fi

install_root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
if [ ! -f "$install_root/harness/dist/install.mjs" ]; then
    printf '%s\n' '安装包缺少已构建的入口。请获取完整安装包，或由维护者在源仓库构建。' >&2
    exit 1
fi
exec node "$install_root/harness/dist/install.mjs" "$@"
