# Engineering notes

## Source review

The upstream [workshop snapshot](https://github.com/Crimson227/idle-balance-workshop/tree/a4e05625081b9ccaeb04f0e9ff5038a994473ebb) compiles several JavaScript modules into a browser application. Its CommonJS core already separates combat, growth, income, attribution, validation and search. The extension imports that core directly. Classic retains the compiled UI with spreadsheet and research dependencies embedded for local use. The previous release's ancillary research archive and retired pages are excluded. The upstream build.py is retained for provenance and expects the old release layout. The active application serves web/ directly.

| Area | Existing capability | Integration decision |
|---|---|---|
| connected-core | Rational time and balances, status and channel rules, trace checks | Reuse unchanged in workshop.cjs and parity.cjs |
| connected-intake / preflight | Import mapping, rule validation, project conversion | Read a validated project snapshot in place |
| Growth and search | Estimate progression, explain waits, compare edits | Offer repair and constrained tuning in the same Solutions view |
| Native Meridian | Deterministic combat phase, upgrade, cooldown, gold ticks | Capture clear events in the original JS closure |
| Snake | Motion, spatial index, collision, consumption | Drive extracted consumption and scale methods with controlled encounters |

## Dependency choices

- [Optuna](https://github.com/optuna/optuna) supplies seeded samplers, ask/tell and Pareto/hypervolume calculations. Version 4.5.0 is pinned because the latter helpers live in internal modules. The test suite checks dominance and a frozen study. [pymoo](https://github.com/anyoptimization/pymoo) is a reasonable alternative for custom evolutionary operators. This study needs a single budget loop shared by TPE, random and NSGA-II.
- [SALib](https://github.com/SALib/SALib) supplies Morris trajectories and analysis in an optional environment. Full variance decomposition would need a larger evaluation design. Local two-endpoint perturbations are cheap enough for every job.
- [SimPy](https://simpy.readthedocs.io/en/latest/) schedules process events. Both the existing workshop and Meridian already define event ordering. Replacing their clocks would introduce a second set of tie-breaking and rounding semantics.
- [Apache ECharts](https://github.com/apache/echarts) renders local SVG charts. [Playwright](https://github.com/microsoft/playwright) checks the HTTP application in Chromium.

## Execution and reproducibility

The local HTTP server runs a single FIFO job executor. Each experiment owns a bounded pool of Python threads. Each active thread controls one persistent Node child over newline-delimited JSON. Numeric work happens in separate Node processes. Inputs and outputs stay ordered. The sampler receives one objective vector only when all policies for that trial finish. Changing worker count does not change suggestion order. Trials are not scheduled asynchronously.

Meridian invokes nativeGame.tick with a 5,000 ms budget. The original step function consumes partial battle durations, ends cooldowns, issues buys and crosses income boundaries. finishBattle records exact completion time inside the tick. A session break freezes the game, adds wall-clock time and grants nothing. For a clear at t integer milliseconds, calendar seconds equal t/1000 + floor((t−1)/(1000 × session)) × gap. A clear at a session boundary incurs no following break. These are idealized pause/resume visits. Classic retains its own offline rewards and return rules.

The native game mixes seed, stage and attempt into a critical phase. It does not roll independent Bernoulli hits. Snake uses a seeded 32-bit LCG only to supply external encounters. For each trial the runner uses the same contiguous seed block for all policies. Holdouts start 10,000 seeds later. Trial records preserve aggregate objectives and exact parameters. Baseline and selected runs also preserve per-seed terminal outcomes and per-stage mean curves. Other candidate traces can be regenerated from the recorded parameters. No user code is accepted by the server.

## Selection and failure semantics

Each of 2–5 objectives is a metric and a pair [target, scale]. Loss is absolute deviation divided by a positive scale. Lower is better. A zero target minimizes a nonnegative quantity. Peak is mean of route maxima. Spread is the range of policy means for time or Snake length. Wallet is unspent money after a clear, not gross income. Rank is the sum of purchased levels. The seconds metric refers to the final stage only.

Constraints are inclusive bounds on aggregate means. perPolicy also tests each policy mean except spread. Violations receive a penalty vector during sampling and are removed before dominance testing. If none survive, the job fails visibly. The selected trial minimizes Euclidean norm on the feasible nondominated set. Ties follow trial order. Scatter plots project the first two losses only. Multiple trials can map to identical outcomes due to integer rounding. The baseline is evaluated separately. A selected point can be worse than baseline on individual metrics.

Incomplete Classic routes abort the study. For highly failure-prone inputs, increase the observation window or narrow the box before search. The current pipeline has no censored-time or survival estimator. The trial storage is in memory until a job completes and atomically writes its result. The queue is not distributed or crash resumable.

## Evidence boundaries

The six Mac JS files in game/ match the archived 1.53 hashes and were extracted from the local remaster bundle alongside the 1.55 archive. They are run with an empty initial save and a no-op save callback. Only main campaign auto play is driven. Native parity uses a separate rational combat engine conditioned on native opening stats and phase. This checks hit timing and damage, not an independent reconstruction of every native subsystem. Historical end-to-end rows provide a second check. The Windows executable and rendering layer were not tested.

The Snake files retain source hashes. The Cocos JavaScript Web export supplied the second set of methods, with a standard array iterator replacing the bundle helper. The visual editor project is not required. Both versions use a fixed stream of synthetic food drops. Within the experiment each step supplies one drop, with no map traversal or respawn. The original games and prior workshop repository are not written to by this code.

## Diagnostic rules

Stage time greater than both 15 seconds and twice its predecessor triggers a spike. A prior wallet below next price and two or more mean attempts flags an affordability gap. A doubled wallet without a level increase, a five-stage rank plateau and a policy time ratio above 1.2 are review signals. Snake flags ten encounters without added captures. These heuristics identify candidates for controlled interventions. The separate factorial study tests all toggles of the selected Meridian patch. See [report](REPORT.md) for the resulting stage-22 explanation.


## One project, two search methods

The editor owns the IndexedDB project and the original repair workflow. Whole-game checks and target tuning take a copy of the validated model. A changed project cannot silently receive the previous job's inline results. The shared catalog in web/parameters.js drives both Node trials and browser copies. A multiplier of one preserves the stored decimal string. Attack bounds are scaled as a pair. Optional change limits select a subset with Optuna-sampled priorities. Unselected parameters stay at one, even when the active search interval excludes one.

Each complete route contributes one observation to the optimization means. A blocked training route invalidates its trial. An incomplete baseline or primary seed replay stops tuning and prompts a repair. An incomplete additional policy is listed with its seed and highest cleared stage. The separate batch mode retains incomplete routes in completion denominators and excludes them from clear-time quantiles. Continuous play, once-daily visits, six visits a day and reversed upgrade order are controlled schedule or queue interventions.

The comparison shows the best feasible sampled distance, least summed absolute multiplier change, shortest mean route peak and closest wallet. These labels may refer to the same trial. Alternative candidates need a fixed replay before copying. For a selected pair of edits A and B, the interaction for metric f is f(AB) − f(A) − f(B) + f(original). All other parameters stay at their original values and seed schedules match. This measures a local joint effect and does not establish a universal ranking.
