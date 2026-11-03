#!/usr/bin/env bash
# 终端适配层：统一 tmux 和 Rex 的操作接口
#
# 检测顺序：
#   1. REX_SESSION 非空 → rex
#   2. TMUX 非空 → tmux
#   3. rex ls 成功 → rex（不在 Rex 终端内但 rex CLI 可用）
#   4. tmux list-sessions 成功 → tmux
#   5. 以上都不可用 → none
#
# 用法：
#   terminal.sh detect                # 输出 tmux|rex|none
#   terminal.sh list                  # 列出活跃会话
#   terminal.sh send <target> <keys> # 向目标发送按键
#   terminal.sh capture <target>     # 捕获目标输出
#
# Rex 判断依据：
#   - Rex 在每个终端设置 REX_SESSION / REX_BLOCK / REX_SERVER
#   - rex CLI 在 Rex 服务器捆绑包内，PATH 由 Rex 注入
set -uo pipefail

die() { printf '[terminal] %s\n' "$*" >&2; exit 1; }

rex_cmd() {
  if command -v rex >/dev/null 2>&1; then
    rex "$@"
  elif [[ -x "$REX_BIN" ]]; then
    "$REX_BIN" "$@"
  else
    return 127
  fi
}

# ---------- 检测 ----------
detect() {
  # 优先 Rex：REX_SESSION 是 Rex 终端的标准标记
  if [[ -n "${REX_SESSION:-}" ]]; then
    printf 'rex'; return 0
  fi
  # tmux：TMUX 变量在 tmux pane 内非空
  if [[ -n "${TMUX:-}" ]]; then
    printf 'tmux'; return 0
  fi
  # Rex CLI 可用（不在 Rex 终端内但可以操作 Rex 服务器）
  if rex_cmd ls >/dev/null 2>&1; then
    printf 'rex'; return 0
  fi
  # tmux CLI 可用（不在 tmux 内但可以操作 tmux 服务器）
  if command -v tmux >/dev/null 2>&1 && tmux list-sessions >/dev/null 2>&1; then
    printf 'tmux'; return 0
  fi
  printf 'none'; return 0
}

# ---------- 列出会话 ----------
list() {
  local kind
  kind="$(detect)"
  case "$kind" in
    rex)
      # Rex ls --json 输出 {"sessions":[{"session_id":"...","label":"..."}]}
      if command -v jq >/dev/null 2>&1; then
        rex_cmd ls --json | jq -r '.sessions[] | .label // .session_id'
      else
        rex_cmd ls
      fi
      ;;
    tmux)
      tmux list-sessions -F '#S' 2>/dev/null
      ;;
    *)
      die "不可用的终端环境：tmux 和 Rex 均未检测到"
      ;;
  esac
}

# ---------- 发送按键 ----------
send() {
  local target="$1" keys="$2"
  local kind
  kind="$(detect)"
  case "$kind" in
    rex)
      # rex send 支持 -s session / -w window / -b block
      # target 按 Rex 文档：可以是 session label、位置序号或 ID 后缀
      rex_cmd send -s "$target" "$keys"
      ;;
    tmux)
      tmux send-keys -t "$target" "$keys" Enter
      ;;
    *)
      die "不可用的终端环境"
      ;;
  esac
}

# ---------- 捕获输出 ----------
capture() {
  local target="$1"
  local kind
  kind="$(detect)"
  case "$kind" in
    rex)
      rex_cmd capture -s "$target"
      ;;
    tmux)
      tmux capture-pane -t "$target" -p -S -100
      ;;
    *)
      die "不可用的终端环境"
      ;;
  esac
}

# ---------- 入口 ----------
cmd="${1:-detect}"
case "$cmd" in
  detect)  detect ;;
  list)    list ;;
  send)    shift; send "$@" ;;
  capture) shift; capture "$@" ;;
  *)       die "未知命令：$cmd（可用：detect | list | send | capture）" ;;
esac
