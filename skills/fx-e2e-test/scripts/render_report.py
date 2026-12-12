#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""跨项目通用离线 HTML 测试报告渲染器（LoadRunner Analysis 风格，零外部依赖，仅用 Python 3 标准库）。"""
from __future__ import annotations

import argparse, datetime, html, json, re, subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

VERDICTS = ("通过", "未通过", "带瑕疵", "缺样本", "未执行")
V_KEY = {"通过": "pass", "未通过": "fail", "带瑕疵": "warn", "缺样本": "missing", "未执行": "skip"}
SEG_SPECS = (("通过", "seg-pass", "#1E7E34"), ("未通过", "seg-fail", "#C62828"), ("带瑕疵", "seg-warn", "#D97706"), ("缺样本", "seg-missing", "#94A3B8"), ("未执行", "seg-skip", "#64748B"))
PERF_STAGES = (("baseline", "Baseline（基准测试）"), ("load", "Load（负载测试）"), ("stress", "Stress（压力测试）"), ("soak", "Soak（耐力测试）"))
DIFF_EXPLICIT = {
    "真实差异": ("真实差异", "fail", 0), "real_diff": ("真实差异", "fail", 0),
    "AI一致待复核": ("AI一致待复核", "info", 1), "ai_review": ("AI一致待复核", "info", 1),
    "规则跳过": ("规则跳过", "skip", 2), "rule_skipped": ("规则跳过", "skip", 2),
    "正向修复": ("正向修复", "pass", 3), "positive_fix": ("正向修复", "pass", 3),
}


@dataclass
class Scenario:
    id: str
    group: str
    name: str
    status: str
    layers: tuple[str, ...]
    positive_samples: tuple[str, ...]
    negative_samples: tuple[str, ...]
    blocking_criteria: str
    warning_criteria: str
    note: str

    @property
    def filename(self) -> str:
        return f"{re.sub(r'[^a-z0-9_-]+', '-', self.id.lower()).strip('-') or 'scenario'}.html"

    @property
    def all_samples(self) -> tuple[str, ...]:
        return self.positive_samples + self.negative_samples

    @property
    def has_samples(self) -> bool:
        return bool(self.all_samples)


def _e(v: Any) -> str:
    return html.escape("" if v is None else str(v), quote=True)


def _now() -> str:
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _norm_v(raw: Any, default: str = "未执行") -> str:
    if raw is None or raw == "":
        return default
    if isinstance(raw, bool):
        return "通过" if raw else "未通过"
    s = str(raw).strip()
    if s in VERDICTS:
        return s
    low = s.lower()
    if low in ("pass", "passed", "ok", "true", "齐套"):
        return "通过"
    if low in ("fail", "failed", "error", "false"):
        return "未通过"
    if low in ("warn", "warning", "flawed", "partial"):
        return "带瑕疵"
    if low in ("missing", "missing_sample", "no_sample", "deferred"):
        return "缺样本"
    if low in ("skip", "skipped", "not_run", "pending"):
        return "未执行"
    return default


def _tag(label: str, key: str = "") -> str:
    if not key:
        label = _norm_v(label)
        key = V_KEY.get(label, "skip")
    return f'<span class="sla-tag sla-{_e(key)}"><i class="sla-sq" aria-hidden="true"></i>{_e(label)}</span>'


def _hdr_badge(label: str, verdict: str, key: str = "") -> str:
    if not key:
        verdict = _norm_v(verdict)
        key = V_KEY.get(verdict, "skip")
    return f'<span class="hdr-badge hb-{_e(key)}"><i class="sla-sq" aria-hidden="true"></i>{_e(label)}：{_e(verdict)}</span>'


def _pip(lbl: str, verdict: str) -> str:
    v = _norm_v(verdict)
    sym = "□" if v in ("未执行", "缺样本") else "■"
    return f'<span class="pip pip-{V_KEY.get(v, "skip")}" title="{_e(lbl)}：{_e(v)}"><span class="pip-lbl">{_e(lbl)}</span><span class="pip-dot">{sym}</span></span>'


def _classify_diff(expect: str, actual: str, category: str = "") -> tuple[str, str, int]:
    cat = (category or "").strip()
    if cat in DIFF_EXPLICIT:
        return DIFF_EXPLICIT[cat]
    if cat.lower() in DIFF_EXPLICIT:
        return DIFF_EXPLICIT[cat.lower()]
    exp, act = (expect or "").strip().lower(), (actual or "").strip().lower()
    ok_tok = {"一致", "通过", "pass", "passed", "match", "ok"}
    if act in ok_tok and exp not in ok_tok:
        return "正向修复", "pass", 3
    if act in {"无此检查项", "已跳过", "跳过", "skip", "skipped", "n/a"}:
        return "规则跳过", "skip", 2
    if "ai一致" in act or "待复核" in act or act == "ai_review":
        return "AI一致待复核", "info", 1
    return "真实差异", "fail", 0


