# 数据库设计规范（全局）

> **全局要求**，不是某个角色的职责：P3 数据模型设计中的「数据库表」块、文档型数据设计和迁移脚本，统一按本规范执行。
> 适用：`SPEC-STANDARD.md` P3 产出的 model.md 数据库设计与迁移脚本。约束 system-architect 和承担实现的 backend-dev。
> 依据：ISO/IEC 9075（SQL 标准）的类型词汇与三值逻辑；PostgreSQL 手册（标识符、数据类型）；MySQL 8.0 手册（数据类型、字符集）；Oracle Database SQL 手册（数据类型）；alibaba/p3c《Java开发手册（黄山版）》MySQL 规约（条款来源之一）。
> 条款方言无关。标「特例」的行写 MySQL、PostgreSQL、Oracle 的差异写法。项目显式声明的数据库规范优先于本规范。

## 一、为什么统一

| 问题 | 规范解法 |
|---|---|
| 各人建表风格不一，联查字段对不上 | 命名规则统一，同语义同字段名 |
| 金额用浮点出现精度损失 | 精确数值禁用浮点类型 |
| 删除不留痕，审计无法回溯 | 审计字段必备，软删按表需求 |
| 迁移不可重跑，环境间数据漂移 | 迁移幂等，脚本带回滚 |

## 二、适用范围

1. 第 2 至 7 章约束关系型数据库。第 8 章约束文档型数据库和键值存储。第 9 章约束迁移脚本。
2. 无持久化的功能不适用。按 `SPEC-STANDARD.md` 第 4.4 节规则在 model.md 列明不适用项及原因。
3. 项目已有数据库规范时，项目规范优先。被替代的条款在 model.md 登记为项目例外。

## 三、命名

| # | 条款 | 等级 |
|---|---|---|
| DB-01 | 标识符只用小写字母、数字和下划线，字母开头 | MUST |
| DB-02 | 禁用所用数据库的保留字 | MUST |
| DB-03 | 表名用单数名词，格式「业务域_对象」 | SHOULD |
| DB-04 | 布尔字段用 `is_` 前缀 | MUST |
| DB-05 | 索引名用前缀：主键 `pk_`、唯一 `uk_`、普通 `idx_` | SHOULD |
| DB-06 | 同一语义在不同表用同一字段名，如 `user_id` | MUST |

- DB-01 特例：PostgreSQL 把未加引号的标识符折叠为小写；MySQL 在 Linux 上区分大小写；Oracle 默认按大写存储。统一小写保证跨库可移植。
- DB-04 特例：黄山版规定布尔含义字段命名为 `is_xxx`。

## 四、主键与关联

| # | 条款 | 等级 |
|---|---|---|
| DB-07 | 每表必须有主键 | MUST |
| DB-08 | 默认用自增整数主键；分库分表或跨库合并时改用分布式 ID（如雪花 ID、ULID） | SHOULD |
| DB-09 | 主键策略及理由写入 model.md | MUST |
| DB-10 | 禁用物理外键；关联用关联字段和应用层校验表达 | SHOULD |
| DB-11 | 业务唯一约束必须有唯一索引，不只靠应用层校验 | MUST |

- DB-08 特例：黄山版规定主键 `bigint unsigned`、单表自增。
- DB-10 特例：MySQL、PostgreSQL、Oracle 都支持物理外键。禁用的原因是级联开销、锁竞争和 DDL 运维成本（黄山版）。项目要求数据库层强约束时，按第二章规则登记为项目例外。

## 五、字段类型与精度

| # | 条款 | 等级 |
|---|---|---|
| DB-12 | 金额、比率等精确数值用精确小数类型，禁用浮点类型 | MUST |
| DB-13 | 定长字符串用定长类型；变长字符串用变长类型；超长文本独立成表 | MUST |
| DB-14 | 布尔用原生布尔类型；方言无原生布尔时用最小整型，1 表示是、0 表示否 | MUST |
| DB-15 | 时间用日期时间类型，禁用字符串存时间 | MUST |
| DB-16 | 字段显式 NOT NULL 并给默认值；可空须在 model.md 写理由 | SHOULD |
| DB-17 | 字符编码用全 Unicode 编码 | MUST |

