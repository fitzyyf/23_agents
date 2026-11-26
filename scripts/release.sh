#!/bin/sh
# 发布脚本。规则见 RELEASE.md。
#
# 用法：
#   sh scripts/release.sh check [版本]           预检，不写任何文件
#   sh scripts/release.sh bump <版本>            预检 + 写 package.json + 打印 git 命令清单
#   sh scripts/release.sh run <版本> [--dry-run] 一键发布：预检 → 写版本号（版本不同才写）→
#                                                git add -A → commit → tag -a → 推送 gitee 与 origin
#
# 预检：npm run typecheck、npm test、版本号为 x.y.z、tag <版本> 不存在；
#       check/bump 要求版本大于当前，run 允许等于当前（已 bump 的重入）。
# 红线：git 写操作（add/commit/tag/push）只发生在 23.yyf 亲自运行 run 时；
#       Agent 只用 check / bump / --dry-run。--dry-run 跑完整预检并打印将执行的命令，不写文件、不碰 git。
# 退出码：0 成功，1 失败。版本号一律 x.y.z，tag 与版本号完全一致，不带前缀。
set -eu

cd "$(dirname "$0")/.."

usage() {
    printf '%s\n' '用法：sh scripts/release.sh <check [版本]|bump <版本>|run <版本> [--dry-run]>' >&2
    exit 1
}

command=${1:-}
dry_run=0
target=
i=0
for arg in "$@"; do
    i=$((i + 1))
    [ "$i" -eq 1 ] && continue
    if [ "$arg" = "--dry-run" ]; then
        dry_run=1
    elif [ -z "$target" ]; then
        target=$arg
    else
        usage
    fi
done

case "$command" in
    check) ;;
    bump) [ -n "$target" ] || usage; [ "$dry_run" -eq 0 ] || usage ;;
    run) [ -n "$target" ] || usage ;;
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

write_version() {
    # JSON 写入用 node 一行命令，避免 sed 改坏 JSON 结构。本仓库本就要求 Node.js 22。
    node -e '
        const fs = require("fs");
        const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
        pkg.version = process.argv[1];
        fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
    ' "$1"
}

# 廉价检查前置：版本号与 tag 不合法时不必先跑完 npm 两步。
current=$(current_version)
if [ -n "$target" ]; then
    if ! is_semver "$target"; then
        printf '预检失败：版本号 %s 不是 x.y.z 形式。\n' "$target" >&2
        exit 1
    fi
    if tag_exists "$target"; then
        printf '预检失败：tag %s 已存在。\n' "$target" >&2
        exit 1
    fi
    if [ "$command" = "run" ]; then
        if [ "$target" != "$current" ] && ! greater_than "$target" "$current"; then
            printf '预检失败：%s 小于当前版本 %s。\n' "$target" "$current" >&2
            exit 1
        fi
    elif ! greater_than "$target" "$current"; then
        printf '预检失败：%s 必须大于当前版本 %s。\n' "$target" "$current" >&2
        exit 1
    fi
fi

ok=1
npm run typecheck || { printf '%s\n' '预检失败：npm run typecheck 未通过。' >&2; ok=0; }
npm test || { printf '%s\n' '预检失败：npm test 未通过。' >&2; ok=0; }
[ "$ok" -eq 1 ] || exit 1

if [ "$command" = "bump" ]; then
    write_version "$target"
    printf 'package.json 版本已写为 %s。\n' "$target"
    printf '%s\n' '预检通过。请 23.yyf 按序执行下列命令（或改用 run 子命令一键发布）：'
    printf '%s\n' ''
    printf '%s\n' '  git status --short                      # 先核对改动范围，确认无无关文件'
    printf '%s\n' '  git add -A'
    printf '  git commit -m "[chore] 发布 %s"\n' "$target"
    printf '  git tag -a %s -m "23_agents %s"\n' "$target" "$target"
    printf '%s\n' '  git push gitee main --follow-tags'
    printf '%s\n' '  git push origin main --follow-tags'
elif [ "$command" = "run" ]; then
    if [ "$dry_run" -eq 1 ]; then
        printf '%s\n' '预检通过。--dry-run 预演，下列命令本次未执行：'
        if [ "$target" != "$current" ]; then
            printf '  写 package.json 版本 %s\n' "$target"
        else
            printf '  package.json 已是 %s，不重写\n' "$target"
        fi
        printf '%s\n' '  git status --short'
        printf '%s\n' '  git add -A'
        printf '  git commit -m "[chore] 发布 %s"\n' "$target"
        printf '  git tag -a %s -m "23_agents %s"\n' "$target" "$target"
        printf '%s\n' '  git push gitee main --follow-tags'
        printf '%s\n' '  git push origin main --follow-tags'
        exit 0
    fi
    # 以下为 git 写操作段：只应被 23.yyf 亲自运行。
    if [ "$target" != "$current" ]; then
        write_version "$target"
        printf 'package.json 版本已写为 %s。\n' "$target"
    fi
    git status --short
    git add -A
    if git diff --cached --quiet; then
        printf '%s\n' '发布中止：git add -A 后没有可提交的改动，发布必须包含一个提交。' >&2
        exit 1
    fi
    git commit -m "[chore] 发布 $target"
    git tag -a "$target" -m "23_agents $target"
    push_failed=0
    git push gitee main --follow-tags || {
        printf '%s\n' '推送失败：gitee。补推命令：git push gitee main --follow-tags' >&2
        push_failed=1
    }
    git push origin main --follow-tags || {
        printf '%s\n' '推送失败：origin。补推命令：git push origin main --follow-tags' >&2
        push_failed=1
    }
    if [ "$push_failed" -eq 1 ]; then
        printf '%s\n' '发布未完成：提交与 tag 已在本地，按上面的补推命令完成推送。' >&2
        exit 1
    fi
    printf '发布完成：%s 已提交、打 tag 并推送双远程。\n' "$target"
    git log --oneline -1
else
    printf '%s\n' '预检通过。'
fi
