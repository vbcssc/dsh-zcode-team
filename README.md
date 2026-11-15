# dsh-zcode-team

`dsh-zcode` 的团队版：保留 ZCode 模式的形状（身份与行为约束 persona、处境注入、具名子代理
行），但**只有一条委派通道**——`spawn_teammate`。

不改动 Harness 源码。它是一个纯 patch bundle，全部内容由生成器写进 `cordis.patch.yml`。

## 为什么需要它

`dsh-zcode` 同时挂着两套委派机制：`subagent` / `subagent_fork` / `subagent_explore` /
`subagent_general`，以及 Agent Team 的 `spawn_teammate`。两者都能把工作交出去，但记账方式
不同——

* 子代理按 **UUID 寻址**，只能和直接父/直接子说话（消息拓扑是树），没有共享任务板；委派时
  可指定 `agent_preset` 与独立模型。
* Team 成员按**名字寻址**，同一 Team 内任意成员可互相 `send_message`（全连接），有
  `team_task_*` 任务板与 `wait_agent`，名册写进 Lead 的会话日志，重启后能重建；但只有 Lead
  能建人，且不能给成员指定 preset 或模型。

注意两者**共用同一个执行引擎**：`TeamService` 的 `inject` 里就有 `subagents`，
`spawn_teammate` 最终调 `ctx.subagents.startActivation()`。不是两套运行时，是同一引擎上的
两套编排层。也正因为如此，"子代理一次性、Team 持久"是错的——`spawn` provider 有
`prepareContinuable()`，子代理 idle 后同样能被 `send_message` 唤起、能冷恢复；只有
`codex`/`claude-code` 这类没有该能力的外部后端才真的不能再续。

两套并存时，模型没有依据在它们之间选，实测会退化成"用第一个想起来的那个"。这个 preset 把
选择消掉：只剩 Team。

## 相对 `dsh-zcode` 三处改动

前两处由生成器写进 `cordis.patch.yml`，第三处是一个插件行加它自己的源码。

**1. 六行子代理工具被门控**（`disabled: true`，行仍在，只是不挂载）

| 行 | 原本提供 |
|---|---|
| `tool-subagent-control` | `send_message`、`interrupt_agent`（**Team 行也注册这两个名字**） |
| `tool-subagent-list-agents` | `list_agents`（**Team 行也注册**） |
| `tool-subagent` | `subagent` |
| `tool-subagent-fork` | `subagent_fork` |
| `tool-subagent-zcode-explore` | `subagent_explore` |
| `tool-subagent-zcode-general` | `subagent_general` |

前两行必须门控：Team 的 `tool-agent-team` 自己也注册 `send_message` / `interrupt_agent` /
`list_agents`，同名重复注册在加载时抛异常。注意两边签名不同——Team 用 `target`，子代理用
`agent_id`。

**2. `zcode-subagent-return-guidance` 被移除**

它不是一个委派工具，而是一个 `tools/post-execute` 监听器：拿到成功的 `subagent` 激活结果后，
往结果里追加一段"结束回合、不要等待"的指引。在本组合里那四个工具名都不存在，它永远不会触发；
但如果上游哪天放宽了名字集合，它会对着 `spawn_teammate` 触发，而它说的是"别等"——这与
`team:policy` 的「给最终答案前必须等必需的 teammate」直接冲突。

**移除而不是门控**：留一条 `disabled: true` 会读作"本 bundle 也许哪天会打开它"，而这里它
在任何配置下都不该存在。

**3. persona 的 `# Delegation` 正文被替换**

原文有一大段逐条讲 `subagent_explore` 与 `subagent_general` 怎么分流、brief 要写什么。这四类
工具在本组合里都不存在，留着它就是提示词里关于委派的最长一段在描述一个没有的能力。

替换成 `text/persona-delegation.md`：说明四个工具不在组合里，工作只从 Agent Team 走，并把
具体规则指回 `team:brief` 段（由 `dsh-agent-team-tools` 提供）。

**替换只覆盖标题到审批段之前**：`# Delegation` 末尾还夹着一段与委派无关的全局规则
（"For actions that are hard to reverse or outward-facing, confirm first…"）。按标题边界整段
替换会把它一起删掉，而别处没有重述——紧跟的 `# Git` 只讲 commit/push 授权。生成器用
`APPROVAL_ANCHOR` 定位该段起点，锚点之后到下一个标题之间原样带过；锚点缺失时抛错而不是猜。

**4. ~~新增 `src/brief.js`（`zcode-team:brief` 段）~~ —— 已撤（2026-11-09）**

