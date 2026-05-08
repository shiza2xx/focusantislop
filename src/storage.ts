import type { AppLanguage, AppState, AppTheme, TodoItem } from './models'

const STORAGE_KEY = 'focus-guard.state.v1'
const LEGACY_BROWSER_ALLOW_APPS = new Set([
  'chrome.exe',
  'comet.exe',
  'chromium.exe',
  'msedge.exe',
  'brave.exe',
  'vivaldi.exe',
  'opera.exe'
])

export function loadState<T extends AppState>(fallback: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<AppState>
    const globalAllowApps = Array.isArray(parsed.globalAllowApps)
      ? parsed.globalAllowApps.filter((app) => !LEGACY_BROWSER_ALLOW_APPS.has(app.trim().toLowerCase()))
      : fallback.globalAllowApps

    const normalizeTodos = (value: unknown): TodoItem[] =>
      Array.isArray(value)
        ? value
            .map((todo, index) => {
              if (!todo || typeof todo !== 'object') return null
              const item = todo as Partial<TodoItem>
              const text = typeof item.text === 'string' ? item.text.trim() : ''
              if (!text) return null
              return {
                id: typeof item.id === 'string' ? item.id : `todo_${Date.now()}_${index}`,
                text,
                completed: typeof item.completed === 'boolean' ? item.completed : false
              }
            })
            .filter((todo): todo is TodoItem => Boolean(todo))
        : []

    const language: AppLanguage | null = parsed.language === 'ru' || parsed.language === 'en' ? parsed.language : fallback.language
    const theme: AppTheme = parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : fallback.theme

    const tasks = Array.isArray(parsed.tasks)
      ? parsed.tasks.map((task) => ({
          ...task,
          focusMinutes: typeof task.focusMinutes === 'number' ? task.focusMinutes : 85,
          breakCount: typeof task.breakCount === 'number' ? task.breakCount : 1,
          breakMinutes: typeof task.breakMinutes === 'number' ? task.breakMinutes : 5,
          lunchEnabled: typeof task.lunchEnabled === 'boolean' ? task.lunchEnabled : false,
          lunchMinutes: typeof task.lunchMinutes === 'number' ? task.lunchMinutes : 30,
          notes: typeof task.notes === 'string' ? task.notes : '',
          allowApps: Array.isArray(task.allowApps) ? task.allowApps : [],
          allowSites: Array.isArray(task.allowSites) ? task.allowSites : [],
          blockSites: Array.isArray(task.blockSites) ? task.blockSites : [],
          todos: normalizeTodos((task as { todos?: unknown }).todos),
          focusedSeconds: typeof task.focusedSeconds === 'number' ? task.focusedSeconds : 0
        }))
      : fallback.tasks
    const taskTemplates = Array.isArray(parsed.taskTemplates)
      ? parsed.taskTemplates.map((template) => ({
          ...template,
          focusMinutes: typeof template.focusMinutes === 'number' ? template.focusMinutes : 85,
          breakCount: typeof template.breakCount === 'number' ? template.breakCount : 1,
          breakMinutes: typeof template.breakMinutes === 'number' ? template.breakMinutes : 5,
          lunchEnabled: typeof template.lunchEnabled === 'boolean' ? template.lunchEnabled : false,
          lunchMinutes: typeof template.lunchMinutes === 'number' ? template.lunchMinutes : 30,
          notes: typeof template.notes === 'string' ? template.notes : '',
          allowApps: Array.isArray(template.allowApps) ? template.allowApps : [],
          allowSites: Array.isArray(template.allowSites) ? template.allowSites : [],
          blockSites: Array.isArray(template.blockSites) ? template.blockSites : [],
          todos: normalizeTodos((template as { todos?: unknown }).todos).map((todo) => ({ ...todo, completed: false }))
        }))
      : fallback.taskTemplates

    return {
      ...fallback,
      ...parsed,
      language,
      theme,
      onboardingSeen: typeof parsed.onboardingSeen === 'boolean' ? parsed.onboardingSeen : fallback.onboardingSeen,
      tasks,
      taskTemplates,
      globalAllowApps,
      globalAllowSites: Array.isArray(parsed.globalAllowSites) ? parsed.globalAllowSites : fallback.globalAllowSites,
      globalBlockSites: Array.isArray(parsed.globalBlockSites) ? parsed.globalBlockSites : fallback.globalBlockSites,
      breakRemainingSeconds: typeof parsed.breakRemainingSeconds === 'number' ? parsed.breakRemainingSeconds : fallback.breakRemainingSeconds,
      sessionDistractions: typeof parsed.sessionDistractions === 'number' ? parsed.sessionDistractions : fallback.sessionDistractions,
      sessionExpired: typeof parsed.sessionExpired === 'boolean' ? parsed.sessionExpired : fallback.sessionExpired,
      breakEndNoticeKind: parsed.breakEndNoticeKind === 'short' || parsed.breakEndNoticeKind === 'lunch' ? parsed.breakEndNoticeKind : null,
      completedTaskId: typeof parsed.completedTaskId === 'string' ? parsed.completedTaskId : null,
      completedTaskTitle: typeof parsed.completedTaskTitle === 'string' ? parsed.completedTaskTitle : null,
      distractionDelaySeconds: typeof parsed.distractionDelaySeconds === 'number'
        ? Math.min(60, Math.max(0, Math.round(parsed.distractionDelaySeconds)))
        : fallback.distractionDelaySeconds,
      history: Array.isArray(parsed.history) ? parsed.history : fallback.history,
      distractions: Array.isArray(parsed.distractions) ? parsed.distractions : fallback.distractions,
      stats: parsed.stats && typeof parsed.stats === 'object' ? { ...fallback.stats, ...parsed.stats } : fallback.stats
    }
  } catch {
    return fallback
  }
}

export function saveState(state: AppState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}
