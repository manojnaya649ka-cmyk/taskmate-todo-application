import { generateTaskId, loadTasks, saveTasks } from './storage.js';

/**
 * Application state
 */
const state = {
  tasks: loadTasks(),
  statusFilter: 'all', // 'all' | 'pending' | 'completed'
  priorityFilter: 'all', // 'all' | 'high' | 'medium' | 'low'
  searchQuery: '',
  sortBy: 'newest', // 'newest' | 'dueDate' | 'priority'
  pendingDeleteId: null,
  pendingDeleteMode: null, // 'single' | 'completed'
};

/**
 * Cached DOM element references
 */
const elements = {
  sidebar: document.getElementById('sidebar'),
  sidebarBackdrop: document.getElementById('sidebar-backdrop'),
  openSidebarBtn: document.getElementById('open-sidebar-btn'),
  closeSidebarBtn: document.getElementById('close-sidebar-btn'),
  sidebarStatusBtns: document.querySelectorAll('[data-sidebar-status]'),
  sidebarPriorityBtns: document.querySelectorAll('[data-sidebar-priority]'),
  filterTabBtns: document.querySelectorAll('[data-filter-status]'),
  workspaceHeading: document.getElementById('workspace-heading'),

  navCountAll: document.getElementById('nav-count-all'),
  navCountPending: document.getElementById('nav-count-pending'),
  navCountCompleted: document.getElementById('nav-count-completed'),
  navCountHigh: document.getElementById('nav-count-high'),
  navCountMedium: document.getElementById('nav-count-medium'),
  navCountLow: document.getElementById('nav-count-low'),

  progressLabel: document.getElementById('progress-label'),
  progressBarContainer: document.getElementById('progress-bar-container'),
  progressBarFill: document.getElementById('progress-bar-fill'),
  clearCompletedBtn: document.getElementById('clear-completed-btn'),

  statTotal: document.getElementById('stat-total'),
  statPending: document.getElementById('stat-pending'),
  statCompleted: document.getElementById('stat-completed'),

  searchInput: document.getElementById('search-input'),
  clearSearchBtn: document.getElementById('clear-search-btn'),
  sortSelect: document.getElementById('sort-select'),

  activePriorityBanner: document.getElementById('active-priority-banner'),
  activePriorityText: document.getElementById('active-priority-text'),
  resetPriorityBtn: document.getElementById('reset-priority-btn'),

  taskList: document.getElementById('task-list'),
  emptyState: document.getElementById('empty-state'),
  emptyStateTitle: document.getElementById('empty-state-title'),
  emptyStateMessage: document.getElementById('empty-state-message'),
  emptyStateCta: document.getElementById('empty-state-cta'),

  openAddModalBtn: document.getElementById('open-add-modal-btn'),
  taskModal: document.getElementById('task-modal'),
  taskModalTitle: document.getElementById('task-modal-title'),
  closeTaskModalBtn: document.getElementById('close-task-modal-btn'),
  cancelTaskModalBtn: document.getElementById('cancel-task-modal-btn'),
  taskForm: document.getElementById('task-form'),
  taskIdInput: document.getElementById('task-id-input'),
  taskTitleInput: document.getElementById('task-title-input'),
  taskTitleError: document.getElementById('task-title-error'),
  taskDescriptionInput: document.getElementById('task-description-input'),
  taskPriorityInput: document.getElementById('task-priority-input'),
  taskDueDateInput: document.getElementById('task-due-date-input'),
  saveTaskBtn: document.getElementById('save-task-btn'),

  deleteModal: document.getElementById('delete-modal'),
  deleteModalTitle: document.getElementById('delete-modal-title'),
  deleteModalMessage: document.getElementById('delete-modal-message'),
  cancelDeleteBtn: document.getElementById('cancel-delete-btn'),
  confirmDeleteBtn: document.getElementById('confirm-delete-btn'),

  toast: document.getElementById('toast'),
};

let toastTimer = null;

/**
 * Displays a brief accessible toast notification.
 * @param {string} message
 */
function showToast(message) {
  if (!elements.toast) return;
  elements.toast.textContent = message;
  elements.toast.classList.remove('opacity-0', 'translate-y-3');
  elements.toast.classList.add('opacity-100', 'translate-y-0');

  if (toastTimer) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    elements.toast.classList.remove('opacity-100', 'translate-y-0');
    elements.toast.classList.add('opacity-0', 'translate-y-3');
  }, 2400);
}

