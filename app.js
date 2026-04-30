const STORAGE_KEY = "pen-database-v1";

const samplePens = [
  {
    id: createId(),
    maker: "Parker",
    model: "Vacumatic",
    year: "1940s",
    nib: "14k fine",
    filling: "Vacumatic",
    material: "Striped celluloid",
    inkState: "Empty",
    currentInk: "",
    cleaningState: "Cleaned",
    lastCleaned: new Date().toISOString().slice(0, 10),
    condition: "Good",
    location: "Main pen case",
    notes: "Example record. Edit or delete this once your own pens are in.",
    updatedAt: Date.now()
  }
];

let pens = loadPens();
let editingId = null;
let activeSpeech = null;

const elements = {
  searchInput: document.querySelector("#searchInput"),
  inkFilter: document.querySelector("#inkFilter"),
  cleaningFilter: document.querySelector("#cleaningFilter"),
  sortSelect: document.querySelector("#sortSelect"),
  penList: document.querySelector("#penList"),
  stats: document.querySelector("#stats"),
  listTitle: document.querySelector("#listTitle"),
  newPenButton: document.querySelector("#newPenButton"),
  exportButton: document.querySelector("#exportButton"),
  importFile: document.querySelector("#importFile"),
  dialog: document.querySelector("#penDialog"),
  form: document.querySelector("#penForm"),
  dialogTitle: document.querySelector("#dialogTitle"),
  closeDialogButton: document.querySelector("#closeDialogButton"),
  cancelButton: document.querySelector("#cancelButton"),
  deletePenButton: document.querySelector("#deletePenButton"),
  lookupButton: document.querySelector("#lookupButton"),
  searchLink: document.querySelector("#searchLink")
};

const fields = {
  maker: document.querySelector("#makerInput"),
  model: document.querySelector("#modelInput"),
  year: document.querySelector("#yearInput"),
  nib: document.querySelector("#nibInput"),
  filling: document.querySelector("#fillingInput"),
  material: document.querySelector("#materialInput"),
  inkState: document.querySelector("#inkStateInput"),
  currentInk: document.querySelector("#currentInkInput"),
  cleaningState: document.querySelector("#cleaningStateInput"),
  lastCleaned: document.querySelector("#lastCleanedInput"),
  condition: document.querySelector("#conditionInput"),
  location: document.querySelector("#locationInput"),
  notes: document.querySelector("#notesInput")
};

elements.searchInput.addEventListener("input", render);
elements.inkFilter.addEventListener("change", render);
elements.cleaningFilter.addEventListener("change", render);
elements.sortSelect.addEventListener("change", render);
elements.newPenButton.addEventListener("click", () => openDialog());
elements.closeDialogButton.addEventListener("click", closeDialog);
elements.cancelButton.addEventListener("click", closeDialog);
elements.exportButton.addEventListener("click", exportPens);
elements.importFile.addEventListener("change", importPens);
elements.deletePenButton.addEventListener("click", deleteCurrentPen);
elements.form.addEventListener("submit", saveCurrentPen);
elements.lookupButton.addEventListener("click", lookupPenDetails);
fields.maker.addEventListener("input", updateSearchLink);
fields.model.addEventListener("input", updateSearchLink);

setupSpeechInput();
render();

function loadPens() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return samplePens;

  try {
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : samplePens;
  } catch {
    return samplePens;
  }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(pens));
}

function render() {
  const visiblePens = getVisiblePens();
  elements.listTitle.textContent = `${visiblePens.length} ${visiblePens.length === 1 ? "pen" : "pens"}`;
  elements.penList.innerHTML = "";

  if (visiblePens.length === 0) {
    elements.penList.innerHTML = `<div class="empty-state">No pens match these filters.</div>`;
  } else {
    visiblePens.forEach((pen) => elements.penList.appendChild(createPenCard(pen)));
  }

  renderStats();
}

