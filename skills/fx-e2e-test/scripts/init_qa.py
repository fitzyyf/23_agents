#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""跨项目通用 fx-e2e-test 测试骨架初始化脚本（仅依赖 Python 3 标准库）。"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def build_scenarios(project: str) -> dict[str, Any]:
    return {
        "project": project,
        "version": "1.0",
        "sla_seconds": 300,
        "scenarios": [
            {
                "id": "TS-01", "group": "核心主流程", "name": "主业务全链路标准校验",
                "status": "active", "layers": ["L0", "L1", "L2", "L3"],
                "positive_samples": ["SAMPLE-POS-001"], "negative_samples": ["SAMPLE-NEG-001"],
                "blocking_criteria": "0 真实差异、0 异常调用、0 console.error、0 HTTP 5xx",
                "warning_criteria": "允许规则跳过与待复核项，需记录判定原因",
                "note": "开跑前需经业务负责人确认",
            },
            {
                "id": "TS-02", "group": "扩展专项", "name": "暂缓专项场景示例",
                "status": "deferred", "layers": ["L0", "L1", "L2", "L3"],
                "positive_samples": [], "negative_samples": [],
                "blocking_criteria": "待需求冻结后补充", "warning_criteria": "待需求冻结后补充",
                "note": "暂缓原因：待上游需求确认后补齐样本，不混入失败统计",
            },
        ],
    }


def build_qa_config(project: str) -> dict[str, Any]:
    return {
        "project": project,
        "reports_root": "docs/04-tests/reports",
        "scenarios_file": "docs/04-tests/scenarios.json",
        "browser": {"driver": "auto", "chrome_path": "", "viewport": "1440x900"},
        "layers": {
            "L0": {"description": "配置与样本体检（0 阻断）", "command": "echo 'TODO: 配置 L0 体检命令并输出 l0-results.json'"},
            "L1": {"description": "单引擎独立单测（100% 通过）", "command": "echo 'TODO: 配置 L1 单测命令并输出 l1-results.json'"},
            "L2": {"description": "真实浏览器界面契约（0 console.error / 0 HTTP 5xx）", "command": "python3 ~/.agents/skills/fx-e2e-test/scripts/l2_check.py --driver auto --url http://127.0.0.1:8080/ --out <round-dir>/l2-results.json"},
            "L3": {"description": "端到端业务回归（0 阻断差异 / 0 异常调用）", "command": "echo 'TODO: 配置 L3 端到端回归命令并输出 l3-results.json'"},
        },
    }


def write_json(path: Path, payload: dict[str, Any], force: bool) -> str:
    if path.exists() and not force:
        return "skipped"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return "written"


def main() -> int:
    ap = argparse.ArgumentParser(description="初始化 fx-e2e-test 场景清单与分层测试配置文件。")
    ap.add_argument("--dir", default=".", help="目标仓库目录（默认当前目录）")
    ap.add_argument("--project", default="", help="项目名称（默认取目标目录名）")
    ap.add_argument("--force", action="store_true", help="覆盖已存在的 scenarios.json 与 qa-config.json")
    args = ap.parse_args()

    target = Path(args.dir).expanduser().resolve()
    project = args.project.strip() or target.name
    for name, data in (("scenarios.json", build_scenarios(project)), ("qa-config.json", build_qa_config(project))):
        p = target / "docs" / "04-tests" / name
        print(f"[{write_json(p, data, args.force)}] {p}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
