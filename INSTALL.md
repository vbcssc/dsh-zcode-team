# 安装

## 前置：装进哪个 profile

**`desktop`**。本机只有
`C:\Users\Administrator\.dsh\profiles\desktop\package.json` 的 `dsh.profile.bundles`
里选了 `@deepseek-ai/dsh-experimental-agent-team-profile`。

本 preset **不挂载** Team 运行时（`agent-team` / `tool-agent-team` / `ui-agent-team`），它只做
三件事：门控六行子代理工具、移除一行会与 `team:policy` 冲突的插件、换掉 persona 的委派段。

所以它必须和 `@deepseek-ai/dsh-experimental-agent-team-profile` **装在同一个 profile**。装在
没选该 bundle 的 profile 上，preset 仍会出现、仍可选，但没有 `spawn_teammate`，提示词会如实
说明本部署没有委派机制并让模型自己做——这是 `src/brief.js` 门控在 `agentTeams` 服务上的结果，
不是故障。

## 依赖关系

`dsh-zcode-team` 复用 `dsh-zcode` 的生成器与 persona，因此：

* `dsh-zcode` 与 `dsh-zcode-mode` 必须能被 profile 解析到（本仓库的 `package.json` 把
  `dsh-zcode` 声明成 peerDependency）。
* `dsh-zcode-team` 与 `dsh-zcode` 的 preset 行 id 不同（`zcode-team` vs `zcode`），可以并存；
  两者都选时菜单里会出现两行，各管各的。

## 自动安装

```sh
dsh plugin --profile desktop add file:/D:/docker_and_big_models/开源仓库-分析区/dsh-zcode-team
```

`file:` 后面的路径用正斜杠；盘符大小写不敏感。

## 手动安装

`dsh plugin add` 不可用时（例如目标是桌面应用自己的 profile，会被拒绝），两步手工做同样的事：

**1. 让 profile 能解析到包。** 本机的兄弟 bundle 都是以 junction 形式挂在 profile 的
`node_modules` 里的，本包照做：

```bat
cd %USERPROFILE%\.dsh\profiles\desktop
set MSYS2_ARG_CONV_EXCL=*
cmd /c "mklink /J node_modules\dsh-zcode-team D:\docker_and_big_models\开源仓库-分析区\dsh-zcode-team"
```

`MSYS2_ARG_CONV_EXCL=*` 不能省。Git Bash 会把反斜杠参数当成路径改写，`mklink` 收到的路径
就不存在了，报 `The system cannot find the path specified`。另外 `ln -s` 在本机静默不建链接。

**2. 把 bundle 加进选择列表。** 编辑 `desktop/package.json`，在
`dsh.profile.bundles` 数组末尾加：

```json
"dsh-zcode-team"
```

位置有讲究：`@deepseek-ai/dsh-experimental-agent-team-profile` 必须在它**之前**或之后都可以，
但 `dsh-zcode-mode` 与 `dsh-zcode` 必须在它之前——本包的 patch 是这三者渲染结果之上的叠加。

## 验证

```sh
cd "D:/docker_and_big_models/开源仓库-分析区/dsh-zcode-team"
npm run preset   # 重新生成 cordis.patch.yml（唯一写者）
npm run check    # 31 项静态检查，不需要 dsh 安装
npm run unit     # brief 段的门控与内容
npm run verify   # 真装真起（需要磁盘上可解析的 dsh 安装）
```

`npm run verify` 在本机会抛 `cannot locate the dsh installation`：dsh 跑在 `app.asar` 里，
`discoverInstallAnchor()` 找不到磁盘锚点。这不是本包的缺陷，`dsh-zcode` 与 `dsh-zcode-ptc`
的同名脚本在本机同样抛。

本机可用的装载验证是 `dsh --profile <name> --dump-config`：它输出组合后的完整插件树，
可以直接核对六条 `disabled: true` 落在委派行上、`zcode-team-brief` 行存在、
`zcode-subagent-return-guidance` 不在预设块里。
