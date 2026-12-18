import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);

const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  "target",
  "__pycache__",
  ".venv",
  "venv",
  "vendor",
  "coverage",
  ".turbo",
  ".cache",
]);

const BINARY_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".svgz",
  ".mp3", ".mp4", ".wav", ".avi", ".mov", ".mkv",
  ".zip", ".tar", ".gz", ".7z", ".rar", ".bz2", ".xz",
  ".exe", ".dll", ".so", ".dylib", ".bin", ".o", ".obj", ".pdb", ".class", ".pyc",
  ".woff", ".woff2", ".ttf", ".otf", ".eot",
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
  ".db", ".sqlite", ".sqlite3",
]);

const SECRET_FILE_PATTERNS = [
  /^\.env(\..+)?$/i,
  /\.(pem|key|pfx|p12|keystore|jks)$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)(\..+)?$/i,
  /(^|[-_])(credentials|secrets?|service[-_]?account)\.json$/i,
  /^\.(npmrc|pypirc|netrc)$/i,
];

const SAFE_EXAMPLE_FILE = /\.(example|sample|template)$/i;

const SECRET_TOKEN_REGEXES = [
  /\bsk-[A-Za-z0-9_-]{20,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{35}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{15,}\b/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
];

function isSecretFilename(filePath) {
  const base = path.basename(filePath);
  if (SAFE_EXAMPLE_FILE.test(base)) return false;
  return SECRET_FILE_PATTERNS.some((re) => re.test(base));
}

function redactSecrets(text) {
  let redacted = text;
  let count = 0;
  for (const re of SECRET_TOKEN_REGEXES) {
    redacted = redacted.replace(re, () => {
      count += 1;
      return "[REDACTED_SECRET]";
    });
  }
  return { text: redacted, count };
}

function addLineNumbers(text) {
  const lines = text.split(/\r?\n/);
  const width = String(lines.length).length;
  return lines.map((line, i) => `${String(i + 1).padStart(width, " ")} | ${line}`).join("\n");
}

async function runGit(cwd, args) {
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd,
      maxBuffer: 15 * 1024 * 1024,
      windowsHide: true,
    });
    return stdout;
  } catch (err) {
    return `[git ${args.join(" ")} error]: ${err.message}`;
  }
}

// Decode a buffer as text. Handles UTF-8 (BOM), UTF-16 LE/BE (PowerShell `>` writes UTF-16 LE).
// Returns null for genuinely binary content.
function decodeText(buf) {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return { text: buf.subarray(2).toString("utf16le"), encoding: "utf16le" };
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const sw = Buffer.from(buf.subarray(2));
    sw.swap16();
    return { text: sw.toString("utf16le"), encoding: "utf16be" };
  }
  let b = buf;
  if (b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) b = b.subarray(3);
  const text = b.toString("utf8");
  if (text.includes("\u0000")) {
    // BOM-less UTF-16 LE heuristic: many NULs at odd offsets
    let odd = 0;
    const n = Math.min(b.length, 4000);
    for (let i = 1; i < n; i += 2) if (b[i] === 0) odd++;
    if (odd > n / 4) return { text: b.toString("utf16le"), encoding: "utf16le-nobom" };
    return null;
  }
  return { text, encoding: "utf8" };
}

async function collectFiles(inputs, maxFiles = 60) {
  const collected = [];
  const skippedSecrets = [];

  async function walk(target, rootBase) {
    if (collected.length >= maxFiles) return;
    let stat;
    try {
      stat = await fs.stat(target);
    } catch {
      return;
    }
    if (stat.isDirectory()) {
      const base = path.basename(target);
      if (SKIP_DIRS.has(base)) return;
      const entries = await fs.readdir(target, { withFileTypes: true });
      for (const entry of entries) {
        if (collected.length >= maxFiles) break;
        await walk(path.join(target, entry.name), rootBase);
      }
    } else if (stat.isFile()) {
      const ext = path.extname(target).toLowerCase();
      if (BINARY_EXTS.has(ext)) return;
      if (isSecretFilename(target)) {
        skippedSecrets.push(target);
        return;
      }
      if (stat.size > 800 * 1024) return; // Skip single files > 800KB in bulk mode; use logs for huge logs
      collected.push({ fullPath: target, displayPath: rootBase ? path.relative(rootBase, target) : target });
    }
  }

  for (const item of inputs) {
    const resolved = path.resolve(item);
    let stat;
    try {
      stat = await fs.stat(resolved);
    } catch {
      continue;
    }
    await walk(resolved, stat.isDirectory() ? resolved : path.dirname(resolved));
  }
  return { collected, skippedSecrets };
}

