# 文档卡验证

- README 给出试跑、接入、P1 至 P10、红绿测试、确认命令、报告格式和 Hook 接入步骤。
- 规范和团队规则记录主动纠偏、角色权限、问题讨论和证据更新。开工说明指向项目规范、角色、规格和任务卡。
- 角色和看板使用统一阶段号。P5 用规格和现有证据复核设计。P7 复核实际实现。P8 集成测试后进入 P9。
- 独立运行 `python3 -m unittest discover -s tests -v`。5 项通过。
- 在临时 Git 项目执行安装两次。25 个包文件齐全。Git Hook 可执行。项目状态命令与源仓库状态脚本输出一致。
- `git diff --check` 通过。Codex 客户端触发未实测。

done: SOP 文档和项目包一致性复查|verify: python3 -m unittest discover -s tests -v 5 项通过，git diff --check 通过|pending: Codex 客户端触发未实测
