# Gherkin 验收标准规范（全局）

> **全局要求**，不是某个角色的职责：所有 AC（验收标准）与测试场景统一用 Gherkin 格式（Given/When/Then，BDD 事实标准，Cucumber 语法）。
> 适用：spec.md 的 AC-00n、单元测试用例描述、e2e 场景文档。约束全体相关角色（spec-owner / backend-dev / frontend-dev / e2e-dev）。

## 一、为什么用 Gherkin

| 旧写法问题 | Gherkin 解法 |
|---|---|
| AC 一句话说不清「怎么算过」 | Then 必须是可判定的结果陈述 |
| 测试侧读不懂 AC（二义退回） | Given/When/Then 三段结构，前置、动作、结果分离 |
| e2e 前置数据与步骤混写 | Given 只写前置，When 只写动作 |
| P7 界面验收走场景没有统一口径 | 一个场景一条路径，步骤可对账 |

## 二、语法约定

```gherkin
功能: <功能名>（对应 F-xxx-<name>）

  背景:              # 可选：所有场景共享的前置
    假如 <共享前置>

  场景: <场景名>（唯一，中文，动词开头）
    假如 <前置状态>       # Given：数据与环境，可多行
    当 <动作>            # When：一次业务动作
    那么 <可判定的结果>   # Then：可观察的行为，可多行

  场景大纲: <场景名>    # 可选：参数化场景
    假如 <前置含 <参数>>
    当 <动作含 <参数>>
    那么 <结果含 <参数>>

    例子:
      | 参数 | 值 |
      | a   | 1  |
```

**中文关键字**：假如（Given）/ 当（When）/ 那么（Then）/ 并且（And）/ 背景（Background）/ 场景（Scenario）/ 场景大纲（Scenario Outline）/ 例子（Examples）。中英关键字不混用。

## 三、规则

1. **一场景一关注点**：一个场景只验证一条规则；多关注点拆场景，不用 并且 堆结果。
2. **Then 可判定**：Then 写可观察的输出（返回值、状态、落库行、界面文本），不写实现方式（「用 OCR 识别」❌ →「印章字段值为 present=false」✅）。
3. **When 一步一动作**：多步动作拆到 并且 行，每行一个用户/系统动作。
4. **编号挂钩**：每个场景名后挂 AC 编号——`场景: 重复提交被拒绝（AC-003）`，测试报告按此对账。
5. **场景名唯一且动词开头**：拒绝提交 / 返回差异清单 / 记录留痕。

## 四、源头规则（单向数据流）

**Gherkin 场景的源头是 spec.md 的 AC，不是测试侧。**

1. **唯一写作权**：AC 场景由 spec-owner 在 spec.md 里写；backend-dev、frontend-dev、e2e-dev 只做翻译（AC 场景 → 测试方法 / e2e 用例，一对一），不自创场景。
2. **可回溯**：每条测试用例能指回 spec.md 的场景名与 AC 号；指不回的用例是自创，退回。
3. **发现 AC 写不了**（三段填不齐、Then 不可判定）：不是自己改写，是退回 spec-owner 改 AC——AC 二义在源头修，不在测试侧补丁。
4. **口径变更**：先改 spec.md 的场景，再同步测试；不许反向（测试改了 spec 还没改）。

## 五、落点（谁用在哪）

| 角色 | 用法 |
|---|---|
| spec-owner | spec.md 的每条 AC-00n 写成 Gherkin 场景（Then 即「怎么算过」的答案） |
| backend-dev / frontend-dev | AC 的 Gherkin 场景直接映射单元测试方法：一个场景一个测试方法，方法注释保留场景名与 AC 号 |
| e2e-dev（P7） | e2e 用例按 Gherkin 组织：Given=前置数据，When=步骤，Then=预期。界面验收按场景名逐步操作，每步记录与 Then 对照 |

## 六、TDD 测试脚本约束（写进代码的结构）

测试脚本不只是「参考」场景——**脚本结构按 Gherkin 场景组织**，让场景 → 代码是机械映射，可逐行对账。

### 单元测试（JUnit 5）

本节用 JUnit 5 和 Python 示例说明结构。测试命令配置见 `SPEC-STANDARD.md` 第 14.2 节。

