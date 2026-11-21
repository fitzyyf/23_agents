# 项目安装卡

改动范围为 `install.sh`、`install.ps1`、`harness/src/install.mts`、`harness/src/detect.mts`、`harness/hooks.json`、`harness/pre-commit`。安装器原来只接受 Git 和 Python。改为 Node.js 项目级安装。先用临时目录验证普通项目安装前后的差异。测试不得写真实项目索引。禁止 Git 写命令。

完成条件为环境和项目信号可查，普通目录可装，冲突保留，`--check` 不写入。Hook 按实际能力报告。
