import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { packContext } from "./pack-context.mjs";

/* global createTaskSpace, useTaskSpace, claimTaskSpace, takeOverTaskSpace, listTaskSpaces */

const PRESET_HEADERS = {
  "code-review": [
    "【任务类型：资深主任工程师 Code Review】",
    "请严格审查已上传附件中的代码 / Git Diff，重点排查：并发与异步竞态、空值与边界条件、错误处理与超时恢复、安全与密钥泄漏、状态一致性与回归风险。",
    "请按以下结构输出（供本地轻量代码模型直接照单修改，必须精确到文件路径与行号）：",
    "1. 【结论总览】：Pass 或 Needs Fixes + 核心风险一句话总结。",
    "2. 【问题清单】（按 P0 阻断 / P1 严重 / P2 建议 排序；无问题写“无”）：",
    "   - [级别] 文件路径:行号范围 — 根因说明",
    "   - 原代码片段（Target）与替换后代码片段（Replacement），使用完整代码块，禁止省略号。",
    "3. 【本地验证命令】：修改后应执行的最小测试或检查步骤。",
  ].join("\n"),

  "bug-triage": [
    "【任务类型：疑难故障与 Bug 根因排查】",
    "请结合已上传附件中的报错日志摘要（Log Digest）、带行号源码及近期变更，定位故障根因。",
    "请按以下结构输出（供本地轻量代码模型直接执行修复）：",
    "1. 【根因判断】（按置信度排前 1~3 名，引用具体日志行与源码 `文件路径:行号` 证据链）。",
    "2. 【最小诊断命令】（仅在还需补证时给 1~2 条本地命令；已锁定根因写“无需额外诊断”）。",
    "3. 【最小修复施工单】：逐文件给出 `文件路径`、`原代码片段（Target）`、`替换后片段（Replacement）`（禁止伪代码省略）。",
    "4. 【回归验证】：修复后如何确认故障消除且无副作用。",
  ].join("\n"),

  "architect": [
    "【任务类型：技术架构选型与文件级施工单（Spec）】",
    "请基于附件上下文与需求目标，先完成高阶设计，再输出一份供本地轻量代码模型直接执行的精确施工单：",
    "1. 【方案对比与选型】：对比 2 个可行方案的核心取舍，明确推荐方案。",
    "2. 【文件级施工步骤】（按顺序编号）：每步写明文件路径、函数/接口签名、核心逻辑与边界条件。",
    "3. 【验收标准】：完成后在本地运行的验证命令与检查项。",
  ].join("\n"),

  "canvas": [
    "【任务类型：Canvas 完整单文件成品生成】",
    "请在 Canvas 编辑器中生成完整、可直接落盘运行的单文件代码/页面（严禁使用 `// ...其余省略` 等占位符）。",
    "在对话正文中只用 3~5 行简述用法、参数与验证方式即可。",
  ].join("\n"),
};

export async function acquireSpace(spaceName = "web-gemini-brain") {
  const spaces = await listTaskSpaces();
  const entry = spaces.find((s) => s.name === spaceName);
  if (!entry) return await createTaskSpace(spaceName);
  if (entry.ownership === "user") return await claimTaskSpace(spaceName);
  if (entry.ownership === "agentDelegatedToUser") return await takeOverTaskSpace(spaceName);
  return await useTaskSpace(spaceName);
}

export async function finishBrainSpace(spaceName = "web-gemini-brain", { keep = [] } = {}) {
  const spaces = await listTaskSpaces();
  const entry = spaces.find((s) => s.name === spaceName);
  if (!entry) return { closed: true, note: "space already absent" };
  const task = entry.ownership === "user"
    ? await claimTaskSpace(spaceName)
    : await useTaskSpace(spaceName);
  await task.finish({ keep });
  return { closed: keep.length === 0, kept: keep };
}