下面这段描述的是撤掉之前的设计。段落文本已移交给 `dsh-agent-team-tools`：它通过 `activePresets`
把 `team:formation` 与 `team:brief` 只发给 `zcode-team`。本包现在只贡献组合，不贡献提示词段落。

`team:policy` 讲了共享文件系统、写作用域、任务依赖、`inactive` 的含义、对等消息格式，以及
Lead 必须等必需的 teammate。它没讲的是：一个 teammate 的 `prompt` 里必须有什么。

这段讲四要点（目标与路径、验收条件、约束、汇报节奏），并重点展开第四条：**边干边报**。
理由不是礼貌，是时序——晚到的事实改不了已经建立在它上面的计划；这一点双向成立，Lead
也要在前提变化时立刻 `send_message` 成员，而不是等它的结果。同时明确排除"进度流水账"
（只说还在干活、不说发现了什么），否则「多汇报」会退化成噪声。

这段 Lead 和 teammate **都会读到**：子继承父 preset 的段落（`applyChildComposition` →
`composeFrom`），所以措辞必须对称，不能写成"你指示它汇报"。

**Team 工具行**：本预设的子列表末尾挂 `- id: agent-team-tools` / `name: 'dsh-agent-team-tools'`，
把九个 Team 工具与四段提示词装进这个 Agent 的作用域；`check-patch` 里有一条 "the Team tool row is
mounted by this preset" 守着它。运行时（`agent-team`）与面板（`ui-agent-team`）由
`dsh-agent-team-tools` 的 bundle 在 profile 级插入——那是进程级服务，进预设会变成每个 Agent
一份名册，Lead 与队友就互相看不见了。


## 装配结果

委派只剩：

```ts
const { member } = await tools.spawn_teammate({
  name: 'parser-fix',
  description: '修好解析器',
  prompt: '……完整 brief……',
  context: 'fresh',
})
```

`list_agents` / `send_message` / `wait_agent` / `interrupt_agent` / `team_task_*` 由 Team 行
提供，参数用成员**名字**（`target`）而非 UUID。

## 本包不挂载什么

Team 运行时本身。`agent-team` / `tool-agent-team` / `ui-agent-team` 来自
`@deepseek-ai/dsh-experimental-agent-team-profile`，由 profile 作为 bundle 选中。在这里重述它们
会在任何已经选了那个 bundle 的 profile 里注册第二个 `agentTeams` 服务，而重复服务注册在加载
时就会失败。

## 为什么行是门控而不是删除

删掉会让子列表与 standard 的差异变得无法与上游漂移区分：一个改名或新增委派行的 dsh 版本会
留下陈旧列表，而生成器继续报成功。门控保留行，id 集合断言仍能抓住漂移。`disabled: true` 也
正是 `dsh-zcode` 对 `tool-schedule` 用的形式。

## 为什么门控在渲染之后

两行具名子代理不在 standard 的子列表里，是 `dsh-zcode` 渲染时插入的。前置门控得先复现插入
顺序、再把结果交回给会再插一次的那个 render。

## 验证

```sh
npm run preset   # 重新生成 cordis.patch.yml（唯一写者，必须字节幂等）
npm run check    # 31 项：身份重贴、门控就地、行数锁定、无提示词行残留、persona 正文替换、
                 #       审批段保留、再生成字节一致。任何机器可跑
npm run verify   # 真装真起，读活注册表（需要磁盘上可解析的 dsh 安装）
```

`check` 在**任何**机器上都能跑。`verify` 需要能 `discoverInstallAnchor()` 定位到
磁盘上的 dsh 包；本机 dsh 跑在 `app.asar` 里，该脚本会抛 `cannot locate the dsh installation`
——不是本包的缺陷，`dsh-zcode` 与 `dsh-zcode-ptc` 的同名脚本在本机同样抛。

本机可用的装载验证是 `dsh --profile <name> --dump-config`：输出组合后的完整插件树，可核对
六条门控落在委派行上、预设块里没有任何提示词行、`zcode-subagent-return-guidance` 不在预设块内。

## 目录

```
src/index.js              空模块，说明本包是纯 patch bundle
text/persona-delegation.md  替换 persona 的 # Delegation 正文
cordis.patch.yml          生成产物，不要手改
scripts/make-preset.mjs   唯一写者
scripts/check-patch.mjs   静态检查（无需 dsh 安装）
scripts/verify-mount.mjs  真装真起（需要 dsh 安装）
```

## License

UNLICENSED — 私有包，不发布。
