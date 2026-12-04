const STORAGE_KEY = 'taskmate_tasks_v1';

/**
 * Generates a unique identifier for a new task.
 * @returns {string}
 */
export function generateTaskId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `task_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Normalizes a raw task record loaded from LocalStorage.
 * @param {unknown} item
 * @returns {object | null}
 */
function sanitizeTask(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }

  const title = typeof item.title === 'string' ? item.title.trim() : '';
  if (!title) {
    return null;
  }

  const validPriorities = ['high', 'medium', 'low'];
  const priority = validPriorities.includes(item.priority) ? item.priority : 'medium';

  return {
    id: typeof item.id === 'string' && item.id ? item.id : generateTaskId(),
    title,
    description: typeof item.description === 'string' ? item.description.trim() : '',
    priority,
    dueDate: typeof item.dueDate === 'string' ? item.dueDate : '',
    completed: Boolean(item.completed),
    createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
  };
}

/**
 * Loads all saved tasks from browser LocalStorage.
 * @returns {Array<object>}
 */
export function loadTasks() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map(sanitizeTask).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Saves the full task list to browser LocalStorage.
 * @param {Array<object>} tasks
 * @returns {boolean}
 */
export function saveTasks(tasks) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    return true;
  } catch {
    return false;
  }
}
