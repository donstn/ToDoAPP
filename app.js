const STORAGE_KEY = "todo.tasks.v1";
const PREFS_KEY = "todo.prefs.v1";

const form = document.getElementById("add-form");
const input = document.getElementById("task-input");
const list = document.getElementById("task-list");
const emptyState = document.getElementById("empty-state");
const searchInput = document.getElementById("search-input");
const filterGroup = document.querySelector(".filter-group");
const sortSelect = document.getElementById("sort-select");
const modal = document.getElementById("modal-backdrop");
const modalTitle = document.getElementById("modal-title");
const modalBody = document.getElementById("modal-body");
const modalConfirm = document.getElementById("modal-confirm");
const modalSecondary = document.getElementById("modal-secondary");
const modalCancel = document.getElementById("modal-cancel");
const exportBtn = document.getElementById("export-btn");
const importBtn = document.getElementById("import-btn");
const importFile = document.getElementById("import-file");

let tasks = loadTasks();
const uiState = {};

const prefs = loadPrefs();
let searchQuery = "";
let filterMode = prefs.filterMode || "all";
let sortMode = prefs.sortMode || "created-desc";

// ---------- Persistence ----------

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(t => ({
      id: t.id ?? makeId(),
      text: String(t.text ?? ""),
      done: Boolean(t.done),
      description: String(t.description ?? ""),
      subtasks: Array.isArray(t.subtasks)
        ? t.subtasks.map(s => ({
            id: s.id ?? makeId(),
            text: String(s.text ?? ""),
            done: Boolean(s.done),
          }))
        : [],
      createdAt: typeof t.createdAt === "number" ? t.createdAt : Date.now(),
      deadline: t.deadline ? String(t.deadline) : null,
    }));
  } catch {
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function savePrefs() {
  localStorage.setItem(PREFS_KEY, JSON.stringify({ filterMode, sortMode }));
}

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ---------- UI state ----------

function getUI(id) {
  if (!uiState[id]) {
    uiState[id] = {
      showSubtaskInput: false,
      showDescription: false,
      showDeadlineEditor: false,
      focusSelector: null,
    };
  }
  return uiState[id];
}

function findTask(id) {
  return tasks.find(t => t.id === id);
}

// ---------- Date helpers ----------

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatTimestamp(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  const today = new Date();
  const sameYear = d.getFullYear() === today.getFullYear();
  const opts = sameYear
    ? { month: "short", day: "numeric" }
    : { month: "short", day: "numeric", year: "numeric" };
  return d.toLocaleDateString(undefined, opts);
}

function formatIsoDate(iso) {
  if (!iso) return "";
  const [y, m, day] = iso.split("-").map(Number);
  const d = new Date(y, m - 1, day);
  const today = new Date();
  const sameYear = d.getFullYear() === today.getFullYear();
  const opts = sameYear
    ? { month: "short", day: "numeric" }
    : { month: "short", day: "numeric", year: "numeric" };
  return d.toLocaleDateString(undefined, opts);
}

function daysUntil(iso) {
  if (!iso) return null;
  const [y, m, day] = iso.split("-").map(Number);
  const target = new Date(y, m - 1, day);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - todayStart) / 86400000);
}

function isOverdue(task) {
  return !!task.deadline && !task.done && task.deadline < todayIso();
}

// ---------- Filter / sort / search ----------

function matchesSearch(task, query) {
  if (!query) return true;
  if (task.text.toLowerCase().includes(query)) return true;
  if (task.description && task.description.toLowerCase().includes(query)) return true;
  if (task.subtasks.some(s => s.text.toLowerCase().includes(query))) return true;
  return false;
}

function getVisibleTasks() {
  const q = searchQuery.trim().toLowerCase();
  let result = tasks.filter(t => matchesSearch(t, q));

  if (filterMode === "active") result = result.filter(t => !t.done);
  else if (filterMode === "done") result = result.filter(t => t.done);

  const cmpDeadline = (a, b, dir) => {
    if (!a.deadline && !b.deadline) return b.createdAt - a.createdAt;
    if (!a.deadline) return 1;
    if (!b.deadline) return -1;
    return dir === "asc" ? a.deadline.localeCompare(b.deadline) : b.deadline.localeCompare(a.deadline);
  };

  result.sort((a, b) => {
    switch (sortMode) {
      case "created-asc": return a.createdAt - b.createdAt;
      case "deadline-asc": return cmpDeadline(a, b, "asc");
      case "deadline-desc": return cmpDeadline(a, b, "desc");
      case "created-desc":
      default: return b.createdAt - a.createdAt;
    }
  });

  return result;
}

