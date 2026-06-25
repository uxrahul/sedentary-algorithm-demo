const ACTIVE_THRESHOLD = 100;
const INVALID_GAP_THRESHOLD = 90;
const BIN_DURATION_MINUTES = 1;
const MIN_BINS = 6;
const MAX_BINS = 20;

const DEFAULT_STATE = {
  bins: [
    { start: "08:00", steps: 20, locked: true },
    { start: "08:15", steps: 110, locked: true },
    { start: "09:00", steps: 80, locked: true },
    { start: "10:35", steps: 10, locked: true },
    { start: "10:40", steps: 130, locked: true },
    { start: "12:30", steps: 30, locked: true }
  ],
  sync: "14:00"
};

let state = cloneState(DEFAULT_STATE);

const inputGrid = document.getElementById("inputGrid");
const validationMessage = document.getElementById("validationMessage");
const timelineSvg = document.getElementById("timelineSvg");
const dailyWindowValue = document.getElementById("dailyWindowValue");
const loggedMovementValue = document.getElementById("loggedMovementValue");
const movementBreakdown = document.getElementById("movementBreakdown");
const invalidTimeValue = document.getElementById("invalidTimeValue");
const sedentaryTimeValue = document.getElementById("sedentaryTimeValue");
const formulaValue = document.getElementById("formulaValue");
const resetButton = document.getElementById("resetButton");
const addBinButton = document.getElementById("addBinButton");
const binCount = document.getElementById("binCount");

function cloneState(source) {
  return {
    bins: source.bins.map((bin) => ({ ...bin })),
    sync: source.sync
  };
}

function timeToMinutes(value) {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return NaN;
  const [hours, minutes] = value.split(":").map(Number);
  if (hours > 23 || minutes > 59) return NaN;
  return hours * 60 + minutes;
}

