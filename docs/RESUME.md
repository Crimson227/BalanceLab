# BalanceLab · 简历项目描述

## 中文 · 技术研发 / 游戏工具

**BalanceLab 游戏数值仿真与多目标优化平台** ｜ Python、Node.js、Optuna、SALib、ECharts

- 在原有数值工坊上构建可复现的批量仿真和优化流程，隔离运行游戏原生规则，使用固定种子、多进程和独立逐击重放验证结果。单机四进程完成 10,000 条前 40 关路线仿真，实测 5.98 秒。
- 比较随机搜索、NSGA-II 与 TPE，结合帕累托筛选、Morris 敏感性分析与全因子消融定位跨关卡影响。三策略 192 对留出仿真中，平均通关耗时下降 6.02%，平均最慢关耗时下降 7.17%，最终平均升级等级不变。
- 接入《子午线》主线和《深渊游蛇》摄食子系统，复核 876 场战斗、25,469 个事件帧，定位 HTML 与 Cocos 构建的机器人成长差异。使用 GitHub Actions 自动执行数值回归及浏览器测试。

## 中文 · 数值策划 / 产品分析

**BalanceLab 游戏平衡分析工具** ｜ 设计目标、策略分层、仿真实验

- 将通关节奏、资源结余、成长等级和策略差异转化为可配置目标与约束。通过留出防御策略发现初版方案等级跌破下限，重设三策略验收条件。
- 在 192 对留出仿真中将前 40 关平均耗时从 644.58 秒降至 605.77 秒。用 32 种组合定位第 16 关调整引发的第 22 关退步，并对 48 对完整 460 关路线进行后续验证。

## English

**BalanceLab | Game balance simulation and multi-objective optimization**  
Python, Node.js, Optuna, SALib, ECharts, GitHub Actions

- Built a seeded, process-parallel simulator around native game rules. Ran 10,000 simulated 40-stage routes in 5.98 seconds on four local workers and checked 25,469 combat events across 876 battles against an independent evaluator.
- Benchmarked random search, NSGA-II and TPE. Selected a Pareto-efficient configuration that reduced mean clear time by 6.02% and mean worst-stage duration by 7.17% across 192 paired holdouts with unchanged mean final upgrade rank.
- Traced a downstream slowdown through a 32-condition factorial experiment and replayed the patch across 48 paired 460-stage campaigns. Automated numerical and browser checks in CI.

## 使用边界

面试中将其定位为个人项目，说明在旧工坊基础上使用 AI 辅助研发，以及自己实际负责、能够复现和解释的内容。没有线上用户指标。5.98 秒只适用于本机的 10,000 条 40 关路线批次。两版游蛇仅核对摄食，不将其描述为完整游戏 AI。
