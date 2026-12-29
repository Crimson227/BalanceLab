# Deployment and demo

## Local deployment

Use Python 3.9–3.12, Node.js 22, npm and a modern browser. Python 3.11 is used by CI. Start.command bootstraps a local environment and opens the app. The first start requires network access to package registries. Later starts use the installed dependencies. Stop the terminal process with Ctrl+C before starting a second instance.

```sh
git clone https://github.com/Crimson227/BalanceLab.git
cd BalanceLab
./Start.command
```

For Windows PowerShell, use a local checkout and the following commands.

```powershell
py -3.11 -m venv .venv-lab
.\.venv-lab\Scripts\python.exe -m pip install -r requirements.txt
npm ci
.\.venv-lab\Scripts\python.exe server.py --open
```

For headless use run python server.py from the repository root. Bind address is loopback on port 8765. Use trusted local inputs. There is no multi-user authentication or network deployment hardening. Completed user jobs live under local/ and are ignored by Git. Use JSON export to move a result. To reproduce the experiment, import its configuration. Restarting drops unfinished jobs.

## Two-minute demo

首页点 **体验目标调优 · 两关冰霜试炼**，保留 4 秒、10 金币，点 **开始调优**。展开 **为什么改这些参数？**，看看两个单独无效的改动如何合起来让玩家买得起升级。选择 **另存为调参副本** 保留两个版本。

### 自己的项目

1. 在 **游戏数据** 导入或编辑项目。旧站和本机应用的存储分开，首次迁移请导入原站导出的项目。
2. 在 **整体检查** 跑一次原版逐击检查。要看随机波动，点 **批量仿真**，勾选玩家策略。各策略用相同种子序列，可以导出每条路线。每次回访时长和观察期沿用项目设置。低频回访需留足观察时间。
3. 进 **解决方案**。过不了关就用 **自动修复**，沿用原来的「查找解决方案」、预览和应用。已通关就点 **按目标调优**，勾选允许修改的参数，设倍率范围。最多选 12 项，倍率 1 保持原值。物攻上下限同时缩放，按一项计。
4. 展开 **难度要求与玩家行为**。若每五关是 Boss，填 5，系统将第 5、10、15 等关单独统计。胜率为每条完整路线的过关数除以尝试次数，再跨路线平均。最慢关限制针对各路线最大单关用时的均值。批量仿真的战斗胜率按全体完整战斗汇总。
5. 在 **深度分析** 查看参数影响、未参与搜索的种子和策略表现。记录对应运行时的项目快照。修改项目后请重新调优。已验证的方案可以另存副本，原版仍在我的项目里。

### 原生游戏实验

1. 从快捷入口打开 **子午线 · 查看 40 关调参实验**。顶部数字是训练均值。选择单关耗时、结余金币和总等级，查看第 16、22、28 关。
2. 打开「方案对比」。按编号查看倍率，选中可行方案后点固定参数复验。它会创建一份独立结果。顶部可切回三策略复验。
3. 「参数影响分析」先看上下界结果对照，再向下看固定研究的 Morris 表。问题诊断页检查变慢关卡，「稳定性验证」页对照 460 关结果。
4. 从顶部切换到双策略探索，展示防御策略等级越界。算法基准页固定展示双目标研究，切换案例不会改写基准。
5. 配置实验里选择预设、算法、预算、种子和倍率。仅仿真基准会将倍率固定为 1，忽略搜索约束，复跑同一输入。运行实验会执行完整优化和留出。任务记录可查看进度，完成后在顶部重开。
6. 导出报告提供完整 JSON、曲线 CSV、配置 JSON、Markdown。曲线文件按训练集聚合，留出原始记录在完整 JSON 的 checks 内。

## Import contract

Use Classic to edit rules, map tables or convert older inputs. The optimizer accepts one connected game JSON with world and economy, or a configuration like [workshop.json](../configs/workshop.json). The home importer also handles original project archives. The advanced configuration importer extracts a saved game from a project without a draft. The imported model starts with two sample targets. Replace them with design targets and raise samples for random models. A raw model uses its configured strategy and schedule. The shared parameter catalog covers positive numeric bases for economy, player and enemy attributes, per-stage growth and enabled upgrades. A zero base cannot change through scaling. Rule-specific bounds still apply. Node and the editor share the same conversion rounded to nine decimal places. Up to twelve parameter groups can be active per study. Native game experiments keep their own schemas.

For Meridian use hp, idle and reward, optionally followed by a stage number such as hp16. A stage-specific value overrides a global one. To change the horizon, remove fields beyond it. Use balanced, output, defense, weapon, hull or aim. For Snake use value with dense, sparse or bot. Advanced JSON supports 1–12 ranges, 2–5 objectives, disjoint policy lists and inclusive constraints. A fixed [v,v] range replays a chosen multiplier. All multipliers must be in [0.25,4]. Large worker counts and horizons consume memory. Start small.

## Verification

Run the numerical commands in [README](../README.md). Use a second terminal for browser tests after starting the server.

```sh
node node_modules/playwright-core/cli.js install chromium --only-shell
npm run e2e
```

CI installs Chinese fonts and browser libraries on Ubuntu. The test switches all tabs, changes plotted metrics, checks the Morris and downstream sections, opens a 390 px mobile viewport, imports a Classic model, rejects an invalid budget, runs a four-trial job, verifies a downloaded JSON file and loads Classic with SheetJS. Screenshots are saved in docs/. Browser runs create local job history. Do not publish that folder.

![Mobile encounter view](mobile.png)