function getVisiblePens() {
  const search = elements.searchInput.value.trim().toLowerCase();
  const inkFilter = elements.inkFilter.value;
  const cleaningFilter = elements.cleaningFilter.value;

  return pens
    .filter((pen) => {
      const searchable = [
        pen.maker,
        pen.model,
        pen.year,
        pen.nib,
        pen.filling,
        pen.material,
        pen.inkState,
        pen.currentInk,
        pen.cleaningState,
        pen.condition,
        pen.location,
        pen.notes
      ].join(" ").toLowerCase();

      return (
        (!search || searchable.includes(search)) &&
        (inkFilter === "all" || pen.inkState === inkFilter) &&
        (cleaningFilter === "all" || pen.cleaningState === cleaningFilter)
      );
    })
    .sort(sortPens);
}

function sortPens(a, b) {
  const mode = elements.sortSelect.value;
  if (mode === "makerAsc") return text(a.maker).localeCompare(text(b.maker));
  if (mode === "modelAsc") return text(a.model).localeCompare(text(b.model));
  if (mode === "needsAttention") return attentionScore(b) - attentionScore(a);
  return (b.updatedAt || 0) - (a.updatedAt || 0);
}

function attentionScore(pen) {
  let score = 0;
  if (pen.cleaningState === "Needs cleaning") score += 2;
  if (pen.condition === "Needs repair") score += 2;
  if (pen.inkState === "Inked") score += 1;
  return score;
}

function createPenCard(pen) {
  const card = document.createElement("article");
  card.className = "pen-card";

  const needsAttention = pen.cleaningState === "Needs cleaning" || pen.condition === "Needs repair";
  const currentInk = pen.currentInk ? `Ink: ${escapeHtml(pen.currentInk)}` : "No ink recorded";

  card.innerHTML = `
    <div>
      <p class="pen-title">${escapeHtml(pen.maker)} ${escapeHtml(pen.model)}</p>
      <p class="pen-meta">${escapeHtml([pen.year, pen.nib, pen.filling, pen.material].filter(Boolean).join(" | ") || "No details yet")}</p>
      <div class="chips">
        <span class="chip ${pen.inkState === "Inked" ? "chip--inked" : ""}">${escapeHtml(pen.inkState)}</span>
        <span class="chip ${pen.cleaningState === "Needs cleaning" ? "chip--attention" : ""}">${escapeHtml(pen.cleaningState)}</span>
        <span class="chip ${needsAttention ? "chip--attention" : ""}">${escapeHtml(pen.condition)}</span>
        <span class="chip">${currentInk}</span>
        ${pen.location ? `<span class="chip">${escapeHtml(pen.location)}</span>` : ""}
      </div>
    </div>
    <div class="quick-actions">
      <button class="button button--ghost" data-action="empty">Mark empty</button>
      <button class="button button--ghost" data-action="cleaned">Cleaned today</button>
      <button class="button button--ghost" data-action="edit">Edit</button>
    </div>
  `;

  card.querySelector('[data-action="empty"]').addEventListener("click", () => updatePen(pen.id, {
    inkState: "Empty",
    currentInk: "",
    updatedAt: Date.now()
  }));
  card.querySelector('[data-action="cleaned"]').addEventListener("click", () => updatePen(pen.id, {
    inkState: "Empty",
    currentInk: "",
    cleaningState: "Cleaned",
    lastCleaned: new Date().toISOString().slice(0, 10),
    updatedAt: Date.now()
  }));
  card.querySelector('[data-action="edit"]').addEventListener("click", () => openDialog(pen));

  return card;
}

function renderStats() {
  const count = pens.length;
  const inked = pens.filter((pen) => pen.inkState === "Inked").length;
  const empty = pens.filter((pen) => pen.inkState === "Empty").length;
  const cleaning = pens.filter((pen) => pen.cleaningState === "Needs cleaning").length;
  const repair = pens.filter((pen) => pen.condition === "Needs repair").length;

  elements.stats.innerHTML = `
    <div class="stat"><strong>Total</strong><span>${count}</span></div>
    <div class="stat"><strong>Inked</strong><span>${inked}</span></div>
    <div class="stat"><strong>Empty</strong><span>${empty}</span></div>
    <div class="stat"><strong>Needs cleaning</strong><span>${cleaning}</span></div>
    <div class="stat"><strong>Needs repair</strong><span>${repair}</span></div>
  `;
}