// ---------- Render ----------

function render() {
  list.innerHTML = "";

  const visible = getVisibleTasks();

  if (visible.length === 0) {
    emptyState.hidden = false;
    if (tasks.length === 0) {
      emptyState.textContent = "No tasks yet. Add your first one above.";
    } else {
      emptyState.textContent = "No tasks match your filters.";
    }
  } else {
    emptyState.hidden = true;
  }

  for (const task of visible) {
    list.appendChild(renderTask(task));
  }

  for (const id in uiState) {
    const ui = uiState[id];
    if (ui.focusSelector) {
      const el = list.querySelector(`[data-id="${id}"] ${ui.focusSelector}`);
      if (el) {
        el.focus();
        if (el.tagName === "TEXTAREA" && el.value) {
          el.setSelectionRange(el.value.length, el.value.length);
        }
      }
      ui.focusSelector = null;
    }
  }
}

function renderTask(task) {
  const ui = getUI(task.id);
  const overdue = isOverdue(task);

  const li = document.createElement("li");
  li.className = "task" + (task.done ? " done" : "") + (overdue ? " overdue" : "");
  li.dataset.id = task.id;

  // Main row
  const main = document.createElement("div");
  main.className = "task-main";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "task-check";
  checkbox.checked = task.done;
  checkbox.setAttribute("aria-label", "Mark task done");

  const text = document.createElement("span");
  text.className = "task-text";
  text.textContent = task.text;

  const actions = document.createElement("div");
  actions.className = "task-actions";

  const addSubBtn = document.createElement("button");
  addSubBtn.type = "button";
  addSubBtn.className = "icon-btn add-subtask-btn";
  addSubBtn.textContent = "+ Subtask";
  addSubBtn.setAttribute("aria-label", "Add subtask");

  const addDescBtn = document.createElement("button");
  addDescBtn.type = "button";
  addDescBtn.className = "icon-btn add-desc-btn";
  addDescBtn.textContent = "+ Description";
  addDescBtn.setAttribute("aria-label", "Add description");

  const addDueBtn = document.createElement("button");
  addDueBtn.type = "button";
  addDueBtn.className = "icon-btn add-deadline-btn";
  addDueBtn.textContent = task.deadline ? "Edit deadline" : "+ Deadline";
  addDueBtn.setAttribute("aria-label", task.deadline ? "Edit deadline" : "Add deadline");

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "delete-btn";
  deleteBtn.textContent = "Delete";
  deleteBtn.setAttribute("aria-label", "Delete task");

  actions.append(addSubBtn, addDescBtn, addDueBtn, deleteBtn);
  main.append(checkbox, text, actions);
  li.appendChild(main);

  // Meta row (created / deadline)
  const meta = document.createElement("div");
  meta.className = "task-meta";

  const created = document.createElement("span");
  created.className = "meta-created";
  created.textContent = `Created ${formatTimestamp(task.createdAt)}`;
  created.title = new Date(task.createdAt).toLocaleString();
  meta.appendChild(created);

  if (task.deadline) {
    const sep = document.createElement("span");
    sep.className = "meta-sep";
    sep.textContent = "·";
    meta.appendChild(sep);

    const due = document.createElement("span");
    due.className = "meta-due" + (overdue ? " overdue" : "");
    const days = daysUntil(task.deadline);
    if (overdue) {
      due.textContent = `Overdue · ${formatIsoDate(task.deadline)} (${Math.abs(days)}d ago)`;
    } else if (days === 0) {
      due.textContent = `Due today · ${formatIsoDate(task.deadline)}`;
    } else if (days === 1) {
      due.textContent = `Due tomorrow · ${formatIsoDate(task.deadline)}`;
    } else {
      due.textContent = `Due ${formatIsoDate(task.deadline)} (in ${days}d)`;
    }
    meta.appendChild(due);
  }
  li.appendChild(meta);

  // Expanded panel
  const showDescription = task.description !== "" || ui.showDescription;
  const showSubtasks = task.subtasks.length > 0 || ui.showSubtaskInput;
  const showDeadlineEditor = ui.showDeadlineEditor;

  if (showDescription || showSubtasks || showDeadlineEditor) {
    const panel = document.createElement("div");
    panel.className = "task-panel";

    if (showDescription) {
      const descBlock = document.createElement("div");
      descBlock.className = "task-description";

      const descLabel = document.createElement("div");
      descLabel.className = "panel-label";
      descLabel.textContent = "Description";
      descBlock.appendChild(descLabel);

      const desc = document.createElement("textarea");
      desc.className = "task-desc-input";
      desc.rows = 2;
      desc.maxLength = 1000;
      desc.placeholder = "Add a description...";
      desc.value = task.description;
      desc.setAttribute("aria-label", "Task description");
      descBlock.appendChild(desc);

      panel.appendChild(descBlock);
    }

    if (showDeadlineEditor) {
      const dueBlock = document.createElement("div");
      dueBlock.className = "task-deadline-editor";

      const dueLabel = document.createElement("div");
      dueLabel.className = "panel-label";
      dueLabel.textContent = "Deadline";
      dueBlock.appendChild(dueLabel);

      const row = document.createElement("div");
      row.className = "deadline-row";

      const dateInput = document.createElement("input");
      dateInput.type = "date";
      dateInput.className = "deadline-input";
      dateInput.value = task.deadline || "";
      dateInput.setAttribute("aria-label", "Deadline date");
      row.appendChild(dateInput);

      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "deadline-clear-btn";
      clearBtn.textContent = task.deadline ? "Clear" : "Cancel";
      clearBtn.setAttribute("aria-label", task.deadline ? "Clear deadline" : "Cancel");
      row.appendChild(clearBtn);

      dueBlock.appendChild(row);
      panel.appendChild(dueBlock);
    }

    if (showSubtasks) {
      const subBlock = document.createElement("div");
      subBlock.className = "task-subtasks";

      if (task.subtasks.length > 0) {
        const doneCount = task.subtasks.filter(s => s.done).length;
        const subLabel = document.createElement("div");
        subLabel.className = "panel-label";
        subLabel.textContent = `Subtasks (${doneCount}/${task.subtasks.length})`;
        subBlock.appendChild(subLabel);

        const subList = document.createElement("ul");
        subList.className = "subtask-list";

        for (const sub of task.subtasks) {
          const subLi = document.createElement("li");
          subLi.className = "subtask" + (sub.done ? " done" : "");
          subLi.dataset.subtaskId = sub.id;

          const subCheck = document.createElement("input");
          subCheck.type = "checkbox";
          subCheck.className = "subtask-check";
          subCheck.checked = sub.done;
          subCheck.setAttribute("aria-label", "Mark subtask done");

          const subText = document.createElement("span");
          subText.className = "subtask-text";
          subText.textContent = sub.text;

          const subDel = document.createElement("button");
          subDel.type = "button";
          subDel.className = "subtask-delete-btn";
          subDel.textContent = "✕";
          subDel.setAttribute("aria-label", "Delete subtask");

          subLi.append(subCheck, subText, subDel);
          subList.appendChild(subLi);
        }

        subBlock.appendChild(subList);
      }

      const subForm = document.createElement("form");
      subForm.className = "subtask-form";

      const subInput = document.createElement("input");
      subInput.type = "text";
      subInput.className = "subtask-input";
      subInput.placeholder = "New subtask";
      subInput.maxLength = 200;
      subInput.required = true;
      subInput.setAttribute("aria-label", "New subtask");

      const subAddBtn = document.createElement("button");
      subAddBtn.type = "submit";
      subAddBtn.className = "subtask-add-btn";
      subAddBtn.textContent = "Add";

      subForm.append(subInput, subAddBtn);
      subBlock.appendChild(subForm);

      panel.appendChild(subBlock);
    }

    li.appendChild(panel);
  }

  return li;
}

