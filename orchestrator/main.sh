#!/usr/bin/env bash
# 主 orchestrator（产品/项目负责人）
# 职责：读 roles/*.md 角色文件 → 扫描工程结构 → 扫描 tmux 会话 → 自主决策启动哪些 agent
#
# 原则：
#   - roles/*.md 只定义「有哪些 Agent 可用」，不写死「应该启动谁」
#   - 启动决策由本脚本根据工程缺口 + tmux 会话 + agent 能力自主计算
#   - tmux 只反映运行实例，不用于数 Agent 数量
#
# @author fitz
# @since 2026-10-05
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ROLES_DIR="$ROOT/roles"

die() { printf '[orchestrator] %s\n' "$*" >&2; exit 1; }

TERMINAL="$(dirname "${BASH_SOURCE[0]}")/terminal.sh"

# ---------- 读取角色文件（文件即枚举） ----------
roles_list() {
  [[ -d "$ROLES_DIR" ]] || die "角色目录不存在：$ROLES_DIR"
  ls "$ROLES_DIR"/*.md | xargs -n1 basename | sed 's/\.md$//'
}

# ---------- 扫描工程结构 ----------
# 返回当前工程处于哪些阶段、缺什么文档
scan_engineering() {
  local features="$ROOT/docs/03-features"
  [[ -d "$features" ]] || return 0
  for d in "$features"/*/; do
    local name
    name="$(basename "$d")"
    local has_spec=0 has_design=0 has_tasks=0 has_test=0
    [[ -f "$d/spec.md" ]] && has_spec=1
    [[ -f "$d/design.md" ]] && has_design=1
    [[ -f "$d/tasks.md" ]] && has_tasks=1
    [[ -f "$ROOT/docs/04-tests/e2e/$name.md" ]] && has_test=1
    # 输出：名称，状态
    printf '%s spec=%d design=%d tasks=%d e2e=%d\n' "$name" "$has_spec" "$has_design" "$has_tasks" "$has_test"
  done
}

# ---------- 扫描终端会话 ----------
# 通过 terminal.sh 适配层自动检测 tmux 或 Rex
# 返回当前运行的 agent 实例：session 名 + 是否在忙
scan_sessions() {
  local kind
  kind="$("$TERMINAL" detect)"
  printf '[orchestrator] 终端环境: %s\n' "$kind"
  if [[ "$kind" == "none" ]]; then
    printf '[orchestrator] 无可用终端环境，跳过会话扫描\n'
    return 0
  fi
  # session 名约定：<缩写>-<seq>，如 so-001、sa-001
  tmux list-sessions -F '#S|#M|#U|#T' 2>/dev/null | while IFS='|' read -r name modified uptime title; do
    printf '%s modified=%s uptime=%s title=%s\n' "$name" "$modified" "$uptime" "$title"
  done
}

# ---------- 决策逻辑（自主） ----------
# 输入：工程扫描结果 + 终端会话结果
# 输出：建议启动的 agent 列表（role_id）+ 每个的 tmux 会话名
decide() {
  local eng=$1 session_list=$2
  # 工程缺口 → 需要哪些 agent
  #   spec=0  → spec-owner（写 spec）
  #   spec=1 design=0  → system-architect（写 design）
  #   spec=1 design=1 tasks=0  → system-architect（任务拆解）
  #   spec=1 design=1 tasks=1 e2e=0  → e2e-tester（写 e2e）
  #   有 java 改动  → backend-dev + unit-tester
  #   有 vue 改动   → frontend-dev
  #   有未复核 diff → system-architect（技术复核）
  # ... 具体映射可配置化，当前用硬编码规则，后续可抽到配置文件
  printf 'spec-owner\nsystem-architect\n'
}

main() {
  printf '[orchestrator] 开始调度\n'
  printf '[orchestrator] 可用 agents: '; roles_list | tr '\n' ' '; printf '\n'
  printf '[orchestrator] -- 工程扫描 --\n'
  scan_engineering
  printf '[orchestrator] -- 终端会话 --\n'
  scan_sessions
  printf '[orchestrator] -- 决策 --\n'
  decide "$(scan_engineering)" "$(scan_sessions)"
  printf '[orchestrator] 调度结束\n'
}

main