function openDialog(pen = null) {
  editingId = pen && pen.id ? pen.id : null;
  elements.dialogTitle.textContent = editingId ? "Edit pen" : "Add pen";
  elements.deletePenButton.hidden = !editingId;

  const values = pen || {
    maker: "",
    model: "",
    year: "",
    nib: "",
    filling: "",
    material: "",
    inkState: "Empty",
    currentInk: "",
    cleaningState: "Unknown",
    lastCleaned: "",
    condition: "Unknown",
    location: "",
    notes: ""
  };

  Object.entries(fields).forEach(([key, field]) => {
    field.value = values[key] || "";
  });

  updateSearchLink();
  elements.dialog.showModal();
}

function closeDialog() {
  elements.dialog.close();
  editingId = null;
}

function saveCurrentPen(event) {
  event.preventDefault();

  const record = Object.fromEntries(
    Object.entries(fields).map(([key, field]) => [key, field.value.trim()])
  );

  if (editingId) {
    updatePen(editingId, { ...record, updatedAt: Date.now() });
  } else {
    pens.unshift({
      id: createId(),
      ...record,
      updatedAt: Date.now()
    });
    persist();
    render();
  }

  closeDialog();
}

function deleteCurrentPen() {
  if (!editingId) return;
  const pen = pens.find((item) => item.id === editingId);
  const name = pen ? `${pen.maker} ${pen.model}` : "this pen";
  if (!confirm(`Delete ${name}?`)) return;
  pens = pens.filter((item) => item.id !== editingId);
  persist();
  render();
  closeDialog();
}

function updatePen(id, patch) {
  pens = pens.map((pen) => (pen.id === id ? { ...pen, ...patch } : pen));
  persist();
  render();
}