- **一个场景一个测试方法**，方法名或 `@DisplayName` = 场景名 + AC 号：

```java
@Test
@DisplayName("重复提交被拒绝（AC-003）")
void rejectDuplicateSubmission() {
    // 假如：已存在同单号提交（Given → arrange）
    givenExistingSubmission("SO-2026-001");
    // 当：再次提交（When → act）
    var result = service.submit(duplicateRequest());
    // 那么：拒绝且状态不变（Then → assert）
    assertThat(result.rejected()).isTrue();
    assertThat(countByNo("SO-2026-001")).isEqualTo(1);
}
```

- 三段注释（假如/当/那么）标注在代码内，对应场景三段；测试方法内三段顺序固定，不合并。
- **红绿的脚本侧含义**：TDD 写红测试时，Given/When 可先落（前置与动作真实），Then 断言在——此时实现未做，跑即红。实现完成后同一脚本转绿，**脚本本身不许改**（改了就不是同一场景）。

### e2e 用例（Python）

- **一个场景一个用例函数**，用例名 = 场景名；前置/步骤/预期三段对应 Given/When/Then：

```python
case("重复提交被拒绝（AC-003）")
def test_reject_duplicate():
    # 假如
    order = import_order("SO-2026-001")
    # 当
    resp = post_match(order.id)
    # 那么
    assert resp.status == "rejected"
    assert match_count(order.id) == 1
```

- 断言必须落在 Then 段——写在 When 段里的断言是自创场景，退回。

### 场景对账

backend-dev、frontend-dev 与 e2e-dev 各自对自己写的测试，在回报前逐场景对账：场景名 ↔ 测试方法名/用例名一一对应，三段注释齐全；多出来的测试方法是自创场景，删除或请 spec-owner 补 AC；少出来的场景是覆盖缺失，补齐。校验脚本按 `acceptance.<AC>.case` 核对每条 AC 的用例结果。

## 七、示例（四单匹配）

```gherkin
功能: 四单匹配草稿生成（F-001-draft-gen）

  场景: 四单齐全生成匹配草稿（AC-001）
    假如 已导入订单、出库单、发票、合同四单且单号一致
    当 发起匹配
    那么 生成匹配草稿，状态为「待确认」
    并且 草稿不直接入账

  场景: 印章未检出记 present=false（AC-002）
    假如 发票影像已解析且未检出印章
    当 生成检查项结论
    那么 印章字段 present=false
    并且 检查项结论为「印章未盖齐」，严重级按规则表
```

## 八、验证机制挂钩

- spec-owner 自查「AC 三问」升级为「三段完整性」：Given/When/Then 三段齐全、Then 可判定、场景名挂 AC 号——缺任一即重写。
- backend-dev、frontend-dev 的「红转绿」对照场景：测试方法与场景一对一，报告按场景名 → AC 号对账；红转绿过程中脚本不许改（改即换场景）。
- e2e-dev 的证据归档按场景名索引，每条 Then 一条执行证据。
- backend-dev、frontend-dev、e2e-dev 回报前各自逐场景对账（见第六节）。

## 九、测试 DSL（可执行投影）

DSL 是 AC 场景的可执行投影。源头仍是 `spec.md`，不是 DSL 文件。

| 项 | 规则 |
|---|---|
| 语法 | Gherkin。本文件第二节的语法约定全部适用 |
| 文件位置 | `docs/04-tests/unit/<feature>.feature`、`docs/04-tests/e2e/<feature>.feature`、`docs/04-tests/api/<feature>.feature` |
| 与 AC 关系 | 一对一。同名同号 |
| 事实源 | `spec.md` 为源。`.feature` 由脚本抽取生成。禁止手改 `.feature` |
| 禁止内容 | DOM 选择器、CSS、XPath、类名、函数名等技术名词 |
| Then | 只写可观察结果：返回值、状态、界面文本、落库行数 |
| 编译 | 一个场景一个测试方法。方法名含 AC 号 |

```gherkin
# 正确。写行为
当 用户再次提交相同单号
那么 返回 422

# 错误。写实现细节
当 I click "#submit-btn"
那么 response.status == 422
```

测试 DSL 规则见 `SPEC-STANDARD.md` 第 10.4 节。
