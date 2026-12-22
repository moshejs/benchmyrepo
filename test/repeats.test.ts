import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { overlap, passRange, wilson } from "../src/range.js";
import { computeStats, renderBadge, renderCard, renderHtml, repeated, terminalTable, verdict, writeReport } from "../src/report.js";
import { renderBlock } from "../src/readme.js";
import { runBenchmark } from "../src/run.js";
import { Store, type RunMeta, type RunResult, type Task } from "../src/store.js";
import { exec } from "../src/exec.js";
import { mineAndValidate } from "../src/mine.js";
import { detect } from "../src/detect.js";
import { makeFixture } from "./fixture.js";

const near = (a: number, b: number, eps = 0.002) => assert.ok(Math.abs(a - b) < eps, `${a} is not near ${b}`);
const width = (r: { low: number; high: number }) => r.high - r.low;

test("wilson matches published values", () => {
  // 2 of 8 and 0 of 10, 95%, no continuity correction.
  near(wilson(0.25, 8).low, 0.0715);
  near(wilson(0.25, 8).high, 0.5907);
  near(wilson(0, 10).low, 0);
  near(wilson(0, 10).high, 0.2775);
});

test("repeats that always agree add nothing; repeats that vary do", () => {
  const same = passRange([[5, 5], [5, 5], [0, 5], [0, 5], [0, 5], [0, 5], [0, 5], [0, 5]]);
  const once = wilson(0.25, 8);
  near(same.low, once.low);
  near(same.high, once.high);
  // The same 10 of 40, spread evenly over the tasks: worth 40 attempts.
  const spread = passRange([[1, 5], [1, 5], [1, 5], [1, 5], [1, 5], [1, 5], [2, 5], [2, 5]]);
  assert.ok(width(spread) < width(same) * 0.7);
  // Nothing to estimate the agreement from: as cautious as one attempt per task.
  near(width(passRange([[3, 3], [3, 3]])), width(wilson(1, 2)));
  near(width(passRange([[2, 5]])), width(wilson(0.4, 1)));
  assert.deepEqual(passRange([]), { low: 0, high: 1 });
});

test("the range covers the true rate about 95% of the time, at every level of task difficulty spread", () => {
  let s = 12345;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) >>> 8) / 0x7fffff;
  // The truth is the average over all PRs, half of which are easy and half hard by `gap`.
  for (const gap of [0, 0.3, 0.45]) {
    let hit = 0;
    const runs = 3000;
    for (let i = 0; i < runs; i++) {
      const tasks = Array.from({ length: 12 }, (): [number, number] => {
        const p = rnd() < 0.5 ? 0.5 + gap : 0.5 - gap;
        return [Array.from({ length: 5 }, () => (rnd() < p ? 1 : 0) as number).reduce((a, b) => a + b, 0), 5];
      });
      const r = passRange(tasks);
      if (r.low <= 0.5 && 0.5 <= r.high) hit++;
    }
    assert.ok(hit / runs > 0.92, `gap ${gap}: covered ${hit / runs}`);
  }
});

const meta: RunMeta = { runId: "r", repo: "click", startedAt: "2026-12-21T10:00:00Z", agents: [], taskIds: [], yolo: false, repeats: 5 };
/** `solved[i]` of 5 attempts on task i. */
const made = (agent: string, solved: number[]): RunResult[] =>
  solved.flatMap((n, t) =>
    Array.from({ length: 5 }, (_, i) => ({ taskId: `t${t}`, agent, attempt: i + 1, passed: i < n, status: i < n ? ("passed" as const) : ("failed" as const), agentMs: 1000, testMs: 1, costUsd: 0.1, linesChanged: 1, finishedAt: "" })),
  );
const tasks = Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, title: `Task ${i}`, mergedAt: "2026-11-01T00:00:00Z", goldLines: 1 }) as Task);