function extractLogDigest(rawText, tailLines = 250, grepErrors = true) {
  const lines = rawText.split(/\r?\n/);
  const parts = [];
  if (grepErrors && lines.length > tailLines) {
    const errRe = /\b(ERROR|FATAL|CRITICAL|Exception|Traceback|panic|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|UnhandledPromiseRejection)\b/i;
    const hitWindows = [];
    for (let i = 0; i < lines.length - tailLines; i++) {
      if (errRe.test(lines[i])) {
        const start = Math.max(0, i - 5);
        const end = Math.min(lines.length - tailLines, i + 15);
        if (hitWindows.length && start <= hitWindows[hitWindows.length - 1].end) {
          hitWindows[hitWindows.length - 1].end = Math.max(hitWindows[hitWindows.length - 1].end, end);
        } else {
          hitWindows.push({ start, end });
        }
        if (hitWindows.length >= 12) break;
      }
    }
    if (hitWindows.length) {
      parts.push(`--- Earlier Error Windows (${hitWindows.length} blocks) ---`);
      for (const w of hitWindows) {
        for (let j = w.start; j < w.end; j++) {
          parts.push(`${j + 1} | ${lines[j]}`);
        }
        parts.push("...");
      }
    }
  }
  const tailStart = Math.max(0, lines.length - tailLines);
  parts.push(`--- Tail Lines (${tailStart + 1}..${lines.length} of ${lines.length}) ---`);
  for (let i = tailStart; i < lines.length; i++) {
    parts.push(`${i + 1} | ${lines[i]}`);
  }
  return parts.join("\n");
}

export async function packContext(options = {}) {
  const {
    title = "Local Context Bundle for Web Gemini",
    note = "",
    files = [],
    logs = [],
    tailLines = 250,
    grepErrors = true,
    gitRepo = "",
    diffMode = "working", // "working" | "staged" | "<revspec>" | "none"
    lineNumbers = true,
    maxFiles = 60,
    outFile = "",
  } = options;

  const chunks = [];
  const summary = {
    bundlePath: "",
    includedFiles: [],
    includedLogs: [],
    skippedBinary: [],
    reencoded: [],
    warnings: [],
    hasGitDiff: false,
    skippedSecrets: [],
    redactedTokenCount: 0,
    totalBytes: 0,
  };

  chunks.push(`# ${title}`);
  chunks.push(`Generated: ${new Date().toISOString()}`);
  if (note) {
    chunks.push(`\n## Task Context\n${note}\n`);
  }

  // 1. Git Repo Status & Diff
  if (gitRepo) {
    const repoDir = path.resolve(gitRepo);
    const statusOut = await runGit(repoDir, ["status", "-sb"]);
    const branchLog = await runGit(repoDir, ["log", "-n", "5", "--oneline"]);
    chunks.push(`\n================================================================================`);
    chunks.push(`GIT REPOSITORY: ${repoDir}`);
    chunks.push(`================================================================================`);
    chunks.push(`### git status -sb\n${statusOut.trim()}\n`);
    chunks.push(`### Recent commits\n${branchLog.trim()}\n`);

    if (diffMode !== "none") {
      const lockExcludes = [
        "--",
        ".",
        ":(exclude)package-lock.json",
        ":(exclude)pnpm-lock.yaml",
        ":(exclude)yarn.lock",
        ":(exclude)Cargo.lock",
        ":(exclude)*.min.js",
      ];
      let diffOut = "";
      if (diffMode === "working") {
        const staged = await runGit(repoDir, ["diff", "--cached", ...lockExcludes]);
        const unstaged = await runGit(repoDir, ["diff", ...lockExcludes]);
        diffOut = [
          staged.trim() ? `### Staged Diff\n\`\`\`diff\n${staged.trim()}\n\`\`\`` : "",
          unstaged.trim() ? `### Unstaged Diff\n\`\`\`diff\n${unstaged.trim()}\n\`\`\`` : "",
        ].filter(Boolean).join("\n\n");
      } else if (diffMode === "staged") {
        const staged = await runGit(repoDir, ["diff", "--cached", ...lockExcludes]);
        if (staged.trim()) diffOut = `### Staged Diff\n\`\`\`diff\n${staged.trim()}\n\`\`\``;
      } else {
        const revDiff = await runGit(repoDir, ["diff", diffMode, ...lockExcludes]);
        if (revDiff.trim()) diffOut = `### Diff (${diffMode})\n\`\`\`diff\n${revDiff.trim()}\n\`\`\``;
      }

      if (diffOut) {
        const redacted = redactSecrets(diffOut);
        summary.redactedTokenCount += redacted.count;
        chunks.push(redacted.text);
        summary.hasGitDiff = true;
      } else {
        chunks.push(`(No git diff changes detected for mode: ${diffMode})`);
      }
    }
  }

  // 2. Files / Directories
  if (files.length > 0) {
    const { collected, skippedSecrets } = await collectFiles(files, maxFiles);
    summary.skippedSecrets.push(...skippedSecrets);

    for (const item of collected) {
      let raw;
      try {
        const dec = decodeText(await fs.readFile(item.fullPath));
        if (!dec) {
          summary.skippedBinary.push(item.fullPath.replace(/\\/g, "/"));
          summary.warnings.push(`SKIPPED binary/undecodable file: ${item.fullPath}`);
          continue;
        }
        raw = dec.text;
        if (dec.encoding !== "utf8") {
          summary.reencoded.push(`${item.fullPath.replace(/\\/g, "/")} (${dec.encoding} -> utf8)`);
          summary.warnings.push(`Re-encoded ${item.fullPath} from ${dec.encoding} to UTF-8`);
        }
      } catch {
        continue;
      }
      const redacted = redactSecrets(raw);
      summary.redactedTokenCount += redacted.count;
      const formatted = lineNumbers ? addLineNumbers(redacted.text) : redacted.text;
      const lineCount = raw.split(/\r?\n/).length;

      chunks.push(`\n================================================================================`);
      chunks.push(`FILE: ${item.fullPath.replace(/\\/g, "/")} (${lineCount} lines)`);
      chunks.push(`================================================================================`);
      chunks.push(formatted);
      summary.includedFiles.push(item.fullPath.replace(/\\/g, "/"));
    }
  }

  // 3. Log files (smart tail + error windows)
  if (logs.length > 0) {
    for (const logItem of logs) {
      const resolvedLog = path.resolve(logItem);
      if (isSecretFilename(resolvedLog)) {
        summary.skippedSecrets.push(resolvedLog);
        continue;
      }
      let raw;
      try {
        const stat = await fs.stat(resolvedLog);
        // Read at most the last 4MB if huge log file
        if (stat.size > 4 * 1024 * 1024) {
          const fh = await fs.open(resolvedLog, "r");
          const buf = Buffer.alloc(4 * 1024 * 1024);
          await fh.read(buf, 0, buf.length, stat.size - buf.length);
          await fh.close();
          raw = buf.toString("utf8");
        } else {
          const dec = decodeText(await fs.readFile(resolvedLog));
          raw = dec ? dec.text : "";
          if (!dec) summary.warnings.push(`SKIPPED binary log: ${resolvedLog}`);
        }
      } catch {
        continue;
      }
      const digest = extractLogDigest(raw, tailLines, grepErrors);
      const redacted = redactSecrets(digest);
      summary.redactedTokenCount += redacted.count;

      chunks.push(`\n================================================================================`);
      chunks.push(`LOG DIGEST: ${resolvedLog.replace(/\\/g, "/")}`);
      chunks.push(`================================================================================`);
      chunks.push(redacted.text);
      summary.includedLogs.push(resolvedLog.replace(/\\/g, "/"));
    }
  }

  const finalContent = chunks.join("\n") + "\n";
  const outDir = outFile ? path.dirname(path.resolve(outFile)) : path.join(os.tmpdir(), "web-gemini");
  await fs.mkdir(outDir, { recursive: true });
  const targetPath = outFile
    ? path.resolve(outFile)
    : path.join(outDir, `bundle-${Date.now()}.txt`);

  await fs.writeFile(targetPath, finalContent, "utf8");
  summary.bundlePath = targetPath.replace(/\\/g, "/");
  summary.totalBytes = Buffer.byteLength(finalContent, "utf8");
  if (gitRepo && diffMode !== "none" && !summary.hasGitDiff) {
    summary.warnings.push(`No git diff in bundle (mode: ${diffMode}). Review would be meaningless without it.`);
  }
  if (summary.totalBytes < 30 * 1024) {
    summary.warnings.push(`Bundle is small (${summary.totalBytes} bytes < 30KB): verify includedFiles/hasGitDiff before sending.`);
  }
  return summary;
}