/**
 * Returns today's local date formatted as YYYY-MM-DD.
 * @returns {string}
 */
function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a YYYY-MM-DD date string into a readable local date.
 * @param {string} dateStr
 * @returns {string}
 */
function formatDisplayDate(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [year, month, day] = parts;
  const localDate = new Date(year, month - 1, day);
  return localDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Returns display label and semantic color class for task priority.
 * @param {'high' | 'medium' | 'low'} priority
 * @returns {{ label: string, colorClass: string }}
 */
function getPriorityMeta(priority) {
  switch (priority) {
    case 'high':
      return { label: 'High Priority', colorClass: 'text-red-600 font-semibold' };
    case 'low':
      return { label: 'Low Priority', colorClass: 'text-blue-600 font-medium' };
    default:
      return { label: 'Medium Priority', colorClass: 'text-amber-600 font-medium' };
  }
}

/**
 * Returns due date display text and semantic color class.
 * @param {string} dueDate
 * @param {boolean} completed
 * @returns {{ text: string, colorClass: string }}
 */
function getDueDateMeta(dueDate, completed) {
  if (!dueDate) {
    return { text: 'No due date', colorClass: 'text-slate-400' };
  }

  const formatted = formatDisplayDate(dueDate);
  if (completed) {
    return { text: `Due ${formatted}`, colorClass: 'text-slate-400' };
  }

  const today = getTodayDateString();
  if (dueDate < today) {
    return { text: `Overdue · ${formatted}`, colorClass: 'text-red-600 font-medium' };
  }
  if (dueDate === today) {
    return { text: `Due today · ${formatted}`, colorClass: 'text-amber-600 font-medium' };
  }
  return { text: `Due ${formatted}`, colorClass: 'text-slate-500' };
}

/**
 * Computes filtered and sorted tasks based on current state.
 * @returns {Array<object>}
 */
function getVisibleTasks() {
  const query = state.searchQuery.trim().toLowerCase();
  const priorityRank = { high: 3, medium: 2, low: 1 };

  const filtered = state.tasks.filter((task) => {
    if (state.statusFilter === 'pending' && task.completed) return false;
    if (state.statusFilter === 'completed' && !task.completed) return false;
    if (state.priorityFilter !== 'all' && task.priority !== state.priorityFilter) return false;
    if (query && !task.title.toLowerCase().includes(query)) return false;
    return true;
  });

  return filtered.sort((a, b) => {
    if (state.sortBy === 'dueDate') {
      if (a.dueDate && b.dueDate) {
        if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      } else if (a.dueDate) {
        return -1;
      } else if (b.dueDate) {
        return 1;
      }
      return b.createdAt - a.createdAt;
    }

    if (state.sortBy === 'priority') {
      const diff = (priorityRank[b.priority] || 0) - (priorityRank[a.priority] || 0);
      if (diff !== 0) return diff;
      return b.createdAt - a.createdAt;
    }

    return b.createdAt - a.createdAt;
  });
}

/**
 * Creates an SVG icon element using createElementNS.
 * @param {string} pathMarkup
 * @param {string} className
 * @returns {SVGSVGElement}
 */
function createSvgIcon(pathMarkup, className) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  svg.innerHTML = pathMarkup;
  return svg;
}

/**
 * Builds a single task card DOM element safely without injecting user HTML.
 * @param {object} task
 * @returns {HTMLElement}
 */