test("overlapping ranges are too close to call everywhere, and nobody gets a rank", () => {
  const results = [...made("a", [5, 4, 3, 2, 1, 0, 0, 3]), ...made("b", [4, 4, 3, 2, 1, 0, 0, 2])];
  const stats = computeStats(results);
  assert.ok(repeated(stats) && overlap(stats[0].range!, stats[1].range!));
  assert.equal(verdict(stats), "Too close to call: a, b (ranges overlap).");
  assert.match(terminalTable(stats), /^agent +solved +tasks +rate +range/);
  assert.match(renderBadge(stats), /too close to call/);
  const card = renderCard(meta, stats, 8);
  assert.doesNotMatch(card, /class="rank"/);
  assert.match(card, /Too close to call: a, b/);
  const html = renderHtml(meta, tasks, results, stats);
  assert.match(html, /<em>Too close to call<\/em> on click/);
  assert.match(html, /<span>3\/5<\/span>/);
  assert.doesNotMatch(html, /class="rank"/);
  const block = renderBlock(meta, results, "card.svg");
  assert.match(block, /8 merged PRs, 5 attempts each,/);
  assert.match(block, /Too close to call: a, b/);
  assert.doesNotMatch(block, /\| # \|/);
});

test("separate ranges name who is ahead and who is behind", () => {
  const best = made("best", Array(12).fill(5));
  const mid = made("mid", [5, 5, 4, 5, 5, 4, 5, 5, 5, 3, 5, 5]);
  const worst = made("worst", [1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(verdict(computeStats([...best, ...worst])), "best is ahead: its range doesn't overlap any other.");
  assert.equal(verdict(computeStats([...best, ...mid, ...worst])), "Too close to call: best, mid (ranges overlap). Behind best: worst.");
  assert.equal(verdict(computeStats([...made("x", [0, 0]), ...made("y", [0, 0])])), "Nobody solved anything.");
});

test("a run without repeats reports exactly what it did before", () => {
  const dir = new URL("../../test/fixtures/recorded-run/", import.meta.url);
  const results = readFileSync(new URL("results.jsonl", dir), "utf8").trim().split("\n").map((l) => JSON.parse(l) as RunResult);
  const stats = computeStats(results);
  assert.equal(repeated(stats), false);
  assert.ok(stats.every((s) => !("range" in s)));
  assert.match(terminalTable(stats), /^# +agent/);
});

const hasPytest = (await exec("python3", ["-m", "pytest", "--version"])).code === 0;

test("--repeats runs each task N times in fresh copies, and resumes only what is missing", { skip: !hasPytest && "pytest not installed", timeout: 120_000 }, async () => {
  const repo = await makeFixture();
  const side = mkdtempSync(join(tmpdir(), "bmr-flaky-"));
  try {
    const store = new Store(repo);
    store.ensure();
    // Solves subtract() on every other try; mkdir makes the counter safe when attempts run side by side.
    writeFileSync(
      join(side, "flaky.py"),
      `import sys, pathlib, os
prompt = pathlib.Path(sys.argv[1]).read_text()
src = pathlib.Path("calc.py"); code = src.read_text()
assert "def subtract" not in code or "divide" in prompt, "dirty copy"
if "subtract" in prompt:
    n = 0
    while True:
        try: os.mkdir(f"${side}/n{n}"); break
        except FileExistsError: n += 1
    code += "\\n\\ndef subtract(a, b):\\n    return a %s b\\n" % ("-" if n % 2 == 0 else "+")
else:
    code += "\\n# looked at it\\n"
src.write_text(code)
`,
    );
    const config = { ...detect(repo).config, agents: { flaky: `python3 ${join(side, "flaky.py")} {prompt_file}` } };
    store.writeConfig(config);
    await mineAndValidate(repo, store, config, { source: "git", limit: 50, maxGoldLines: 400, concurrency: 2, want: 10 }, () => {});
    const o = { agents: ["flaky"], tasks: store.listTasks(), concurrency: 3, repeats: 4, timeoutMin: 1, yolo: false, keep: false };
    const runId = await runBenchmark(repo, store, config, o, () => {});
    const results = store.readResults(runId);
    assert.equal(store.readRunMeta(runId).repeats, 4);
    assert.equal(results.length, 8);
    assert.equal(new Set(results.map((r) => `${r.taskId}|${r.attempt}`)).size, 8);
    assert.equal(results.filter((r) => r.passed).length, 2);
    assert.equal(results.filter((r) => r.status === "infra_error").length, 0);
    for (const r of results) assert.ok(existsSync(join(store.runDir(runId), "logs", `${r.taskId}__flaky__${r.attempt}.patch`)));

    // Drop two results, as if the run had been interrupted.
    writeFileSync(join(store.runDir(runId), "results.jsonl"), results.slice(0, 6).map((r) => JSON.stringify(r) + "\n").join(""));
    await runBenchmark(repo, store, config, { ...o, resumeRunId: runId }, () => {});
    const after = store.readResults(runId);
    assert.equal(after.length, 8);
    assert.equal(new Set(after.map((r) => `${r.taskId}|${r.attempt}`)).size, 8);
    const files = writeReport(store.runDir(runId), store.readRunMeta(runId), store.listTasks(), after);
    assert.match(readFileSync(files.markdown, "utf8"), /\| Agent \| Solved \| Tasks \| Rate \| Range \|/);
  } finally {
    rmSync(repo, { recursive: true, force: true });
    rmSync(side, { recursive: true, force: true });
  }
});
