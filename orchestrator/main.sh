#!/usr/bin/env bash
# 查看目标项目的有效阶段和待办角色。
set -eu

if [[ "$#" -gt 1 || "${1:-}" == "--help" ]]; then
    printf '用法：%s [目标 Git 项目根目录]\n' "$0"
    if [[ "$#" -gt 1 ]]; then
        exit 2
    fi
    exit 0
fi

cd -- "${1:-.}"
if [[ ! -f .fxcode/gate.mjs || ! -f .fxcode/task.json ]]; then
    printf '请先安装项目校验工具并填写 .fxcode/task.json。\n' >&2
    exit 1
fi
exec node .fxcode/gate.mjs status
