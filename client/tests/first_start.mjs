#!/usr/bin/env node
// Starts that draw: opens each world as on a computer that never had the app (an empty home folder, so no shader and no
// render pipeline is kept from before), waits until everybody is in, and then starts it once more with what the first
// start kept. Godot 4.7.2 can stand still there for good when loads take all of its worker threads (decision 98;
// AppQuit.request_load in client/app/app_quit.gd). Other checks start the finished app headless, so they cannot see it.
//
//   node client/tests/first_start.mjs --app="client/build/macos/Agent Office.app" --worlds=soccer,padel
//
//   --app=<path>        the finished app: the .app folder on a Mac, the .exe on Windows (its .pck beside it)
//   --threads=0         the size of Godot's worker pool (0: as many as the computer's processors, what a person's app
//                       has). Only with --project: the finished app reads no settings from beside it
//                       (application/config/disable_project_settings_override.template)
//   --worlds=a,b        what to open, each from an empty home folder: office (the demo), soccer, padel
//   --starts=2          the starts of each world with the same home folder (1: only the first)
//   --times=1           all of that so many times
//   --limit=420         seconds a start gets until everybody is in; one that uses no processor time is stopped sooner
//   --loads=on          how the app loads, to measure: on (all at once, spread over the threads, as it did before) or off
//                       (as a first start does, also later ones) (--spread-loads)
//   --off=fog           drawn without these effects (--fx-off). GitHub's Macs need it: their GPU is a virtual one, which
//                       cannot draw the volumetric fog, and the finished app crashes there (no Mac that people have does)
//   --out=<folder>      where the logs go (default: a temporary folder)
//   --project=client    the project with Godot's editor (--app=<Godot>) in place of the finished app: nothing is baked
//
// Opens windows: for CI's computers, or a Mac whose windows may come and go.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const opt = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([a-z]+)=(.*)$/s);
  if (!m) { console.error(`first_start: what is ${a}?`); process.exit(2); }
  return [m[1], m[2]];
}));
const threads = Number(opt.threads ?? 0);
const worlds = (opt.worlds ?? "soccer,office").split(",").filter(Boolean);
const limit = Number(opt.limit ?? 420);
const starts = Number(opt.starts ?? 2);
const times = Number(opt.times ?? 1);
const STILL_S = Number(opt.still ?? 40);   // this long with (almost) no processor time: the app stands still
const CLOSE_S = 30;          // to close, once everybody is in
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "first-start-"));
const out = path.resolve(opt.out ?? path.join(tmp, "out"));
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The app in a folder of its own: the app given stays as it is. The project gets its pool's size in an override.cfg.
function prepare() {
  if (!opt.app || !fs.existsSync(opt.app)) { console.error(`first_start: no app at ${opt.app}`); process.exit(2); }
  if (threads > 0 && !opt.project) { console.error("first_start: --threads needs --project (a finished app reads no override.cfg)"); process.exit(2); }
  const override = threads > 0 ? `[threading]\n\nworker_pool/max_threads=${threads}\n` : "";
  if (opt.project) {
    const file = path.join(opt.project, "override.cfg");
    if (fs.existsSync(file)) { console.error(`first_start: ${file} is there already`); process.exit(2); }
    if (override) fs.writeFileSync(file, override);
    return { exe: path.resolve(opt.app), engine: ["--path", path.resolve(opt.project)], done: () => fs.rmSync(file, { force: true }) };
  }
  const mac = opt.app.replace(/\/$/, "").endsWith(".app");
  const from = path.resolve(mac ? opt.app : path.dirname(opt.app));
  const to = path.join(tmp, mac ? path.basename(from) : "app");
  if (process.platform === "win32") fs.cpSync(from, to, { recursive: true });
  else if (spawnSync("cp", [process.platform === "darwin" ? "-cR" : "-R", from, to]).status !== 0) throw new Error("first_start: cp failed");
  const dir = mac ? path.join(to, "Contents", "MacOS") : to;
  const exe = path.join(dir, mac ? fs.readdirSync(dir)[0] : path.basename(opt.app));
  return { exe, engine: [], done: () => {} };
}

// The processor time a process has used, in seconds (NaN when it is gone).
function cpu(pid) {
  if (process.platform === "win32") {
    // (an app that ends while PowerShell asks gives no number: [long] of nothing would be 0, and look like a standstill)
    const r = spawnSync("powershell", ["-NoProfile", "-Command",
      `$t = (Get-Process -Id ${pid} -ErrorAction SilentlyContinue).TotalProcessorTime; if ($t) { [long]$t.TotalMilliseconds }`], { encoding: "utf8" });
    return parseInt(r.stdout, 10) / 1000;
  }
  const r = spawnSync("ps", ["-o", "time=", "-p", String(pid)], { encoding: "utf8" });   // [[dd-]hh:]mm:ss[.cc]
  return r.stdout.trim() ? r.stdout.trim().split(/[:-]/).reduce((s, p) => s * 60 + parseFloat(p), 0) : NaN;
}

const steps = (file) => !fs.existsSync(file) ? {} : Object.fromEntries(fs.readFileSync(file, "utf8").split("\n").filter(Boolean)
  .map((l) => { try { const j = JSON.parse(l); return [j.m, j]; } catch { return ["", {}]; } }));
const s = (ms) => ms === undefined ? "-" : (ms / 1000).toFixed(1);

const compiled = (home) => fs.readdirSync(home, { recursive: true }).filter((f) => /shader_cache/.test(f) && f.endsWith(".cache")).length;