// CLI entrypoint: node pack-context.mjs --repo <dir> --diff [working|staged|HEAD~1] --files f1 f2 --logs l1 --tail 250 --note "..." --out bundle.txt
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const args = process.argv.slice(2);
  const opts = { files: [], logs: [], lineNumbers: true, grepErrors: true };
  let mode = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--files") { mode = "files"; continue; }
    if (a === "--logs") { mode = "logs"; continue; }
    if (a === "--repo") { opts.gitRepo = args[++i]; mode = null; continue; }
    if (a === "--diff") {
      const next = args[i + 1];
      if (next && !next.startsWith("--")) { opts.diffMode = args[++i]; } else { opts.diffMode = "working"; }
      mode = null;
      continue;
    }
    if (a === "--tail") { opts.tailLines = Number(args[++i] || 250); mode = null; continue; }
    if (a === "--max-files") { opts.maxFiles = Number(args[++i] || 60); mode = null; continue; }
    if (a === "--title") { opts.title = args[++i]; mode = null; continue; }
    if (a === "--note") { opts.note = args[++i]; mode = null; continue; }
    if (a === "--out") { opts.outFile = args[++i]; mode = null; continue; }
    if (a === "--require-diff") { mode = null; continue; }
    if (a === "--no-line-numbers") { opts.lineNumbers = false; mode = null; continue; }
    if (mode === "files") opts.files.push(a);
    else if (mode === "logs") opts.logs.push(a);
  }
  const result = await packContext(opts);
  console.log(JSON.stringify(result, null, 2));
  for (const w of result.warnings) console.error(`[pack-context WARNING] ${w}`);
  if (args.includes("--require-diff") && !(result.hasGitDiff || result.includedFiles.some((f) => /\.(patch|diff)$/i.test(f)))) {
    console.error("[pack-context] --require-diff: no diff in bundle");
    process.exit(2);
  }
}
