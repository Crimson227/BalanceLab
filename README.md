# BalanceLab

**A reproducible game balance workbench for testing progression changes against executable game rules.** Configure an experiment, compare competing designs, then replay the selected patch on held-out seeds and strategies.

[Run locally](docs/OPERATIONS.md) · [中文实验报告](docs/REPORT.md) · [Architecture](docs/ENGINEERING.md) · [Interview guide](docs/INTERVIEW.md) · [Résumé](docs/RESUME.md) · [CI](https://github.com/Crimson227/BalanceLab/actions)

![Workshop solution comparison](docs/solutions.png)

## What changed in Meridian?

A search over stages 1–40 produced a candidate that saved **38.81 simulated seconds** on average across **192 paired holdouts**. Stage 22 got **2.52 seconds slower**. That regression is visible in the diagnostics view. A second replay applied the patch only to stages 1–40 and followed each run through stage 460.

| Held-out metric | Shipped rules | Candidate #122 |
|---|---:|---:|
| Mean time to stage 40 clear | 644.58 s | 605.77 s |
| Mean of each run's slowest stage | 110.00 s | 102.11 s |
| Fastest-to-slowest policy gap | 184.57 s | 166.26 s |
| Final unspent coins | 131.00 | 128.99 |
| Final upgrade rank | 22.67 | 22.67 |

[Configuration](configs/robust.json) · [Trials and paired outcomes](runs/robust.json) · [Full campaign follow-up](runs/downstream.json) · [Frame parity](runs/parity.json)

These numbers describe automated policies in one version of the game. No player or retention data was used.

## Quick start

Use Python 3.9–3.12 and Node.js 22 with npm. On macOS, double-click **Start.command**. On Linux or macOS, run the following in a checkout.

```sh
./Start.command
```

The launcher installs dependencies on first use and opens [localhost](http://127.0.0.1:8765/). Results stay in the local checkout. For Windows and manual installation, see [deployment](docs/OPERATIONS.md).

1. Try **体验目标调优 · 两关冰霜试炼**. Keep the 4-second and 10-coin targets. Choose **开始调优**, then expand **为什么改这些参数？**. Each individual edit takes five seconds. Together they fund an upgrade and cut one second. [Replay configuration](configs/icejoint.json) · [Paired evidence](runs/icejoint.json).
2. For your own project, use **游戏数据 → 整体检查**. Run the original trace or choose **批量仿真** to measure completion and time quantiles over up to 10,000 routes per policy. [Random damage case](configs/icebatch.json) · [10,000 route records](runs/icebatch.json).
3. Open **解决方案**. Use **自动修复** to investigate a blocked route, **按目标调优** to select editable parameters and constraints, and **深度分析** to inspect the frontier, held-out results and regressions. Use **另存为调参副本** to retain the original project. **导出报告** offers JSON, CSV and Markdown.
4. To inspect the separate native game experiment, open **子午线 · 查看 40 关调参实验** from the home page. Select a feasible point under **帕累托前沿** and use **固定参数复验** to replay it.

![Candidate inspection](docs/frontier.png)

### Watch a local game folder

Click the persistent directory status to return to the monitor. Filter by warnings or the most recent numerical changes, search for files and fields, and expand each group to inspect its sources.

Choose **自动检测目录 → 选择游戏目录** in the workshop. Desktop Chrome and Edge can remember a read-only folder handle and check for changes every five seconds while the page is open. Other browsers may offer a single scan. Use **立即复检** to force a refresh, **暂停** to pause, or **断开目录** to forget the folder.

The scanner runs every configured workshop seed and distinguishes successful clears from target attainment. It checks Meridian 3.0 reports, battle replays, numeric tables (JSON, Excel, CSV, TSV) and static stage arrays in Rules.js. Unrecognized combat fields and conflicting units block estimates. Field coverage counts attributes and stage columns. The scanner never executes game scripts or changes an active project.

Keep each version in its own folder. The scanner can combine player, enemy, stages, upgrades and economy inputs in the same folder or corresponding subfolders. Explicit stage values override enemy defaults. Conflicting versions and duplicate fields stop the merge. Use **另存为项目副本** for a separate editable copy when the editor can represent the progression exactly. Nonlinear rows are simulated directly. Automatic estimates use fixed physical damage, seed 42 and workshop defaults.

The last two distinct valid results in the current connection show changes in clear time, battle win rate, longest stall, first failure and spending. Reloading resets the comparison. Limits are 20,000 entries, 500 candidate files and 15 MiB per file.

## How it works

```mermaid
flowchart TD
  UI[Browser workbench] --> API[Local job queue]
  API --> Study[Optuna study]
  Study --> Pool[Ordered process pool]
  Pool --> Native[Meridian native JS]
  Pool --> Classic[Classic rule engine]
  Pool --> Snake[Snake encounter model]
  Native --> Metrics[Per-seed outcomes]
  Classic --> Metrics
  Snake --> Metrics
  Metrics --> Select[Feasibility and Pareto selection]
  Select --> Replay[Paired holdouts]
  Replay --> Evidence[Curves and diagnostics]
  Native --> Audit[Independent hit replay]
  Classic --> Audit
```

- **Simulation.** Native event stepping, deterministic seed schedules, multiple upgrade policies, explicit session gaps and ordered parallel batches.
- **Search.** Random search, NSGA-II and multi-objective TPE through Optuna. Hard feasibility filters, normalized target distances and full-dimensional Pareto selection.
- **Sensitivity.** Candidate-specific endpoint perturbations plus a separate SALib Morris screening over the five-dimensional Meridian box.
- **Verification.** Nine historical campaigns, a synthetic ledger matrix, a separate combat evaluator and a cross-build Snake comparison. The Classic workspace retains its rule editor, spreadsheets, hit logs, purchase logic and return schedules.

## Reproduce the evidence

From the repository root, activate the launcher's virtual environment first. The commands below regenerate tracked reports. Use a fresh checkout to keep the original timing records intact.

```sh
. .venv-lab/bin/activate
npm test
python -m unittest -v
node matrix.cjs
python lab.py meridian robust snake workshop icejoint icebatch
node parity.cjs
node versions.cjs
python uncertainty.py
python downstream.py
python ablation.py
python batch.py
python benchmark.py
pip install -r requirements-analysis.txt
python screening.py
```

The [10,000-route batch](runs/batch.json) includes process startup, serialization and CSV writes. It does not include optimizer time. The [algorithm comparison](runs/benchmark.json) uses warmed workers and five independent sampler seeds. Reproducing the numerical evidence matters more than matching wall-clock measurements.

## Scope and provenance

BalanceLab incorporates [Idle Balance Workshop](https://github.com/Crimson227/idle-balance-workshop/tree/a4e05625081b9ccaeb04f0e9ff5038a994473ebb), a frozen Mac game logic snapshot and small extracted Snake methods. See [engineering notes](docs/ENGINEERING.md) for precise assumptions, dependencies and limits. Game art, executables and player saves are excluded. Review redistribution rights before making this repository public.