def _parse_sec(val: Any) -> float | None:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().rstrip("sS").strip()
    if not s or s == "—":
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _load_json(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _load_scenarios(path: Path) -> tuple[str, float, list[Scenario]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    project = str(data.get("project") or path.parent.name or "E2E QA")
    sla = float(data.get("sla_seconds") or 300)
    out = [
        Scenario(
            id=str(r["id"]).strip(),
            group=str(r.get("group") or "默认分组").strip(),
            name=str(r.get("name") or r["id"]).strip(),
            status=str(r.get("status") or "active").strip().lower(),
            layers=tuple(str(x).upper() for x in (r.get("layers") or ["L0", "L1", "L2", "L3"])),
            positive_samples=tuple(str(x) for x in (r.get("positive_samples") or [])),
            negative_samples=tuple(str(x) for x in (r.get("negative_samples") or [])),
            blocking_criteria=str(r.get("blocking_criteria") or "0 阻断差异 / 0 异常调用"),
            warning_criteria=str(r.get("warning_criteria") or "允许待复核与规则跳过，需留痕"),
            note=str(r.get("note") or ""),
        )
        for r in (data.get("scenarios") or [])
        if isinstance(r, dict) and r.get("id")
    ]
    return project, sla, out


def _git_meta(hint: Path) -> dict[str, str]:
    def run(*a: str) -> str:
        try:
            return subprocess.check_output(["git", "-C", str(hint), *a], stderr=subprocess.DEVNULL, text=True, timeout=3).strip() or "—"
        except Exception:
            return "—"
    return {"branch": run("rev-parse", "--abbrev-ref", "HEAD"), "commit": run("rev-parse", "--short", "HEAD")}


def _discover_shots(round_dir: Path, scenarios: list[Scenario]) -> dict[str, list[str]]:
    d, by_id = round_dir / "screenshots", {}
    if not d.is_dir():
        return by_id
    lookup = {s.id.lower(): s.id for s in scenarios}
    for p in sorted(d.iterdir()):
        if not p.is_file() or p.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp"):
            continue
        stem = p.stem.lower()
        for pref, sid in lookup.items():
            if stem == pref or stem.startswith(pref + "-") or stem.startswith(pref + "_"):
                by_id.setdefault(sid, []).append("screenshots/" + p.name)
                break
    return by_id


def _rollup(vs: list[str], default: str = "未执行") -> str:
    if "未通过" in vs:
        return "未通过"
    if "带瑕疵" in vs:
        return "带瑕疵"
    if vs and all(v == "通过" for v in vs):
        return "通过"
    if any(v == "通过" for v in vs):
        return "带瑕疵"
    return default


def _combine_verdict(vs: list[str], has_samples: bool, status: str, layers: tuple[str, ...]) -> str:
    if not has_samples or status == "deferred":
        return "缺样本"
    if len(vs) == 4 and vs[2] == "未执行" and vs[3] == "未执行" and "未通过" not in vs[:2]:
        return "未执行"
    active = [v for v in vs if v != "未执行"]
    if not active:
        return "未执行"
    if "未通过" in active:
        return "未通过"
    if "带瑕疵" in active:
        return "带瑕疵"
    decl = [v for lyr, v in zip(("L0", "L1", "L2", "L3"), vs) if lyr in layers]
    if decl and all(v == "通过" for v in decl):
        return "通过"
    return "未执行" if all(v == "未执行" for v in vs[1:]) else "带瑕疵"


def _extract_l1(sc: Scenario, l1: dict[str, Any]) -> tuple[str, list[dict[str, str]], list[dict[str, str]]]:
    issues: list[dict[str, str]] = []
    node = (l1.get("by_scenario") or {}).get(sc.id) or {}
    suites = node.get("suites") if node.get("suites") is not None else (l1.get("suites") or [])
    if not suites:
        return ("缺样本" if not sc.has_samples or sc.status == "deferred" else _norm_v(node.get("verdict"), "未执行")), [], issues
    rows, vs = [], []
    for s in suites:
        if not isinstance(s, dict):
            continue
        t, f, sk = int(s.get("tests") or 0), int(s.get("failures") or 0), int(s.get("skipped") or 0)
        inf = "未通过" if f > 0 else ("带瑕疵" if sk > 0 else ("通过" if t > 0 else "未执行"))
        v = _norm_v(s.get("verdict"), inf)
        vs.append(v)
        met = str(s.get("metrics") or f"用例 {t} · 失败 {f} · 跳过 {sk}")
        rows.append({"name": str(s.get("name") or "未命名套件"), "command": str(s.get("command") or "—"), "metrics": met, "duration": str(s.get("duration") or "—"), "verdict": v})
        if v == "未通过":
            issues.append({"scenario_id": sc.id, "phenomenon": f"L1 单测未通过：{s.get('name') or '套件'}", "layer": str(s.get("responsibility") or "L1 单元引擎"), "evidence": str(s.get("evidence") or met), "similar_scope": f"同分组 {sc.group}", "next_action": str(s.get("next_action") or "定位失败用例并在归属层修复后重跑 L1")})
    overall = "缺样本" if not sc.has_samples or sc.status == "deferred" else (_norm_v(node.get("verdict"), "未执行") if node.get("verdict") else _rollup(vs))
    return overall, rows, issues


def _extract_l2(sc: Scenario, l2: dict[str, Any], shots: list[str]) -> tuple[str, list[dict[str, str]], dict[str, Any], list[dict[str, str]]]:
    issues: list[dict[str, str]] = []
    node = (l2.get("by_scenario") or {}).get(sc.id) or {}
    driver = str(node.get("driver") or l2.get("driver") or "—")
    if not node:
        v = "缺样本" if (not sc.has_samples or sc.status == "deferred") else "未执行"
        return v, [], {"driver": driver, "sample_id": "—", "run_id": "—", "url": str(l2.get("url") or "—"), "screenshots": shots}, issues
    rows, vs = [], []
    for idx, a in enumerate(node.get("assertions") or [], 1):
        if not isinstance(a, dict):
            continue
        v, code, desc, ev = _norm_v(a.get("verdict"), "未执行"), str(a.get("code") or f"A{idx}"), str(a.get("desc") or "界面断言"), str(a.get("evidence") or "—")
        vs.append(v)
        rows.append({"code": code, "desc": desc, "verdict": v, "evidence": ev})
        if v == "未通过":
            issues.append({"scenario_id": sc.id, "phenomenon": f"L2 界面契约未通过：{code} {desc}", "layer": "L2 界面契约", "evidence": ev, "similar_scope": f"同分组 {sc.group}", "next_action": "用真实浏览器复现并修复前端或接口契约问题"})
    ce = int(node.get("console_error") if node.get("console_error") is not None else (node.get("console_errors") or 0))
    h5 = int(node.get("http_5xx") or 0)
    if ce > 0 or h5 > 0:
        issues.append({"scenario_id": sc.id, "phenomenon": f"L2 运行时异常（console_error={ce}, http_5xx={h5}）", "layer": "L2 界面契约", "evidence": f"driver={driver} url={node.get('url') or l2.get('url') or '—'}", "similar_scope": f"同分组 {sc.group}", "next_action": "排查控制台报错与服务端 5xx 日志"})
    overall = _norm_v(node.get("verdict"), "未执行") if node.get("verdict") else ("未通过" if ce > 0 or h5 > 0 else _rollup(vs))
    meta = {"driver": driver, "sample_id": str(node.get("sample_id") or "—"), "run_id": str(node.get("run_id") or "—"), "url": str(node.get("url") or l2.get("url") or "—"), "screenshots": list(dict.fromkeys(list(node.get("screenshots") or []) + shots))}
    return overall, rows, meta, issues


def _extract_l3(sc: Scenario, l3: dict[str, Any], sla: float, cli_sla: bool = False) -> tuple[dict[str, Any], list[dict[str, str]]]:
    issues: list[dict[str, str]] = []
    eff_sla = float(sla) if cli_sla else float(l3.get("sla_seconds") or sla or 300)
    runs = [r for r in (l3.get("runs") or []) if isinstance(r, dict) and (r.get("scenario_id") == sc.id or r.get("sample_id") in sc.all_samples)]
    rows, diffs, real_total, sev_cnt, crit_cnt = [], [], 0, 0, 0
    w_lvl, w_lbl, w_ratio = "", "", 0.0

    for r in runs:
        sid = str(r.get("sample_id") or "—")
        kind = str(r.get("kind") or ("正向样本" if sid in sc.positive_samples else "缺陷/专项样本"))
        rid, st = str(r.get("run_id") or "—"), str(r.get("status") or "—").strip()
        sec = _parse_sec(r.get("duration_s"))
        sec_s = "—" if sec is None else (str(int(sec)) if sec == int(sec) else f"{sec:.1f}")
        tot_c, diff_c, errs, raw_d = r.get("total_checks"), r.get("diff_count"), int(r.get("errors") or 0), r.get("diff_items") or []
        cnts = {"真实差异": 0, "正向修复": 0, "规则跳过": 0, "AI一致待复核": 0}
        for d in raw_d:
            if not isinstance(d, dict):
                continue
            it = {"sample_id": sid, "key": str(d.get("key") or "—"), "dimension": str(d.get("dimension") or d.get("dim") or ""), "expect": str(d.get("expect") or ""), "actual": str(d.get("actual") or ""), "category": str(d.get("category") or ""), "reason": str(d.get("reason") or "")}
            diffs.append(it)
            lbl, _, _ = _classify_diff(it["expect"], it["actual"], it["category"])
            cnts[lbl] = cnts.get(lbl, 0) + 1

        has_exp = tot_c is not None or diff_c is not None
        cm = f"预期 {tot_c if tot_c is not None else '—'} / 差异 {diff_c if diff_c is not None else len(raw_d)}" if has_exp else "无基线预期"
        flip = "有差异" if (diff_c or len(raw_d)) > 0 else ("0 翻转" if has_exp else "—")

        note, s_lvl, s_lbl = "", "", ""
        if sec is not None and eff_sla > 0 and sec > eff_sla:
            sla_s, ratio = (str(int(eff_sla)) if eff_sla == int(eff_sla) else f"{eff_sla:.1f}"), sec / eff_sla
            if sec >= 10 * eff_sla:
                s_lvl, s_lbl, crit_cnt = "critical", f"极速劣化({ratio:.1f}x SLA)", crit_cnt + 1
                note = f"；耗时 {sec_s}s > {sla_s}s · {s_lbl}"
                if w_lvl != "critical" or ratio > w_ratio:
                    w_lvl, w_lbl, w_ratio = s_lvl, s_lbl, ratio
            elif sec >= 3 * eff_sla:
                s_lvl, s_lbl, sev_cnt = "severe", f"严重超时({ratio:.1f}x SLA)", sev_cnt + 1
                note = f"；耗时 {sec_s}s > {sla_s}s · {s_lbl}"
                if w_lvl != "critical" and (w_lvl != "severe" or ratio > w_ratio):
                    w_lvl, w_lbl, w_ratio = s_lvl, s_lbl, ratio
            else:
                s_lvl, note = "over", f"；耗时 {sec_s}s > {sla_s}s"

        rd = cnts["真实差异"]
        real_total += rd
        bad_st = bool(st) and st != "—" and st.lower() not in ("done", "success", "passed", "ok", "completed")
        if bad_st or errs > 0:
            rs = ([f"流程终态异常（{st}）"] if bad_st else []) + ([f"异常调用 {errs} 次"] if errs > 0 else [])
            v, vr = "未通过", "；".join(rs) + note
        elif rd > 0:
            v, vr = "未通过", f"存在 {rd} 项真实差异{note}"
        elif (raw_d or diff_c == 0) and rd == 0:
            ns = [f"{k} {cnts[k]}" for k in ("正向修复", "规则跳过", "AI一致待复核") if cnts.get(k, 0) > 0]
            v, vr = "通过", f"0 真实差异{('（' + ' · '.join(ns) + '）') if ns else ''}{note}"
        else:
            v, vr = _norm_v(r.get("verdict"), "未执行"), str(r.get("verdict_reason") or "无差异明细数据") + note

        rows.append({"sample_id": sid, "kind": kind, "run_id": rid, "status": st, "seconds": sec_s, "check_match": cm, "flip": flip, "errors": errs, "verdict": v, "verdict_reason": vr, "slow_level": s_lvl, "slow_label": s_lbl})
        if v == "未通过":
            issues.append({"scenario_id": sc.id, "phenomenon": f"L3 端到端未通过：{sid}", "layer": str(r.get("responsibility") or "L3 业务逻辑"), "evidence": vr, "similar_scope": f"同分组 {sc.group}", "next_action": "先查原始日志与库表定责，在归属层单责修复"})

    if not sc.has_samples or sc.status == "deferred":
        lv = "缺样本"
    elif not rows:
        lv = "未执行"
    else:
        vs = [x["verdict"] for x in rows]
        lv = "未通过" if "未通过" in vs else ("带瑕疵" if "带瑕疵" in vs else ("通过" if "通过" in vs else "未执行"))
    return {"l3_verdict": lv, "rows": rows, "diff_items": diffs, "real_diff_total": real_total, "slow_severe_count": sev_cnt, "slow_critical_count": crit_cnt, "worst_slow_level": w_lvl, "worst_slow_label": w_lbl}, issues


CSS = """
*{box-sizing:border-box}html,body{margin:0;padding:0;background:#EEF2F6;color:#1A2B3C;font:12.5px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased}
a{color:#1E5094;text-decoration:none;font-weight:500}a:hover{color:#0F3568;text-decoration:underline}
code,.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11.5px;font-variant-numeric:tabular-nums;color:#1A2B3C;background:#EFF3F8;padding:1px 5px;border:1px solid #D8E2EC;border-radius:2px}
code.cmd{display:inline-block;white-space:nowrap;max-width:360px;overflow-x:auto;vertical-align:middle;background:#F5F7FA;padding:2px 6px}
.num{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}.nowrap{white-space:nowrap}.muted{color:#5C6F84;font-size:11.5px}
.lr-topbar{position:sticky;top:0;z-index:100;background:linear-gradient(180deg,#21436E 0%,#173255 100%);color:#FFF;border-bottom:2px solid #0F233D;padding:0 18px;min-height:46px;display:flex;align-items:center;justify-content:space-between;gap:14px}
.lr-topbar-left{display:flex;align-items:center;gap:10px;min-width:0;flex:1}
.lr-brand{font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;background:#0F233D;color:#9CC0E8;padding:2px 7px;border:1px solid #355C8C;white-space:nowrap}
.lr-title{margin:0;font-size:15.5px;font-weight:600;color:#FFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lr-badges,.lr-actions{display:inline-flex;align-items:center;gap:6px;flex-shrink:0}
.lr-btn{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border:1px solid #456D9E;background:#264B7A;color:#F0F5FA;font-size:11.5px;font-weight:500;white-space:nowrap;border-radius:2px}
.lr-btn:hover{background:#315D94;color:#FFF;text-decoration:none}.lr-btn.primary{background:#0E639C;border-color:#5FA8DC;color:#FFF}.lr-btn.primary:hover{background:#1277BA}
.hdr-badge{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;font-size:11.5px;font-weight:600;border:1px solid transparent;white-space:nowrap;border-radius:2px}
.hb-pass{background:#14532D;color:#DCFCE7;border-color:#4ADE80}.hb-fail{background:#7F1D1D;color:#FEE2E2;border-color:#F87171}.hb-warn{background:#78350F;color:#FEF3C7;border-color:#FBBF24}.hb-missing{background:#334155;color:#E2E8F0;border-color:#94A3B8}.hb-skip{background:#1E293B;color:#CBD5E1;border-color:#64748B}
.hdr-badge .sla-sq{width:6px;height:6px;background:currentColor;display:inline-block}
.lr-metabar{background:#E4ECF4;border-bottom:1px solid #B8CBE0;padding:6px 18px;font-size:11.5px;color:#2D4359;display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px}
.lr-metabar .meta-item{display:inline-flex;align-items:center;gap:4px}.lr-metabar .meta-k{color:#52677E;font-weight:600}.lr-metabar code{background:#FFF;border-color:#C5D4E4;padding:0 5px;font-size:11px}
.lr-shell{display:flex;min-height:calc(100vh - 80px);width:100%}
.lr-nav{width:226px;flex-shrink:0;background:#F7F9FC;border-right:1px solid #C2D0DF;padding:12px 10px 28px;position:sticky;top:46px;height:calc(100vh - 46px);overflow-y:auto}
.lr-nav-title{font-size:11px;font-weight:700;color:#4A607A;text-transform:uppercase;letter-spacing:.04em;padding:4px 8px 6px;border-bottom:1px solid #D3DFEC;margin-bottom:6px}
.lr-nav a{display:block;padding:5px 8px;font-size:12px;color:#243B53;border-radius:2px;border-left:2px solid transparent;margin-bottom:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lr-nav a:hover{background:#E6EFF8;color:#1B365D;border-left-color:#2B547E;text-decoration:none}.lr-nav a.sub{padding-left:20px;font-size:11.5px;color:#486581}.lr-nav-sep{height:1px;background:#D8E2EC;margin:10px 4px}
.lr-main{flex:1;min-width:0;max-width:1620px;padding:14px 18px 44px}
.lr-panel{background:#FFF;border:1px solid #BFCDE0;margin-bottom:14px}
.lr-panel-head{background:#DCE6F2;border-bottom:1px solid #B5C7DC;padding:7px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.lr-panel-head h2{margin:0;font-size:13.5px;font-weight:700;color:#163254;display:flex;align-items:center;gap:6px}.lr-panel-body{padding:12px}.lr-panel-body.tight{padding:0}
table.lr-kv{width:100%;border-collapse:collapse;font-size:12px}table.lr-kv th,table.lr-kv td{padding:6px 10px;border:1px solid #D3DFEC;vertical-align:middle;text-align:left}
table.lr-kv th{background:#EDF2F8;color:#334E68;font-weight:600;width:14%;white-space:nowrap}table.lr-kv td{background:#FFF;color:#102A43;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-variant-numeric:tabular-nums}
.health-wrap{padding:10px 12px;background:#F8FAFD;border-top:1px solid #D3DFEC}.health-bar{display:flex;width:100%;height:10px;background:#DCE4EE;border:1px solid #BCC9D8;overflow:hidden}
.seg-pass{background:#1E7E34}.seg-fail{background:#C62828}.seg-warn{background:#D97706}.seg-missing{background:#94A3B8}.seg-skip{background:#64748B}
.health-legend{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:7px;font-size:11.5px;color:#334E68;font-variant-numeric:tabular-nums}.legend-item{display:inline-flex;align-items:center;gap:5px}.swatch{width:9px;height:9px;display:inline-block;border:1px solid rgba(0,0,0,.12)}
.blocker-box{border:1px solid #E5A4A4;border-left:4px solid #C62828;background:#FFF8F8;padding:10px 14px;margin-bottom:14px}.blocker-box.clean{border-color:#A7D7B5;border-left-color:#1E7E34;background:#F5FBF7}
.blocker-title{font-size:13px;font-weight:700;color:#163254;margin:0 0 6px}.blocker-list{margin:0;padding-left:18px;font-size:12px;color:#243B53}.blocker-list li{margin:3px 0}
.lr-chart-row{display:grid;grid-template-columns:1.35fr 1fr;gap:14px;margin-bottom:14px}.lr-chart-row .lr-panel{margin-bottom:0}.svg-box{width:100%;overflow-x:auto}.svg-box svg{display:block;width:100%;height:auto}
.toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 12px;background:#F4F7FB;border-bottom:1px solid #C8D6E5}.filter-group{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.f-btn{padding:3px 10px;border:1px solid #B5C6D8;background:#FFF;color:#243B53;font-size:11.5px;cursor:pointer;border-radius:2px}.f-btn:hover{background:#EBF2FA}.f-btn.active{background:#1B365D;color:#FFF;border-color:#1B365D}
.toolbar select,.toolbar input{height:26px;padding:0 8px;border:1px solid #B5C6D8;background:#FFF;color:#1A2B3C;font-size:11.5px;border-radius:2px}
.table-wrap{width:100%;overflow-x:auto}table.lr-grid{width:100%;border-collapse:collapse;font-size:12px}table.lr-grid th,table.lr-grid td{padding:6px 9px;border:1px solid #D3DFEC;text-align:left;vertical-align:middle}
table.lr-grid th.num,table.lr-grid td.num{text-align:right}table.lr-grid thead th{background:#E4ECF5;color:#163254;font-size:11.5px;font-weight:700;border-top:2px solid #2B547E;border-bottom:1px solid #A9BCD2;white-space:nowrap}
table.lr-grid tbody tr:nth-child(even) td{background:#F9FBFD}table.lr-grid tbody tr:hover td{background:#EAF2FB}
table.lr-grid tr.group-row td{background:#EDF3FA!important;color:#163254;font-weight:700;font-size:12px;border-top:1px solid #A9BCD2;border-bottom:1px solid #B8C9DC;padding:6px 10px}
.sla-tag{display:inline-flex;align-items:center;gap:5px;padding:1px 7px;font-size:11.5px;font-weight:600;white-space:nowrap;border:1px solid transparent;border-radius:2px}.sla-sq{width:6px;height:6px;display:inline-block;flex-shrink:0}
.sla-pass{background:#E6F4EA;color:#137333;border-color:#9AD3AA}.sla-pass .sla-sq{background:#137333}.sla-fail{background:#FCE8E6;color:#C5221F;border-color:#F1A49E}.sla-fail .sla-sq{background:#C5221F}
.sla-warn{background:#FEF7E0;color:#B06000;border-color:#F5CF76}.sla-warn .sla-sq{background:#D97706}.sla-missing,.sla-skip{background:#F1F3F5;color:#52606D;border-color:#CBD2D9}.sla-missing .sla-sq{background:#9AA5B1}.sla-skip .sla-sq{background:#7B8794}
.sla-info{background:#E8F1FA;color:#1B4F8A;border-color:#9CC0E8}.sla-info .sla-sq{background:#1E5094}
.lr-subhead{background:#F0F5FA;border-top:1px solid #B5C7DC;border-bottom:1px solid #C8D6E5;padding:7px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.lr-subhead h3{margin:0;font-size:12.5px;font-weight:700;color:#163254}.diff-summary{font-size:11.5px;color:#334E68;font-variant-numeric:tabular-nums}.diff-summary .cnt-real{color:#C5221F;font-weight:700}.diff-text{word-break:break-word;overflow-wrap:anywhere}
.pip-row{display:inline-flex;align-items:center;gap:8px;white-space:nowrap}.pip{display:inline-flex;align-items:center;gap:3px;font-size:11.5px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace}.pip-lbl{color:#52677E;font-size:11px}
.pip-pass .pip-dot{color:#1E7E34}.pip-fail .pip-dot{color:#C62828}.pip-warn .pip-dot{color:#D97706}.pip-missing .pip-dot{color:#94A3B8}.pip-skip .pip-dot{color:#7B8794}
.ledger-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.ledger-cell{border:1px solid #C8D6E5;padding:9px 12px;background:#F9FBFD}.ledger-cell h3{margin:0 0 6px;font-size:11.5px;font-weight:700;color:#1B365D;border-bottom:1px solid #DCE5F0;padding-bottom:4px}
.shots{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin-top:12px}.shot-card{border:1px solid #BFCDE0;padding:6px;background:#F7F9FC;cursor:pointer}.shot-card:hover{border-color:#1B365D}
.shot-card img{width:100%;height:140px;object-fit:cover;display:block;border:1px solid #D3DFEC}.shot-card .cap{font-size:11px;color:#334E68;margin-top:5px;word-break:break-all;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace}
.modal{display:none;position:fixed;inset:0;background:rgba(15,23,42,.84);align-items:center;justify-content:center;z-index:9999;padding:24px}.modal.open{display:flex}.modal img{max-width:95vw;max-height:90vh;background:#FFF;border:1px solid #CBD5E1}
@media (max-width:1080px){.lr-shell{flex-direction:column}.lr-nav{width:100%;height:auto;position:static;border-right:none;border-bottom:1px solid #C2D0DF;display:flex;flex-wrap:wrap;gap:4px;padding:8px 12px}.lr-nav-title,.lr-nav-sep{display:none}.lr-chart-row{grid-template-columns:1fr}.ledger-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media print{.lr-nav,.lr-actions,.toolbar{display:none!important}.lr-topbar{position:static;background:#1B365D!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{background:#FFF}.lr-main{max-width:100%;padding:8px 0}}
"""


def _page_shell(title: str, brand: str, heading: str, badges: str, actions: str, meta: list[tuple[str, str]], nav_title: str, nav_html: str, body: str, extra_html: str = "", extra_js: str = "") -> str:
    meta_html = "".join(f'<span class="meta-item"><span class="meta-k">{_e(k)}：</span>{v}</span>' for k, v in meta)
    js_tag = f"<script>{extra_js}</script>" if extra_js else ""
    return (
        f'<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8" /><title>{_e(title)}</title><style>{CSS}</style></head><body>'
        f'<header class="lr-topbar"><div class="lr-topbar-left"><span class="lr-brand">{_e(brand)}</span><h1 class="lr-title">{_e(heading)}</h1><div class="lr-badges">{badges}</div></div><div class="lr-actions">{actions}</div></header>'
        f'<div class="lr-metabar">{meta_html}</div>'
        f'<div class="lr-shell"><aside class="lr-nav" aria-label="报告目录"><div class="lr-nav-title">{_e(nav_title)}</div>{nav_html}</aside><main class="lr-main">{body}</main></div>'
        f'{extra_html}{js_tag}</body></html>'
    )


def _health_bar(counts: dict[str, int], total: int, suffix: str = "") -> str:
    tot = max(1, total)
    segs, legs = [], []
    for lbl, cls, col in SEG_SPECS:
        c = counts.get(lbl, 0)
        pct = 100.0 * c / tot
        if c > 0:
            segs.append(f'<div class="{cls}" style="width:{pct:.2f}%" title="{_e(lbl)} {c} {suffix or "项"} ({pct:.1f}%)"></div>')
        tail = f" {suffix}" if suffix else f"（{pct:.0f}%）"
        legs.append(f'<span class="legend-item"><i class="swatch" style="background:{col}"></i>{_e(lbl)} <strong>{c}</strong>{tail}</span>')
    return f'<div class="health-wrap"><div class="health-bar">{"".join(segs)}</div><div class="health-legend">{"".join(legs)}</div></div>'


def _svg_group_stacked(group_order: list[str], by_group: dict[str, list[dict[str, Any]]]) -> str:
    rows = [(g, *(sum(1 for x in items if x["overall"] == v) for v in VERDICTS)) for g in group_order if (items := by_group.get(g))]
    if not rows:
        return '<div class="muted">暂无场景分组数据。</div>'
    max_t = max(sum(r[1:]) for r in rows) or 1
    rh, pt, pl, pr, pb, cw = 26, 14, 124, 56, 24, 420
    w, h = pl + cw + pr, pt + len(rows) * rh + pb
    p = [f'<svg viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="各业务分组状态分布图"><rect x="{pl}" y="{pt-4}" width="{cw}" height="{len(rows)*rh+4}" fill="#FAFCFE" stroke="#D3DFEC"/>']
    for tk in range(0, max_t + 1, max(1, (max_t + 4) // 5)):
        x = pl + cw * tk / max_t
        p.append(f'<line x1="{x:.1f}" y1="{pt-4}" x2="{x:.1f}" y2="{pt+len(rows)*rh}" stroke="#E2EAF2"/><text x="{x:.1f}" y="{h-6}" text-anchor="middle" font-size="10" fill="#52677E" font-family="monospace">{tk}</text>')
    for i, r in enumerate(rows):
        y, cx = pt + i * rh + 4, float(pl)
        p.append(f'<text x="{pl-8}" y="{y+12}" text-anchor="end" font-size="11" fill="#1A2B3C" font-weight="500">{_e(r[0])}</text>')
        for val, (lbl, _, col) in zip(r[1:], SEG_SPECS):
            if val <= 0:
                continue
            bw = cw * val / max_t
            p.append(f'<rect x="{cx:.1f}" y="{y}" width="{bw:.1f}" height="14" fill="{col}"><title>{_e(r[0])} · {lbl}：{val}</title></rect>')
            if bw >= 18:
                p.append(f'<text x="{cx+bw/2:.1f}" y="{y+11}" text-anchor="middle" font-size="10" fill="#FFF" font-weight="600" font-family="monospace">{val}</text>')
            cx += bw
        p.append(f'<text x="{cx+6:.1f}" y="{y+11}" font-size="10.5" fill="#334E68" font-family="monospace">{sum(r[1:])} 项</text>')
    return '<div class="svg-box">' + "".join(p) + "</svg></div>"


def _svg_layer_bars(counts: dict[str, int]) -> str:
    items = list(counts.items()) or [("无异常", 0)]
    mv, rh, pt, pl, pr, pb, cw = max([c for _, c in items] + [1]), 26, 14, 108, 44, 24, 270
    w, h = pl + cw + pr, pt + len(items) * rh + pb
    p = [f'<svg viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="责任层归因分布图"><rect x="{pl}" y="{pt-4}" width="{cw}" height="{len(items)*rh+4}" fill="#FAFCFE" stroke="#D3DFEC"/>']
    for i, (lyr, c) in enumerate(items):
        y, bw = pt + i * rh + 4, (cw * c / mv) if c > 0 else 0
        p.append(f'<text x="{pl-8}" y="{y+12}" text-anchor="end" font-size="11" fill="#1A2B3C">{_e(lyr)}</text>')
        if bw > 0:
            p.append(f'<rect x="{pl}" y="{y}" width="{bw:.1f}" height="14" fill="#C62828"/>')
        p.append(f'<text x="{pl+bw+6:.1f}" y="{y+11}" font-size="10.5" fill="#334E68" font-family="monospace">{c}</text>')
    return '<div class="svg-box">' + "".join(p) + "</svg></div>"


def _svg_round_trend(rounds: list[dict[str, Any]]) -> str:
    ordered = list(reversed(rounds))[:10]
    if not ordered:
        return '<div class="muted">暂无历史轮次数据。</div>'
    mb, pt, pl, pr, pb, cw, ch = max([int(r["l0_blocking"] or 0) for r in ordered] + [1]), 20, 46, 24, 34, 580, 120
    w, h, slot = pl + cw + pr, pt + ch + pb, cw / max(1, len(ordered))
    bw = min(44.0, slot * 0.48)
    p = [f'<svg viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="多轮次 L0 阻断收敛趋势图"><rect x="{pl}" y="{pt}" width="{cw}" height="{ch}" fill="#FAFCFE" stroke="#D3DFEC"/>']
    for g in range(5):
        gy, val = pt + ch * g / 4.0, int(round(mb * (4 - g) / 4.0))
        p.append(f'<line x1="{pl}" y1="{gy:.1f}" x2="{pl+cw}" y2="{gy:.1f}" stroke="#E4ECF4"/><text x="{pl-6}" y="{gy+3:.1f}" text-anchor="end" font-size="10" fill="#52677E" font-family="monospace">{val}</text>')
    for i, r in enumerate(ordered):
        blk, cx = int(r["l0_blocking"] or 0), pl + slot * (i + 0.5)
        bh, col = (ch * blk / mb) if blk > 0 else 2.0, ("#C62828" if blk > 0 else "#1E7E34")
        by = pt + ch - bh
        p.append(f'<rect x="{cx-bw/2:.1f}" y="{by:.1f}" width="{bw:.1f}" height="{bh:.1f}" fill="{col}"/><text x="{cx:.1f}" y="{max(pt-4,by-4):.1f}" text-anchor="middle" font-size="10.5" fill="{col}" font-weight="700" font-family="monospace">{blk}</text><text x="{cx:.1f}" y="{h-10}" text-anchor="middle" font-size="10" fill="#243B53" font-family="monospace">{_e(r["round_name"])}</text>')
    return '<div class="svg-box">' + "".join(p) + "</svg></div>"


def _fmt_num(val: Any, digits: int = 2) -> str:
    n = _parse_sec(val)
    if n is None:
        return "—"
    return str(int(n)) if n == int(n) else f"{n:.{digits}f}".rstrip("0").rstrip(".")


def _fmt_pct(val: Any) -> str:
    if val is None or val == "":
        return "—"
    if isinstance(val, str) and val.strip().endswith("%"):
        return val.strip()
    n = _parse_sec(val)
    return "—" if n is None else f"{n:.2f}%"


def _svg_perf_breakdown(items: list[dict[str, Any]], eff_sla: float) -> str:
    if not items:
        return '<div class="muted">本轮未提供事务/节点耗时拆解数据。</div>'
    mv = max([max(it["avg_s"] or 0.0, it["p95_s"] or 0.0) for it in items] + [1.0])
    rh, pt, pl, pr, pb, cw = 28, 16, 136, 118, 24, 380
    w, h = pl + cw + pr, pt + len(items) * rh + pb
    p = [f'<svg viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="事务节点耗时拆解图"><rect x="{pl}" y="{pt-4}" width="{cw}" height="{len(items)*rh+4}" fill="#FAFCFE" stroke="#D3DFEC"/>']
    for g in range(5):
        x, val = pl + cw * g / 4.0, mv * g / 4.0
        p.append(f'<line x1="{x:.1f}" y1="{pt-4}" x2="{x:.1f}" y2="{pt+len(items)*rh}" stroke="#E2EAF2"/><text x="{x:.1f}" y="{h-6}" text-anchor="middle" font-size="10" fill="#52677E" font-family="monospace">{_fmt_num(val, 1)}s</text>')
    if eff_sla > 0 and eff_sla <= mv:
        sx = pl + cw * eff_sla / mv
        p.append(f'<line x1="{sx:.1f}" y1="{pt-4}" x2="{sx:.1f}" y2="{pt+len(items)*rh}" stroke="#C62828" stroke-dasharray="3,2"/><text x="{sx:.1f}" y="{pt-6}" text-anchor="middle" font-size="9.5" fill="#C62828" font-weight="700" font-family="monospace">SLA {_fmt_num(eff_sla, 0)}s</text>')
    for i, it in enumerate(items):
        y = pt + i * rh + 5
        avg = it["avg_s"] or 0.0
        bw = (cw * avg / mv) if avg > 0 else 0.0
        col = "#C62828" if it["is_bottleneck"] else "#2B547E"
        p.append(f'<text x="{pl-8}" y="{y+12}" text-anchor="end" font-size="11" fill="{"#C62828" if it["is_bottleneck"] else "#1A2B3C"}" font-weight="{"700" if it["is_bottleneck"] else "500"}">{_e(it["name"])}</text>')
        if bw > 0:
            p.append(f'<rect x="{pl}" y="{y}" width="{bw:.1f}" height="14" fill="{col}"><title>{_e(it["name"])} · 均值 {_fmt_num(avg, 2)}s · 占比 {it["share_pct"]:.1f}%</title></rect>')
        if it["p95_s"] is not None and it["p95_s"] > 0:
            px = pl + cw * min(it["p95_s"], mv) / mv
            p.append(f'<line x1="{px:.1f}" y1="{y-2}" x2="{px:.1f}" y2="{y+16}" stroke="#0F233D" stroke-width="1.5"/>')
        p.append(f'<text x="{pl+bw+6:.1f}" y="{y+11}" font-size="10.5" fill="{col}" font-weight="{"700" if it["is_bottleneck"] else "400"}" font-family="monospace">{_fmt_num(avg, 1)}s ({it["share_pct"]:.1f}%)</text>')
    return '<div class="svg-box">' + "".join(p) + "</svg></div>"


def _evaluate_round(round_dir: Path, project: str, sla: float, scenarios: list[Scenario], git: dict[str, str], cli_sla: bool = False) -> dict[str, Any]:
    l0, l1, l2, l3, perf = (_load_json(round_dir / f"{n}-results.json") for n in ("l0", "l1", "l2", "l3", "perf"))
    shots_by_id = _discover_shots(round_dir, scenarios)
    gen_at = next((d.get("generated_at") for d in (l3, l2, l1, l0, perf) if d.get("generated_at")), "")
    if not gen_at and (round_dir / "summary.html").is_file():
        gen_at = datetime.datetime.fromtimestamp((round_dir / "summary.html").stat().st_mtime).strftime("%Y-%m-%d %H:%M:%S")
    gen_at = gen_at or _now()

    records, payloads, all_attrs = [], [], []
    slow_sev, slow_crit, l3_real_diff, l0_find_blk = 0, 0, 0, 0

    for idx, sc in enumerate(scenarios):
        l0_info = (l0.get("by_scenario") or {}).get(sc.id) or {}
        l0_v = _norm_v(l0_info.get("verdict"), "缺样本" if (not sc.has_samples or sc.status == "deferred") else "未执行")
        l1_v, l1_rows, l1_iss = _extract_l1(sc, l1)
        l2_v, l2_rows, l2_meta, l2_iss = _extract_l2(sc, l2, shots_by_id.get(sc.id, []))
        l3_data, l3_iss = _extract_l3(sc, l3, sla, cli_sla)
        l3_v = l3_data["l3_verdict"]
        slow_sev += int(l3_data["slow_severe_count"])
        slow_crit += int(l3_data["slow_critical_count"])
        l3_real_diff += int(l3_data["real_diff_total"])

        overall = _combine_verdict([l0_v, l1_v, l2_v, l3_v], sc.has_samples, sc.status, sc.layers)
        attrs = []
        for f in l0_info.get("findings") or []:
            if not isinstance(f, dict):
                continue
            sev = str(f.get("severity") or "warning")
            l0_find_blk += int(sev == "blocking")
            attrs.append({"scenario_id": sc.id, "phenomenon": f"{'L0 配置阻断' if sev == 'blocking' else 'L0 告警'}：{f.get('target') or sc.id}", "layer": str(f.get("responsibility") or "L0 配置"), "evidence": f"[{f.get('rule_id') or 'L0'}] {f.get('message') or ''}", "similar_scope": f"同分组 {sc.group}", "next_action": str(f.get("next_action") or "修复配置或样本后重跑 L0")})
        attrs.extend(l1_iss + l2_iss + l3_iss)
        all_attrs.extend(attrs)
        payloads.append({"idx": idx, "sc": sc, "overall": overall, "l0_info": l0_info, "l1_rows": l1_rows, "l2_verdict": l2_v, "l2_rows": l2_rows, "l2_meta": l2_meta, "l3_data": l3_data, "attrs": attrs})
        records.append({"id": sc.id, "group": sc.group, "name": sc.name, "status": sc.status, "filename": sc.filename, "l0": l0_v, "l1": l1_v, "l2": l2_v, "l3": l3_v, "overall": overall, "slow_level": l3_data["worst_slow_level"], "slow_label": l3_data["worst_slow_label"]})

    counts = {v: sum(1 for r in records if r["overall"] == v) for v in VERDICTS}
    func_v = "未通过" if counts["未通过"] else ("带瑕疵" if counts["带瑕疵"] else ("通过" if records and counts["通过"] == len(records) else ("带瑕疵" if counts["通过"] else "未执行")))
    perf_items = perf.get("stages") or perf.get("modes") or []
    perf_v = _norm_v(perf.get("verdict"), "未执行") if perf.get("verdict") else (_rollup([_norm_v(m.get("verdict"), "未执行") for m in perf_items if isinstance(m, dict)]) if perf_items else "未执行")
    perf_sla = float(sla) if cli_sla else float(perf.get("sla_seconds") or sla or 300)
    missing = sum(1 for s in scenarios if not s.has_samples or s.status == "deferred")

    l0_blk = max(int(l0.get("blocking_count") or 0), l0_find_blk)
    l1_fail = sum(1 for r in records if r["l1"] == "未通过") or sum(1 for s in (l1.get("suites") or []) if isinstance(s, dict) and (int(s.get("failures") or 0) > 0 or _norm_v(s.get("verdict"), "") == "未通过"))
    l2_fail = sum(1 for r in records if r["l2"] == "未通过") or (1 if l2 and not (l2.get("by_scenario") or {}) and _norm_v(l2.get("verdict"), "") == "未通过" else 0)

    return {
        "project": project, "round_name": round_dir.name, "generated_at": gen_at, "git_meta": git,
        "l0": l0, "l1": l1, "l2": l2, "l3": l3, "perf": perf, "perf_sla": perf_sla, "records": records, "payloads": payloads,
        "all_attributions": all_attrs, "func_verdict": func_v, "perf_verdict": perf_v,
        "l0_blocking": l0.get("blocking_count"), "with_samples": len(scenarios) - missing, "missing_samples": missing,
        "slow_severe": slow_sev, "slow_critical": slow_crit, "slow_total": slow_sev + slow_crit,
        "gate_counts": {"l0_blocking": l0_blk, "l1_failed": l1_fail, "l2_failed": l2_fail, "l3_real_diff": l3_real_diff},
    }


def _render_summary(rd: dict[str, Any]) -> str:
    records, l0, perf, all_attrs, git = rd["records"], rd["l0"], rd["perf"], rd["all_attributions"], rd["git_meta"]
    counts = {v: sum(1 for r in records if r["overall"] == v) for v in VERDICTS}

    blockers = [a for a in all_attrs if any(k in a["phenomenon"] for k in ("阻断", "未通过", "异常"))]
    if not blockers:
        blk_html = '<div class="blocker-box clean"><div class="blocker-title">关键阻断摘要：当前 0 项硬阻断</div><div class="muted">L0–L3 均未检出阻断级异常。</div></div>'
    else:
        li = "".join(f'<li><strong>[{_e(b["layer"])}]</strong> <code>{_e(b["scenario_id"])}</code> {_e(b["phenomenon"])}：{_e(b["evidence"])}</li>' for b in blockers[:12])
        blk_html = f'<div class="blocker-box"><div class="blocker-title">关键阻断摘要（共 {len(blockers)} 项待处置阻断）</div><ul class="blocker-list">{li}</ul></div>'

    group_order, by_group = [], {}
    for rec in records:
        if rec["group"] not in by_group:
            group_order.append(rec["group"])
            by_group[rec["group"]] = []
        by_group[rec["group"]].append(rec)

    grouped_rows, nav_groups = [], []
    for idx, grp in enumerate(group_order, 1):
        items = by_group[grp]
        gc = {v: sum(1 for x in items if x["overall"] == v) for v in VERDICTS}
        nav_groups.append(f'<a class="sub" href="#grp-{idx}">{_e(grp)}（{len(items)}）</a>')
        grouped_rows.append(
            f'<tr id="grp-{idx}" class="group-row" data-group-header="{_e(grp)}"><td colspan="5">{_e(grp)} &nbsp;·&nbsp; '
            f'<span class="muted">共 {len(items)} 场景（通过 {gc["通过"]} / 未通过 {gc["未通过"]} / 带瑕疵 {gc["带瑕疵"]} / 缺样本 {gc["缺样本"]} / 未执行 {gc["未执行"]}）</span></td></tr>'
        )
        for rec in items:
            mat = '<div class="pip-row">' + "".join(_pip(k.upper(), rec[k]) for k in ("l0", "l1", "l2", "l3")) + "</div>"
            sb = f' {_tag(rec["slow_label"], "fail" if rec["slow_level"] == "critical" else "warn")}' if rec["slow_label"] else ""
            grouped_rows.append(
                f'<tr data-group="{_e(rec["group"])}" data-verdict="{_e(rec["overall"])}"><td class="nowrap"><code>{_e(rec["id"])}</code></td>'
                f'<td>{_e(rec["name"])}</td><td class="nowrap">{mat}</td><td class="nowrap">{_tag(rec["overall"])}{sb}</td>'
                f'<td class="nowrap" style="text-align:right"><a href="{_e(rec["filename"])}">查看详情 →</a></td></tr>'
            )

    layer_cnts: dict[str, int] = {}
    for a in all_attrs:
        layer_cnts[a["layer"] or "未分类"] = layer_cnts.get(a["layer"] or "未分类", 0) + 1
    attr_rows = "".join(
        f'<tr><td class="num">{i}</td><td class="nowrap"><code>{_e(a["scenario_id"])}</code></td><td class="diff-text">{_e(a["phenomenon"])}</td>'
        f'<td class="nowrap"><strong>{_e(a["layer"])}</strong></td><td class="diff-text">{_e(a["evidence"])}</td><td class="diff-text">{_e(a["next_action"])}</td></tr>'
        for i, a in enumerate(all_attrs, 1)
    ) or '<tr><td colspan="6" class="muted">暂无未通过或待裁决项。</td></tr>'

    modes = perf.get("stages") or perf.get("modes") or []
    perf_cells = "".join(
        f'<div class="ledger-cell"><h3>{_e(m.get("label") or m.get("stage") or m.get("mode") or "压测")}</h3><div>{_tag(m.get("verdict"))}</div>'
        f'<div class="num" style="text-align:left;margin-top:6px">P50 {_e(_fmt_num(m.get("p50_s")))}s · P95 {_e(_fmt_num(m.get("p95_s")))}s · {_e(m.get("samples") if m.get("samples") is not None else m.get("total_runs", 0))} 次</div></div>'
        for m in modes[:4]
    ) or f'<div class="ledger-cell"><h3>性能测试（可选）</h3><div>{_tag("未执行")}</div><div class="muted" style="margin-top:6px">本轮未提供 perf-results.json</div></div>'

    st, sc_cnt, ss_cnt = rd["slow_total"], rd["slow_critical"], rd["slow_severe"]
    slow_badge = _hdr_badge("慢单告警", str(st), "fail" if sc_cnt else "warn") if st else ""
    slow_cell = f'{_tag(f"{st} 项", "fail" if sc_cnt else "warn")} <span class="muted">（极速劣化 {sc_cnt} / 严重超时 {ss_cnt}）</span>' if st else "0 项"

    nav = (
        f'<a href="#sec-stats">统计摘要（Statistics）</a><a href="#sec-charts">分布图表（Graphs）</a>'
        f'<a href="#sec-scenarios">1. 测试场景总览（{len(records)} 项）</a>{"".join(nav_groups)}'
        f'<a href="#sec-perf">2. 性能测试摘要</a><a class="sub" href="perf-report.html">打开完整性能报告 perf-report.html →</a><a href="#sec-attr">3. 责任层归因明细</a><div class="lr-nav-sep"></div><a href="../index.html">↩ 测试验收总索引</a>'
    )
    group_opts = "".join(f'<option value="{_e(g)}">{_e(g)}</option>' for g in group_order)
    body = f"""{blk_html}
<section id="sec-stats" class="lr-panel"><div class="lr-panel-head"><h2>Statistics Summary · 验收统计摘要</h2><span class="muted">受控结论口径：通过 / 未通过 / 带瑕疵 / 缺样本 / 未执行</span></div>
<div class="lr-panel-body tight"><table class="lr-kv"><tbody>
<tr><th>功能总结论</th><td>{_tag(rd["func_verdict"])}</td><th>性能总结论</th><td>{_tag(rd["perf_verdict"])}</td><th>慢单告警</th><td>{slow_cell}</td></tr>
<tr><th>场景总数</th><td>{len(records)} 项（通过 {counts["通过"]} / 未通过 {counts["未通过"]}）</td><th>带瑕疵 / 缺样本 / 未执行</th><td>{counts["带瑕疵"]} / {counts["缺样本"]} / {counts["未执行"]}</td><th>L0 体检</th><td>项数 {_e(l0.get("total_checks","未执行"))}（阻断 {_e(l0.get("blocking_count","—"))} / 告警 {_e(l0.get("warning_count","—"))}）</td></tr>
</tbody></table>{_health_bar(counts, len(records))}</div></section>
<section id="sec-charts" class="lr-chart-row">
<div class="lr-panel"><div class="lr-panel-head"><h2>业务分组状态分布</h2><span class="muted">共 {len(records)} 项场景</span></div><div class="lr-panel-body">{_svg_group_stacked(group_order, by_group)}</div></div>
<div class="lr-panel"><div class="lr-panel-head"><h2>问题责任层分布</h2><span class="muted">共 {len(all_attrs)} 项</span></div><div class="lr-panel-body">{_svg_layer_bars(layer_cnts)}</div></div>
</section>
<section id="sec-scenarios" class="lr-panel"><div class="lr-panel-head"><h2>1. 独立测试场景总览（按业务分组）</h2><span id="f-count" class="muted">显示 {len(records)} / {len(records)} 项</span></div>
<div class="toolbar"><div class="filter-group"><select id="f-group" aria-label="按业务分组筛选"><option value="">全部业务分组</option>{group_opts}</select>
<button type="button" class="f-btn active" data-vfilter="__EXECUTED__">仅看已执行</button><button type="button" class="f-btn" data-vfilter="">全部</button>
<button type="button" class="f-btn" data-vfilter="未通过">仅看未通过</button><button type="button" class="f-btn" data-vfilter="带瑕疵">仅看带瑕疵</button><button type="button" class="f-btn" data-vfilter="缺样本">仅缺样本</button></div>
<input id="f-kw" type="text" placeholder="按编号或场景名称筛选…" /></div>
<div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="nowrap">编号</th><th>独立测试场景名称</th><th class="nowrap">层级指示（L0 · L1 · L2 · L3）</th><th class="nowrap">SLA / 最终结论</th><th class="nowrap" style="text-align:right">详情</th></tr></thead><tbody id="ts-tbody">{"".join(grouped_rows)}</tbody></table></div></section>
<section id="sec-perf" class="lr-panel"><div class="lr-panel-head"><h2>2. 性能测试结论摘要</h2><a href="perf-report.html">打开完整性能报告 perf-report.html →</a></div><div class="lr-panel-body"><div class="ledger-grid">{perf_cells}</div></div></section>
<section id="sec-attr" class="lr-panel"><div class="lr-panel-head"><h2>3. 未通过项与待裁决明细表（按责任层归因）</h2><span class="muted">责任层分布：{_e(" · ".join(f"{k} {v}" for k, v in layer_cnts.items()) or "0 项")}</span></div>
<div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="num">序号</th><th class="nowrap">场景编号</th><th>现象描述</th><th class="nowrap">责任层</th><th>证据来源</th><th>下一步整改/裁决动作</th></tr></thead><tbody>{attr_rows}</tbody></table></div></section>"""

    filter_js = """(function(){var fg=document.getElementById("f-group"),fk=document.getElementById("f-kw"),bs=document.querySelectorAll("[data-vfilter]"),tb=document.getElementById("ts-tbody"),ce=document.getElementById("f-count"),vf="__EXECUTED__";function go(){var g=fg.value,k=(fk.value||"").trim().toLowerCase(),rs=tb.querySelectorAll("tr[data-group]"),vg={},n=0;rs.forEach(function(tr){var ok=(!g||tr.getAttribute("data-group")===g)&&(!vf?true:(vf==="__EXECUTED__"?(tr.getAttribute("data-verdict")||"")!=="未执行":tr.getAttribute("data-verdict")===vf))&&(!k||tr.textContent.toLowerCase().indexOf(k)!==-1);tr.style.display=ok?"":"none";if(ok){n++;vg[tr.getAttribute("data-group")]=1;}});tb.querySelectorAll("tr[data-group-header]").forEach(function(h){h.style.display=vg[h.getAttribute("data-group-header")]?"":"none";});ce.textContent="显示 "+n+" / "+rs.length+" 项";}fg.addEventListener("change",go);fk.addEventListener("input",go);bs.forEach(function(b){b.addEventListener("click",function(){bs.forEach(function(x){x.classList.remove("active");});b.classList.add("active");vf=b.getAttribute("data-vfilter")||"";go();});});go();})();"""
    return _page_shell(
        f"{rd['project']} 测试验收分析报告 · Analysis Summary", "Analysis Summary", f"{rd['project']} 分层测试验收分析报告",
        _hdr_badge("功能", rd["func_verdict"]) + _hdr_badge("性能", rd["perf_verdict"]) + slow_badge,
        '<a class="lr-btn" href="../index.html">← 总索引 index.html</a>',
        [("轮次", f'<code>{_e(rd["round_name"])}</code>'), ("分析时间", f'<code>{_e(rd["generated_at"])}</code>'), ("代码版本", f'<code>{_e(git["branch"])}@{_e(git["commit"])}</code>')],
        "分析导航 · Outline", nav, body, extra_js=filter_js,
    )


def _render_scenario(rd: dict[str, Any], p: dict[str, Any], prev_sc: Scenario | None, next_sc: Scenario | None) -> str:
    sc: Scenario = p["sc"]
    l0, l0_info, l1_rows, l2_v, l2_rows, l2_meta, l3_data, attrs, git = rd["l0"], p["l0_info"], p["l1_rows"], p["l2_verdict"], p["l2_rows"], p["l2_meta"], p["l3_data"], p["attrs"], rd["git_meta"]

    findings = l0_info.get("findings") or []
    l0_tbody = "".join(
        f'<tr><td class="nowrap"><code>{_e(rid)}</code></td><td>{_e(rule.get("name") or rid)}</td><td class="num">{bc}</td><td class="num">{wc}</td><td class="nowrap">{_tag(rv)}</td><td class="diff-text">{_e(det)}</td></tr>'
        for rule in (l0.get("rules") or [])
        for rid in [str(rule.get("rule_id") or "L0")]
        for rel in [[f for f in findings if isinstance(f, dict) and f.get("rule_id") == rid]]
        for bc, wc in [(sum(1 for f in rel if f.get("severity") == "blocking"), sum(1 for f in rel if f.get("severity") == "warning"))]
        for rv in ["未通过" if bc else ("带瑕疵" if wc else _norm_v(rule.get("verdict"), "通过"))]
        for det in ["；".join(str(f.get("message") or "") for f in rel[:3]) or ("本场景通过" if rv == "通过" else "—")]
    ) or '<tr><td colspan="6" class="muted">本轮未提供 l0-results.json，状态为未执行。</td></tr>'

    l1_tbody = "".join(f'<tr><td class="nowrap">{_e(r["name"])}</td><td><code class="cmd">{_e(r["command"])}</code></td><td>{_e(r["metrics"])}</td><td class="num">{_e(r["duration"])}</td><td class="nowrap">{_tag(r["verdict"])}</td></tr>' for r in l1_rows) or '<tr><td colspan="5" class="muted">本场景暂无 L1 单测结果。</td></tr>'
    l2_tbody = "".join(f'<tr><td class="nowrap"><code>{_e(r["code"])}</code></td><td>{_e(r["desc"])}</td><td class="nowrap">{_tag(r["verdict"])}</td><td class="diff-text">{_e(r["evidence"])}</td></tr>' for r in l2_rows) or '<tr><td colspan="4" class="muted">本场景尚未执行 L2 真实浏览器校验。</td></tr>'

    shots = l2_meta.get("screenshots") or []
    shot_html = ('<div class="shots">' + "".join(f'<div class="shot-card" data-src="{_e(s)}"><img src="{_e(s)}" alt="{_e(s)}" /><div class="cap">{_e(s)}</div></div>' for s in shots) + "</div>") if shots else f'<p class="muted" style="margin:10px 0 0">暂无 L2 截图（可将截图放入 screenshots/{_e(sc.id.lower())}-*.png）。</p>'

    l3_rows = l3_data["rows"]
    if l3_rows:
        parts = []
        for r in l3_rows:
            rh = _e(r["verdict_reason"])
            if r["slow_label"] and r["slow_level"] in ("critical", "severe"):
                rh = rh.replace(_e(r["slow_label"]), _tag(r["slow_label"], "fail" if r["slow_level"] == "critical" else "warn"))
            parts.append(f'<tr><td class="nowrap"><code>{_e(r["sample_id"])}</code></td><td class="nowrap">{_e(r["kind"])}</td><td class="nowrap"><code>{_e(r["run_id"])}</code></td><td class="nowrap">{_e(r["status"])}</td><td class="num">{_e(r["seconds"])}</td><td>{_e(r["check_match"])}</td><td>{_e(r["flip"])}</td><td class="num">{_e(r["errors"])}</td><td class="nowrap">{_tag(r["verdict"])}</td><td class="diff-text">{rh}</td></tr>')
        l3_tbody = "".join(parts)
    else:
        l3_tbody = f'<tr><td colspan="10" class="muted">{"本场景暂缓或缺样本，未执行 L3 端到端测试。" if (not sc.has_samples or sc.status == "deferred") else "尚未执行本场景 L3 端到端测试。"}</td></tr>'

    diff_items = l3_data["diff_items"]
    if diff_items:
        ann = sorted([(_classify_diff(d["expect"], d["actual"], d["category"]), i, d) for i, d in enumerate(diff_items)], key=lambda x: (x[0][2], x[1]))
        dc = {k: sum(1 for (lbl, _, _), _, _ in ann if lbl == k) for k in ("真实差异", "AI一致待复核", "规则跳过", "正向修复")}
        real_h = f'<span class="cnt-real">{dc["真实差异"]}</span>' if dc["真实差异"] else "<strong>0</strong>"
        sbar = f'共 <strong>{len(ann)}</strong> 项差异：真实差异 {real_h} · AI一致待复核 <strong>{dc["AI一致待复核"]}</strong> · 规则跳过 <strong>{dc["规则跳过"]}</strong> · 正向修复 <strong>{dc["正向修复"]}</strong>'
        drows = "".join(f'<tr><td class="nowrap"><code>{_e(d["sample_id"])}</code></td><td class="nowrap"><code>{_e(d["key"])}</code></td><td class="diff-text">{_e(d["dimension"]) or "<span class=muted>—</span>"}</td><td class="diff-text">{_e(d["expect"] or "—")}</td><td class="diff-text">{_e(d["actual"] or "—")}</td><td class="nowrap">{_tag(lbl, sk)}</td><td class="diff-text">{_e(d["reason"]) or "<span class=muted>—</span>"}</td></tr>' for (lbl, sk, _), _, d in ann)
        l3_diff_html = f'<div class="lr-subhead"><h3>L3 差异明细</h3><span class="diff-summary">{sbar}</span></div><div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="nowrap">样本号</th><th class="nowrap">检查项编码</th><th>核对维度</th><th>基线预期</th><th>本次实际</th><th class="nowrap">差异性质</th><th>说明 / 证据</th></tr></thead><tbody>{drows}</tbody></table></div>'
    else:
        l3_diff_html = ""

    attr_tbody = "".join(f'<tr><td class="num">{i}</td><td class="diff-text">{_e(a["phenomenon"])}</td><td class="nowrap"><strong>{_e(a["layer"])}</strong></td><td class="diff-text">{_e(a["evidence"])}</td><td class="diff-text">{_e(a["similar_scope"])}</td><td class="diff-text">{_e(a["next_action"])}</td></tr>' for i, a in enumerate(attrs, 1)) or '<tr><td colspan="6" class="muted">当前无待整改或待裁决问题。</td></tr>'
    sample_st = l0_info.get("sample_status") or ("暂缓/缺样本" if (not sc.has_samples or sc.status == "deferred") else "齐套")
    actions = (f'<a class="lr-btn" href="{_e(prev_sc.filename)}">← {_e(prev_sc.id)}</a>' if prev_sc else "") + (f'<a class="lr-btn" href="{_e(next_sc.filename)}">{_e(next_sc.id)} →</a>' if next_sc else "") + '<a class="lr-btn primary" href="summary.html">← 总报告 summary.html</a>'
    nav = (
        '<a href="#sec-1">1. 基本信息与样本口径</a><a href="#sec-2">2. L0 配置与样本体检</a><a href="#sec-3">3. L1 单引擎独立验证</a>'
        '<a href="#sec-4">4. L2 真实浏览器界面契约</a><a href="#sec-5">5. L3 端到端业务回归</a><a href="#sec-6">6. 问题归因与整改闭环</a><div class="lr-nav-sep"></div>'
        + (f'<a href="{_e(prev_sc.filename)}">← 上一场景 {_e(prev_sc.id)}</a>' if prev_sc else "")
        + (f'<a href="{_e(next_sc.filename)}">→ 下一场景 {_e(next_sc.id)}</a>' if next_sc else "")
        + '<a href="summary.html">↩ 返回总报告 summary.html</a>'
    )
    body = f"""
<section id="sec-1" class="lr-panel"><div class="lr-panel-head"><h2>1. 基本信息与样本口径</h2></div><div class="lr-panel-body tight"><table class="lr-kv"><tbody>
<tr><th>正向样本</th><td>{_e(", ".join(sc.positive_samples) or "—")}</td><th>缺陷 / 专项样本</th><td>{_e(", ".join(sc.negative_samples) or "—")}</td></tr>
<tr><th>阻断放行口径</th><td class="diff-text">{_e(sc.blocking_criteria)}</td><th>警告 / 复核口径</th><td class="diff-text">{_e(sc.warning_criteria)}</td></tr>
<tr><th>样本状态</th><td>{_e(sample_st)}</td><th>备注 / 暂缓说明</th><td class="diff-text">{_e(sc.note or "—")}</td></tr>
</tbody></table></div></section>
<section id="sec-2" class="lr-panel"><div class="lr-panel-head"><h2>2. L0 配置与样本体检</h2><span class="muted">有效检查项：<strong>{_e(l0_info.get("checks_count","—"))}</strong></span></div><div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="nowrap">规则</th><th>规则名称</th><th class="num">阻断</th><th class="num">告警</th><th class="nowrap">SLA / 结论</th><th>细节与证据</th></tr></thead><tbody>{l0_tbody}</tbody></table></div></section>
<section id="sec-3" class="lr-panel"><div class="lr-panel-head"><h2>3. L1 单引擎独立验证</h2></div><div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="nowrap">套件 / 引擎</th><th>执行命令</th><th>关键指标</th><th class="num">耗时</th><th class="nowrap">SLA / 结论</th></tr></thead><tbody>{l1_tbody}</tbody></table></div></section>
<section id="sec-4" class="lr-panel"><div class="lr-panel-head"><h2>4. L2 真实浏览器界面契约</h2><span class="muted">结论：{_tag(l2_v)} · 驱动 <code>{_e(l2_meta["driver"])}</code> · 样本 <code>{_e(l2_meta["sample_id"])}</code> · 运行号 <code>{_e(l2_meta["run_id"])}</code></span></div><div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="nowrap">断言</th><th>契约断言项</th><th class="nowrap">SLA / 结论</th><th>证据说明</th></tr></thead><tbody>{l2_tbody}</tbody></table></div><div class="lr-panel-body" style="padding-top:4px">{shot_html}</div></section>
<section id="sec-5" class="lr-panel"><div class="lr-panel-head"><h2>5. L3 端到端业务回归</h2></div><div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="nowrap">样本号</th><th class="nowrap">样本类型</th><th class="nowrap">运行号</th><th class="nowrap">终态</th><th class="num">耗时(秒)</th><th>基线勾稽</th><th>基线翻转</th><th class="num">异常调用</th><th class="nowrap">SLA / 结论</th><th>判定原因</th></tr></thead><tbody>{l3_tbody}</tbody></table></div>{l3_diff_html}</section>
<section id="sec-6" class="lr-panel"><div class="lr-panel-head"><h2>6. 问题归因与整改闭环</h2></div><div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="num">序号</th><th>现象描述</th><th class="nowrap">责任层</th><th>根因证据</th><th>同类影响范围</th><th>下一步动作</th></tr></thead><tbody>{attr_tbody}</tbody></table></div></section>"""

    modal_js = '(function(){var m=document.getElementById("img-modal"),p=document.getElementById("img-modal-pic");document.querySelectorAll(".shot-card").forEach(function(el){el.addEventListener("click",function(){p.src=el.getAttribute("data-src");m.classList.add("open");});});m.addEventListener("click",function(){m.classList.remove("open");});})();'
    return _page_shell(
        f"{sc.id} · {sc.name} · Scenario Report", sc.id, sc.name, _hdr_badge("结论", p["overall"]), actions,
        [("业务分组", f'<strong>{_e(sc.group)}</strong>'), ("场景状态", f'<code>{_e(sc.status)}</code>'), ("适用层级", f'<code>{_e(" / ".join(sc.layers))}</code>'), ("分析时间", f'<code>{_e(rd["generated_at"])}</code>'), ("版本", f'<code>{_e(git["branch"])}@{_e(git["commit"])}</code>')],
        f"场景导航 · {sc.id}", nav, body, extra_html='<div id="img-modal" class="modal"><img id="img-modal-pic" src="" alt="预览" /></div>', extra_js=modal_js,
    )


def _render_perf_html(rd: dict[str, Any]) -> str:
    perf, git, eff_sla = rd["perf"], rd["git_meta"], float(rd.get("perf_sla") or 300)
    raw_stages = [s for s in (perf.get("stages") or perf.get("modes") or []) if isinstance(s, dict)]
    by_key = {str(s.get("stage") or s.get("mode") or "").strip().lower(): s for s in raw_stages}
    ordered_stages: list[tuple[str, dict[str, Any] | None]] = [(lbl, by_key.pop(k, None)) for k, lbl in PERF_STAGES]
    for s in raw_stages:
        k = str(s.get("stage") or s.get("mode") or "").strip().lower()
        if k in by_key:
            ordered_stages.append((str(s.get("label") or s.get("stage") or s.get("mode") or "自定义阶段"), by_key.pop(k)))

    stage_rows, exec_stages, total_samples = [], 0, 0
    for default_lbl, s in ordered_stages:
        if not s:
            stage_rows.append(f'<tr><td class="nowrap">{_e(default_lbl)}</td><td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="nowrap">{_tag("未执行")}</td></tr>')
            continue
        exec_stages += 1
        lbl = str(s.get("label") or default_lbl)
        vu = s.get("vusers") if s.get("vusers") is not None else s.get("concurrency")
        smp = s.get("samples") if s.get("samples") is not None else s.get("total_runs")
        if isinstance(smp, (int, float)):
            total_samples += int(smp)
        err = s.get("error_rate")
        if err is None and s.get("success_rate") is not None:
            sr = _parse_sec(s.get("success_rate"))
            err = None if sr is None else max(0.0, 100.0 - sr)
        tps = s.get("tps") if s.get("tps") is not None else s.get("throughput")
        v = _norm_v(s.get("verdict"), "未执行")
        stage_rows.append(
            f'<tr><td class="nowrap"><strong>{_e(lbl)}</strong></td><td class="num">{_e("—" if vu is None else vu)}</td>'
            f'<td class="num">{_e("—" if smp is None else smp)}</td><td class="num">{_fmt_num(s.get("p50_s"))}</td>'
            f'<td class="num">{_fmt_num(s.get("p95_s"))}</td><td class="num">{_fmt_num(s.get("p99_s"))}</td>'
            f'<td class="num">{_fmt_num(tps)}</td><td class="num">{_fmt_pct(err)}</td><td class="nowrap">{_tag(v)}</td></tr>'
        )

    raw_bd = [b for b in (perf.get("breakdown") or []) if isinstance(b, dict)]
    avg_sum = sum(_parse_sec(b.get("avg_s") if b.get("avg_s") is not None else b.get("mean_s")) or 0.0 for b in raw_bd)
    bd_items, bn_cnt = [], 0
    for b in raw_bd:
        avg = _parse_sec(b.get("avg_s") if b.get("avg_s") is not None else b.get("mean_s"))
        p95 = _parse_sec(b.get("p95_s"))
        sh = _parse_sec(b.get("share_pct") if b.get("share_pct") is not None else b.get("ratio_pct"))
        if sh is None:
            sh = (100.0 * (avg or 0.0) / avg_sum) if avg_sum > 0 else 0.0
        over_sla = (eff_sla > 0) and ((avg is not None and avg > eff_sla) or (p95 is not None and p95 > eff_sla))
        over_half = sh > 50.0
        is_bn = over_sla or over_half
        if is_bn:
            bn_cnt += 1
        reason = "超SLA且占比>50%" if (over_sla and over_half) else ("超SLA" if over_sla else ("占比>50%" if over_half else "正常"))
        bd_items.append({"name": str(b.get("name") or b.get("node") or b.get("stage") or "未命名节点"), "avg_s": avg, "p95_s": p95, "share_pct": sh, "is_bottleneck": is_bn, "reason": reason})

    bd_rows = "".join(
        f'<tr><td class="nowrap">{"<strong style=color:#C62828>" + _e(it["name"]) + "</strong>" if it["is_bottleneck"] else _e(it["name"])}</td>'
        f'<td class="num">{_fmt_num(it["avg_s"])}</td><td class="num">{_fmt_num(it["p95_s"])}</td>'
        f'<td class="num">{it["share_pct"]:.1f}%</td><td class="nowrap">{_tag("瓶颈 · " + it["reason"], "fail") if it["is_bottleneck"] else _tag("正常", "pass")}</td></tr>'
        for it in bd_items
    ) or '<tr><td colspan="5" class="muted">本轮未提供事务/节点耗时拆解数据。</td></tr>'

    raw_runs = [r for r in (perf.get("runs") or []) if isinstance(r, dict)]
    run_rows, over_runs = [], 0
    for r in raw_runs:
        sec = _parse_sec(r.get("duration_s"))
        if sec is None or eff_sla <= 0:
            sla_badge = '<span class="muted">—</span>'
        else:
            ratio = sec / eff_sla
            if sec >= 10 * eff_sla:
                over_runs += 1
                sla_badge = _tag(f"极速劣化({ratio:.1f}x SLA)", "fail")
            elif sec >= 3 * eff_sla:
                over_runs += 1
                sla_badge = _tag(f"严重超时({ratio:.1f}x SLA)", "warn")
            elif sec > eff_sla:
                over_runs += 1
                sla_badge = _tag(f"超SLA({ratio:.1f}x)", "warn")
            else:
                sla_badge = _tag(f"{ratio:.2f}x SLA", "pass")
        st = str(r.get("status") or "—")
        st_tag = _tag("通过", "pass") if st.lower() in ("done", "success", "passed", "ok", "completed", "通过") else (_tag(st, "fail") if st != "—" else '<span class="muted">—</span>')
        vu = r.get("vusers") if r.get("vusers") is not None else r.get("concurrency")
        run_rows.append(
            f'<tr><td class="nowrap"><code>{_e(r.get("run_id") or r.get("sample_id") or "—")}</code></td>'
            f'<td class="nowrap">{_e(r.get("scenario_id") or r.get("scenario") or "—")}</td>'
            f'<td class="num">{_e("—" if vu is None else vu)}</td><td class="num">{_fmt_num(sec)}</td>'
            f'<td class="nowrap">{sla_badge}</td><td class="nowrap">{st_tag}</td><td class="diff-text">{_e(r.get("note") or r.get("remark") or "—")}</td></tr>'
        )
    runs_tbody = "".join(run_rows) or '<tr><td colspan="7" class="muted">本轮未提供单次压测明细数据。</td></tr>'

    empty_banner = "" if perf else '<div class="blocker-box clean"><div class="blocker-title">本轮未执行性能测试（未提供 perf-results.json）</div><div class="muted">如需产出完整压测分析，请在轮次目录写入 perf-results.json 后重新执行 render_report.py。</div></div>'
    bn_badge = _hdr_badge("瓶颈节点", str(bn_cnt), "fail") if bn_cnt else ""
    nav = (
        '<a href="#perf-summary">统计摘要（Statistics）</a><a href="#perf-stages">1. 性能测试阶段总览</a>'
        '<a href="#perf-breakdown">2. 事务/节点耗时拆解</a><a href="#perf-runs">3. 单次压测明细表</a>'
        '<div class="lr-nav-sep"></div><a href="summary.html">↩ 返回总报告 summary.html</a><a href="../index.html">↩ 测试验收总索引</a>'
    )
    body = f"""{empty_banner}
<section id="perf-summary" class="lr-panel"><div class="lr-panel-head"><h2>Performance Summary · 性能分析统计摘要</h2><span class="muted">SLA 参考阈值：{_fmt_num(eff_sla, 1)}s</span></div>
<div class="lr-panel-body tight"><table class="lr-kv"><tbody>
<tr><th>性能总结论</th><td>{_tag(rd["perf_verdict"])}</td><th>已执行阶段</th><td>{exec_stages} / {len(ordered_stages)}</td><th>压测总样本</th><td>{total_samples or len(raw_runs)} 次</td></tr>
<tr><th>SLA 阈值</th><td>{_fmt_num(eff_sla, 1)}s</td><th>瓶颈节点</th><td>{_tag(f"{bn_cnt} 项", "fail") if bn_cnt else "0 项"}</td><th>超 SLA 明细</th><td>{_tag(f"{over_runs} 次", "warn") if over_runs else "0 次"}</td></tr>
</tbody></table></div></section>
<section id="perf-stages" class="lr-panel"><div class="lr-panel-head"><h2>1. 性能测试阶段总览（Baseline / Load / Stress / Soak）</h2><span class="muted">缺失阶段自动标为「未执行」</span></div>
<div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="nowrap">阶段</th><th class="num">并发数</th><th class="num">样本数</th><th class="num">P50(s)</th><th class="num">P95(s)</th><th class="num">P99(s)</th><th class="num">吞吐(TPS)</th><th class="num">错误率</th><th class="nowrap">SLA / 结论</th></tr></thead><tbody>{"".join(stage_rows)}</tbody></table></div></section>
<section id="perf-breakdown" class="lr-panel"><div class="lr-panel-head"><h2>2. 事务 / 节点耗时拆解</h2><span class="muted">超过 SLA（{_fmt_num(eff_sla, 1)}s）或占总耗时 &gt; 50% 自动标红</span></div>
<div class="lr-panel-body">{_svg_perf_breakdown(bd_items, eff_sla)}</div>
<div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="nowrap">事务 / 节点</th><th class="num">均值(s)</th><th class="num">P95(s)</th><th class="num">占比</th><th class="nowrap">瓶颈判定</th></tr></thead><tbody>{bd_rows}</tbody></table></div></section>
<section id="perf-runs" class="lr-panel"><div class="lr-panel-head"><h2>3. 单次压测明细表</h2><span class="muted">共 {len(raw_runs)} 条记录</span></div>
<div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="nowrap">单号</th><th class="nowrap">场景</th><th class="num">并发</th><th class="num">耗时(s)</th><th class="nowrap">SLA 倍数</th><th class="nowrap">状态</th><th>备注</th></tr></thead><tbody>{runs_tbody}</tbody></table></div></section>"""

    return _page_shell(
        f"{rd['project']} 性能测试分析报告 · Performance Analysis", "Performance Analysis", f"{rd['project']} 性能测试分析报告",
        _hdr_badge("性能", rd["perf_verdict"]) + bn_badge,
        '<a class="lr-btn primary" href="summary.html">← 总报告 summary.html</a><a class="lr-btn" href="../index.html">← 总索引 index.html</a>',
        [("轮次", f'<code>{_e(rd["round_name"])}</code>'), ("分析时间", f'<code>{_e(rd["generated_at"])}</code>'), ("SLA 阈值", f'<code>{_fmt_num(eff_sla, 1)}s</code>'), ("代码版本", f'<code>{_e(git["branch"])}@{_e(git["commit"])}</code>')],
        "性能导航 · Outline", nav, body,
    )


def _render_index(project: str, rounds: list[dict[str, Any]], updated_at: str) -> str:
    latest = rounds[0] if rounds else None
    counts = {v: sum(1 for r in rounds if r["func_verdict"] == v) for v in VERDICTS}
    rows = "".join(
        f'<tr><td class="nowrap"><code>{_e(r["round_name"])}</code></td><td class="num">{_e(r["generated_at"])}</td>'
        f'<td class="nowrap">{_tag(r["func_verdict"])}</td><td class="nowrap">{_tag(r["perf_verdict"])}</td>'
        f'<td class="num">{_e("—" if r["l0_blocking"] is None else r["l0_blocking"])}</td><td class="num">{r["with_samples"]} / {r["missing_samples"]}</td>'
        f'<td class="nowrap"><a href="{_e(r["round_name"])}/summary.html">summary.html →</a></td></tr>'
        for r in rounds
    ) or '<tr><td colspan="7" class="muted">暂无包含 summary.html 的测试轮次。</td></tr>'

    nav = '<a href="#idx-summary">总览与收敛趋势</a><a href="#idx-table">1. 历史与当期轮次表</a><div class="lr-nav-sep"></div><div class="lr-nav-title">直达轮次</div>' + "".join(f'<a class="sub" href="{_e(r["round_name"])}/summary.html">{_e(r["round_name"])}</a>' for r in rounds)
    body = f"""
<section id="idx-summary" class="lr-chart-row">
<div class="lr-panel"><div class="lr-panel-head"><h2>轮次 L0 阻断项收敛趋势</h2><span class="muted">按时间正序</span></div><div class="lr-panel-body">{_svg_round_trend(rounds)}</div></div>
<div class="lr-panel"><div class="lr-panel-head"><h2>归档轮次统计摘要</h2><span class="muted">共 {len(rounds)} 轮</span></div><div class="lr-panel-body tight"><table class="lr-kv"><tbody>
<tr><th>最新轮次</th><td>{_e(latest["round_name"]) if latest else "—"}</td></tr>
<tr><th>最新功能结论</th><td>{_tag(latest["func_verdict"]) if latest else "—"}</td></tr>
<tr><th>最新性能结论</th><td>{_tag(latest["perf_verdict"]) if latest else "—"}</td></tr>
<tr><th>最新 L0 阻断</th><td>{_e("—" if not latest or latest["l0_blocking"] is None else latest["l0_blocking"])}</td></tr>
</tbody></table>{_health_bar(counts, len(rounds), "轮")}</div></div></section>
<section id="idx-table" class="lr-panel"><div class="lr-panel-head"><h2>1. 历史与当期测试轮次总览（按时间倒序）</h2><span class="muted">共 {len(rounds)} 轮</span></div>
<div class="lr-panel-body tight table-wrap"><table class="lr-grid"><thead><tr><th class="nowrap">轮次目录</th><th class="num">生成时间</th><th class="nowrap">功能总结论</th><th class="nowrap">性能总结论</th><th class="num">L0 阻断数</th><th class="num">有样本 / 缺样本</th><th class="nowrap">报告入口</th></tr></thead><tbody>{rows}</tbody></table></div></section>"""

    return _page_shell(
        f"{project} 测试验收总索引 · Analysis Index", "Analysis Index", f"{project} 测试验收总索引",
        _hdr_badge("最新功能", latest["func_verdict"]) if latest else "",
        f'<a class="lr-btn primary" href="{_e(latest["round_name"])}/summary.html">打开最新轮次 {_e(latest["round_name"])} →</a>' if latest else "",
        [("索引更新时间", f'<code>{_e(updated_at)}</code>'), ("已归档轮次", f'<code>{len(rounds)}</code>'), ("最新轮次", f'<code>{_e(latest["round_name"]) if latest else "—"}</code>')],
        "轮次目录 · Rounds", nav, body,
    )


def generate_reports(sc_path: Path, round_dir: Path, reports_root: Path | None = None, sla_seconds: float | None = None) -> tuple[dict[str, Any], dict[str, Path]]:
    reports_root = reports_root or round_dir.parent
    project, sc_sla, scenarios = _load_scenarios(sc_path)
    cli_sla = sla_seconds is not None
    eff_sla = float(sla_seconds) if cli_sla else sc_sla
    git = _git_meta(sc_path.parent)
    round_dir.mkdir(parents=True, exist_ok=True)

    rd = _evaluate_round(round_dir, project, eff_sla, scenarios, git, cli_sla)
    for p in rd["payloads"]:
        i = p["idx"]
        (round_dir / p["sc"].filename).write_text(_render_scenario(rd, p, scenarios[i - 1] if i > 0 else None, scenarios[i + 1] if i + 1 < len(scenarios) else None), encoding="utf-8")
    perf_path = round_dir / "perf-report.html"
    perf_path.write_text(_render_perf_html(rd), encoding="utf-8")
    summary_path = round_dir / "summary.html"
    summary_path.write_text(_render_summary(rd), encoding="utf-8")

    rounds = sorted(
        [_evaluate_round(sub, project, eff_sla, scenarios, git, cli_sla) for sub in (reports_root.iterdir() if reports_root.is_dir() else []) if sub.is_dir() and (sub / "summary.html").is_file()],
        key=lambda r: (r["generated_at"], r["round_name"]), reverse=True,
    )
    index_path = reports_root / "index.html"
    index_path.write_text(_render_index(project, rounds, _now()), encoding="utf-8")
    return rd, {"summary": summary_path, "perf": perf_path, "index": index_path}


def main() -> int:
    ap = argparse.ArgumentParser(description="渲染 LoadRunner Analysis 风格离线 HTML 测试报告。")
    ap.add_argument("--scenarios", required=True, help="scenarios.json 路径")
    ap.add_argument("--round-dir", required=True, help="测试轮次目录路径")
    ap.add_argument("--reports-root", default="", help="报告根目录（默认取 round-dir 上级目录）")
    ap.add_argument("--sla-seconds", type=float, default=None, help="L3/性能单次耗时 SLA 阈值（秒），默认 300")
    ap.add_argument("--fail-on-blocker", action="store_true", help="存在 L0 阻断 / L1 失败 / L2 未通过 / L3 真实差异时返回退出码 2")
    args = ap.parse_args()

    sc_path, round_dir = Path(args.scenarios).expanduser().resolve(), Path(args.round_dir).expanduser().resolve()
    reports_root = Path(args.reports_root).expanduser().resolve() if args.reports_root else round_dir.parent
    rd, paths = generate_reports(sc_path, round_dir, reports_root, args.sla_seconds)
    print(f"离线 HTML 报告生成完成：{paths['summary']}、{paths['perf']}（及 {len(rd['records'])} 份场景报告），总索引 {paths['index']}")

    if args.fail_on_blocker:
        g = rd["gate_counts"]
        if any(g[k] > 0 for k in ("l0_blocking", "l1_failed", "l2_failed", "l3_real_diff")):
            print(f"门禁阻断：L0阻断={g['l0_blocking']} | L1失败={g['l1_failed']} | L2未通过={g['l2_failed']} | L3真实差异={g['l3_real_diff']}（退出码 2）")
            return 2
        print("门禁通过：L0阻断=0 | L1失败=0 | L2未通过=0 | L3真实差异=0")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