// ---------- Mutations ----------

function addTask(textValue) {
  const trimmed = textValue.trim();
  if (!trimmed) return;
  tasks.push({
    id: makeId(),
    text: trimmed,
    done: false,
    description: "",
    subtasks: [],
    createdAt: Date.now(),
    deadline: null,
  });
  saveTasks();
  render();
}

function toggleTask(id) {
  const task = findTask(id);
  if (!task) return;
  task.done = !task.done;
  saveTasks();
  render();
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  delete uiState[id];
  saveTasks();
  render();
}

function addSubtask(taskId, textValue) {
  const trimmed = textValue.trim();
  if (!trimmed) return;
  const task = findTask(taskId);
  if (!task) return;
  task.subtasks.push({ id: makeId(), text: trimmed, done: false });
  saveTasks();
  const ui = getUI(taskId);
  ui.showSubtaskInput = true;
  ui.focusSelector = ".subtask-input";
  render();
}

function toggleSubtask(taskId, subId) {
  const task = findTask(taskId);
  if (!task) return;
  const sub = task.subtasks.find(s => s.id === subId);
  if (!sub) return;
  const wasAllDone = task.subtasks.length > 0 && task.subtasks.every(s => s.done);
  sub.done = !sub.done;
  const isAllDone = task.subtasks.length > 0 && task.subtasks.every(s => s.done);
  saveTasks();
  render();
  if (!task.done && !wasAllDone && isAllDone) {
    showCompleteDialog(taskId);
  }
}