function createTaskCard(task) {
  const card = document.createElement('article');
  card.className = `task-card flex items-start gap-3.5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 ${
    task.completed ? 'bg-slate-50/70' : ''
  }`;
  card.dataset.taskId = task.id;

  // Completion Toggle Button
  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.setAttribute(
    'aria-label',
    task.completed ? `Mark "${task.title}" as pending` : `Mark "${task.title}" as completed`
  );
  toggleBtn.setAttribute('aria-pressed', String(task.completed));
  toggleBtn.className =
    'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600';

  const checkBoxVisual = document.createElement('span');
  checkBoxVisual.className = task.completed
    ? 'flex h-5 w-5 items-center justify-center rounded-md bg-blue-600 text-white transition-colors'
    : 'flex h-5 w-5 items-center justify-center rounded-md border-2 border-slate-300 bg-white transition-colors';

  if (task.completed) {
    checkBoxVisual.appendChild(createSvgIcon('<polyline points="20 6 9 17 4 12" />', 'h-3.5 w-3.5'));
  }
  toggleBtn.appendChild(checkBoxVisual);
  toggleBtn.addEventListener('click', () => toggleTaskCompletion(task.id));

  // Content Column
  const content = document.createElement('div');
  content.className = 'min-w-0 flex-1';

  const titleEl = document.createElement('h3');
  titleEl.className = task.completed
    ? 'font-display text-base font-semibold text-slate-400 line-through break-words'
    : 'font-display text-base font-semibold text-slate-900 break-words';
  titleEl.textContent = task.title;
  content.appendChild(titleEl);

  if (task.description) {
    const descEl = document.createElement('p');
    descEl.className = task.completed
      ? 'mt-1 text-sm leading-relaxed text-slate-400 break-words'
      : 'mt-1 text-sm leading-relaxed text-slate-600 break-words';
    descEl.textContent = task.description;
    content.appendChild(descEl);
  }

  // Unboxed Metadata Row (Priority · Due Date · Status)
  const metaRow = document.createElement('div');
  metaRow.className = 'mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs';

  const priorityMeta = getPriorityMeta(task.priority);
  const prioritySpan = document.createElement('span');
  prioritySpan.className = task.completed ? 'text-slate-400 font-medium' : priorityMeta.colorClass;
  prioritySpan.textContent = priorityMeta.label;

  const sep1 = document.createElement('span');
  sep1.setAttribute('aria-hidden', 'true');
  sep1.className = 'text-slate-300';
  sep1.textContent = '·';

  const dueMeta = getDueDateMeta(task.dueDate, task.completed);
  const dueSpan = document.createElement('span');
  dueSpan.className = `tabular-nums ${dueMeta.colorClass}`;
  dueSpan.textContent = dueMeta.text;

  const sep2 = document.createElement('span');
  sep2.setAttribute('aria-hidden', 'true');
  sep2.className = 'text-slate-300';
  sep2.textContent = '·';

  const statusSpan = document.createElement('span');
  statusSpan.className = task.completed ? 'font-medium text-emerald-600' : 'font-medium text-slate-500';
  statusSpan.textContent = task.completed ? 'Completed' : 'Pending';

  metaRow.append(prioritySpan, sep1, dueSpan, sep2, statusSpan);
  content.appendChild(metaRow);

  // Action Buttons Column
  const actions = document.createElement('div');
  actions.className = 'flex shrink-0 items-center gap-1';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.setAttribute('aria-label', `Edit "${task.title}"`);
  editBtn.title = 'Edit task';
  editBtn.className =
    'flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-600';
  editBtn.appendChild(
    createSvgIcon(
      '<path d="M12 20h9" /><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z" />',
      'h-4 w-4'
    )
  );
  editBtn.addEventListener('click', () => openTaskModal(task));

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.setAttribute('aria-label', `Delete "${task.title}"`);
  deleteBtn.title = 'Delete task';
  deleteBtn.className =
    'flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-red-600';
  deleteBtn.appendChild(
    createSvgIcon(
      '<path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /><line x1="10" x2="10" y1="11" y2="17" /><line x1="14" x2="14" y1="11" y2="17" />',
      'h-4 w-4'
    )
  );
  deleteBtn.addEventListener('click', () => openDeleteModal(task));

  actions.append(editBtn, deleteBtn);
  card.append(toggleBtn, content, actions);

  return card;
}

/**
 * Updates summary counters, sidebar counts, active tabs, and task list UI.
 */
