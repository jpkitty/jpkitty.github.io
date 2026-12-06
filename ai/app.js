(() => {
  const PROMPT_STRING =
    "Make a simple but beautiful and smooth animation of this, that shows the original script above, then shows this prompt being written to convert and summarise the original script that I roughly wrote in a few minutes into a well-written, minimalistic piece about AI.";

  const stageIndicator = document.getElementById("stage-indicator");
  const stageLabel = document.getElementById("stage-label");
  const skipBtn = document.getElementById("skip-btn");
  const modeControls = document.getElementById("mode-controls");
  const tabEssay = document.getElementById("tab-essay");
  const tabRaw = document.getElementById("tab-raw");
  const replayBtn = document.getElementById("replay-btn");
  const readRawInline = document.getElementById("read-raw-inline");

  const rawView = document.getElementById("raw-view");
  const rawLines = Array.from(document.querySelectorAll(".raw-line"));
  const rawPromptFootnote = document.getElementById("raw-prompt-footnote");

  const essayView = document.getElementById("essay-view");
  const essayReveals = Array.from(document.querySelectorAll(".essay-reveal"));

  const promptDock = document.getElementById("prompt-dock");
  const promptCard = document.getElementById("prompt-card");
  const promptBadgeText = document.getElementById("prompt-badge-text");
  const promptText = document.getElementById("prompt-text");
  const promptCaret = document.getElementById("prompt-caret");
  const promptMeta = document.getElementById("prompt-meta");
  const promptSend = document.getElementById("prompt-send");

  let runId = 0;
  let timers = [];

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function schedule(fn, ms, id) {
    const t = window.setTimeout(() => {
      if (id !== runId) return;
      fn();
    }, ms);
    timers.push(t);
    return t;
  }

  function clearTimers() {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
  }

  function wait(ms, id) {
    return new Promise((resolve) => {
      schedule(() => resolve(true), ms, id);
    });
  }

  function resetViews() {
    clearTimers();

    // Topbar state
    stageIndicator.hidden = false;
    stageIndicator.classList.remove("distilling");
    stageLabel.textContent = "01 / RAW DRAFT";
    skipBtn.hidden = false;
    modeControls.hidden = true;

    // Raw view state
    rawView.hidden = false;
    rawView.classList.remove("dimmed", "distilling");
    rawPromptFootnote.hidden = true;
    rawLines.forEach((line) => line.classList.remove("visible"));

    // Essay view state
    essayView.hidden = true;
    essayReveals.forEach((el) => el.classList.remove("visible"));

    // Prompt dock state
    promptDock.classList.remove("visible", "exiting");
    promptDock.setAttribute("aria-hidden", "true");
    promptCard.classList.remove("sending");
    promptBadgeText.textContent = "PROMPT";
    promptText.textContent = "";
    promptCaret.classList.remove("hidden");
    promptMeta.textContent = "Context: raw.txt (9 paragraphs)";
    promptSend.classList.remove("ready", "pressed");

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function typePrompt(id) {
    return new Promise((resolve) => {
      let i = 0;

      function step() {
        if (id !== runId) return;
        if (i >= PROMPT_STRING.length) {
          resolve();
          return;
        }

        const char = PROMPT_STRING[i];
        promptText.textContent += char;
        i += 1;

        // Natural, brisk typing cadence
        let delay = 22;
        if (char === "," || char === ".") delay = 85;
        else if (char === " ") delay = 14;
        else delay = 18 + Math.random() * 14;

        schedule(step, delay, id);
      }

      step();
    });
  }

  async function revealEssay(id, instant = false) {
    essayView.hidden = false;
    if (instant) {
      essayReveals.forEach((el) => el.classList.add("visible"));
      return;
    }

    // Trigger reflow before adding visible classes
    void essayView.offsetWidth;

    for (let i = 0; i < essayReveals.length; i++) {
      if (id !== runId) return;
      essayReveals[i].classList.add("visible");
      await wait(140, id);
    }
  }

  function enterInteractiveMode(activeTab = "essay") {
    stageIndicator.hidden = true;
    skipBtn.hidden = true;
    modeControls.hidden = false;

    promptDock.classList.remove("visible", "exiting");
    promptDock.setAttribute("aria-hidden", "true");

    if (activeTab === "essay") {
      tabEssay.classList.add("active");
      tabEssay.setAttribute("aria-selected", "true");
      tabRaw.classList.remove("active");
      tabRaw.setAttribute("aria-selected", "false");

      rawView.hidden = true;
      rawView.classList.remove("dimmed", "distilling");
      essayView.hidden = false;
    } else {
      tabRaw.classList.add("active");
      tabRaw.setAttribute("aria-selected", "true");
      tabEssay.classList.remove("active");
      tabEssay.setAttribute("aria-selected", "false");

      essayView.hidden = true;
      rawView.hidden = false;
      rawView.classList.remove("dimmed", "distilling");
      rawPromptFootnote.hidden = false;
      rawLines.forEach((line) => line.classList.add("visible"));
    }
  }

  async function runSequence() {
    runId += 1;
    const id = runId;
    resetViews();

    if (prefersReducedMotion) {
      enterInteractiveMode("essay");
      revealEssay(id, true);
      return;
    }

    // ACT I: Reveal original raw draft smoothly
    await wait(260, id);
    if (id !== runId) return;

    for (let i = 0; i < rawLines.length; i++) {
      if (id !== runId) return;
      rawLines[i].classList.add("visible");
      await wait(440, id);
    }

    // Brief pause to let the raw script settle
    await wait(1100, id);
    if (id !== runId) return;

    // ACT II: Dim raw draft & raise prompt dock
    stageLabel.textContent = "02 / PROMPT";
    rawView.classList.add("dimmed");
    promptDock.setAttribute("aria-hidden", "false");
    promptDock.classList.add("visible");

    await wait(500, id);
    if (id !== runId) return;

    await typePrompt(id);
    if (id !== runId) return;

    // Ready & submit pulse
    promptSend.classList.add("ready");
    await wait(420, id);
    if (id !== runId) return;

    promptSend.classList.add("pressed");
    promptCard.classList.add("sending");
    promptCaret.classList.add("hidden");

    await wait(240, id);
    if (id !== runId) return;
    promptSend.classList.remove("pressed");

    // ACT III: Distilling transition
    stageLabel.textContent = "03 / DISTILLING";
    stageIndicator.classList.add("distilling");
    promptBadgeText.textContent = "DISTILLING";
    promptMeta.textContent = "Summarising raw draft into minimalistic piece…";

    await wait(520, id);
    if (id !== runId) return;

    rawView.classList.add("distilling");
    promptDock.classList.add("exiting");

    await wait(780, id);
    if (id !== runId) return;

    // ACT IV: Reveal the minimalistic piece
    rawView.hidden = true;
    rawView.classList.remove("dimmed", "distilling");
    promptDock.classList.remove("visible", "exiting");
    promptDock.setAttribute("aria-hidden", "true");

    window.scrollTo({ top: 0, behavior: "instant" });

    stageIndicator.hidden = true;
    skipBtn.hidden = true;
    modeControls.hidden = false;
    tabEssay.classList.add("active");
    tabEssay.setAttribute("aria-selected", "true");
    tabRaw.classList.remove("active");
    tabRaw.setAttribute("aria-selected", "false");

    await revealEssay(id, false);
  }

  // Event listeners
  skipBtn.addEventListener("click", () => {
    runId += 1;
    clearTimers();
    window.scrollTo({ top: 0, behavior: "instant" });
    enterInteractiveMode("essay");
    revealEssay(runId, true);
  });

  tabEssay.addEventListener("click", () => {
    runId += 1;
    clearTimers();
    enterInteractiveMode("essay");
    essayReveals.forEach((el) => el.classList.add("visible"));
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  tabRaw.addEventListener("click", () => {
    runId += 1;
    clearTimers();
    enterInteractiveMode("raw");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  readRawInline.addEventListener("click", () => {
    runId += 1;
    clearTimers();
    enterInteractiveMode("raw");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  replayBtn.addEventListener("click", () => {
    runSequence();
  });

  // Start on load
  runSequence();
})();