function deleteSubtask(taskId, subId) {
  const task = findTask(taskId);
  if (!task) return;
  task.subtasks = task.subtasks.filter(s => s.id !== subId);
  saveTasks();
  render();
}

function setDeadline(taskId, value) {
  const task = findTask(taskId);
  if (!task) return;
  task.deadline = value || null;
  saveTasks();
  const ui = getUI(taskId);
  if (!task.deadline) ui.showDeadlineEditor = false;
  render();
}

// ---------- Modal (generic) ----------

let modalOnConfirm = null;
let modalOnSecondary = null;
let modalOnCancel = null;
let lastFocused = null;

function openModal({
  title,
  body,
  cancelText,
  onCancel,
  secondaryText,
  onSecondary,
  confirmText,
  onConfirm,
  dangerConfirm = false,
}) {
  modalTitle.textContent = title || "";
  modalBody.textContent = body || "";
  modalBody.hidden = !body;

  if (cancelText) {
    modalCancel.textContent = cancelText;
    modalCancel.hidden = false;
  } else {
    modalCancel.hidden = true;
  }

  if (secondaryText) {
    modalSecondary.textContent = secondaryText;
    modalSecondary.hidden = false;
  } else {
    modalSecondary.hidden = true;
  }

  if (confirmText) {
    modalConfirm.textContent = confirmText;
    modalConfirm.hidden = false;
  } else {
    modalConfirm.hidden = true;
  }

  modalConfirm.classList.toggle("danger", !!dangerConfirm);
  modalOnConfirm = onConfirm || null;
  modalOnSecondary = onSecondary || null;
  modalOnCancel = onCancel || null;
  lastFocused = document.activeElement;
  modal.hidden = false;

  if (confirmText) modalConfirm.focus();
  else if (secondaryText) modalSecondary.focus();
  else if (cancelText) modalCancel.focus();
}

function closeModal(action) {
  const fn = action === "confirm" ? modalOnConfirm
    : action === "secondary" ? modalOnSecondary
    : action === "cancel" ? modalOnCancel
    : null;
  modal.hidden = true;
  modalOnConfirm = modalOnSecondary = modalOnCancel = null;
  modalConfirm.classList.remove("danger");
  modalBody.hidden = false;
  if (lastFocused && typeof lastFocused.focus === "function") {
    lastFocused.focus();
  }
  lastFocused = null;
  if (fn) fn();
}

function showCompleteDialog(taskId) {
  openModal({
    title: "All subtasks complete",
    body: "Close this task?",
    cancelText: "Not yet",
    confirmText: "Close task",
    onConfirm: () => {
      const task = findTask(taskId);
      if (task) {
        task.done = true;
        saveTasks();
        render();
      }
    },
  });
}

