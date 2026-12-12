# BalanceLab

**A reproducible game balance workbench for testing progression changes against executable game rules.** Configure an experiment, compare competing designs, then replay the selected patch on held-out seeds and strategies.

[Run locally](docs/OPERATIONS.md) · [中文实验报告](docs/REPORT.md) · [Architecture](docs/ENGINEERING.md) · [Interview guide](docs/INTERVIEW.md) · [Résumé](docs/RESUME.md) · [CI](https://github.com/Crimson227/BalanceLab/actions)

![Meridian timing and projected Pareto set](docs/overview.png)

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

1. From **数值工坊**, try **体验自动调参 · 两关冰霜试炼**. Set a time and coin target, run the search and use **另存为调参副本** to keep both versions. For the full campaign study, choose **子午线 · 查看 40 关调参实验**. Switch the curve from time to coins or upgrade rank.
2. Use **帕累托前沿** to inspect trial #122 or select another feasible point. **固定参数复验** runs that point as a separate job.
3. Check **问题诊断** for stage-level regressions and **留出验证** for unseen seeds.
4. In your own project, choose **自动调参**. **自定义范围与算法** exposes the search settings. The original editor and results stay available while you review candidates. Export JSON, CSV or Markdown using **导出报告**.

![Candidate inspection](docs/frontier.png)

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
python lab.py meridian robust snake workshop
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