function minutesToInput(totalMinutes) {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatClock(totalMinutes) {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  const suffix = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

function formatDuration(minutes) {
  if (!Number.isFinite(minutes)) return "—";
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
}

function randomSteps() {
  const options = [18, 32, 55, 72, 88, 104, 118, 132];
  return options[Math.floor(Math.random() * options.length)];
}

function getSuggestedNewStart() {
  const lastStart = timeToMinutes(state.bins[state.bins.length - 1].start);
  let sync = timeToMinutes(state.sync);
  const minimumStart = lastStart + BIN_DURATION_MINUTES + 4;

  if (sync - minimumStart < 2) {
    sync = minimumStart + 15;
    state.sync = minutesToInput(sync);
  }

  const available = Math.max(1, sync - minimumStart - 1);
  const offset = Math.min(12, Math.max(1, Math.round(available * 0.45)));
  return minutesToInput(minimumStart + offset);
}

function createInputCard(index, bin) {
  const card = document.createElement("article");
  card.className = "input-card";
  card.dataset.index = String(index);
  const canDelete = index >= MIN_BINS && !bin.locked;

  card.innerHTML = `
    <div class="input-card-header">
      <strong>Bin ${index + 1}</strong>
      ${canDelete
        ? `<button class="delete-bin-button" type="button" data-delete-index="${index}" aria-label="Delete Bin ${index + 1}">×</button>`
        : `<span>1 min</span>`}
    </div>
    <div class="field-group">
      <label for="start-${index}">Start</label>
      <input id="start-${index}" data-kind="start" data-index="${index}" type="time" value="${bin.start}" step="60" />
    </div>
    <div class="auto-end" id="end-${index}">Ends ${formatClock(timeToMinutes(bin.start) + BIN_DURATION_MINUTES)}</div>
    <div class="field-group">
      <label for="steps-${index}">Steps</label>
      <input id="steps-${index}" data-kind="steps" data-index="${index}" type="number" min="0" step="1" value="${bin.steps}" />
    </div>
  `;
  return card;
}

function createSyncCard(syncValue) {
  const card = document.createElement("article");
  card.className = "input-card sync-card";
  card.innerHTML = `
    <div class="input-card-header">
      <strong>Latest sync</strong>
      <span>Endpoint</span>
    </div>
    <div class="field-group">
      <label for="sync-time">Sync time</label>
      <input id="sync-time" data-kind="sync" type="time" value="${syncValue}" step="60" />
    </div>
  `;
  return card;
}

function renderInputs() {
  inputGrid.innerHTML = "";
  state.bins.forEach((bin, index) => inputGrid.appendChild(createInputCard(index, bin)));
  inputGrid.appendChild(createSyncCard(state.sync));
  binCount.textContent = `${state.bins.length} of ${MAX_BINS} bins`;
  addBinButton.disabled = state.bins.length >= MAX_BINS;
}

function syncStateFromInputs() {
  state.bins = state.bins.map((bin, index) => ({
    ...bin,
    start: document.getElementById(`start-${index}`)?.value ?? bin.start,
    steps: Math.max(0, Number(document.getElementById(`steps-${index}`)?.value ?? bin.steps) || 0)
  }));
  state.sync = document.getElementById("sync-time")?.value ?? state.sync;
}

function getCurrentData() {
  return {
    bins: state.bins.map((bin) => {
      const start = timeToMinutes(bin.start);
      return {
        startInput: bin.start,
        start,
        end: start + BIN_DURATION_MINUTES,
        steps: Math.max(0, Number(bin.steps) || 0)
      };
    }),
    sync: timeToMinutes(state.sync)
  };
}

function validate(data) {
  if (data.bins.some((bin) => !Number.isFinite(bin.start)) || !Number.isFinite(data.sync)) {
    return "Enter a valid time for every movement bin and the latest sync.";
  }

  for (let i = 1; i < data.bins.length; i += 1) {
    if (data.bins[i].start <= data.bins[i - 1].start) {
      return `Bin ${i + 1} must start after Bin ${i}.`;
    }
    if (data.bins[i].start < data.bins[i - 1].end) {
      return `Bin ${i + 1} overlaps with Bin ${i}.`;
    }
  }

  if (data.sync < data.bins[data.bins.length - 1].end) {
    return "The latest sync must occur after the final movement bin ends.";
  }
  return "";
}

function calculate(data) {
  const gaps = [];
  for (let i = 0; i < data.bins.length - 1; i += 1) {
    gaps.push({
      fromIndex: i,
      toIndex: i + 1,
      start: data.bins[i].end,
      end: data.bins[i + 1].start,
      duration: data.bins[i + 1].start - data.bins[i].end,
      current: false
    });
  }

  const lastBin = data.bins[data.bins.length - 1];
  gaps.push({
    fromIndex: data.bins.length - 1,
    toIndex: null,
    start: lastBin.end,
    end: data.sync,
    duration: data.sync - lastBin.end,
    current: true
  });

  const activeBins = data.bins.filter((bin) => bin.steps >= ACTIVE_THRESHOLD);
  const casualBins = data.bins.filter((bin) => bin.steps >= 1 && bin.steps < ACTIVE_THRESHOLD);
  const loggedMovement = activeBins.length + casualBins.length;
  const invalidTime = gaps
    .filter((gap) => gap.duration >= INVALID_GAP_THRESHOLD)
    .reduce((sum, gap) => sum + gap.duration, 0);
  const dailyWindow = data.sync - data.bins[0].start;
  const sedentaryTime = Math.max(0, dailyWindow - loggedMovement - invalidTime);

  return {
    gaps,
    activeMinutes: activeBins.length,
    casualMinutes: casualBins.length,
    activeSteps: activeBins.reduce((sum, bin) => sum + bin.steps, 0),
    casualSteps: casualBins.reduce((sum, bin) => sum + bin.steps, 0),
    loggedMovement,
    invalidTime,
    dailyWindow,
    sedentaryTime
  };
}

function svgElement(name, attributes = {}, text = "") {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
  if (text) element.textContent = text;
  return element;
}

function estimateTextWidth(text, pxPerChar = 7.2, minimum = 28) {
  return Math.max(minimum, text.length * pxPerChar);
}

function chooseVerticalLevel(centerX, width, levels, placed, padding = 8) {
  for (const y of levels) {
    const collision = placed.some((item) => (
      item.y === y && Math.abs(item.x - centerX) < (item.width + width) / 2 + padding
    ));
    if (!collision) return y;
  }
  return levels[levels.length - 1];
}

function drawTimeline(data, results) {
  timelineSvg.innerHTML = "";
  const width = 1500;
  const height = 390;
  const left = 62;
  const right = 62;
  const plotWidth = width - left - right;
  const minTime = data.bins[0].start;
  const maxTime = data.sync;
  const span = Math.max(1, maxTime - minTime);
  const position = (time) => left + ((time - minTime) / span) * plotWidth;

  timelineSvg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  const baselineY = 190;
  timelineSvg.appendChild(svgElement("line", {
    x1: left,
    x2: width - right,
    y1: baselineY,
    y2: baselineY,
    stroke: "#d5dce8",
    "stroke-width": 1.6
  }));

  const binLabelLevels = [60, 40, 20];
  const placedBinLabels = [];
  const binGroups = [];

  data.bins.forEach((bin, index) => {
    const x = position(bin.start);
    const active = bin.steps >= ACTIVE_THRESHOLD;
    const binText = `B${index + 1}`;
    const timeText = formatClock(bin.start);
    const stepText = `${bin.steps}`;
    const labelWidth = estimateTextWidth(`${binText} ${timeText}`, 6.5, 58);
    const labelY = chooseVerticalLevel(x, labelWidth, binLabelLevels, placedBinLabels, 7);
    placedBinLabels.push({ x, y: labelY, width: labelWidth });

    const group = svgElement("g", {
      class: "timeline-bin",
      tabindex: "0",
      role: "button",
      "aria-label": `Bin ${index + 1}: ${formatClock(bin.start)} to ${formatClock(bin.end)}, ${bin.steps} steps`
    });

    group.appendChild(svgElement("line", {
      x1: x,
      x2: x,
      y1: labelY + 7,
      y2: baselineY,
      stroke: "#7047eb",
      "stroke-width": 1.5,
      "stroke-dasharray": "4 5"
    }));

    group.appendChild(svgElement("circle", {
      cx: x,
      cy: baselineY,
      r: 4.5,
      fill: "#7047eb"
    }));

    group.appendChild(svgElement("text", {
      x,
      y: labelY,
      fill: "#344054",
      "font-size": 11.5,
      "font-weight": 820,
      "text-anchor": "middle",
      stroke: "#ffffff",
      "stroke-width": 4,
      "paint-order": "stroke fill"
    }, binText));

    group.appendChild(svgElement("text", {
      class: "bin-time-text",
      x,
      y: labelY + 17,
      fill: "#173b82",
      "font-size": 11.5,
      "font-weight": 760,
      "text-anchor": "middle",
      stroke: "#ffffff",
      "stroke-width": 4,
      "paint-order": "stroke fill"
    }, timeText));

    group.appendChild(svgElement("text", {
      class: "bin-step-text",
      x,
      y: baselineY + 30,
      fill: active ? "#14763f" : "#344054",
      "font-size": 12.5,
      "font-weight": 850,
      "text-anchor": "middle",
      stroke: "#ffffff",
      "stroke-width": 4,
      "paint-order": "stroke fill"
    }, stepText));

    timelineSvg.appendChild(group);
    binGroups.push(group);
  });

  const syncX = position(data.sync);
  timelineSvg.appendChild(svgElement("line", {
    x1: syncX,
    x2: syncX,
    y1: 52,
    y2: baselineY,
    stroke: "#7047eb",
    "stroke-width": 1.6,
    "stroke-dasharray": "5 5"
  }));
  timelineSvg.appendChild(svgElement("circle", {
    cx: syncX,
    cy: baselineY,
    r: 5,
    fill: "#7047eb"
  }));
  timelineSvg.appendChild(svgElement("text", {
    x: syncX,
    y: 34,
    fill: "#5230b8",
    "font-size": 12,
    "font-weight": 850,
    "text-anchor": "middle",
    stroke: "#ffffff",
    "stroke-width": 4,
    "paint-order": "stroke fill"
  }, "Sync"));
  timelineSvg.appendChild(svgElement("text", {
    x: syncX,
    y: 49,
    fill: "#5230b8",
    "font-size": 11.5,
    "font-weight": 760,
    "text-anchor": "middle",
    stroke: "#ffffff",
    "stroke-width": 4,
    "paint-order": "stroke fill"
  }, formatClock(data.sync)));

  const bracketY = 258;
  const gapLabelLevels = [294, 317, 340, 363];
  const placedGapLabels = [];

  results.gaps.forEach((gap) => {
    const x1Raw = position(gap.start);
    const x2Raw = position(gap.end);
    const inset = Math.min(4, Math.max(1, (x2Raw - x1Raw) * 0.08));
    const x1 = x1Raw + inset;
    const x2 = x2Raw - inset;
    const centerX = (x1Raw + x2Raw) / 2;
    const invalid = gap.duration >= INVALID_GAP_THRESHOLD;
    const color = invalid ? "#df3f3f" : "#1f9d55";
    const labelText = gap.current ? `${gap.duration}c` : `${gap.duration}`;
    const labelWidth = estimateTextWidth(labelText, 7.2, 24);
    const labelY = chooseVerticalLevel(centerX, labelWidth, gapLabelLevels, placedGapLabels, 9);
    placedGapLabels.push({ x: centerX, y: labelY, width: labelWidth });

    timelineSvg.appendChild(svgElement("path", {
      d: `M ${x1} ${bracketY - 6} V ${bracketY} H ${x2} V ${bracketY - 6}`,
      fill: "none",
      stroke: color,
      "stroke-width": 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round"
    }));

    if (labelY > gapLabelLevels[0]) {
      timelineSvg.appendChild(svgElement("line", {
        x1: centerX,
        x2: centerX,
        y1: bracketY + 4,
        y2: labelY - 14,
        stroke: color,
        "stroke-width": 1.2,
        "stroke-dasharray": "3 4",
        "stroke-linecap": "round"
      }));
    }

    timelineSvg.appendChild(svgElement("text", {
      x: centerX,
      y: labelY,
      fill: color,
      "font-size": 12,
      "font-weight": 850,
      "text-anchor": "middle",
      stroke: "#ffffff",
      "stroke-width": 3,
      "paint-order": "stroke fill"
    }, labelText));
  });

  timelineSvg.appendChild(svgElement("text", {
    x: left,
    y: 378,
    fill: "#667085",
    "font-size": 12,
    "font-weight": 700
  }, "B = bin · number below pointer = steps · c = current gap"));

  const placeholders = new WeakMap();
  const raiseBin = (group) => {
    if (placeholders.has(group)) return;
    const placeholder = document.createComment("timeline-bin-position");
    timelineSvg.insertBefore(placeholder, group);
    placeholders.set(group, placeholder);
    group.classList.add("is-raised");
    timelineSvg.appendChild(group);
  };
  const restoreBin = (group) => {
    const placeholder = placeholders.get(group);
    if (!placeholder) return;
    group.classList.remove("is-raised");
    timelineSvg.insertBefore(group, placeholder);
    placeholder.remove();
    placeholders.delete(group);
  };
  binGroups.forEach((group) => {
    group.addEventListener("mouseenter", () => raiseBin(group));
    group.addEventListener("mouseleave", () => restoreBin(group));
    group.addEventListener("focus", () => raiseBin(group));
    group.addEventListener("blur", () => restoreBin(group));
  });
}

function updateMetrics(results) {
  dailyWindowValue.textContent = formatDuration(results.dailyWindow);
  loggedMovementValue.textContent = formatDuration(results.loggedMovement);
  movementBreakdown.textContent = `${results.activeMinutes} active min · ${results.casualMinutes} casual min · ${results.activeSteps + results.casualSteps} total steps`;
  invalidTimeValue.textContent = formatDuration(results.invalidTime);
  sedentaryTimeValue.textContent = formatDuration(results.sedentaryTime);
  formulaValue.textContent = `${results.dailyWindow} − ${results.loggedMovement} − ${results.invalidTime} = ${results.sedentaryTime} min`;
}

function updateEndLabels() {
  state.bins.forEach((bin, index) => {
    const end = document.getElementById(`end-${index}`);
    const startMinutes = timeToMinutes(bin.start);
    if (end) {
      end.textContent = Number.isFinite(startMinutes)
        ? `Ends ${formatClock(startMinutes + BIN_DURATION_MINUTES)}`
        : "Enter a start time";
    }
  });
}

function clearOutputs(message = "Fix the inputs above") {
  timelineSvg.innerHTML = "";
  [dailyWindowValue, loggedMovementValue, invalidTimeValue, sedentaryTimeValue].forEach((element) => {
    element.textContent = "—";
  });
  movementBreakdown.textContent = message;
  formulaValue.textContent = "—";
}

function update() {
  syncStateFromInputs();
  updateEndLabels();
  const data = getCurrentData();
  const error = validate(data);
  validationMessage.textContent = error;
  if (error) {
    clearOutputs();
    return;
  }
  const results = calculate(data);
  drawTimeline(data, results);
  updateMetrics(results);
}

function addBin() {
  syncStateFromInputs();
  if (state.bins.length >= MAX_BINS) return;
  state.bins.push({
    start: getSuggestedNewStart(),
    steps: randomSteps(),
    locked: false
  });
  state.bins.sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
  renderInputs();
  update();
}

function deleteBin(index) {
  syncStateFromInputs();
  if (state.bins.length <= MIN_BINS || index < MIN_BINS) return;
  state.bins.splice(index, 1);
  renderInputs();
  update();
}

inputGrid.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  const kind = target.dataset.kind;
  if (kind === "sync") {
    state.sync = target.value;
  } else {
    const index = Number(target.dataset.index);
    if (!Number.isInteger(index) || !state.bins[index]) return;
    if (kind === "start") state.bins[index].start = target.value;
    if (kind === "steps") state.bins[index].steps = Math.max(0, Number(target.value) || 0);
  }
  update();
});

inputGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete-index]");
  if (!button) return;
  deleteBin(Number(button.dataset.deleteIndex));
});

addBinButton.addEventListener("click", addBin);
resetButton.addEventListener("click", () => {
  state = cloneState(DEFAULT_STATE);
  renderInputs();
  update();
});

renderInputs();
update();