modalConfirm.addEventListener("click", () => closeModal("confirm"));
modalSecondary.addEventListener("click", () => closeModal("secondary"));
modalCancel.addEventListener("click", () => closeModal("cancel"));

modal.addEventListener("click", (e) => {
  if (e.target === modal) closeModal("cancel");
});

document.addEventListener("keydown", (e) => {
  if (!modal.hidden && e.key === "Escape") {
    e.preventDefault();
    closeModal("cancel");
  }
});

// ---------- Export / Import ----------

function exportTasks() {
  const payload = {
    format: "todo.tasks.v1",
    exportedAt: new Date().toISOString(),
    tasks,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `todo-export-${todayIso()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function sanitizeImported(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter(t => t && typeof t === "object" && typeof t.text === "string" && t.text.trim() !== "")
    .map(t => ({
      id: typeof t.id === "string" && t.id ? t.id : makeId(),
      text: String(t.text),
      done: Boolean(t.done),
      description: String(t.description ?? ""),
      subtasks: Array.isArray(t.subtasks)
        ? t.subtasks
            .filter(s => s && typeof s === "object" && typeof s.text === "string")
            .map(s => ({
              id: typeof s.id === "string" && s.id ? s.id : makeId(),
              text: String(s.text),
              done: Boolean(s.done),
            }))
        : [],
      createdAt: typeof t.createdAt === "number" ? t.createdAt : Date.now(),
      deadline:
        typeof t.deadline === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.deadline)
          ? t.deadline
          : null,
    }));
}

function showImportError(message) {
  openModal({
    title: "Import failed",
    body: message,
    cancelText: "OK",
  });
}

function promptImportMode(imported) {
  if (tasks.length === 0) {
    openModal({
      title: `Import ${imported.length} task${imported.length === 1 ? "" : "s"}`,
      body: "Add them to your list?",
      cancelText: "Cancel",
      confirmText: "Import",
      onConfirm: () => applyImport(imported, "merge"),
    });
    return;
  }
  openModal({
    title: `Import ${imported.length} task${imported.length === 1 ? "" : "s"}`,
    body: `Merge with your ${tasks.length} existing task${tasks.length === 1 ? "" : "s"}, or replace everything?`,
    cancelText: "Cancel",
    secondaryText: "Merge",
    onSecondary: () => applyImport(imported, "merge"),
    confirmText: "Replace all",
    onConfirm: () => applyImport(imported, "replace"),
    dangerConfirm: true,
  });
}

function applyImport(imported, mode) {
  if (mode === "replace") {
    tasks = imported;
  } else {
    const existingIds = new Set(tasks.map(t => t.id));
    for (const t of imported) {
      if (existingIds.has(t.id)) continue;
      tasks.push(t);
    }
  }
  saveTasks();
  render();
}

function handleImportFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    let parsed;
    try {
      parsed = JSON.parse(e.target.result);
    } catch {
      showImportError("That file isn't valid JSON.");
      return;
    }
    let rawTasks;
    if (Array.isArray(parsed)) {
      rawTasks = parsed;
    } else if (parsed && Array.isArray(parsed.tasks)) {
      rawTasks = parsed.tasks;
    } else {
      showImportError("That file doesn't look like a Todo export.");
      return;
    }
    const sanitized = sanitizeImported(rawTasks);
    if (sanitized.length === 0) {
      showImportError("No valid tasks found in that file.");
      return;
    }
    promptImportMode(sanitized);
  };
  reader.onerror = () => showImportError("Couldn't read that file.");
  reader.readAsText(file);
}

exportBtn.addEventListener("click", exportTasks);

importBtn.addEventListener("click", () => importFile.click());

importFile.addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  handleImportFile(file);
  importFile.value = ""; // allow re-importing the same filename later
});

// ---------- Top-level events ----------

form.addEventListener("submit", (e) => {
  e.preventDefault();
  addTask(input.value);
  input.value = "";
  input.focus();
});

searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value;
  render();
});

filterGroup.addEventListener("click", (e) => {
  const btn = e.target.closest(".filter-btn");
  if (!btn) return;
  filterMode = btn.dataset.filter;
  for (const b of filterGroup.querySelectorAll(".filter-btn")) {
    b.setAttribute("aria-pressed", b === btn ? "true" : "false");
  }
  savePrefs();
  render();
});

sortSelect.addEventListener("change", () => {
  sortMode = sortSelect.value;
  savePrefs();
  render();
});

// Restore persisted prefs into UI
sortSelect.value = sortMode;
for (const b of filterGroup.querySelectorAll(".filter-btn")) {
  b.setAttribute("aria-pressed", b.dataset.filter === filterMode ? "true" : "false");
}

// ---------- Task list events ----------

list.addEventListener("click", (e) => {
  const target = e.target;
  const li = target.closest(".task");
  if (!li) return;
  const taskId = li.dataset.id;

  const subLi = target.closest(".subtask");
  if (subLi) {
    const subId = subLi.dataset.subtaskId;
    if (target.matches(".subtask-check")) {
      toggleSubtask(taskId, subId);
    } else if (target.matches(".subtask-delete-btn")) {
      deleteSubtask(taskId, subId);
    }
    return;
  }

  if (target.matches(".task-check")) {
    toggleTask(taskId);
  } else if (target.matches(".delete-btn")) {
    deleteTask(taskId);
  } else if (target.matches(".add-subtask-btn")) {
    const ui = getUI(taskId);
    ui.showSubtaskInput = true;
    ui.focusSelector = ".subtask-input";
    const existing = li.querySelector(".subtask-input");
    if (existing) existing.focus(); else render();
  } else if (target.matches(".add-desc-btn")) {
    const ui = getUI(taskId);
    ui.showDescription = true;
    ui.focusSelector = ".task-desc-input";
    const existing = li.querySelector(".task-desc-input");
    if (existing) existing.focus(); else render();
  } else if (target.matches(".add-deadline-btn")) {
    const ui = getUI(taskId);
    ui.showDeadlineEditor = true;
    ui.focusSelector = ".deadline-input";
    const existing = li.querySelector(".deadline-input");
    if (existing) existing.focus(); else render();
  } else if (target.matches(".deadline-clear-btn")) {
    const task = findTask(taskId);
    if (task && task.deadline) {
      setDeadline(taskId, null);
    } else {
      const ui = getUI(taskId);
      ui.showDeadlineEditor = false;
      render();
    }
  }
});

list.addEventListener("submit", (e) => {
  if (!e.target.matches(".subtask-form")) return;
  e.preventDefault();
  const li = e.target.closest(".task");
  if (!li) return;
  const taskId = li.dataset.id;
  const subInput = e.target.querySelector(".subtask-input");
  if (!subInput) return;
  addSubtask(taskId, subInput.value);
});

list.addEventListener("change", (e) => {
  if (e.target.matches(".deadline-input")) {
    const li = e.target.closest(".task");
    if (!li) return;
    setDeadline(li.dataset.id, e.target.value);
  }
});

list.addEventListener("input", (e) => {
  if (!e.target.matches(".task-desc-input")) return;
  const li = e.target.closest(".task");
  if (!li) return;
  const task = findTask(li.dataset.id);
  if (task) task.description = e.target.value;
});

list.addEventListener("focusout", (e) => {
  if (e.target.matches(".task-desc-input")) {
    const li = e.target.closest(".task");
    if (!li) return;
    const taskId = li.dataset.id;
    const task = findTask(taskId);
    if (!task) return;
    const trimmed = e.target.value.trim();
    task.description = trimmed;
    saveTasks();
    if (!trimmed) {
      const ui = getUI(taskId);
      setTimeout(() => {
        ui.showDescription = false;
        render();
      }, 0);
    }
    return;
  }
  if (e.target.matches(".subtask-input")) {
    const li = e.target.closest(".task");
    if (!li) return;
    const taskId = li.dataset.id;
    const task = findTask(taskId);
    if (!task) return;
    if (e.target.value.trim() === "" && task.subtasks.length === 0) {
      const ui = getUI(taskId);
      setTimeout(() => {
        ui.showSubtaskInput = false;
        render();
      }, 0);
    }
  }
});

render();
