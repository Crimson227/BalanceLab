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

先在首页点 **体验自动调参 · 两关冰霜试炼**。第一关给 10 金币，升级要 11 金币。保留目标 4 秒、10 金币，点击 **开始自动调参**。查看具体变动后选择 **另存为调参副本**。再点 **方案对比 → 打开原项目**，检查原来的 5 秒方案。自己的项目可以通过首页导入或继续编辑，点 **自动调参** 直接读取当前模型。旧站和本机应用使用不同浏览器存储，跨站迁移需一次性导出原项目并在新首页导入。草稿先在编辑器里确认。自动调参要求当前配置能在观察期内通关。

1. 从快捷入口打开 **子午线 · 查看 40 关调参实验**。顶部数字是训练均值。选择单关耗时、结余金币和总等级，查看第 16、22、28 关。
2. 打开帕累托前沿。按编号查看倍率，选中可行方案后点固定参数复验。它会创建一份独立结果。顶部可切回三策略复验。
3. 参数敏感性页先看局部端点，再向下看固定研究的 Morris 表。问题诊断页检查变慢关卡，留出验证页对照 460 关结果。
4. 从顶部切换到双策略探索，展示防御策略等级越界。算法基准页固定展示双目标研究，切换案例不会改写基准。
5. 配置实验里选择预设、算法、预算、种子和倍率。仅仿真基准会将倍率固定为 1，忽略搜索约束，复跑同一输入。运行实验会执行完整优化和留出。任务记录可查看进度，完成后在顶部重开。
6. 导出报告提供完整 JSON、曲线 CSV、配置 JSON、Markdown。曲线文件按训练集聚合，留出原始记录在完整 JSON 的 checks 内。

## Import contract

Use Classic to edit rules, map tables or convert older inputs. The optimizer accepts one connected game JSON with world and economy, or a configuration like [workshop.json](../configs/workshop.json). The home importer also handles original project archives. The advanced configuration importer extracts a saved game from a project without a draft. The imported model starts with two sample targets. Replace them with design targets and raise samples for random models. A raw model uses its configured strategy and schedule. Only costScale, rewardScale and incomePerSecond are tunable multipliers here. Multiplication is serialized to six decimal places. A zero base stays zero.

For Meridian use hp, idle and reward, optionally followed by a stage number such as hp16. A stage-specific value overrides a global one. To change the horizon, remove fields beyond it. Use balanced, output, defense, weapon, hull or aim. For Snake use value with dense, sparse or bot. Advanced JSON supports 1–12 ranges, 2–5 objectives, disjoint policy lists and inclusive constraints. A fixed [v,v] range replays a chosen multiplier. All multipliers must be in [0.25,4]. Large worker counts and horizons consume memory. Start small.

## Verification

Run the numerical commands in [README](../README.md). Use a second terminal for browser tests after starting the server.

```sh
node node_modules/playwright-core/cli.js install chromium --only-shell
npm run e2e
```

CI installs Chinese fonts and browser libraries on Ubuntu. The test switches all tabs, changes plotted metrics, checks the Morris and downstream sections, opens a 390 px mobile viewport, imports a Classic model, rejects an invalid budget, runs a four-trial job, verifies a downloaded JSON file and loads Classic with SheetJS. Screenshots are saved in docs/. Browser runs create local job history. Do not publish that folder.

![Mobile encounter view](mobile.png)