function render() {
  const total = state.tasks.length;
  const completed = state.tasks.filter((t) => t.completed).length;
  const pending = total - completed;
  const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

  const highCount = state.tasks.filter((t) => t.priority === 'high').length;
  const mediumCount = state.tasks.filter((t) => t.priority === 'medium').length;
  const lowCount = state.tasks.filter((t) => t.priority === 'low').length;

  // Update summary strip & sidebar counts
  elements.statTotal.textContent = String(total);
  elements.statPending.textContent = String(pending);
  elements.statCompleted.textContent = String(completed);

  elements.navCountAll.textContent = String(total);
  elements.navCountPending.textContent = String(pending);
  elements.navCountCompleted.textContent = String(completed);
  elements.navCountHigh.textContent = String(highCount);
  elements.navCountMedium.textContent = String(mediumCount);
  elements.navCountLow.textContent = String(lowCount);

  // Progress bar
  elements.progressLabel.textContent = `${percentage}%`;
  elements.progressBarFill.style.width = `${percentage}%`;
  elements.progressBarContainer.setAttribute('aria-valuenow', String(percentage));

  if (completed > 0) {
    elements.clearCompletedBtn.classList.remove('hidden');
    elements.clearCompletedBtn.classList.add('flex');
  } else {
    elements.clearCompletedBtn.classList.add('hidden');
    elements.clearCompletedBtn.classList.remove('flex');
  }

  // Heading
  const headingLabels = {
    all: 'All Tasks',
    pending: 'Pending Tasks',
    completed: 'Completed Tasks',
  };
  elements.workspaceHeading.textContent = headingLabels[state.statusFilter] || 'All Tasks';

  // Active Sidebar Status Navigation
  elements.sidebarStatusBtns.forEach((btn) => {
    const isActive = btn.dataset.sidebarStatus === state.statusFilter;
    btn.classList.toggle('bg-blue-50', isActive);
    btn.classList.toggle('text-blue-700', isActive);
    btn.classList.toggle('text-slate-600', !isActive);
    btn.classList.toggle('hover:bg-slate-100', !isActive);
    btn.classList.toggle('hover:text-slate-900', !isActive);
  });

  // Active Sidebar Priority Navigation
  elements.sidebarPriorityBtns.forEach((btn) => {
    const isActive = btn.dataset.sidebarPriority === state.priorityFilter;
    btn.classList.toggle('bg-slate-100', isActive);
    btn.classList.toggle('font-semibold', isActive);
    btn.classList.toggle('text-slate-900', isActive);
    btn.classList.toggle('text-slate-600', !isActive);
    btn.classList.toggle('hover:bg-slate-100', !isActive);
  });

  // Active Toolbar Segmented Filter Tabs
  elements.filterTabBtns.forEach((btn) => {
    const isActive = btn.dataset.filterStatus === state.statusFilter;
    btn.setAttribute('aria-selected', String(isActive));
    btn.classList.toggle('bg-white', isActive);
    btn.classList.toggle('text-slate-900', isActive);
    btn.classList.toggle('shadow-xs', isActive);
    btn.classList.toggle('text-slate-600', !isActive);
    btn.classList.toggle('hover:text-slate-900', !isActive);
  });

  // Priority Banner
  if (state.priorityFilter !== 'all') {
    const priorityNames = {
      high: 'High Priority',
      medium: 'Medium Priority',
      low: 'Low Priority',
    };
    elements.activePriorityText.textContent = `Showing ${priorityNames[state.priorityFilter]} tasks`;
    elements.activePriorityBanner.classList.remove('hidden');
    elements.activePriorityBanner.classList.add('flex');
  } else {
    elements.activePriorityBanner.classList.add('hidden');
    elements.activePriorityBanner.classList.remove('flex');
  }

  // Search clear button visibility
  if (state.searchQuery.trim()) {
    elements.clearSearchBtn.classList.remove('hidden');
    elements.clearSearchBtn.classList.add('flex');
  } else {
    elements.clearSearchBtn.classList.add('hidden');
    elements.clearSearchBtn.classList.remove('flex');
  }

  // Render Tasks or Friendly Empty State
  const visibleTasks = getVisibleTasks();
  elements.taskList.innerHTML = '';

  if (visibleTasks.length === 0) {
    elements.emptyState.classList.remove('hidden');
    elements.emptyState.classList.add('flex');

    if (total === 0) {
      elements.emptyStateTitle.textContent = 'No tasks yet';
      elements.emptyStateMessage.textContent =
        'Add your first task with a title, priority, and due date to start organizing your schedule.';
      elements.emptyStateCta.textContent = 'Add First Task';
      elements.emptyStateCta.dataset.action = 'add';
    } else {
      elements.emptyStateTitle.textContent = 'No matching tasks found';
      elements.emptyStateMessage.textContent =
        'Try adjusting your search keyword or switching to a different status or priority filter.';
      elements.emptyStateCta.textContent = 'Reset Search & Filters';
      elements.emptyStateCta.dataset.action = 'reset';
    }
  } else {
    elements.emptyState.classList.add('hidden');
    elements.emptyState.classList.remove('flex');

    const fragment = document.createDocumentFragment();
    visibleTasks.forEach((task) => {
      fragment.appendChild(createTaskCard(task));
    });
    elements.taskList.appendChild(fragment);
  }
}

/**
 * Persists state.tasks to LocalStorage and re-renders UI.
 */
function commitTasks() {
  saveTasks(state.tasks);
  render();
}

/**
 * Toggles completion state of a task by ID.
 * @param {string} id
 */
