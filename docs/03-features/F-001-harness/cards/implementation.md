# 总管亲做

实现范围为 harness/、tests/、.gitignore。验收人由非实现人承担。

先运行公开命令的失败测试。再验证初始化、阶段顺序、评审失效、红绿转换、测试冻结、Git 暂存校验和无 Hook 降级。

调度入口 `orchestrator/main.sh` 加入本卡。原入口固定输出两个角色。改为读取目标项目的当前阶段，并建议下一阶段负责人。

总管亲做后续构建和验收。增加 package.json、package-lock.json、tsconfig.json、harness/dist/、tests/ 和 .gitignore。旧 Python 安装和执行文件在 Node.js 版本通过后移除。改动保持目标项目的证据和任务配置结构。

目标项目工具目录统一为 `.fxcode/`。校验引擎、配置和证据都在此目录。宿主必需的 Hook 注册文件只委派。更新本仓库中的目录引用和状态入口。

增加 `templates/test-config/` 中的语言接入说明。安装器按项目检测结果部署相应说明。