async function start(app, world, home, nth, time) {
  const name = `${world}-${threads}${opt.loads ? `-${opt.loads}` : ""}-${time}-${nth}`;
  const kept = compiled(home);
  const report = path.join(out, `${name}.jsonl`);
  const log = path.join(out, `${name}.log`);
  fs.rmSync(report, { force: true });
  const fd = fs.openSync(log, "w");
  const args = [...app.engine, "--audio-driver", "Dummy", "--log-file", path.join(out, `${name}.godot.log`), "--",
    "--window=960x540", world === "office" ? "--demo" : `--world=${world}`, "--quit-at=people_in", `--e2e-report=${report}`];
  if (opt.loads) args.push(`--spread-loads=${opt.loads}`);
  if (opt.off) args.push(`--fx-off=${opt.off}`);
  const env = { ...process.env, HOME: home, APPDATA: home, LOCALAPPDATA: home, XDG_DATA_HOME: home, XDG_CONFIG_HOME: home, XDG_CACHE_HOME: home };
  const t0 = Date.now();
  const p = spawn(app.exe, args, { env, stdio: ["ignore", fd, fd] });
  let code = null;
  p.on("exit", (c, sig) => { code = sig ?? c; });
  p.on("error", (e) => { code = e.message; });
  const used = [];        // [time, processor seconds], the newest last
  let inAt = 0, bad = "";
  while (code === null) {
    await sleep(500);
    const now = Date.now();
    if (!inAt && steps(report).people_in !== undefined) inAt = now;
    if (inAt && now - inAt > CLOSE_S * 1000) bad = `everybody was in, but the app did not close within ${CLOSE_S} s`;
    else if (!inAt && now - t0 > limit * 1000) bad = `not everybody was in after ${limit} s`;
    else if (!inAt && (!used.length || now - used.at(-1)[0] > 5000)) {
      used.push([now, cpu(p.pid)]);
      const then = used.findLast((u) => now - u[0] >= STILL_S * 1000);
      if (then && used.at(-1)[1] - then[1] < STILL_S * 0.01) bad = `the app stood still: no processor time for ${STILL_S} s`;
    }
    if (bad) {
      if (process.platform === "darwin") spawnSync("sample", [String(p.pid), "2", "-mayDie", "-file", path.join(out, `${name}.sample.txt`)]);
      else if (process.platform === "linux") fs.writeFileSync(path.join(out, `${name}.sample.txt`),
        spawnSync("gdb", ["-p", String(p.pid), "-batch", "-ex", "thread apply all bt 24"], { encoding: "utf8", maxBuffer: 1 << 26 }).stdout ?? "");
      p.kill("SIGKILL");
      while (code === null) await sleep(50);
    }
  }
  fs.closeSync(fd);
  const took = Date.now() - t0;
  const m = steps(report);
  const text = [log, path.join(out, `${name}.godot.log`)].map((f) => fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "").join("\n");
  const gpu = (text.match(/^.* - (Forward\+|Forward Mobile|Compatibility) - .*$/m) ?? ["no line about the renderer"])[0].trim();
  // (an app whose last work takes too long ends its own process and says so: AppQuit._end_process; on Windows with code 0)
  const byItself = /quit: still running after/.test(text);
  if (!bad && m.people_in === undefined) bad = `the app ended (${code}) before everybody was in`;
  else if (!bad && code !== 0 && !(byItself && code === "SIGKILL")) bad = `the app ended with ${code}`;
  else if (!bad && !gpu.includes("Forward+")) bad = `the app did not draw with Forward+ (${gpu})`;
  else if (!bad && !opt.loads && !(m.people_in.first_start === (nth === 1) && m.people_in.loads_at_once === 1)) {
    bad = `every start loads one thing at a time, not ${m.people_in.loads_at_once} (a first start: ${m.people_in.first_start})`;
  }
  const line = `${world}, start ${nth}, ${threads || `${os.cpus().length} (its own)`} threads${opt.loads ? `, loads spread ${opt.loads}` : ""}: floors after ${s(m.characters_loading?.ms)} s, ` +
    `everybody in after ${s(m.people_in?.ms)} s, ended ${byItself ? "its own process " : ""}after ${s(took)} s, ${compiled(home) - kept} shaders compiled`;
  console.log(`${bad ? "FAILED" : "ok"}  ${line}${bad ? `: ${bad}` : ""}\n        ${gpu}`);
  if (bad) {
    console.log(`::error::start ${nth} of ${world} with ${threads} threads: ${bad}`);
    console.log(text.split("\n").filter(Boolean).slice(-25).join("\n"));
  }
  return !bad;
}

const app = prepare();
let failed = 0, all = 0;
try {
  for (let time = 1; time <= times; time++) {
    for (const w of worlds) {
      const home = fs.mkdtempSync(path.join(tmp, "home-"));
      for (let n = 1; n <= starts; n++) {
        all++;
        if (!(await start(app, w, home, n, time))) { failed++; break; }   // a start that failed keeps too little for a next one
      }
      fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
    }
  }
} finally {
  app.done();
  for (const f of fs.readdirSync(tmp)) if (f !== "out") fs.rmSync(path.join(tmp, f), { recursive: true, force: true, maxRetries: 5 });
}
console.log(failed ? `first_start: ${failed} of ${all} starts failed (logs: ${out})` : `first_start: all ${all} starts ok`);
process.exit(failed ? 1 : 0);