function toggleTaskCompletion(id) {
  const target = state.tasks.find((task) => task.id === id);
  if (!target) return;
  target.completed = !target.completed;
  commitTasks();
  showToast(target.completed ? 'Task marked as completed' : 'Task marked as pending');
}

/**
 * Opens the Add/Edit Task modal.
 * @param {object | null} taskToEdit
 */
function openTaskModal(taskToEdit = null) {
  clearTitleValidationError();

  if (taskToEdit) {
    elements.taskModalTitle.textContent = 'Edit Task';
    elements.saveTaskBtn.textContent = 'Save Changes';
    elements.taskIdInput.value = taskToEdit.id;
    elements.taskTitleInput.value = taskToEdit.title;
    elements.taskDescriptionInput.value = taskToEdit.description || '';
    elements.taskPriorityInput.value = taskToEdit.priority || 'medium';
    elements.taskDueDateInput.value = taskToEdit.dueDate || '';
  } else {
    elements.taskModalTitle.textContent = 'Add New Task';
    elements.saveTaskBtn.textContent = 'Create Task';
    elements.taskIdInput.value = '';
    elements.taskForm.reset();
    elements.taskPriorityInput.value = 'medium';
  }

  elements.taskModal.classList.remove('hidden');
  elements.taskModal.classList.add('flex');
  window.setTimeout(() => {
    elements.taskTitleInput.focus();
  }, 20);
}

function closeTaskModal() {
  elements.taskModal.classList.add('hidden');
  elements.taskModal.classList.remove('flex');
  clearTitleValidationError();
}

function showTitleValidationError() {
  elements.taskTitleError.classList.remove('hidden');
  elements.taskTitleInput.setAttribute('aria-invalid', 'true');
  elements.taskTitleInput.classList.remove('border-slate-300');
  elements.taskTitleInput.classList.add('border-red-500');
  elements.taskTitleInput.focus();
}

function clearTitleValidationError() {
  elements.taskTitleError.classList.add('hidden');
  elements.taskTitleInput.removeAttribute('aria-invalid');
  elements.taskTitleInput.classList.remove('border-red-500');
  elements.taskTitleInput.classList.add('border-slate-300');
}

/**
 * Handles creating or updating a task from the modal form.
 * @param {SubmitEvent} event
 */
function handleTaskFormSubmit(event) {
  event.preventDefault();

  const title = elements.taskTitleInput.value.trim();
  if (!title) {
    showTitleValidationError();
    return;
  }

  const description = elements.taskDescriptionInput.value.trim();
  const priority = elements.taskPriorityInput.value;
  const dueDate = elements.taskDueDateInput.value;
  const existingId = elements.taskIdInput.value;

  if (existingId) {
    const target = state.tasks.find((task) => task.id === existingId);
    if (target) {
      target.title = title;
      target.description = description;
      target.priority = priority;
      target.dueDate = dueDate;
      commitTasks();
      showToast('Task updated');
    }
  } else {
    const newTask = {
      id: generateTaskId(),
      title,
      description,
      priority,
      dueDate,
      completed: false,
      createdAt: Date.now(),
    };
    state.tasks.unshift(newTask);
    commitTasks();
    showToast('Task created');
  }

  closeTaskModal();
}

/**
 * Opens the delete confirmation modal for a single task.
 * @param {object} task
 */
function openDeleteModal(task) {
  state.pendingDeleteId = task.id;
  state.pendingDeleteMode = 'single';
  elements.deleteModalTitle.textContent = 'Delete Task';
  elements.deleteModalMessage.textContent = `Are you sure you want to delete "${task.title}"? This action cannot be undone.`;
  elements.confirmDeleteBtn.textContent = 'Delete Task';

  elements.deleteModal.classList.remove('hidden');
  elements.deleteModal.classList.add('flex');
  elements.cancelDeleteBtn.focus();
}

/**
 * Opens the delete confirmation modal for clearing all completed tasks.
 */
function openClearCompletedModal() {
  const completedCount = state.tasks.filter((t) => t.completed).length;
  if (completedCount === 0) return;

  state.pendingDeleteId = null;
  state.pendingDeleteMode = 'completed';
  elements.deleteModalTitle.textContent = 'Clear Completed Tasks';
  elements.deleteModalMessage.textContent = `Remove all ${completedCount} completed ${
    completedCount === 1 ? 'task' : 'tasks'
  }? This action cannot be undone.`;
  elements.confirmDeleteBtn.textContent = 'Clear Completed';

  elements.deleteModal.classList.remove('hidden');
  elements.deleteModal.classList.add('flex');
  elements.cancelDeleteBtn.focus();
}