- DB-12 特例：MySQL 用 `DECIMAL`；PostgreSQL 用 `NUMERIC`；Oracle 用 `NUMBER`。浮点类型指 MySQL `FLOAT`/`DOUBLE`、PostgreSQL `real`/`double precision`、Oracle `BINARY_FLOAT`/`BINARY_DOUBLE`。
- DB-13 特例：MySQL 用 `char`/`varchar`/`text`，`varchar` 长度不超过 5000（黄山版经验值）；PostgreSQL `text` 无长度上限；Oracle 用 `VARCHAR2`/`CLOB`。
- DB-14 特例：PostgreSQL 用 `boolean`；MySQL 用 `tinyint unsigned`；Oracle 用 `NUMBER(1)`。
- DB-15 特例：MySQL 用 `datetime`；PostgreSQL 用 `timestamp`；Oracle 用 `TIMESTAMP`。时区策略由项目决定并写入 model.md。
- DB-17 特例：MySQL 用 `utf8mb4`（MySQL 的 `utf8` 是三字节残缺实现）；PostgreSQL、Oracle 用数据库级 `UTF8` 编码。

## 六、审计与软删

| # | 条款 | 等级 |
|---|---|---|
| DB-18 | 业务表必备主键、创建时间、更新时间三个字段 | MUST |
| DB-19 | 需保留删除痕迹的表启用 `is_deleted` 布尔字段；硬删需求在 model.md 说明 | SHOULD |
| DB-20 | 文档型数据带等价的审计字段（第八章） | MUST |

- DB-18 特例：黄山版规定的三字段为 `id`、`create_time`、`update_time`。操作人字段 `create_by`、`update_by` 按需增加。

## 七、索引与查询

| # | 条款 | 等级 |
|---|---|---|
| DB-21 | 联合索引把区分度高的列放前，查询按最左前缀匹配 | SHOULD |
| DB-22 | 用覆盖索引减少回表 | SHOULD |
| DB-23 | 索引列类型与查询参数类型一致，禁隐式类型转换 | MUST |
| DB-24 | 单表索引数和单索引字段数设上限，并在 model.md 登记 | SHOULD |
| DB-25 | 禁冗余索引：重复索引或已被最左前缀覆盖的索引 | MUST |
| DB-26 | 查询写出字段列表，禁 `SELECT *` | MUST |
| DB-27 | 统计行数用 `count(*)` | MUST |
| DB-28 | NULL 判断用 `IS NULL`、`IS NOT NULL` | MUST |
| DB-29 | 多表查询的字段加表名或别名限定 | MUST |
| DB-30 | `UPDATE`、`DELETE` 必须带 `WHERE` | MUST |
| DB-31 | 深分页用键集分页，不用大偏移量 | SHOULD |

- DB-24 特例：黄山版经验值——单表索引不超过 5 个，单索引字段不超过 5 个，单表行数 2000 万或表容量到达上限前评估分表（经验判断，非标准值）。
- DB-27 依据：`count(*)` 是 SQL92 标准的统计行数语法。`count(列名)` 不统计 NULL 行，语义不同。

## 八、文档型数据库与键值存储

| # | 条款 | 等级 |
|---|---|---|
| DB-32 | 集合名、键名遵循第三章命名规则 | MUST |
| DB-33 | 文档结构变更视为数据契约变更，写入 model.md 并同步全部读取方 | MUST |
| DB-34 | 禁无上限增长的数组或嵌套文档；设计上限并写入 model.md | SHOULD |
| DB-35 | 键值存储键名用「业务域:对象:ID」分层 | SHOULD |

- DB-35 特例：Redis 官方文档推荐冒号分层键名，如 `order:paid:123`。
- DB-33 依据：`SPEC-STANDARD.md` 第 1.5 节「数据」变更规则——改 Schema 或迁移脚本，同步数据设计。

## 九、迁移与执行

| # | 条款 | 等级 |
|---|---|---|
| DB-36 | 迁移脚本可重复执行（幂等） | MUST |
| DB-37 | 每个变更脚本配套回滚脚本 | MUST |
| DB-38 | 变更前备份业务数据 | MUST |
| DB-39 | 数据库变更在用户确认后执行 | MUST |

- DB-36 至 DB-39 的落点是 model.md：涉及持久化的功能须列出迁移、回滚、备份三件套。
