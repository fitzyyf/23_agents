# 项目安装和旧副本迁移
角色：后端开发。依据 .fxcode/features/F-009-skill-scope/spec.md 和同目录设计。负责 harness/src/install.mts、安装入口脚本（按需）、对应构建产物及 tests/project-skills.test.mjs。新装不再写四项界面技能，项目更新和卸载只影响目标项目，未知或已改副本必须保留，按真实宿主覆盖情况处理旧入口。接入用户级模块。先跑红测。隔离测试。报告同名 -report.md，首段四项检查。不在本仓库或实际用户目录安装，不操作 Git。