function closeDeleteModal() {
  state.pendingDeleteId = null;
  state.pendingDeleteMode = null;
  elements.deleteModal.classList.add('hidden');
  elements.deleteModal.classList.remove('flex');
}

function handleConfirmDelete() {
  if (state.pendingDeleteMode === 'single' && state.pendingDeleteId) {
    state.tasks = state.tasks.filter((task) => task.id !== state.pendingDeleteId);
    commitTasks();
    showToast('Task deleted');
  } else if (state.pendingDeleteMode === 'completed') {
    state.tasks = state.tasks.filter((task) => !task.completed);
    commitTasks();
    showToast('Completed tasks cleared');
  }
  closeDeleteModal();
}

/**
 * Mobile Sidebar Drawer Controls
 */
function openMobileSidebar() {
  elements.sidebar.classList.remove('-translate-x-full');
  elements.sidebarBackdrop.classList.remove('hidden');
}

function closeMobileSidebar() {
  elements.sidebar.classList.add('-translate-x-full');
  elements.sidebarBackdrop.classList.add('hidden');
}

/**
 * Resets all search and filter selections.
 */
function resetFilters() {
  state.statusFilter = 'all';
  state.priorityFilter = 'all';
  state.searchQuery = '';
  elements.searchInput.value = '';
  render();
}

/**
 * Wires up all UI event listeners.
 */
function initEventListeners() {
  // Mobile sidebar
  elements.openSidebarBtn.addEventListener('click', openMobileSidebar);
  elements.closeSidebarBtn.addEventListener('click', closeMobileSidebar);
  elements.sidebarBackdrop.addEventListener('click', closeMobileSidebar);

  // Sidebar status filter
  elements.sidebarStatusBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.statusFilter = btn.dataset.sidebarStatus;
      closeMobileSidebar();
      render();
    });
  });

  // Sidebar priority filter
  elements.sidebarPriorityBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.priorityFilter = btn.dataset.sidebarPriority;
      closeMobileSidebar();
      render();
    });
  });

  // Toolbar status filter tabs
  elements.filterTabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.statusFilter = btn.dataset.filterStatus;
      render();
    });
  });

  // Search
  elements.searchInput.addEventListener('input', (event) => {
    state.searchQuery = event.target.value;
    render();
  });

  elements.clearSearchBtn.addEventListener('click', () => {
    state.searchQuery = '';
    elements.searchInput.value = '';
    elements.searchInput.focus();
    render();
  });

  // Sort
  elements.sortSelect.addEventListener('change', (event) => {
    state.sortBy = event.target.value;
    render();
  });

  // Reset priority banner
  elements.resetPriorityBtn.addEventListener('click', () => {
    state.priorityFilter = 'all';
    render();
  });

  // Empty state CTA
  elements.emptyStateCta.addEventListener('click', () => {
    if (elements.emptyStateCta.dataset.action === 'reset') {
      resetFilters();
    } else {
      openTaskModal(null);
    }
  });

  // Clear completed button
  elements.clearCompletedBtn.addEventListener('click', () => {
    closeMobileSidebar();
    openClearCompletedModal();
  });

  // Add / Edit Task Modal
  elements.openAddModalBtn.addEventListener('click', () => openTaskModal(null));
  elements.closeTaskModalBtn.addEventListener('click', closeTaskModal);
  elements.cancelTaskModalBtn.addEventListener('click', closeTaskModal);
  elements.taskForm.addEventListener('submit', handleTaskFormSubmit);
  elements.taskTitleInput.addEventListener('input', () => {
    if (elements.taskTitleInput.value.trim()) {
      clearTitleValidationError();
    }
  });

  elements.taskModal.addEventListener('click', (event) => {
    if (event.target === elements.taskModal) {
      closeTaskModal();
    }
  });

  // Delete Confirmation Modal
  elements.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
  elements.confirmDeleteBtn.addEventListener('click', handleConfirmDelete);
  elements.deleteModal.addEventListener('click', (event) => {
    if (event.target === elements.deleteModal) {
      closeDeleteModal();
    }
  });

  // Keyboard Escape support
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!elements.taskModal.classList.contains('hidden')) {
      closeTaskModal();
    } else if (!elements.deleteModal.classList.contains('hidden')) {
      closeDeleteModal();
    } else {
      closeMobileSidebar();
    }
  });
}

// Initialize Application
initEventListeners();
render();