async function closeAllMenus(page) {
  for (let i = 0; i < 5; i++) {
    const hasMenu = await page.evaluate(() => !!document.querySelector('[role="menu"], .cdk-overlay-backdrop-showing'));
    if (!hasMenu) break;
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => true, undefined, { timeout: 1000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function checkAuthOrCaptcha(task, page) {
  const state = await page.evaluate(() => {
    const url = location.href;
    const isLogin = /accounts\.google\.com\/(v3\/signin|ServiceLogin|InteractiveLogin)/i.test(url);
    const hasSignInBtn = [...document.querySelectorAll("a, button")].some((el) =>
      /^(登录|Sign in)$/i.test(el.innerText?.trim() || "")
    );
    const hasCaptcha = !!document.querySelector('iframe[src*="recaptcha"], .g-recaptcha, #captcha-form');
    return { url, isLogin, hasSignInBtn, hasCaptcha };
  });

  if (state.hasCaptcha || state.isLogin) {
    await task.handOff();
    throw new Error(
      `[HANDOFF_REQUIRED] Google 需要人工登录或验证 (${state.url})。已调用 task.handOff() 交出浏览器控制权，请提示用户在 ego-browser 中完成后继续。`
    );
  }
}

async function gotoCommitSafe(page, url) {
  const cur = await page.url();
  if (cur && cur.startsWith(url) && cur !== "about:blank") return;
  try {
    await page.goto(url);
  } catch (err) {
    const text = `${err?.name || ""} ${err?.message || ""}`;
    if (!/PageNavigationTimeoutError|navigation committed/i.test(text)) {
      throw err;
    }
  }
}

async function selectGeminiMode(page, { model = "Neon", thinking = "高" } = {}) {
  await closeAllMenus(page);
  // Composer textbox can appear before the mode picker hydrates (2026-12-18).
  await page
    .waitForSelector('css=button[aria-label*="打开模式选择器"]', { timeout: 20000 })
    .catch(() => {});
  const currentLabel = await page.evaluate(() => {
    const btn = document.querySelector('button[aria-label*="打开模式选择器"]');
    return btn ? btn.getAttribute("aria-label") || btn.innerText || "" : "";
  });
  if (!currentLabel) {
    throw new Error(
      'selectGeminiMode: mode picker button not found (aria-label*="打开模式选择器"). UI may have changed.'
    );
  }

  const wantHigh = thinking === "高" || /high|超级详尽/i.test(thinking);
  const wantMed = thinking === "中" || /med|深度适中/i.test(thinking);
  const wantLow = thinking === "低" || /low|快速/i.test(thinking);
  const targetThinkWord = wantHigh ? "高" : wantMed ? "中" : wantLow ? "低" : "";

  if (currentLabel.includes(model) && (!targetThinkWord || currentLabel.includes(targetThinkWord))) {
    return currentLabel;
  }

  await page.click('css=button[aria-label*="打开模式选择器"]', { timeout: 10000 });
  await page.waitForSelector('[role="menuitemradio"]', { timeout: 8000 });

  // Select model tier if not already checked
  if (/Auto|自动/i.test(model)) {
    await page.click('loc=role:menuitemradio[name*="自动"]');
    await closeAllMenus(page);
    return "自动";
  } else if (/Hydrogen|日常/i.test(model)) {
    await page.click('loc=role:menuitemradio[name*="Hydrogen"]');
    await closeAllMenus(page);
    return "Hydrogen";
  } else if (/Neon/i.test(model)) {
    const neonChecked = await page.evaluate(() => {
      const item = [...document.querySelectorAll('[role="menuitemradio"]')].find((el) => el.innerText?.includes("Neon"));
      return item?.getAttribute("aria-checked") === "true";
    });
    if (!neonChecked) {
      await page.click('loc=role:menuitemradio[name*="Neon"]');
      await new Promise((r) => setTimeout(r, 400));
      await page.click('css=button[aria-label*="打开模式选择器"]');
      await page.waitForSelector('text="思考等级"', { timeout: 8000 });
    }
  }

  // Set thinking level (avoid "高" substring collision with "低 快速、高效")
  if (targetThinkWord) {
    const hasThinkMenu = await page.evaluate(() =>
      [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.innerText?.includes("思考等级"))
    );
    if (hasThinkMenu) {
      await page.hover('text="思考等级"');
      await new Promise((r) => setTimeout(r, 450));
      const selector = wantHigh
        ? 'loc=role:menuitemradio[name*="超级详尽"]'
        : wantMed
          ? 'loc=role:menuitemradio[name*="深度适中"]'
          : 'loc=role:menuitemradio[name*="快速、高效"]';
      const targetPhrase = wantHigh ? "超级详尽" : wantMed ? "深度适中" : "快速、高效";
      const alreadyChecked = await page.evaluate((phrase) => {
        const item = [...document.querySelectorAll('[role="menuitemradio"]')].find((el) => el.innerText?.includes(phrase));
        return item?.getAttribute("aria-checked") === "true";
      }, targetPhrase);
      if (!alreadyChecked) {
        await page.click(selector);
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }

  await closeAllMenus(page);
  return await page.evaluate(() => document.querySelector('button[aria-label*="打开模式选择器"]')?.getAttribute("aria-label") || "");
}

async function toggleGeminiTool(page, toolName, enable = true) {
  await closeAllMenus(page);
  const cancelSelector = `button[aria-label*="取消选择“${toolName}”"]`;
  const isAlreadyOn = await page.evaluate((sel) => !!document.querySelector(sel), cancelSelector);
  if (enable && isAlreadyOn) return;
  if (!enable && !isAlreadyOn) return;
  if (!enable && isAlreadyOn) {
    await page.click(`css=${cancelSelector}`);
    return;
  }

  await page.click('css=button[aria-label="上传和工具"]');
  await page.waitForSelector('text="更多工具"', { timeout: 8000 });
  await page.hover('text="更多工具"');
  await new Promise((r) => setTimeout(r, 500));
  await page.click(`loc=role:menuitemcheckbox[name*="${toolName}"]`);
  await new Promise((r) => setTimeout(r, 400));
  await closeAllMenus(page);
}

async function attachGeminiNotebook(page, notebookTitle) {
  await closeAllMenus(page);
  await page.click('css=button[aria-label="上传和工具"]');
  await page.waitForSelector('text="更多上传选项"', { timeout: 8000 });
  await page.hover('text="更多上传选项"');
  await new Promise((r) => setTimeout(r, 500));
  await page.click('loc=role:menuitem[name="笔记本"]');
  await page.waitForSelector('[role="option"], mat-list-option', { timeout: 10000 });
  await page.click(`loc=role:option[name*="${notebookTitle}"]`);
  await new Promise((r) => setTimeout(r, 300));
  await page.click('loc=role:button[name="添加"]');
  await new Promise((r) => setTimeout(r, 800));
}

async function uploadFilesToGemini(page, filePaths) {
  for (const rawPath of filePaths) {
    const absPath = path.resolve(rawPath).replace(/\\/g, "/");
    await closeAllMenus(page);

    const prevChipCount = await page.evaluate(() =>
      document.querySelectorAll('input-area-v2 button[aria-label^="close "], input-container button[aria-label^="close "]').length
    );

    await page.click('css=button[aria-label="上传和工具"]');
    await page.waitForSelector('loc=role:menuitem[name*="上传文件"]', { timeout: 8000 });
    const chooserPromise = page.waitForFileChooser({ timeout: 10000 });
    await page.click('loc=role:menuitem[name*="上传文件"]');
    const chooser = await chooserPromise;
    await chooser.setFiles(absPath);

    await page.waitForFunction(
      (prev) => {
        const area = document.querySelector("input-area-v2, input-container") || document.body;
        const chips = area.querySelectorAll('button[aria-label^="close "]').length;
        const spinners = [...area.querySelectorAll("mat-progress-spinner, [role='progressbar']")].filter(
          (el) => el.offsetParent !== null
        ).length;
        return chips > prev && spinners === 0;
      },
      prevChipCount,
      { timeout: 45000 }
    );
    await new Promise((r) => setTimeout(r, 600));
  }
}

async function extractLatestGeminiMarkdown(page) {
  return await page.evaluate(() => {
    const containers = [...document.querySelectorAll("model-response message-content")];
    const root = containers[containers.length - 1];
    if (!root) return "";

    function nodeToMd(node) {
      if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || "";
      if (node.nodeType !== Node.ELEMENT_NODE) return "";

      const tag = node.tagName.toLowerCase();
      if (tag === "button" || tag === "mat-icon" || tag === "gem-icon" || tag === "immersive-entry-chip") {
        return "";
      }

      if (tag === "code-block" || tag === "pre") {
        const codeEl = tag === "pre" ? node.querySelector("code") || node : node.querySelector("pre code, code, pre") || node;
        let lang = "";
        const headerSpan = node.querySelector(".code-block-decoration span, .header-formatted span");
        if (headerSpan) lang = headerSpan.textContent?.trim().toLowerCase() || "";
        if (!lang && codeEl.className) {
          const m = String(codeEl.className).match(/language-([a-z0-9_+-]+)/i);
          if (m) lang = m[1];
        }
        const codeText = (codeEl.innerText || codeEl.textContent || "").replace(/\n+$/, "");
        return `\n\`\`\`${lang}\n${codeText}\n\`\`\`\n`;
      }

      if (tag === "code") {
        return `\`${node.textContent || ""}\``;
      }

      if (/^h[1-6]$/.test(tag)) {
        const level = Number(tag[1]);
        return `\n${"#".repeat(level)} ${walkChildren(node).trim()}\n`;
      }

      if (tag === "strong" || tag === "b") return `**${walkChildren(node)}**`;
      if (tag === "em" || tag === "i") return `*${walkChildren(node)}*`;
      if (tag === "br") return "\n";
      if (tag === "hr") return "\n---\n";

      if (tag === "li") {
        const parentTag = node.parentElement?.tagName.toLowerCase();
        const prefix = parentTag === "ol"
          ? `${[...node.parentElement.children].indexOf(node) + 1}. `
          : "- ";
        return `${prefix}${walkChildren(node).trim()}\n`;
      }

      if (tag === "ul" || tag === "ol") {
        return `\n${walkChildren(node)}\n`;
      }

      if (tag === "table") {
        const rows = [...node.querySelectorAll("tr")].map((tr) =>
          [...tr.querySelectorAll("th, td")].map((cell) => walkChildren(cell).replace(/\s+/g, " ").trim())
        );
        if (!rows.length) return "";
        const lines = [];
        lines.push(`| ${rows[0].join(" | ")} |`);
        lines.push(`| ${rows[0].map(() => "---").join(" | ")} |`);
        for (let i = 1; i < rows.length; i++) {
          lines.push(`| ${rows[i].join(" | ")} |`);
        }
        return `\n${lines.join("\n")}\n`;
      }

      if (tag === "p" || tag === "div" || tag === "blockquote") {
        const inner = walkChildren(node);
        if (!inner.trim()) return "";
        if (tag === "blockquote") {
          return `\n${inner.trim().split("\n").map((l) => `> ${l}`).join("\n")}\n`;
        }
        return `${inner}\n\n`;
      }

      return walkChildren(node);
    }

    function walkChildren(el) {
      let out = "";
      for (const child of el.childNodes) {
        out += nodeToMd(child);
      }
      return out;
    }

    return walkChildren(root).replace(/\n{3,}/g, "\n\n").trim();
  });
}

// Poll generation state. NOTE (2026-12-17 live finding): during the long
// "thinking" phase of a big Neon/High review, `thinking-dots-animation` and
// `pending-request` may both be absent while the reply body is still empty
// (message-content textContent length 0, only a visible 停止回答 button).
// The old single waitForFunction keyed on those selectors + a 250s cap
// therefore threw away large code-review runs. Completion must instead be
// judged by: a newer model-response exists, its body is non-empty, no stop
// button is visible, and the body length is stable across consecutive polls.
async function geminiGenerationState(page) {
  return await page.evaluate(() => {
    const resps = [...document.querySelectorAll("model-response")];
    const last = resps[resps.length - 1];
    const mc = last ? last.querySelector("message-content") : null;
    const bodyLen = mc
      ? (mc.textContent || "").trim().length
      : last
        ? (last.textContent || "").trim().replace(/^Gemini 说\s*/, "").length
        : 0;
    const stopBtn = [...document.querySelectorAll("button")].find(
      (b) => /停止|Stop/i.test(b.getAttribute("aria-label") || "") && b.offsetParent !== null
    );
    return {
      respCount: resps.length,
      bodyLen,
      generating: Boolean(stopBtn),
      hasDots: !!document.querySelector("thinking-dots-animation"),
      hasPending: !!document.querySelector("pending-request"),
    };
  });
}

async function waitForGeminiComplete(page, { prevRespCount = 0, timeoutMs = 900000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let stablePolls = 0;
  let lastLen = -1;
  let state = null;
  while (true) {
    state = await geminiGenerationState(page);
    const hasNewBody = state.respCount > prevRespCount && state.bodyLen > 0;
    if (hasNewBody && !state.generating) {
      if (state.bodyLen === lastLen) stablePolls += 1;
      else stablePolls = 0;
      if (stablePolls >= 1) return state; // same length on 2 consecutive polls
    } else {
      stablePolls = 0;
    }
    lastLen = state.bodyLen;
    if (Date.now() >= deadline) {
      const err = new Error(
        `[GEMINI_TIMEOUT_SALVAGE] Gemini did not finish within ${timeoutMs}ms ` +
          `(respCount=${state.respCount} prev=${prevRespCount} bodyLen=${state.bodyLen} generating=${state.generating}). ` +
          `The chat keeps generating server-side: do NOT finish/close the space. ` +
          `Resume later with resumeGeminiChat({ chatUrl, spaceName, outFile }) from the same space.`
      );
      err.code = "GEMINI_TIMEOUT_SALVAGE";
      err.timeoutMs = timeoutMs;
      err.partialLength = state.bodyLen;
      err.generating = state.generating;
      err.respCount = state.respCount;
      throw err;
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
}

export async function consultGemini(options = {}) {
  const {
    spaceName = "web-gemini-brain",
    newChat = true,
    preset = "custom", // "code-review" | "bug-triage" | "architect" | "canvas" | "custom"
    prompt = "",
    model = "Neon",
    thinking = "高",
    canvas = preset === "canvas",
    deepResearch = false,
    attachNotebook = "",
    // Zero-token local bundling inputs:
    files = [],
    logs = [],
    tailLines = 250,
    gitRepo = "",
    diffMode = "working",
    rawAttachments = [],
    outFile = "",
    saveCodeTo = "",
    // Big Neon/High code reviews routinely think longer than 250s before the
    // first token streams (observed 2026-12-17: 66KB bundle still generating,
    // body empty, 20+ min after send). Default cap is now 15 min; callers run
    // this via a shell whose own timeout must exceed timeoutMs (see SKILL.md).
    timeoutMs = 900000,
  } = options;

  const task = await acquireSpace(spaceName);
  const page = task.page("p1");

  await gotoCommitSafe(page, "https://gemini.google.com/app");
  await checkAuthOrCaptcha(task, page);
  await page.waitForSelector('loc=role:textbox[name*="为 Gemini 输入提示"]', { timeout: 20000 });

  if (newChat) {
    const isFresh = await page.evaluate(() => location.pathname === "/app" && !document.querySelector("model-response"));
    if (!isFresh) {
      await closeAllMenus(page);
      await page.click('css=a[aria-label="发起新对话"]');
      await new Promise((r) => setTimeout(r, 900));
    }
  }

  // 1. Select mode & thinking level
  const activeMode = await selectGeminiMode(page, { model, thinking });

  // 2. Toggle Canvas or Deep Research if requested
  if (canvas) await toggleGeminiTool(page, "Canvas", true);
  if (deepResearch) await toggleGeminiTool(page, "Deep Research", true);

  // 3. Attach NotebookLM notebook inside Gemini if requested
  if (attachNotebook) {
    await attachGeminiNotebook(page, attachNotebook);
  }

  // 4. Pack local files / git diff / logs into a zero-token bundle if given
  const uploadQueue = [...rawAttachments];
  let bundleSummary = null;
  if (files.length > 0 || logs.length > 0 || gitRepo) {
    bundleSummary = await packContext({
      title: `Context Bundle (${preset})`,
      note: prompt.slice(0, 300),
      files,
      logs,
      tailLines,
      grepErrors: true,
      gitRepo,
      diffMode,
      lineNumbers: true,
    });
    uploadQueue.unshift(bundleSummary.bundlePath);
  }

  if (uploadQueue.length > 0) {
    await uploadFilesToGemini(page, uploadQueue);
  }

  // 5. Build & paste prompt
  const header = PRESET_HEADERS[preset] || "";
  const fullPrompt = [header, prompt].filter(Boolean).join("\n\n---\n\n");
  if (!fullPrompt.trim()) {
    throw new Error("consultGemini requires a non-empty prompt or preset.");
  }

  const prevRespCount = await page.evaluate(() => document.querySelectorAll("model-response").length);

  await page.click('loc=role:textbox[name*="为 Gemini 输入提示"]');
  await page.keyboard.insertText(fullPrompt);
  await page.waitForFunction(
    () => {
      const sendBtn = [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "发送");
      return sendBtn && !sendBtn.disabled;
    },
    undefined,
    { timeout: 15000 }
  );
  await page.click('css=button[aria-label="发送"]');

  // 6. Wait for thinking & streaming to finish (stability-based; see
  // waitForGeminiComplete). On timeout the error carries code/chatUrl props
  // so the caller can salvage with resumeGeminiChat instead of losing the run.
  try {
    await waitForGeminiComplete(page, { prevRespCount, timeoutMs });
  } catch (err) {
    if (err && err.code === "GEMINI_TIMEOUT_SALVAGE") {
      err.chatUrl = await page.url().catch(() => "");
      err.spaceName = spaceName;
      err.bundleSummary = bundleSummary;
      // Preserve whatever partial body exists without pretending it is final.
      const partial = await extractLatestGeminiMarkdown(page).catch(() => "");
      if (partial && partial.trim()) {
        err.partialFile = "";
        try {
          const pDir = outFile ? path.dirname(path.resolve(outFile)) : path.join(os.tmpdir(), "web-gemini");
          await fs.mkdir(pDir, { recursive: true });
          const pPath = (outFile ? path.resolve(outFile).replace(/\.md$/i, "") : path.join(pDir, `gemini-partial-${Date.now()}`)) + ".partial.md";
          await fs.writeFile(pPath, partial + "\n", "utf8");
          err.partialFile = pPath.replace(/\\/g, "/");
        } catch {
          err.partialFile = "";
        }
      }
    }
    throw err;
  }
  await new Promise((r) => setTimeout(r, 1500));

  // 7. Extract clean Markdown reply
  const replyMarkdown = await extractLatestGeminiMarkdown(page);
  const outDir = outFile ? path.dirname(path.resolve(outFile)) : path.join(os.tmpdir(), "web-gemini");
  await fs.mkdir(outDir, { recursive: true });
  const savedReplyPath = (outFile ? path.resolve(outFile) : path.join(outDir, `gemini-reply-${Date.now()}.md`)).replace(/\\/g, "/");
  await fs.writeFile(savedReplyPath, replyMarkdown + "\n", "utf8");

  // 8. If Canvas artifact exists, download byte-for-byte via native 下载 button!
  let savedCanvasPath = "";
  let canvasSuggestedName = "";
  if (canvas || saveCodeTo) {
    const hasDownloadBtn = await page.evaluate(() =>
      [...document.querySelectorAll("button")].some((b) => b.offsetParent !== null && b.innerText?.trim() === "下载")
    );
    if (hasDownloadBtn) {
      const dlPromise = page.waitForEvent("download", { timeout: 15000 });
      await page.click('loc=role:button[name="下载"]');
      const dl = await dlPromise;
      canvasSuggestedName = dl.suggestedFilename();
      const targetCodePath = saveCodeTo
        ? path.resolve(saveCodeTo)
        : path.join(outDir, canvasSuggestedName || `canvas-${Date.now()}.txt`);
      await fs.mkdir(path.dirname(targetCodePath), { recursive: true });
      await dl.saveAs(targetCodePath);
      savedCanvasPath = targetCodePath.replace(/\\/g, "/");
    } else if (saveCodeTo) {
      // Fallback: extract first fenced code block from replyMarkdown
      const m = replyMarkdown.match(/```[a-z0-9_+-]*\n([\s\S]*?)```/i);
      if (m) {
        const targetCodePath = path.resolve(saveCodeTo);
        await fs.mkdir(path.dirname(targetCodePath), { recursive: true });
        await fs.writeFile(targetCodePath, m[1] + "\n", "utf8");
        savedCanvasPath = targetCodePath.replace(/\\/g, "/");
      }
    }
  }

  return {
    chatUrl: await page.url(),
    activeMode,
    bundleSummary,
    // >~100KB bundles at Neon/High can think for 10+ min before streaming and
    // produce very long outputs; prefer per-module reviews (see SKILL.md).
    bundleBytes: bundleSummary ? bundleSummary.totalBytes : 0,
    largeBundleWarning:
      bundleSummary && bundleSummary.totalBytes > 100 * 1024
        ? `Bundle is ${bundleSummary.totalBytes} bytes; consider splitting the review per module/file instead of one exhaustive pass.`
        : "",
    replyFile: savedReplyPath,
    replyPreview: replyMarkdown.slice(0, 600),
    replyLength: replyMarkdown.length,
    canvasFile: savedCanvasPath,
    canvasSuggestedName,
  };
}

// Salvage/resume a chat whose consultGemini timed out (or whose agent shell
// was killed) while Gemini kept generating server-side. Reopens the chat by
// URL in the SAME space, waits for completion by body-length stability, then
// extracts to outFile. Never sends a new prompt. If it is still generating
// after timeoutMs, throws the same GEMINI_TIMEOUT_SALVAGE error (with
// chatUrl) and leaves the space open — call again later.
export async function resumeGeminiChat(options = {}) {
  const {
    spaceName = "web-gemini-brain",
    chatUrl = "",
    outFile = "",
    timeoutMs = 900000,
  } = options;
  if (!chatUrl) throw new Error("resumeGeminiChat requires `chatUrl` (from err.chatUrl or the browser address bar).");

  const task = await acquireSpace(spaceName);
  const page = task.page("p1");
  await gotoCommitSafe(page, chatUrl);
  await checkAuthOrCaptcha(task, page);
  await page.waitForSelector("model-response", { timeout: 30000 }).catch(() => {});
  await page.waitForFunction(() => document.querySelectorAll("model-response").length > 0, undefined, { timeout: 30000 }).catch(() => {});

  const before = await geminiGenerationState(page).catch(() => ({ respCount: 0, bodyLen: 0, generating: false }));
  // Treat the existing last response as the target one.
  const prevRespCount = Math.max(0, before.respCount - 1);
  const finalState = await waitForGeminiComplete(page, { prevRespCount, timeoutMs }).catch((err) => {
    if (err && err.code === "GEMINI_TIMEOUT_SALVAGE") {
      err.chatUrl = chatUrl;
      err.spaceName = spaceName;
    }
    throw err;
  });

  const replyMarkdown = await extractLatestGeminiMarkdown(page);
  const outDir = outFile ? path.dirname(path.resolve(outFile)) : path.join(os.tmpdir(), "web-gemini");
  await fs.mkdir(outDir, { recursive: true });
  const savedReplyPath = (outFile ? path.resolve(outFile) : path.join(outDir, `gemini-reply-${Date.now()}.md`)).replace(/\\/g, "/");
  await fs.writeFile(savedReplyPath, replyMarkdown + "\n", "utf8");

  return {
    chatUrl: await page.url(),
    resumed: true,
    wasGeneratingOnResume: before.generating,
    replyFile: savedReplyPath,
    replyPreview: replyMarkdown.slice(0, 600),
    replyLength: replyMarkdown.length,
    bodyLen: finalState.bodyLen,
  };
}

// Delete a Gemini conversation created by this task so the user's chat list
// stays clean. Call ONLY after the reply has been extracted locally. Opens
// chatUrl in the space's p1, uses 对话操作菜单 -> 删除 -> confirm 删除.
// Menu and dialog render inline; labels are leaf <span class="label">.
export async function deleteGeminiChat(options = {}) {
  const { spaceName = "web-gemini-brain", chatUrl = "" } = options;
  if (!/gemini\.google\.com\/app\/[A-Za-z0-9]+/.test(chatUrl)) {
    return { deleted: false, note: "no conversation url (not a /app/<id> chat); nothing to delete", chatUrl };
  }
  const chatId = chatUrl.match(/\/app\/([A-Za-z0-9]+)/)[1];
  const task = await acquireSpace(spaceName);
  const page = task.page("p1");
  await gotoCommitSafe(page, chatUrl);
  await checkAuthOrCaptcha(task, page);
  await page.waitForFunction(() => document.querySelectorAll("user-query, model-response").length > 0, undefined, { timeout: 30000 }).catch(() => {});
  await closeAllMenus(page);

  const clickByText = (re, scope) => page.evaluate(({ src, scopeSel }) => {
    const rx = new RegExp(src);
    const roots = scopeSel ? [...document.querySelectorAll(scopeSel)] : [document];
    for (const root of roots) {
      const leaf = [...root.querySelectorAll("*")].find((e) =>
        e.children.length === 0 && rx.test((e.textContent || "").trim()) && e.getClientRects().length > 0);
      if (!leaf) continue;
      (leaf.closest('button, [role="menuitem"], [role="button"], a') || leaf).click();
      return true;
    }
    return false;
  }, { src: re.source, scopeSel: scope || "" });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // 1. open the conversation actions menu (real click; synthetic .click() was unreliable)
  await page.click('css=button[aria-label*="对话操作"]');
  await sleep(1200);

  // 2. 删除 menu item
  if (!(await clickByText(/^(删除|Delete)$/, ""))) {
    await closeAllMenus(page);
    throw new Error("deleteGeminiChat: 删除 menu item not found (Gemini UI changed?)");
  }
  await sleep(1000);

  // 3. confirm dialog
  if (!(await clickByText(/^(删除|Delete)$/, 'mat-dialog-container, [role="dialog"], [role="alertdialog"]'))) {
    throw new Error("deleteGeminiChat: confirm dialog 删除 button not found");
  }
  await sleep(2500);

  // 4. verify: not in sidebar list anymore
  await page.goto("https://gemini.google.com/app").catch(() => {});
  await sleep(3000);
  const stillListed = await page.evaluate((id) => [...document.querySelectorAll('a[href*="/app/"]')].some((a) => a.href.includes(id)), chatId);
  return { deleted: !stillListed, chatUrl };
}

// Delete a NotebookLM notebook created by this task so the account stays
// clean. Call ONLY after the report/answer is saved locally AND the task's
// local execution is fully complete. Home list card -> 项目操作 menu ->
// 删除 -> confirm 删除 (permanent; also removes it from Gemini). Never call
// for notebooks that existed before this task.
export async function deleteNotebook(options = {}) {
  const { spaceName = "web-gemini-brain", notebookUrl = "" } = options;
  const m = String(notebookUrl).match(/notebook\.google\.com\/notebook\/([0-9a-fA-F-]{36})/);
  if (!m) {
    return { deleted: false, note: "no notebook url (not a /notebook/<uuid> url); nothing to delete", notebookUrl };
  }
  const notebookId = m[1];
  const task = await acquireSpace(spaceName);
  const page = task.page("p1");
  await gotoCommitSafe(page, "https://notebook.google.com/");
  await checkAuthOrCaptcha(task, page);
  await page.waitForFunction(
    () => document.querySelectorAll('a[href*="/notebook/"]').length > 0,
    undefined,
    { timeout: 25000 }
  ).catch(() => {});
  await closeAllMenus(page);

  const clickByText = (re, scope) => page.evaluate(({ src, scopeSel }) => {
    const rx = new RegExp(src);
    const roots = scopeSel ? [...document.querySelectorAll(scopeSel)] : [document];
    for (const root of roots) {
      const leaf = [...root.querySelectorAll("*")].find((e) =>
        e.children.length === 0 && rx.test((e.textContent || "").trim()) && e.getClientRects().length > 0);
      if (!leaf) continue;
      (leaf.closest('button, [role="menuitem"], [role="button"], a') || leaf).click();
      return true;
    }
    return false;
  }, { src: re.source, scopeSel: scope || "" });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // 1. open this notebook card's 项目操作 menu (scoped by notebook id)
  const menuOpened = await page.evaluate((id) => {
    const a = [...document.querySelectorAll('a[href*="/notebook/"]')].find((x) => x.href.includes(id));
    if (!a) return false;
    let card = a;
    for (let i = 0; i < 6 && card; i++) {
      card = card.parentElement;
      if (card && card.tagName === "MAT-CARD") break;
    }
    const b = [...(card || a.parentElement).querySelectorAll("button")].find((x) =>
      (x.getAttribute("aria-label") || "") === "项目操作" || /more_vert|更多/.test(x.innerText || ""));
    if (!b) return false;
    b.click();
    return true;
  }, notebookId);
  if (!menuOpened) {
    throw new Error("deleteNotebook: 项目操作 menu button not found (notebook missing or UI changed?)");
  }
  await sleep(1500);

  // 2. 删除 menu item
  if (!(await clickByText(/^(删除|Delete)$/, ""))) {
    await closeAllMenus(page);
    throw new Error("deleteNotebook: 删除 menu item not found (NotebookLM UI changed?)");
  }
  await sleep(1500);

  // 3. confirm dialog (permanent delete; no checkbox as of 2026-12)
  if (!(await clickByText(/^(删除|Delete)$/, 'mat-dialog-container, [role="dialog"], [role="alertdialog"]'))) {
    throw new Error("deleteNotebook: confirm dialog 删除 button not found");
  }
  await sleep(3500);

  // 4. verify: notebook id no longer listed on home
  await gotoCommitSafe(page, "https://notebook.google.com/").catch(() => {});
  await sleep(2500);
  const stillListed = await page.evaluate((id) => [...document.querySelectorAll('a[href*="/notebook/"]')].some((a) => a.href.includes(id)), notebookId);
  return { deleted: !stillListed, notebookUrl };
}

export async function generateCanvas(options = {}) {
  return await consultGemini({
    ...options,
    canvas: true,
    preset: options.preset || "canvas",
  });
}

export async function listNotebooks({ spaceName = "web-gemini-brain" } = {}) {
  const task = await acquireSpace(spaceName);
  const page = task.page("p1");

  await gotoCommitSafe(page, "https://notebook.google.com/");
  await checkAuthOrCaptcha(task, page);
  await page.waitForFunction(
    () => !document.querySelector('[aria-label="正在加载项目"]') && document.querySelectorAll('a[href*="/notebook/"]').length > 0,
    undefined,
    { timeout: 25000 }
  );

  return await page.evaluate(() => {
    const seen = new Set();
    const list = [];
    for (const a of document.querySelectorAll('a[href*="/notebook/"]')) {
      const href = a.href;
      if (seen.has(href)) continue;
      seen.add(href);
      const card = a.closest("mat-card, [role='listitem']") || a.parentElement;
      const lines = (card?.innerText || "")
        .split("\n")
        .map((s) => s.trim())
        .filter((s) => s.length > 2 && !/^(more_vert|public|公开|menu_book|完整图书)$/i.test(s));
      const title = a.getAttribute("aria-label") || a.innerText?.trim() || lines.slice(0, 2).join(" · ") || "";
      const meta = (card?.innerText || "").replace(/\s+/g, " ").trim();
      const isPublic = !!card?.querySelector('[aria-label*="此项目是公开的"]');
      list.push({ title, url: href, isPublic, meta: meta.slice(0, 140) });
    }
    return list;
  });
}

export async function queryNotebook(options = {}) {
  const {
    spaceName = "web-gemini-brain",
    notebook = "", // Title substring or full URL
    question = "",
    outFile = "",
    timeoutMs = 120000,
  } = options;

  if (!notebook || !question) {
    throw new Error("queryNotebook requires both `notebook` (title or URL) and `question`.");
  }

  const task = await acquireSpace(spaceName);
  const page = task.page("p1");

  let targetUrl = notebook.startsWith("http") ? notebook : "";
  if (!targetUrl) {
    const notebooks = await listNotebooks({ spaceName });
    const match = notebooks.find((n) => n.title.toLowerCase().includes(notebook.toLowerCase()) || n.meta.toLowerCase().includes(notebook.toLowerCase()));
    if (!match) {
      throw new Error(`Notebook matching "${notebook}" not found. Available: ${notebooks.map((n) => n.title).join(", ")}`);
    }
    targetUrl = match.url;
  }

  await gotoCommitSafe(page, targetUrl);
  await checkAuthOrCaptcha(task, page);
  await page.waitForSelector('css=textarea[placeholder="提问或创作内容"]', { timeout: 25000 });

  const prevAnsCount = await page.evaluate(() => document.querySelectorAll(".to-user-message-inner-content").length);

  await page.fill('css=textarea[placeholder="提问或创作内容"]', question);
  await new Promise((r) => setTimeout(r, 300));
  await page.click('css=button[aria-label="提交"]');

  await page.waitForFunction(
    (prevCount) => {
      const stopBtn = [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "停止生成");
      const answers = document.querySelectorAll(".to-user-message-inner-content");
      if (stopBtn || answers.length <= prevCount) return false;
      const latest = answers[answers.length - 1];
      const txt = latest?.innerText?.trim() || "";
      return txt.length > 0 && !txt.startsWith("正在来源中搜索");
    },
    prevAnsCount,
    { timeout: timeoutMs }
  );
  await new Promise((r) => setTimeout(r, 1000));

  const answerText = await page.evaluate(() => {
    const answers = [...document.querySelectorAll(".to-user-message-inner-content")];
    const latest = answers[answers.length - 1];
    if (!latest) return "";
    let raw = latest.innerText || "";
    raw = raw.replace(/^Thoughts\s*\nexpand_more\s*\n/i, "");
    raw = raw.replace(/\nmore_horiz\n/g, " ");
    return raw.trim();
  });

  const outDir = outFile ? path.dirname(path.resolve(outFile)) : path.join(os.tmpdir(), "web-gemini");
  await fs.mkdir(outDir, { recursive: true });
  const savedPath = (outFile ? path.resolve(outFile) : path.join(outDir, `notebook-reply-${Date.now()}.md`)).replace(/\\/g, "/");
  await fs.writeFile(savedPath, answerText + "\n", "utf8");

  return {
    notebookUrl: await page.url(),
    replyFile: savedPath,
    replyPreview: answerText.slice(0, 600),
    replyLength: answerText.length,
  };
}

// Count sources shown in the notebook's source panel (best effort; returns -1 if unknown).
async function countNotebookSources(page) {
  return await page.evaluate(() => {
    const t = document.body.innerText || "";
    const m = t.match(/(\d+)\s*个来源/);
    if (m) return Number(m[1]);
    return document.querySelectorAll("source-picker .source-item, .single-source-container").length || -1;
  });
}

/**
 * Add sources to a NotebookLM notebook.
 * - `pasteTexts`: array of { title?, file } or plain strings; each file is read by Node (system FS, plaintext)
 *   and pasted via 「复制的文字」. This is the DEFAULT/preferred path (reliable under Esafenet).
 * - `files`: legacy file upload (file chooser). Falls back to paste automatically if upload yields no new source.
 * Throws if no new source appears (no more silent "success").
 */
export async function addSourcesToNotebook(options = {}) {
  const {
    spaceName = "web-gemini-brain",
    notebook = "", // Existing notebook title/URL, or empty when createNew=true
    createNew = false,
    files = [],
    pasteTexts = [],
  } = options;

  // Normalise: files that are plain text are pasted by default; set uploadFiles=true to force chooser upload
  const pasteItems = pasteTexts.map((p) => (typeof p === "string" ? { file: p } : p));
  if (!files.length && !pasteItems.length) {
    throw new Error("addSourcesToNotebook requires `pasteTexts` (preferred) or `files`.");
  }

  const task = await acquireSpace(spaceName);
  const page = task.page("p1");

  if (createNew) {
    await gotoCommitSafe(page, "https://notebook.google.com/");
    await checkAuthOrCaptcha(task, page);
    // The create button only exists under 「我的笔记本」 on the new home UI.
    const hasCreate = await page.evaluate(() => !!document.querySelector('button[aria-label="新建笔记本"]'));
    if (!hasCreate) {
      try { await page.click('text="我的笔记本"'); } catch {}
      await new Promise((r) => setTimeout(r, 1500));
    }
    await page.waitForSelector('css=button[aria-label="新建笔记本"]', { timeout: 25000 });
    await page.click('css=button[aria-label="新建笔记本"]');
    await new Promise((r) => setTimeout(r, 2500));
  } else {
    let targetUrl = notebook.startsWith("http") ? notebook : "";
    if (!targetUrl) {
      const notebooks = await listNotebooks({ spaceName });
      const match = notebooks.find((n) => n.title.toLowerCase().includes(notebook.toLowerCase()));
      if (!match) throw new Error(`Notebook matching "${notebook}" not found.`);
      targetUrl = match.url;
    }
    await gotoCommitSafe(page, targetUrl);
    await checkAuthOrCaptcha(task, page);
    await page.waitForSelector('css=textarea[placeholder="提问或创作内容"]', { timeout: 25000 });
    await page.click('text="添加来源"');
    await new Promise((r) => setTimeout(r, 1000));
  }

  const before = Math.max(0, await countNotebookSources(page));
  const results = { pasted: [], uploaded: [] };

  async function pasteOne(item) {
    const text = await fs.readFile(path.resolve(item.file), "utf8");
    // Dialog may already be open (new notebook / just clicked 添加来源); otherwise open it
    const dialogOpen = await page.evaluate(() => /复制的文字|上传文件/.test(document.body.innerText));
    if (!dialogOpen) {
      await page.click('text="添加来源"');
      await new Promise((r) => setTimeout(r, 1000));
    }
    await page.click('text="复制的文字"');
    await new Promise((r) => setTimeout(r, 1000));
    await page.fill('css=textarea', text);
    await new Promise((r) => setTimeout(r, 500));
    await page.click('text="插入"');
    await new Promise((r) => setTimeout(r, 4000));
    results.pasted.push(item.file);
  }

  for (const item of pasteItems) await pasteOne(item);

  if (files.length) {
    const absFiles = files.map((f) => path.resolve(f).replace(/\\/g, "/"));
    let uploadOk = false;
    try {
      const hasFileInput = await page.evaluate(() => !!document.querySelector('input[type="file"]'));
      if (hasFileInput) {
        await page.setInputFiles('input[type="file"]', absFiles);
      } else {
        const chooserPromise = page.waitForFileChooser({ timeout: 10000 });
        await page.click('text="上传文件"');
        const chooser = await chooserPromise;
        await chooser.setFiles(absFiles);
      }
      await new Promise((r) => setTimeout(r, 6000));
      uploadOk = (await countNotebookSources(page)) > before + results.pasted.length;
    } catch {}
    if (uploadOk) results.uploaded.push(...absFiles);
    else {
      // One failure => switch to paste (file chooser/ciphertext issues under Esafenet)
      for (const f of absFiles) await pasteOne({ file: f });
    }
  }

  const after = await countNotebookSources(page);
  const expected = results.pasted.length + results.uploaded.length;
  if (after !== -1 && after < before + expected) {
    throw new Error(`addSourcesToNotebook: expected >= ${before + expected} sources, found ${after}. Nothing was really added.`);
  }
  return {
    notebookUrl: await page.url(),
    sourcesBefore: before,
    sourcesAfter: after,
    pasted: results.pasted,
    uploaded: results.uploaded,
  };
}