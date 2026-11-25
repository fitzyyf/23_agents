#!/bin/sh
# 发布脚本。规则见 RELEASE.md。
#
# 用法：
#   sh scripts/release.sh check [版本]   预检，不写任何文件
#   sh scripts/release.sh bump <版本>    预检 + 写 package.json + 打印 git 命令清单
#
# 预检：npm run typecheck、npm test、版本号为 x.y.z 且大于当前、tag <版本> 不存在。
# 红线：本脚本不执行 git commit、git tag、git push。命令清单由 23.yyf 人工执行。
# 退出码：0 成功，1 失败。版本号一律 x.y.z，tag 与版本号完全一致，不带前缀。
set -eu

cd "$(dirname "$0")/.."

usage() {
    printf '%s\n' '用法：sh scripts/release.sh <check [版本]|bump <版本>>' >&2
    exit 1
}

command=${1:-}
target=${2:-}
case "$command" in
    check) ;;
    bump) [ -n "$target" ] || usage ;;
    *) usage ;;
esac

current_version() {
    node -p 'JSON.parse(require("fs").readFileSync("package.json", "utf8")).version'
}

is_semver() {
    printf '%s' "$1" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'
}

# 严格大于比较。入参：候选版本 当前版本，均为 x.y.z。
greater_than() {
    awk -v a="$1" -v b="$2" 'BEGIN {
        split(a, x, "."); split(b, y, ".");
        for (i = 1; i <= 3; i++) {
            if (x[i] + 0 != y[i] + 0) { exit (x[i] + 0 > y[i] + 0) ? 0 : 1 }
        }
        exit 1
    }'
}

tag_exists() {
    git rev-parse -q --verify "refs/tags/$1" >/dev/null 2>&1
}

ok=1
npm run typecheck || { printf '%s\n' '预检失败：npm run typecheck 未通过。' >&2; ok=0; }
npm test || { printf '%s\n' '预检失败：npm test 未通过。' >&2; ok=0; }

if [ -n "$target" ]; then
    current=$(current_version)
    if ! is_semver "$target"; then
        printf '预检失败：版本号 %s 不是 x.y.z 形式。\n' "$target" >&2
        ok=0
    elif ! greater_than "$target" "$current"; then
        printf '预检失败：%s 必须大于当前版本 %s。\n' "$target" "$current" >&2
        ok=0
    fi
    if tag_exists "$target"; then
        printf '预检失败：tag %s 已存在。\n' "$target" >&2
        ok=0
    fi
fi

[ "$ok" -eq 1 ] || exit 1

if [ "$command" = "bump" ]; then
    # JSON 写入用 node 一行命令，避免 sed 改坏 JSON 结构。本仓库本就要求 Node.js 22。
    node -e '
        const fs = require("fs");
        const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
        pkg.version = process.argv[1];
        fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
    ' "$target"
    printf 'package.json 版本已写为 %s。\n' "$target"
    printf '%s\n' '预检通过。请 23.yyf 按序执行下列命令（脚本不代跑 git 写操作）：'
    printf '%s\n' ''
    printf '%s\n' '  git status --short                      # 先核对改动范围，确认无无关文件'
    printf '%s\n' '  git add -A'
    printf '  git commit -m "[chore] 发布 %s"\n' "$target"
    printf '  git tag -a %s -m "23_agents %s"\n' "$target" "$target"
    printf '%s\n' '  git push gitee main --follow-tags'
    printf '%s\n' '  git push origin main --follow-tags'
else
    printf '%s\n' '预检通过。'
fi