function exportPens() {
  const blob = new Blob([JSON.stringify(pens, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `pen-database-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function importPens(event) {
  const [file] = event.target.files;
  if (!file) return;

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      const imported = JSON.parse(reader.result);
      if (!Array.isArray(imported)) throw new Error("Expected an array");
      pens = imported.map((pen) => ({
        id: pen.id || createId(),
        updatedAt: pen.updatedAt || Date.now(),
        ...pen
      }));
      persist();
      render();
    } catch {
      alert("That file does not look like a pen database export.");
    } finally {
      event.target.value = "";
    }
  });
  reader.readAsText(file);
}

function text(value) {
  return String(value || "").toLowerCase();
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function updateSearchLink() {
  const query = buildLookupQuery();
  elements.searchLink.href = `https://www.google.com/search?q=${encodeURIComponent(query || "vintage fountain pen")}`;
}

async function lookupPenDetails() {
  const query = buildLookupQuery();
  if (!query) {
    alert("Type at least a maker or model first, then try Lookup.");
    return;
  }

  elements.lookupButton.disabled = true;
  elements.lookupButton.textContent = "Looking...";

  try {
    const result = await lookupWikipedia(query);
    if (!result) {
      appendNote(`Lookup: No confident public reference found for "${query}". Try the Search web button and add details manually.`);
      return;
    }

    if (!fields.maker.value.trim() && result.title) {
      fields.maker.value = result.title.split(" ")[0];
    }

    appendNote([
      `Lookup: ${result.title}`,
      result.description ? `Description: ${result.description}` : "",
      result.extract ? `Reference notes: ${result.extract}` : "",
      result.url ? `Source: ${result.url}` : ""
    ].filter(Boolean).join("\n"));
  } catch {
    appendNote(`Lookup: Online lookup was blocked or unavailable for "${query}". Use the Search web button for manual research.`);
  } finally {
    elements.lookupButton.disabled = false;
    elements.lookupButton.textContent = "Lookup";
  }
}

function buildLookupQuery() {
  return [fields.maker.value, fields.model.value, "fountain pen"].filter(Boolean).join(" ").trim();
}

async function lookupWikipedia(query) {
  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*`;
  const searchResponse = await fetch(searchUrl);
  if (!searchResponse.ok) return null;

  const searchData = await searchResponse.json();
  const first = searchData && searchData.query && searchData.query.search ? searchData.query.search[0] : null;
  if (!first || !first.title) return null;

  const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(first.title)}`;
  const summaryResponse = await fetch(summaryUrl);
  if (!summaryResponse.ok) {
    return {
      title: first.title,
      extract: stripHtml(first.snippet),
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(first.title.replace(/ /g, "_"))}`
    };
  }

  const summary = await summaryResponse.json();
  return {
    title: summary.title || first.title,
    description: summary.description || "",
    extract: summary.extract || stripHtml(first.snippet),
    url: summary.content_urls && summary.content_urls.desktop && summary.content_urls.desktop.page
      ? summary.content_urls.desktop.page
      : `https://en.wikipedia.org/wiki/${encodeURIComponent(first.title.replace(/ /g, "_"))}`
  };
}

function appendNote(text) {
  const existing = fields.notes.value.trim();
  fields.notes.value = existing ? `${existing}\n\n${text}` : text;
}

function stripHtml(value) {
  const template = document.createElement("template");
  template.innerHTML = value || "";
  return template.content.textContent || "";
}

function setupSpeechInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const speechFields = Object.values(fields).filter((field) => {
    return field instanceof HTMLInputElement && field.type !== "date" || field instanceof HTMLTextAreaElement;
  });

  speechFields.forEach((field) => {
    const wrapper = document.createElement("div");
    wrapper.className = "speech-wrap";
    field.parentNode.insertBefore(wrapper, field);
    wrapper.appendChild(field);

    const button = document.createElement("button");
    button.className = "speech-button";
    button.type = "button";
    button.textContent = "Dictate";
    button.setAttribute("aria-label", `Dictate ${field.name || "field"}`);
    button.title = "Dictate into this field";
    wrapper.appendChild(button);

    button.addEventListener("click", () => {
      if (!SpeechRecognition) {
        alert("Speech input is not available in this browser. Try opening the app in Chrome or Edge at http://127.0.0.1:3000/");
        return;
      }

      if (activeSpeech && activeSpeech.field === field) {
        activeSpeech.recognition.stop();
        return;
      }
      startSpeechRecognition(SpeechRecognition, field, button);
    });
  });

  if (!SpeechRecognition) {
    const note = document.createElement("p");
    note.className = "speech-help";
    note.textContent = "Mic buttons are shown, but this browser does not provide speech recognition. Chrome and Edge usually support it.";
    elements.form.insertBefore(note, elements.form.querySelector(".dialog__actions"));
  }
}

function startSpeechRecognition(SpeechRecognition, field, button) {
  if (activeSpeech) {
    activeSpeech.recognition.stop();
  }

  const recognition = new SpeechRecognition();
  recognition.lang = navigator.language || "en-GB";
  recognition.interimResults = true;
  recognition.continuous = false;

  const originalValue = field.value;
  let finalTranscript = "";

  activeSpeech = { recognition, field, button };
  button.classList.add("speech-button--active");
  button.textContent = "Stop";
  field.focus();

  recognition.addEventListener("result", (event) => {
    let interimTranscript = "";
    finalTranscript = "";

    for (let index = 0; index < event.results.length; index += 1) {
      const transcript = event.results[index][0].transcript;
      if (event.results[index].isFinal) {
        finalTranscript += transcript;
      } else {
        interimTranscript += transcript;
      }
    }

    field.value = appendSpeechText(originalValue, `${finalTranscript} ${interimTranscript}`.trim(), field);
  });

  recognition.addEventListener("end", () => {
    button.classList.remove("speech-button--active");
    button.textContent = "Dictate";
    if (activeSpeech && activeSpeech.recognition === recognition) {
      activeSpeech = null;
    }
  });

  recognition.addEventListener("error", () => {
    button.classList.remove("speech-button--active");
    button.textContent = "Dictate";
    if (activeSpeech && activeSpeech.recognition === recognition) {
      activeSpeech = null;
    }
  });

  recognition.start();
}

function appendSpeechText(originalValue, transcript, field) {
  if (!transcript) return originalValue;
  const separator = field instanceof HTMLTextAreaElement && originalValue.trim() ? "\n" : " ";
  return `${originalValue.trim()}${originalValue.trim() ? separator : ""}${transcript}`.trim();
}

function createId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }

  return `pen-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
