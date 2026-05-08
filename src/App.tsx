import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { getVersion } from '@tauri-apps/api/app'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { disable as disableAutostart, enable as enableAutostart, isEnabled as isAutostartEnabled } from '@tauri-apps/plugin-autostart'
import { check as checkForTauriUpdate } from '@tauri-apps/plugin-updater'
import type { Update } from '@tauri-apps/plugin-updater'
import {
  ArrowRight,
  Ban,
  Bell,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Globe2,
  Monitor,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Square,
  Trash2,
  X
} from 'lucide-react'
import type {
  ActivityEvent,
  ActivitySnapshot,
  AppLanguage,
  AppState,
  AppTheme,
  DistractionEvent,
  MonitorPolicy,
  ProcessInfo,
  SessionMode,
  Task,
  TaskTemplate,
  TodoItem
} from './models'
import { loadState, saveState } from './storage'

type ProcessPickerTarget = 'task'
type AppView = 'dashboard' | 'tasks' | 'settings'

type Action =
  | { type: 'set-language'; language: AppLanguage }
  | { type: 'set-theme'; theme: AppTheme }
  | { type: 'complete-onboarding' }
  | { type: 'add-task'; task: Task }
  | { type: 'add-task-from-template'; template: TaskTemplate; defaultTitle: string }
  | { type: 'remove-task'; taskId: string }
  | { type: 'save-task-template'; task: Task }
  | { type: 'remove-task-template'; templateId: string }
  | { type: 'update-task'; taskId: string; patch: Partial<Task> }
  | { type: 'select-task'; taskId: string | null }
  | { type: 'add-task-todo'; taskId: string; text: string }
  | { type: 'update-task-todo'; taskId: string; todoId: string; text: string }
  | { type: 'toggle-task-todo'; taskId: string; todoId: string; completed: boolean }
  | { type: 'remove-task-todo'; taskId: string; todoId: string }
  | { type: 'set-monitor-settings'; patch: Partial<Pick<AppState, 'minimizeOnDistract' | 'distractionDelaySeconds'>> }
  | { type: 'add-global-app'; value: string }
  | { type: 'add-global-site'; value: string }
  | { type: 'add-global-block'; value: string }
  | { type: 'remove-global-app'; value: string }
  | { type: 'remove-global-site'; value: string }
  | { type: 'remove-global-block'; value: string }
  | { type: 'add-task-app'; taskId: string; value: string }
  | { type: 'add-task-site'; taskId: string; value: string }
  | { type: 'add-task-block'; taskId: string; value: string }
  | { type: 'remove-task-app'; taskId: string; value: string }
  | { type: 'remove-task-site'; taskId: string; value: string }
  | { type: 'remove-task-block'; taskId: string; value: string }
  | { type: 'start-focus' }
  | { type: 'start-break'; kind: 'short' | 'lunch' }
  | { type: 'leave-break' }
  | { type: 'extend-completed-task'; minutes: number }
  | { type: 'extend-session'; minutes: number }
  | { type: 'complete-active-session'; forced?: boolean }
  | { type: 'clear-break-notice' }
  | { type: 'clear-history' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'stop-session' }
  | { type: 'tick' }
  | { type: 'activity'; payload: ActivitySnapshot }
  | { type: 'distraction'; payload: DistractionEvent }
  | { type: 'session-event'; payload: ActivityEvent }

const TEXT = {
  ru: {
    appName: 'Focus Guard / Antislop',
    eyebrow: 'Focus Guard',
    title: 'Антислоп',
    activeWindowMissing: 'Активное окно не найдено',
    dashboard: 'Таймер',
    tasksTab: 'Задачи и правила',
    settingsTab: 'Настройки',
    focus: 'Фокус',
    break: 'Перерыв',
    paused: 'Пауза',
    idle: 'Ожидание',
    session: 'Сессия',
    chooseTask: 'Выбери задачу',
    noTask: 'Задача не выбрана',
    ready: 'Готово к запуску',
    focusedFor: 'в фокусе',
    lunch: 'Обед',
    breakBlock: 'Блок перерыва',
    start: 'Старт',
    continue: 'Продолжить',
    stop: 'Стоп',
    shortBreak: 'Перерыв',
    lunchButton: 'Обед',
    backToWork: 'Вернуться к работе',
    breakTimer: 'Таймер перерыва',
    lunchTimer: 'Таймер обеда',
    distractions: 'Отвлечения',
    completedTasks: 'Задачи',
    taskFocus: 'Фокус задачи',
    taskBreaks: 'Перерывы задачи',
    currentDomain: 'Активное окно',
    noData: 'нет данных',
    completed: 'Завершено',
    completeTask: 'Завершить задачу',
    taskCompleted: 'Задача завершена',
    extendCopy: 'Если вы не успели всё доделать за отведенное время, продлите задачу.',
    expiredTitle: 'Время задачи закончилось',
    expiredCopy: 'Можно продлить фокус или завершить задачу вручную.',
    extendBy: 'Продлить на, мин',
    extendTask: 'Продлить задачу',
    finishAnyway: 'Завершить задачу',
    taskTodos: 'Todo задачи',
    timerTodos: 'Чеклист выполнения',
    todoPlaceholder: 'Например: проверить сборку',
    addTodo: 'Добавить пункт',
    todoEmpty: 'Todo пока нет.',
    todoProgress: 'Выполнено',
    tasksTitle: 'Задачи',
    tasksMeta: 'Создание, выбор и шаблоны',
    createTask: 'Создание задачи',
    taskTitle: 'Название задачи',
    taskTitlePlaceholder: 'Например: дописать модуль мониторинга',
    taskHours: 'Часы задачи',
    taskMinutes: 'Минуты задачи',
    breakCount: 'Кол-во перерывов',
    breakMinutes: 'Перерыв, мин',
    lunchMinutes: 'Обед, мин',
    add: 'Добавить',
    templates: 'Шаблоны задач',
    saveSelected: 'Сохранить выбранную',
    templateHint: 'Шаблон сохраняет время, перерывы, обед, todo и локальные правила.',
    noTemplates: 'Шаблонов пока нет.',
    noTasks: 'Задач пока нет. Добавь первую задачу выше.',
    doneShort: 'готово',
    focusShort: 'фокус',
    breaksShort: 'перерывы',
    noNotes: 'Без заметок',
    deleteTask: 'Удалить задачу',
    deleteTemplate: 'Удалить шаблон',
    rules: 'Правила',
    rulesMeta: 'Только для выбранной задачи',
    distractionMonitoring: 'Мониторинг отвлечений',
    notifyAfter: 'Уведомить через, сек',
    minimizeDistraction: 'Сворачивать отвлечение',
    taskRules: 'Правила задачи',
    createOrChoose: 'Создай или выбери задачу',
    mainAndTime: 'Основное и время',
    delete: 'Удалить',
    taskNotesPlaceholder: 'Заметки к задаче',
    selectedTaskRules: 'Правила выбранной задачи',
    taskApps: 'Приложения задачи',
    taskSites: 'Сайты задачи',
    taskBlockedSites: 'Запрещённые сайты задачи',
    appsPlaceholder: 'code.exe, obsidian.exe',
    sitesPlaceholder: 'docs.example.com, notion.so',
    blockPlaceholder: 'youtube.com, reddit.com',
    noRules: 'Правил нет.',
    deleteRule: 'Удалить правило',
    chooseTaskForRules: 'Выбери задачу, чтобы редактировать её разрешающие и запрещающие правила.',
    journal: 'Журнал',
    latestEvents: 'Последние события',
    clearJournal: 'Очистить журнал',
    noEvents: 'Событий пока нет.',
    processes: 'Процессы',
    addToTaskApps: 'Добавить в приложения выбранной задачи',
    close: 'Закрыть',
    processFilter: 'Фильтр по имени или пути',
    processLoadFailed: 'Не удалось получить список процессов.',
    noProcesses: 'Подходящих пользовательских процессов не найдено.',
    pathUnavailable: 'Путь недоступен',
    settingsTitle: 'Настройки',
    settingsMeta: 'Язык, тема и внешний вид',
    language: 'Язык',
    theme: 'Тема',
    russian: 'Русский',
    english: 'English',
    darkTheme: 'Темная',
    lightTheme: 'Светлая',
    themeHint: 'Светлая тема использует бело-голубую палитру и белый набор иконок.',
    autostart: 'Автозапуск с Windows',
    autostartHint: 'Запускать Antislop автоматически при входе в Windows.',
    autostartUnavailable: 'Не удалось получить состояние автозапуска.',
    updates: 'Обновления',
    appVersion: 'Версия приложения',
    checkUpdates: 'Проверить обновления',
    checkingUpdates: 'Проверяем обновления...',
    noUpdates: 'Установлена последняя версия.',
    updateAvailable: 'Доступна версия',
    installUpdate: 'Установить обновление',
    installingUpdate: 'Устанавливаем обновление...',
    updateCheckFailed: 'Не удалось проверить обновления.',
    updateInstallFailed: 'Не удалось установить обновление.',
    onboardingStart: 'Начать работу',
    onboardingNext: 'Вперед',
    onboardingBack: 'Назад',
    onboarding1Title: 'Создай задачу',
    onboarding1Copy: 'Задай время фокуса, перерывы и правила для приложений или сайтов.',
    onboarding2Title: 'Добавь чеклист',
    onboarding2Copy: 'Todo-пункты превращают задачу в конкретный список действий.',
    onboarding3Title: 'Работай по таймеру',
    onboarding3Copy: 'Во время фокуса приложение следит за активным окном и отвлечениями.',
    onboarding4Title: 'Заверши осознанно',
    onboarding4Copy: 'Отмечай пункты, продлевай время или закрывай задачу вручную после дедлайна.',
    onboarding5Title: 'Проверь уведомления',
    onboarding5Copy: 'Antislop будет предупреждать о перерывах и отвлечениях через системные уведомления Windows.',
    testNotifications: 'Проверить уведомления',
    notificationsDoNotWork: 'Уведомления не работают',
    notificationsGuide: 'Откройте Windows Settings -> System -> Notifications и включите Notifications: On. Затем повторите проверку.',
    notificationTestSent: 'Тестовое уведомление отправлено.',
    breakUnavailable: 'Перерыв сейчас недоступен',
    chooseTaskReason: 'Выбери задачу',
    breakFocusOnly: 'Перерыв можно взять во время фокуса',
    breakLimitReached: 'Лимит перерывов исчерпан',
    nextBreakIn: 'До следующего перерыва',
    lunchFocusOnly: 'Обед можно начать во время фокуса',
    lunchDisabled: 'Обед выключен в задаче',
    lunchUsed: 'Обед уже использован',
    distractionFallback: 'Приложение или сайт не разрешены',
    completedDetail: 'Фокус-задача завершена.',
    forcedDetail: 'Фокус-задача завершена вручную.'
  },
  en: {
    appName: 'Focus Guard / Antislop',
    eyebrow: 'Focus Guard',
    title: 'Antislop',
    activeWindowMissing: 'Active window not found',
    dashboard: 'Timer',
    tasksTab: 'Tasks and rules',
    settingsTab: 'Settings',
    focus: 'Focus',
    break: 'Break',
    paused: 'Paused',
    idle: 'Waiting',
    session: 'Session',
    chooseTask: 'Choose a task',
    noTask: 'No task selected',
    ready: 'Ready to start',
    focusedFor: 'focused for',
    lunch: 'Lunch',
    breakBlock: 'Break block',
    start: 'Start',
    continue: 'Continue',
    stop: 'Stop',
    shortBreak: 'Break',
    lunchButton: 'Lunch',
    backToWork: 'Back to work',
    breakTimer: 'Break timer',
    lunchTimer: 'Lunch timer',
    distractions: 'Distractions',
    completedTasks: 'Tasks',
    taskFocus: 'Task focus',
    taskBreaks: 'Task breaks',
    currentDomain: 'Active window',
    noData: 'no data',
    completed: 'Completed',
    completeTask: 'Finish task',
    taskCompleted: 'Task completed',
    extendCopy: 'If you did not finish everything in time, extend the task.',
    expiredTitle: 'Task time is over',
    expiredCopy: 'Extend focus time or finish the task manually.',
    extendBy: 'Extend by, min',
    extendTask: 'Extend task',
    finishAnyway: 'Finish task',
    taskTodos: 'Task todo',
    timerTodos: 'Completion checklist',
    todoPlaceholder: 'Example: verify the build',
    addTodo: 'Add item',
    todoEmpty: 'No todo items yet.',
    todoProgress: 'Done',
    tasksTitle: 'Tasks',
    tasksMeta: 'Create, select, and template',
    createTask: 'Create task',
    taskTitle: 'Task title',
    taskTitlePlaceholder: 'Example: finish monitoring module',
    taskHours: 'Task hours',
    taskMinutes: 'Task minutes',
    breakCount: 'Break count',
    breakMinutes: 'Break, min',
    lunchMinutes: 'Lunch, min',
    add: 'Add',
    templates: 'Task templates',
    saveSelected: 'Save selected',
    templateHint: 'Template saves time, breaks, lunch, todo, and local rules.',
    noTemplates: 'No templates yet.',
    noTasks: 'No tasks yet. Add the first task above.',
    doneShort: 'done',
    focusShort: 'focus',
    breaksShort: 'breaks',
    noNotes: 'No notes',
    deleteTask: 'Delete task',
    deleteTemplate: 'Delete template',
    rules: 'Rules',
    rulesMeta: 'Only for the selected task',
    distractionMonitoring: 'Distraction monitoring',
    notifyAfter: 'Notify after, sec',
    minimizeDistraction: 'Minimize distraction',
    taskRules: 'Task rules',
    createOrChoose: 'Create or choose a task',
    mainAndTime: 'Main and time',
    delete: 'Delete',
    taskNotesPlaceholder: 'Task notes',
    selectedTaskRules: 'Selected task rules',
    taskApps: 'Task apps',
    taskSites: 'Task sites',
    taskBlockedSites: 'Blocked task sites',
    appsPlaceholder: 'code.exe, obsidian.exe',
    sitesPlaceholder: 'docs.example.com, notion.so',
    blockPlaceholder: 'youtube.com, reddit.com',
    noRules: 'No rules.',
    deleteRule: 'Delete rule',
    chooseTaskForRules: 'Choose a task to edit its allow and block rules.',
    journal: 'Activity log',
    latestEvents: 'Latest events',
    clearJournal: 'Clear log',
    noEvents: 'No events yet.',
    processes: 'Processes',
    addToTaskApps: 'Add to selected task apps',
    close: 'Close',
    processFilter: 'Filter by name or path',
    processLoadFailed: 'Could not load process list.',
    noProcesses: 'No matching user processes found.',
    pathUnavailable: 'Path unavailable',
    settingsTitle: 'Settings',
    settingsMeta: 'Language, theme, and appearance',
    language: 'Language',
    theme: 'Theme',
    russian: 'Русский',
    english: 'English',
    darkTheme: 'Dark',
    lightTheme: 'Light',
    themeHint: 'Light theme uses the white and sea-blue palette with the white icon set.',
    autostart: 'Start with Windows',
    autostartHint: 'Launch Antislop automatically when you sign in to Windows.',
    autostartUnavailable: 'Could not read autostart state.',
    updates: 'Updates',
    appVersion: 'App version',
    checkUpdates: 'Check for updates',
    checkingUpdates: 'Checking for updates...',
    noUpdates: 'You are on the latest version.',
    updateAvailable: 'Version available',
    installUpdate: 'Install update',
    installingUpdate: 'Installing update...',
    updateCheckFailed: 'Could not check for updates.',
    updateInstallFailed: 'Could not install update.',
    onboardingStart: 'Start using',
    onboardingNext: 'Next',
    onboardingBack: 'Back',
    onboarding1Title: 'Create a task',
    onboarding1Copy: 'Set focus time, breaks, and rules for apps or sites.',
    onboarding2Title: 'Add a checklist',
    onboarding2Copy: 'Todo items turn the task into a concrete action list.',
    onboarding3Title: 'Work with the timer',
    onboarding3Copy: 'During focus, the app watches the active window and distractions.',
    onboarding4Title: 'Finish deliberately',
    onboarding4Copy: 'Check items off, extend time, or close the task manually after the deadline.',
    onboarding5Title: 'Check notifications',
    onboarding5Copy: 'Antislop warns about breaks and distractions through Windows system notifications.',
    testNotifications: 'Test notifications',
    notificationsDoNotWork: 'Notifications do not work',
    notificationsGuide: 'Open Windows Settings -> System -> Notifications and turn Notifications: On. Then run the test again.',
    notificationTestSent: 'Test notification sent.',
    breakUnavailable: 'Break is not available now',
    chooseTaskReason: 'Choose a task',
    breakFocusOnly: 'Breaks can be started during focus',
    breakLimitReached: 'Break limit reached',
    nextBreakIn: 'Next break in',
    lunchFocusOnly: 'Lunch can be started during focus',
    lunchDisabled: 'Lunch is disabled for this task',
    lunchUsed: 'Lunch already used',
    distractionFallback: 'App or site is not allowed',
    completedDetail: 'Focus task completed.',
    forcedDetail: 'Focus task completed manually.'
  }
} as const

const INITIAL_STATE: AppState = {
  language: null,
  theme: 'dark',
  onboardingSeen: false,
  tasks: [],
  taskTemplates: [],
  selectedTaskId: null,
  globalAllowApps: [],
  globalAllowSites: [],
  globalBlockSites: [],
  minimizeOnDistract: true,
  distractionDelaySeconds: 10,
  mode: 'idle',
  pausedFrom: null,
  sessionTaskId: null,
  remainingSeconds: 0,
  breakRemainingSeconds: 0,
  sessionTotalFocusSeconds: 0,
  sessionFocusedSeconds: 0,
  sessionSegmentSeconds: 0,
  sessionSegmentsDone: 0,
  sessionDistractions: 0,
  sessionFocusSinceBreakSeconds: 0,
  sessionShortBreaksTaken: 0,
  sessionLunchTaken: false,
  sessionBreakKind: null,
  sessionExpired: false,
  breakEndNoticeKind: null,
  completedTaskId: null,
  completedTaskTitle: null,
  quickBreakMinutes: 1,
  currentActivity: null,
  history: [],
  distractions: [],
  stats: {
    distractions: 0,
    completedTasks: 0,
    focusSeconds: 0,
    breakSeconds: 0,
    sessionsStarted: 0
  }
}

const STORAGE_FALLBACK = loadState(INITIAL_STATE)

function languageOf(state: Pick<AppState, 'language'>): AppLanguage {
  return state.language ?? 'ru'
}

function tFor(language: AppLanguage, key: keyof typeof TEXT.ru) {
  return TEXT[language][key]
}

function makeId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`
}

function createTodo(text: string): TodoItem {
  return { id: makeId('todo'), text: text.trim(), completed: false }
}

function createTask(defaultTitle: string): Task {
  return {
    id: makeId('task'),
    title: defaultTitle,
    focusMinutes: 85,
    breakCount: 2,
    breakMinutes: 5,
    lunchEnabled: false,
    lunchMinutes: 30,
    notes: '',
    allowApps: [],
    allowSites: [],
    blockSites: [],
    todos: [],
    completedCount: 0,
    focusedSeconds: 0
  }
}

function taskFromTemplate(template: TaskTemplate, defaultTitle: string): Task {
  return {
    ...createTask(defaultTitle),
    title: template.title,
    focusMinutes: template.focusMinutes,
    breakCount: template.breakCount,
    breakMinutes: template.breakMinutes,
    lunchEnabled: template.lunchEnabled,
    lunchMinutes: template.lunchMinutes,
    notes: template.notes,
    allowApps: [...template.allowApps],
    allowSites: [...template.allowSites],
    blockSites: [...template.blockSites],
    todos: template.todos.map((todo) => ({ ...todo, id: makeId('todo'), completed: false }))
  }
}

function templateFromTask(task: Task): TaskTemplate {
  return {
    id: makeId('template'),
    title: task.title,
    focusMinutes: task.focusMinutes,
    breakCount: task.breakCount,
    breakMinutes: task.breakMinutes,
    lunchEnabled: task.lunchEnabled,
    lunchMinutes: task.lunchMinutes,
    notes: task.notes,
    allowApps: [...task.allowApps],
    allowSites: [...task.allowSites],
    blockSites: [...task.blockSites],
    todos: task.todos.map((todo) => ({ ...todo, id: makeId('todo'), completed: false }))
  }
}

function unique(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)))
}

function uniqueTemplates(templates: TaskTemplate[]) {
  const seen = new Set<string>()
  return templates.filter((template) => {
    const key = [
      template.title.trim().toLowerCase(),
      template.focusMinutes,
      template.breakCount,
      template.breakMinutes,
      template.lunchEnabled,
      template.lunchMinutes,
      template.allowApps.join('|').toLowerCase(),
      template.allowSites.join('|').toLowerCase(),
      template.blockSites.join('|').toLowerCase(),
      template.todos.map((todo) => todo.text.trim().toLowerCase()).join('|')
    ].join('::')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function clampNumber(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

function taskFocusSeconds(task: Task) {
  return Math.max(1, Math.round(task.focusMinutes)) * 60
}

function taskDurationParts(minutes: number) {
  const safe = Math.max(1, Math.round(minutes))
  return {
    hours: Math.floor(safe / 60),
    minutes: safe % 60
  }
}

function combineDurationMinutes(hours: number, minutes: number) {
  return Math.max(1, clampNumber(hours, 0, 24) * 60 + clampNumber(minutes, 0, 59))
}

function allTodosComplete(task: Task | null | undefined) {
  return task ? task.todos.length > 0 && task.todos.every((todo) => todo.completed) : false
}

function resetSessionFields(state: AppState): AppState {
  return {
    ...state,
    sessionTaskId: null,
    remainingSeconds: 0,
    breakRemainingSeconds: 0,
    sessionTotalFocusSeconds: 0,
    sessionFocusedSeconds: 0,
    sessionSegmentSeconds: 0,
    sessionSegmentsDone: 0,
    sessionDistractions: 0,
    sessionFocusSinceBreakSeconds: 0,
    sessionShortBreaksTaken: 0,
    sessionLunchTaken: false,
    sessionBreakKind: null,
    sessionExpired: false,
    breakEndNoticeKind: null
  }
}

function completeSession(
  state: AppState,
  tasks: Task[],
  completedTask: Task,
  stats: AppState['stats'],
  forced = false
): AppState {
  const language = languageOf(state)
  return resetSessionFields({
    ...state,
    mode: 'idle',
    pausedFrom: null,
    tasks: tasks.map((task) =>
      task.id === completedTask.id ? { ...task, completedCount: task.completedCount + 1 } : task
    ),
    completedTaskId: completedTask.id,
    completedTaskTitle: completedTask.title,
    stats: {
      ...stats,
      completedTasks: stats.completedTasks + 1
    },
    history: [
      {
        id: makeId('event'),
        kind: 'session' as const,
        title: completedTask.title,
        detail: forced ? tFor(language, 'forcedDetail') : tFor(language, 'completedDetail'),
        when: Date.now()
      },
      ...state.history
    ].slice(0, 24)
  })
}

function reduceState(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'set-language':
      return { ...state, language: action.language }
    case 'set-theme':
      return { ...state, theme: action.theme }
    case 'complete-onboarding':
      return { ...state, onboardingSeen: true }
    case 'add-task': {
      const tasks = [...state.tasks, action.task]
      return {
        ...state,
        tasks,
        selectedTaskId: state.selectedTaskId ?? action.task.id
      }
    }
    case 'add-task-from-template': {
      const task = taskFromTemplate(action.template, action.defaultTitle)
      return {
        ...state,
        tasks: [...state.tasks, task],
        selectedTaskId: task.id
      }
    }
    case 'remove-task': {
      const tasks = state.tasks.filter((task) => task.id !== action.taskId)
      const selectedTaskId = state.selectedTaskId === action.taskId ? tasks[0]?.id ?? null : state.selectedTaskId
      if (state.sessionTaskId === action.taskId) {
        return resetSessionFields({ ...state, tasks, selectedTaskId, sessionTaskId: null, mode: 'idle' })
      }
      return { ...state, tasks, selectedTaskId }
    }
    case 'save-task-template':
      return {
        ...state,
        taskTemplates: uniqueTemplates([templateFromTask(action.task), ...state.taskTemplates]).slice(0, 24)
      }
    case 'remove-task-template':
      return {
        ...state,
        taskTemplates: state.taskTemplates.filter((template) => template.id !== action.templateId)
      }
    case 'update-task':
      return {
        ...state,
        tasks: state.tasks.map((task) => (task.id === action.taskId ? { ...task, ...action.patch } : task))
      }
    case 'select-task':
      return { ...state, selectedTaskId: action.taskId }
    case 'add-task-todo': {
      const text = action.text.trim()
      if (!text) return state
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId ? { ...task, todos: [...task.todos, createTodo(text)] } : task
        )
      }
    }
    case 'update-task-todo': {
      const text = action.text
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId
            ? {
                ...task,
                todos: task.todos.map((todo) => (todo.id === action.todoId ? { ...todo, text } : todo))
              }
            : task
        )
      }
    }
    case 'toggle-task-todo':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId
            ? {
                ...task,
                todos: task.todos.map((todo) =>
                  todo.id === action.todoId ? { ...todo, completed: action.completed } : todo
                )
              }
            : task
        )
      }
    case 'remove-task-todo':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId
            ? { ...task, todos: task.todos.filter((todo) => todo.id !== action.todoId) }
            : task
        )
      }
    case 'set-monitor-settings':
      return {
        ...state,
        ...action.patch,
        distractionDelaySeconds: action.patch.distractionDelaySeconds === undefined
          ? state.distractionDelaySeconds
          : clampNumber(action.patch.distractionDelaySeconds, 0, 60)
      }
    case 'add-global-app':
      return { ...state, globalAllowApps: unique([...state.globalAllowApps, action.value]) }
    case 'add-global-site':
      return { ...state, globalAllowSites: unique([...state.globalAllowSites, action.value]) }
    case 'add-global-block':
      return { ...state, globalBlockSites: unique([...state.globalBlockSites, action.value]) }
    case 'remove-global-app':
      return { ...state, globalAllowApps: state.globalAllowApps.filter((item) => item !== action.value) }
    case 'remove-global-site':
      return { ...state, globalAllowSites: state.globalAllowSites.filter((item) => item !== action.value) }
    case 'remove-global-block':
      return { ...state, globalBlockSites: state.globalBlockSites.filter((item) => item !== action.value) }
    case 'add-task-app':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId ? { ...task, allowApps: unique([...task.allowApps, action.value]) } : task
        )
      }
    case 'add-task-site':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId ? { ...task, allowSites: unique([...task.allowSites, action.value]) } : task
        )
      }
    case 'add-task-block':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId ? { ...task, blockSites: unique([...task.blockSites, action.value]) } : task
        )
      }
    case 'remove-task-app':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId ? { ...task, allowApps: task.allowApps.filter((item) => item !== action.value) } : task
        )
      }
    case 'remove-task-site':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId ? { ...task, allowSites: task.allowSites.filter((item) => item !== action.value) } : task
        )
      }
    case 'remove-task-block':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId ? { ...task, blockSites: task.blockSites.filter((item) => item !== action.value) } : task
        )
      }
    case 'start-focus': {
      if (state.mode !== 'idle') return state
      const activeTask = state.tasks.find((task) => task.id === state.selectedTaskId) ?? state.tasks[0]
      if (!activeTask) return state
      const totalFocusSeconds = taskFocusSeconds(activeTask)
      return {
        ...state,
        selectedTaskId: activeTask.id,
        sessionTaskId: activeTask.id,
        mode: 'focus',
        pausedFrom: null,
        remainingSeconds: totalFocusSeconds,
        breakRemainingSeconds: 0,
        sessionTotalFocusSeconds: totalFocusSeconds,
        sessionFocusedSeconds: 0,
        sessionSegmentSeconds: totalFocusSeconds,
        sessionSegmentsDone: 0,
        sessionDistractions: 0,
        sessionFocusSinceBreakSeconds: 0,
        sessionShortBreaksTaken: 0,
        sessionLunchTaken: false,
        sessionBreakKind: null,
        sessionExpired: false,
        breakEndNoticeKind: null,
        completedTaskId: null,
        completedTaskTitle: null,
        stats: { ...state.stats, sessionsStarted: state.stats.sessionsStarted + 1 }
      }
    }
    case 'start-break': {
      const activeTask = state.tasks.find((task) => task.id === state.sessionTaskId)
      if (state.mode !== 'focus' || state.sessionExpired || !activeTask) return state
      if (action.kind === 'short') {
        const breaksLimit = Math.max(0, Math.round(activeTask.breakCount))
        const cooldownOk = breaksLimit <= 1 || state.sessionShortBreaksTaken === 0 || state.sessionFocusSinceBreakSeconds >= 15 * 60
        if (state.sessionShortBreaksTaken >= breaksLimit || !cooldownOk) return state
      }
      if (action.kind === 'lunch' && (!activeTask.lunchEnabled || state.sessionLunchTaken)) return state
      const minutes = Math.max(1, action.kind === 'lunch' ? activeTask.lunchMinutes : activeTask.breakMinutes)
      return {
        ...state,
        mode: 'break',
        pausedFrom: null,
        breakRemainingSeconds: minutes * 60,
        sessionShortBreaksTaken: action.kind === 'short' ? state.sessionShortBreaksTaken + 1 : state.sessionShortBreaksTaken,
        sessionLunchTaken: action.kind === 'lunch' ? true : state.sessionLunchTaken,
        sessionBreakKind: action.kind,
        breakEndNoticeKind: null
      }
    }
    case 'leave-break':
      if (state.mode !== 'break') return state
      return {
        ...state,
        mode: 'focus',
        pausedFrom: null,
        breakRemainingSeconds: 0,
        sessionFocusSinceBreakSeconds: state.sessionBreakKind === 'short' ? 0 : state.sessionFocusSinceBreakSeconds,
        sessionBreakKind: null,
        breakEndNoticeKind: null
      }
    case 'extend-completed-task': {
      const task = state.tasks.find((item) => item.id === state.completedTaskId) ?? state.tasks.find((item) => item.id === state.selectedTaskId)
      if (!task) return state
      const extraSeconds = clampNumber(action.minutes, 1, 24 * 60) * 60
      return {
        ...state,
        selectedTaskId: task.id,
        sessionTaskId: task.id,
        mode: 'focus',
        pausedFrom: null,
        remainingSeconds: extraSeconds,
        breakRemainingSeconds: 0,
        sessionTotalFocusSeconds: extraSeconds,
        sessionFocusedSeconds: 0,
        sessionSegmentSeconds: extraSeconds,
        sessionSegmentsDone: 0,
        sessionDistractions: 0,
        sessionFocusSinceBreakSeconds: 0,
        sessionShortBreaksTaken: 0,
        sessionLunchTaken: false,
        sessionBreakKind: null,
        sessionExpired: false,
        breakEndNoticeKind: null,
        completedTaskId: null,
        completedTaskTitle: null,
        stats: { ...state.stats, sessionsStarted: state.stats.sessionsStarted + 1 }
      }
    }
    case 'extend-session': {
      if (!state.sessionTaskId) return state
      const extraSeconds = clampNumber(action.minutes, 1, 24 * 60) * 60
      return {
        ...state,
        mode: 'focus',
        pausedFrom: null,
        remainingSeconds: extraSeconds,
        breakRemainingSeconds: 0,
        sessionTotalFocusSeconds: Math.max(state.sessionTotalFocusSeconds, state.sessionFocusedSeconds + extraSeconds),
        sessionSegmentSeconds: extraSeconds,
        sessionBreakKind: null,
        sessionExpired: false,
        breakEndNoticeKind: null
      }
    }
    case 'complete-active-session': {
      const completedTask = state.tasks.find((task) => task.id === state.sessionTaskId)
      if (!completedTask) return resetSessionFields({ ...state, mode: 'idle', pausedFrom: null })
      return completeSession(state, state.tasks, completedTask, state.stats, action.forced)
    }
    case 'clear-break-notice':
      return { ...state, breakEndNoticeKind: null }
    case 'clear-history':
      return { ...state, history: [] }
    case 'pause':
      if (state.mode === 'idle' || state.mode === 'paused') return state
      return { ...state, pausedFrom: state.mode, mode: 'paused' }
    case 'resume':
      if (state.mode !== 'paused' || !state.pausedFrom) return state
      return { ...state, mode: state.pausedFrom, pausedFrom: null }
    case 'stop-session':
      return resetSessionFields({ ...state, mode: 'idle', pausedFrom: null })
    case 'tick': {
      if (state.sessionExpired || (state.mode !== 'focus' && state.mode !== 'break')) return state
      const focusTick = state.mode === 'focus' && state.sessionTaskId ? 1 : 0
      const tasks = focusTick
        ? state.tasks.map((task) =>
            task.id === state.sessionTaskId ? { ...task, focusedSeconds: (task.focusedSeconds ?? 0) + focusTick } : task
          )
        : state.tasks
      const stats = {
        ...state.stats,
        focusSeconds: state.mode === 'focus' ? state.stats.focusSeconds + 1 : state.stats.focusSeconds,
        breakSeconds: state.mode === 'break' ? state.stats.breakSeconds + 1 : state.stats.breakSeconds
      }

      if (state.mode === 'break' && state.breakRemainingSeconds <= 1) {
        const activeTask = tasks.find((task) => task.id === state.sessionTaskId)
        if (!activeTask) {
          return resetSessionFields({ ...state, mode: 'idle', pausedFrom: null, tasks, stats })
        }

        return {
          ...state,
          mode: 'focus',
          pausedFrom: null,
          tasks,
          remainingSeconds: Math.max(0, state.remainingSeconds - 1),
          breakRemainingSeconds: 0,
          sessionFocusSinceBreakSeconds: state.sessionBreakKind === 'short' ? 0 : state.sessionFocusSinceBreakSeconds,
          breakEndNoticeKind: state.sessionBreakKind === 'lunch' ? 'lunch' : 'short',
          sessionBreakKind: null,
          stats
        }
      }

      if (state.remainingSeconds <= 1) {
        const completedTask = tasks.find((task) => task.id === state.sessionTaskId)
        if (!completedTask) {
          return resetSessionFields({ ...state, mode: 'idle', pausedFrom: null, tasks, stats })
        }
        if (completedTask.todos.length > 0 && !allTodosComplete(completedTask)) {
          return {
            ...state,
            tasks,
            remainingSeconds: 0,
            breakRemainingSeconds: 0,
            sessionExpired: true,
            stats
          }
        }
        return completeSession(state, tasks, completedTask, stats)
      }

      return {
        ...state,
        tasks,
        remainingSeconds: state.remainingSeconds - 1,
        breakRemainingSeconds: state.mode === 'break' ? Math.max(0, state.breakRemainingSeconds - 1) : state.breakRemainingSeconds,
        sessionFocusedSeconds: state.mode === 'focus'
          ? Math.min(state.sessionTotalFocusSeconds, state.sessionFocusedSeconds + 1)
          : state.sessionFocusedSeconds,
        sessionFocusSinceBreakSeconds: state.mode === 'focus'
          ? state.sessionFocusSinceBreakSeconds + 1
          : state.sessionFocusSinceBreakSeconds,
        stats
      }
    }
    case 'activity':
      return { ...state, currentActivity: action.payload }
    case 'distraction':
      return {
        ...state,
        stats: { ...state.stats, distractions: state.stats.distractions + 1 },
        sessionDistractions: state.mode === 'focus' || state.mode === 'break'
          ? state.sessionDistractions + 1
          : state.sessionDistractions,
        distractions: [action.payload, ...state.distractions].slice(0, 12),
        history: [
          {
            id: action.payload.id,
            kind: 'distraction' as const,
            title: action.payload.appName,
            detail: action.payload.reason,
            when: action.payload.when
          },
          ...state.history
        ].slice(0, 24)
      }
    case 'session-event':
      return { ...state, history: [action.payload, ...state.history].slice(0, 24) }
    default:
      return state
  }
}

function pillLabel(value: string) {
  return value.trim()
}

function formatTime(totalSeconds: number) {
  const safe = Math.max(0, totalSeconds)
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function shortNumber(value: number, language: AppLanguage) {
  return new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-US').format(value)
}

function durationLabel(duration: { hours: number; minutes: number }, language: AppLanguage) {
  return language === 'ru'
    ? `${duration.hours}ч ${duration.minutes}м`
    : `${duration.hours}h ${duration.minutes}m`
}

function minutesLabel(minutes: number, language: AppLanguage) {
  return language === 'ru' ? `${minutes} мин` : `${minutes} min`
}

function activityDistractionSignature(activity: ActivitySnapshot) {
  return `${activity.appName}|${activity.url ?? ''}|${activity.windowTitle}`
}

function eventDistractionSignature(event: DistractionEvent) {
  return `${event.appName}|${event.url ?? ''}|${event.windowTitle}`
}

function domainFromUrl(url: string | null | undefined) {
  if (!url) return null
  try {
    return new URL(url).hostname
  } catch {
    return null
  }
}

function ruleKeyword(rule: string) {
  const normalized = rule.trim().toLowerCase()
  if (!normalized) return null
  if (!normalized.includes('.')) return normalized

  const host = normalized
    .split('://').pop()!
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .split(':')[0]
  const labels = host.split('.').filter((label) => label && label !== 'www' && label !== 'm')
  if (labels.length >= 2) return labels[labels.length - 2]
  return labels[0] ?? null
}

function debugActivityTarget(activity: ActivitySnapshot | null, task: Task | null) {
  if (!activity) return null
  const domain = domainFromUrl(activity.url)
  if (domain) return domain

  const title = activity.windowTitle.toLowerCase()
  const rules = [
    ...(task?.blockSites ?? []),
    ...(task?.allowSites ?? [])
  ]
  const matchedRule = rules.find((rule) => {
    const keyword = ruleKeyword(rule)
    return keyword ? title.includes(keyword) : false
  })
  if (matchedRule) return `title:${matchedRule}`

  return activity.windowTitle || activity.appName
}

function buildPolicy(state: AppState, activeTask: Task | null): MonitorPolicy {
  const task = state.tasks.find((item) => item.id === state.sessionTaskId) ?? activeTask
  return {
    focusActive: state.mode === 'focus' && !state.sessionExpired,
    minimizeOnDistract: state.minimizeOnDistract,
    distractionDelaySeconds: clampNumber(state.distractionDelaySeconds, 0, 60),
    activeTaskId: task?.id ?? null,
    activeTaskTitle: task?.title ?? null,
    browserProcesses: ['chrome.exe', 'comet.exe', 'chromium.exe', 'msedge.exe', 'brave.exe', 'vivaldi.exe', 'opera.exe'],
    globalAllowApps: [],
    globalAllowSites: [],
    globalBlockSites: [],
    taskAllowApps: task?.allowApps ?? [],
    taskAllowSites: task?.allowSites ?? [],
    taskBlockSites: task?.blockSites ?? []
  }
}

function todoStats(task: Task | null | undefined) {
  const total = task?.todos.length ?? 0
  const done = task?.todos.filter((todo) => todo.completed).length ?? 0
  return { total, done }
}

export default function App() {
  const [state, dispatch] = useReducer(reduceState, STORAGE_FALLBACK)
  const language = languageOf(state)
  const t = (key: keyof typeof TEXT.ru) => tFor(language, key)
  const logoSrc = state.theme === 'light' ? '/assets/app-logo-light.png' : '/assets/app-logo.png'

  const [taskTitle, setTaskTitle] = useState('')
  const [taskFocusHours, setTaskFocusHours] = useState(1)
  const [taskFocusMinutes, setTaskFocusMinutes] = useState(25)
  const [taskBreakCount, setTaskBreakCount] = useState(2)
  const [taskBreakMinutes, setTaskBreakMinutes] = useState(5)
  const [taskLunchEnabled, setTaskLunchEnabled] = useState(false)
  const [taskLunchMinutes, setTaskLunchMinutes] = useState(30)
  const [taskTodos, setTaskTodos] = useState<TodoItem[]>([])
  const [taskTodoDraft, setTaskTodoDraft] = useState('')
  const [selectedTodoDraft, setSelectedTodoDraft] = useState('')
  const [timerTodoDraft, setTimerTodoDraft] = useState('')
  const [taskAppInput, setTaskAppInput] = useState('')
  const [taskSiteInput, setTaskSiteInput] = useState('')
  const [taskBlockInput, setTaskBlockInput] = useState('')
  const [processPickerTarget, setProcessPickerTarget] = useState<ProcessPickerTarget | null>(null)
  const [processes, setProcesses] = useState<ProcessInfo[]>([])
  const [processSearch, setProcessSearch] = useState('')
  const [processPickerError, setProcessPickerError] = useState<string | null>(null)
  const [activeView, setActiveView] = useState<AppView>('dashboard')
  const [extensionMinutes, setExtensionMinutes] = useState(15)
  const [showSplash, setShowSplash] = useState(false)
  const [onboardingStep, setOnboardingStep] = useState(0)
  const [notificationHelpVisible, setNotificationHelpVisible] = useState(false)
  const [notificationStatus, setNotificationStatus] = useState('')
  const [autostartEnabled, setAutostartEnabled] = useState<boolean | null>(null)
  const [autostartBusy, setAutostartBusy] = useState(false)
  const [autostartError, setAutostartError] = useState('')
  const [appVersion, setAppVersion] = useState('0.1.0')
  const [updateBusy, setUpdateBusy] = useState(false)
  const [updateStatus, setUpdateStatus] = useState('')
  const [updateVersion, setUpdateVersion] = useState('')
  const [updateNotes, setUpdateNotes] = useState('')
  const pendingUpdateRef = useRef<Update | null>(null)
  const autoUpdateCheckDoneRef = useRef(false)
  const stateRef = useRef(state)
  const distractionCandidateRef = useRef<{ signature: string; startedAt: number }>({ signature: '', startedAt: 0 })
  const countedDistractionSignatureRef = useRef('')

  const selectedTask = useMemo(
    () => state.tasks.find((task) => task.id === state.selectedTaskId) ?? state.tasks[0] ?? null,
    [state.selectedTaskId, state.tasks]
  )

  const activeTask = useMemo(
    () => state.tasks.find((task) => task.id === state.sessionTaskId) ?? selectedTask,
    [selectedTask, state.sessionTaskId, state.tasks]
  )

  const effectiveMode: Exclude<SessionMode, 'paused'> = state.mode === 'paused' ? state.pausedFrom ?? 'focus' : state.mode

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    if (!showSplash) return
    const timeout = window.setTimeout(() => setShowSplash(false), 900)
    return () => window.clearTimeout(timeout)
  }, [showSplash])

  useEffect(() => {
    if (state.breakEndNoticeKind) {
      const kind = state.breakEndNoticeKind === 'lunch' ? 'lunch-ended' : 'break-ended'
      invoke('send_session_notification', { kind }).catch(() => {})
      dispatch({ type: 'clear-break-notice' })
    }
  }, [state.breakEndNoticeKind])

  useEffect(() => {
    saveState(state)
  }, [state])

  useEffect(() => {
    getVersion().then(setAppVersion).catch(() => {})
    invoke('set_notification_language', { language }).catch(() => {})
    isAutostartEnabled()
      .then((enabled) => {
        setAutostartEnabled(enabled)
        setAutostartError('')
      })
      .catch(() => {
        setAutostartEnabled(false)
        setAutostartError(t('autostartUnavailable'))
      })
  }, [language])

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme
    invoke('set_app_theme_icon', { theme: state.theme }).catch(() => {})
    invoke('set_notification_theme', { theme: state.theme }).catch(() => {})
  }, [state.theme])

  const checkForUpdates = async (manual = false) => {
    if (updateBusy) return
    setUpdateBusy(true)
    setUpdateStatus(t('checkingUpdates'))
    setUpdateVersion('')
    setUpdateNotes('')
    pendingUpdateRef.current = null
    try {
      const update = await checkForTauriUpdate()
      if (!update) {
        setUpdateStatus(t('noUpdates'))
        return
      }
      pendingUpdateRef.current = update
      setUpdateVersion(update.version)
      setUpdateNotes(update.body ?? '')
      setUpdateStatus(`${t('updateAvailable')}: ${update.version}`)
    } catch {
      if (manual) setUpdateStatus(t('updateCheckFailed'))
      else setUpdateStatus('')
    } finally {
      setUpdateBusy(false)
    }
  }

  const installPendingUpdate = async () => {
    if (!pendingUpdateRef.current || updateBusy) return
    setUpdateBusy(true)
    setUpdateStatus(t('installingUpdate'))
    try {
      await pendingUpdateRef.current.downloadAndInstall()
    } catch {
      setUpdateStatus(t('updateInstallFailed'))
      setUpdateBusy(false)
    }
  }

  const setAutostart = async (enabled: boolean) => {
    if (autostartBusy) return
    setAutostartBusy(true)
    setAutostartError('')
    try {
      if (enabled) await enableAutostart()
      else await disableAutostart()
      setAutostartEnabled(await isAutostartEnabled())
    } catch {
      setAutostartError(t('autostartUnavailable'))
    } finally {
      setAutostartBusy(false)
    }
  }

  const sendTestNotification = async () => {
    try {
      await invoke('send_test_notification', { language })
      setNotificationStatus(t('notificationTestSent'))
    } catch {
      setNotificationStatus(t('updateCheckFailed'))
    }
  }

  useEffect(() => {
    if (!state.onboardingSeen || autoUpdateCheckDoneRef.current) return
    autoUpdateCheckDoneRef.current = true
    checkForUpdates(false)
  }, [state.onboardingSeen])

  useEffect(() => {
    if (state.mode === 'focus') {
      countedDistractionSignatureRef.current = ''
      distractionCandidateRef.current = { signature: '', startedAt: 0 }
    }
  }, [state.sessionTaskId, state.mode])

  useEffect(() => {
    if (!state.sessionTaskId || state.mode === 'idle') return
    const sessionTask = state.tasks.find((task) => task.id === state.sessionTaskId)
    if (allTodosComplete(sessionTask)) {
      dispatch({ type: 'complete-active-session' })
    }
  }, [state.mode, state.sessionTaskId, state.tasks])

  useEffect(() => {
    const policy = buildPolicy(state, activeTask)
    invoke('set_monitor_policy', { policy }).catch(() => {})
  }, [
    state.mode,
    state.sessionExpired,
    state.sessionTaskId,
    state.minimizeOnDistract,
    state.distractionDelaySeconds,
    state.tasks,
    activeTask
  ])

  useEffect(() => {
    const interval = window.setInterval(() => dispatch({ type: 'tick' }), 1000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    let disposeActivity = () => {}
    let disposeDistraction = () => {}

    listen<ActivitySnapshot>('focusguard:activity', (event) => {
      dispatch({ type: 'activity', payload: event.payload })
    })
      .then((unlisten) => {
        disposeActivity = unlisten
      })
      .catch(() => {})

    listen<DistractionEvent>('focusguard:distraction', (event) => {
      const signature = eventDistractionSignature(event.payload)
      if (countedDistractionSignatureRef.current !== signature) {
        countedDistractionSignatureRef.current = signature
        dispatch({ type: 'distraction', payload: event.payload })
      }
    })
      .then((unlisten) => {
        disposeDistraction = unlisten
      })
      .catch(() => {})

    return () => {
      disposeActivity()
      disposeDistraction()
    }
  }, [])

  useEffect(() => {
    const interval = window.setInterval(() => {
      const activity = stateRef.current.currentActivity
      const isStale = !activity || Date.now() - activity.updatedAt > 650
      if (!isStale) return

      invoke<ActivitySnapshot | null>('get_active_window')
        .then((snapshot) => {
          if (snapshot) {
            dispatch({ type: 'activity', payload: snapshot })
          }
        })
        .catch(() => {})
    }, 250)

    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    const activity = state.currentActivity
    if (state.mode !== 'focus' || state.sessionExpired || !activity || activity.allowed) {
      distractionCandidateRef.current = { signature: '', startedAt: 0 }
      countedDistractionSignatureRef.current = ''
      return
    }

    const signature = activityDistractionSignature(activity)
    const now = Date.now()
    const candidate = distractionCandidateRef.current
    if (candidate.signature !== signature) {
      distractionCandidateRef.current = { signature, startedAt: now }
      return
    }

    const elapsed = now - candidate.startedAt
    if (elapsed < clampNumber(state.distractionDelaySeconds, 0, 60) * 1000) return
    if (countedDistractionSignatureRef.current === signature) return

    countedDistractionSignatureRef.current = signature
    dispatch({
      type: 'distraction',
      payload: {
        id: `ui_d_${now}`,
        appName: activity.appName,
        processPath: activity.processPath,
        windowTitle: activity.windowTitle,
        url: activity.url,
        reason: activity.reason ?? t('distractionFallback'),
        minimized: false,
        when: now
      }
    })
  }, [state.currentActivity, state.distractionDelaySeconds, state.mode, state.sessionExpired, language])

  const currentTitle = state.sessionExpired
    ? t('expiredTitle')
    : state.mode === 'focus'
      ? t('focus')
      : state.mode === 'break'
        ? t('break')
        : state.mode === 'paused'
          ? t('paused')
          : t('idle')

  const progressBaseSeconds = state.mode === 'break'
    ? Math.max(
        1,
        state.sessionBreakKind === 'lunch'
          ? (activeTask?.lunchMinutes ?? 1) * 60
          : (activeTask?.breakMinutes ?? 1) * 60
      )
    : Math.max(1, state.sessionTotalFocusSeconds || (activeTask ? taskFocusSeconds(activeTask) : 60))

  const progressRemaining = state.mode === 'break' ? state.breakRemainingSeconds : state.remainingSeconds
  const currentProgress = state.mode === 'idle'
    ? 0
    : state.sessionExpired
      ? 100
      : Math.max(0, Math.min(100, 100 - (progressRemaining / progressBaseSeconds) * 100))

  const addTaskTodoDraft = () => {
    const text = taskTodoDraft.trim()
    if (!text) return
    setTaskTodos([...taskTodos, createTodo(text)])
    setTaskTodoDraft('')
  }

  const addTask = () => {
    const title = taskTitle.trim()
    if (!title) return
    dispatch({
      type: 'add-task',
      task: {
        ...createTask(t('noTask')),
        title,
        focusMinutes: combineDurationMinutes(taskFocusHours, taskFocusMinutes),
        breakCount: clampNumber(taskBreakCount, 0, 12),
        breakMinutes: clampNumber(taskBreakMinutes, 1, 120),
        lunchEnabled: taskLunchEnabled,
        lunchMinutes: clampNumber(taskLunchMinutes, 1, 180),
        todos: taskTodos.map((todo) => ({ ...todo, id: makeId('todo'), completed: false }))
      }
    })
    setTaskTitle('')
    setTaskFocusHours(1)
    setTaskFocusMinutes(25)
    setTaskBreakCount(2)
    setTaskBreakMinutes(5)
    setTaskLunchEnabled(false)
    setTaskLunchMinutes(30)
    setTaskTodos([])
    setTaskTodoDraft('')
  }

  const pushRule = (kind: 'app' | 'site' | 'block', value: string) => {
    const cleaned = value.trim()
    if (!cleaned || !selectedTask) return
    if (kind === 'app') {
      dispatch({ type: 'add-task-app', taskId: selectedTask.id, value: cleaned })
    } else if (kind === 'site') {
      dispatch({ type: 'add-task-site', taskId: selectedTask.id, value: cleaned })
    } else {
      dispatch({ type: 'add-task-block', taskId: selectedTask.id, value: cleaned })
    }
  }

  const addTodoToSelected = (source: 'timer' | 'task') => {
    const text = source === 'timer' ? timerTodoDraft : selectedTodoDraft
    const targetTask = source === 'timer' ? activeTask : selectedTask
    if (!targetTask || !text.trim()) return
    dispatch({ type: 'add-task-todo', taskId: targetTask.id, text })
    if (source === 'timer') setTimerTodoDraft('')
    else setSelectedTodoDraft('')
  }

  const filteredProcesses = useMemo(() => {
    const query = processSearch.trim().toLowerCase()
    if (!query) return processes

    return processes.filter((process) => {
      return (
        process.processName.toLowerCase().includes(query) ||
        process.processPath.toLowerCase().includes(query)
      )
    })
  }, [processSearch, processes])

  const openProcessPicker = (target: ProcessPickerTarget) => {
    setProcessPickerTarget(target)
    setProcessSearch('')
    setProcessPickerError(null)

    invoke<ProcessInfo[]>('list_user_processes')
      .then((items) => setProcesses(items))
      .catch(() => {
        setProcesses([])
        setProcessPickerError(t('processLoadFailed'))
      })
  }

  const chooseProcess = (process: ProcessInfo) => {
    if (processPickerTarget === 'task' && selectedTask) {
      dispatch({ type: 'add-task-app', taskId: selectedTask.id, value: process.processName })
    }

    setProcessPickerTarget(null)
  }

  const selectedDuration = selectedTask ? taskDurationParts(selectedTask.focusMinutes) : { hours: 0, minutes: 0 }
  const taskBreakLimit = activeTask ? Math.max(0, Math.round(activeTask.breakCount)) : 0
  const breakCooldownSeconds = Math.max(0, 15 * 60 - state.sessionFocusSinceBreakSeconds)
  const canStartShortBreak = Boolean(
    activeTask &&
      state.mode === 'focus' &&
      !state.sessionExpired &&
      state.sessionShortBreaksTaken < taskBreakLimit &&
      (taskBreakLimit <= 1 || state.sessionShortBreaksTaken === 0 || breakCooldownSeconds <= 0)
  )
  const shortBreakBlockedReason = !activeTask
    ? t('chooseTaskReason')
    : state.mode !== 'focus' || state.sessionExpired
      ? t('breakFocusOnly')
      : state.sessionShortBreaksTaken >= taskBreakLimit
        ? t('breakLimitReached')
        : breakCooldownSeconds > 0
          ? `${t('nextBreakIn')} ${formatTime(breakCooldownSeconds)}`
          : ''
  const canStartLunch = Boolean(activeTask && state.mode === 'focus' && !state.sessionExpired && activeTask.lunchEnabled && !state.sessionLunchTaken)
  const lunchBlockedReason = !activeTask
    ? t('chooseTaskReason')
    : state.mode !== 'focus' || state.sessionExpired
      ? t('lunchFocusOnly')
      : !activeTask.lunchEnabled
        ? t('lunchDisabled')
        : state.sessionLunchTaken
          ? t('lunchUsed')
          : ''
  const notifyBreakUnavailable = () => {
    invoke('send_session_notification', { kind: 'break-unavailable' }).catch(() => {})
  }
  const requestShortBreak = () => {
    if (canStartShortBreak) {
      dispatch({ type: 'start-break', kind: 'short' })
    } else {
      notifyBreakUnavailable()
    }
  }
  const requestLunch = () => {
    if (canStartLunch) {
      dispatch({ type: 'start-break', kind: 'lunch' })
    } else {
      notifyBreakUnavailable()
    }
  }
  const debugTarget = debugActivityTarget(state.currentActivity, activeTask)
  const activeTodoStats = todoStats(activeTask)
  const hasActiveTodos = activeTodoStats.total > 0
  const sessionRunning = state.mode !== 'idle'

  if (!state.language) {
    return (
      <div className="gate-shell" data-theme={state.theme}>
        <div className="language-gate" aria-label="Language">
          <button
            className="primary-button language-choice"
            onClick={() => {
              dispatch({ type: 'set-language', language: 'ru' })
              setShowSplash(true)
            }}
          >
            Русский
          </button>
          <button
            className="primary-button language-choice"
            onClick={() => {
              dispatch({ type: 'set-language', language: 'en' })
              setShowSplash(true)
            }}
          >
            English
          </button>
        </div>
      </div>
    )
  }

  if (showSplash) {
    return (
      <div className="gate-shell" data-theme={state.theme}>
        <div className="splash-card">
          <img src={logoSrc} alt="" draggable={false} />
          <div className="splash-pulse" />
        </div>
      </div>
    )
  }

  if (!state.onboardingSeen) {
    const steps = [
      { icon: <CheckSquare size={28} />, title: t('onboarding1Title'), copy: t('onboarding1Copy') },
      { icon: <Plus size={28} />, title: t('onboarding2Title'), copy: t('onboarding2Copy') },
      { icon: <Play size={28} />, title: t('onboarding3Title'), copy: t('onboarding3Copy') },
      { icon: <Check size={28} />, title: t('onboarding4Title'), copy: t('onboarding4Copy') },
      { icon: <Bell size={28} />, title: t('onboarding5Title'), copy: t('onboarding5Copy'), notificationCheck: true }
    ]
    const step = steps[onboardingStep]
    return (
      <div className="gate-shell" data-theme={state.theme}>
        <section className="onboarding-card">
          <img className="onboarding-logo" src={logoSrc} alt="" draggable={false} />
          <div className="onboarding-stage">
            <div className="onboarding-icon">{step.icon}</div>
            <strong>{step.title}</strong>
            <span>{step.copy}</span>
            {step.notificationCheck && (
              <div className="notification-check">
                <button className="primary-button" onClick={sendTestNotification}>
                  <Bell size={16} />
                  {t('testNotifications')}
                </button>
                <button className="ghost-button" onClick={() => setNotificationHelpVisible(true)}>
                  {t('notificationsDoNotWork')}
                </button>
                {notificationStatus && <small>{notificationStatus}</small>}
                {notificationHelpVisible && <p>{t('notificationsGuide')}</p>}
              </div>
            )}
          </div>
          <div className="onboarding-dots">
            {steps.map((_, index) => (
              <button
                key={index}
                className={index === onboardingStep ? 'active' : ''}
                onClick={() => setOnboardingStep(index)}
                aria-label={`${index + 1}`}
              />
            ))}
          </div>
          <div className="onboarding-actions">
            <button
              className="ghost-button"
              onClick={() => setOnboardingStep(Math.max(0, onboardingStep - 1))}
              disabled={onboardingStep === 0}
            >
              <ChevronLeft size={16} />
              {t('onboardingBack')}
            </button>
            {onboardingStep === steps.length - 1 ? (
              <button className="primary-button" onClick={() => dispatch({ type: 'complete-onboarding' })}>
                <Check size={16} />
                {t('onboardingStart')}
              </button>
            ) : (
              <button className="primary-button" onClick={() => setOnboardingStep(Math.min(steps.length - 1, onboardingStep + 1))}>
                {t('onboardingNext')}
                <ChevronRight size={16} />
              </button>
            )}
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className={`shell shell-${activeView}`} data-theme={state.theme}>
      <header className="topbar">
        <div>
          <div className="eyebrow">{t('eyebrow')}</div>
          <h1>{t('title')}</h1>
        </div>
        <div className="statusbar">
        </div>
      </header>

      <div className="tabs-row">
        <nav className="view-tabs" aria-label={t('settingsTab')}>
          <button className={activeView === 'dashboard' ? 'active' : ''} onClick={() => setActiveView('dashboard')}>
            {t('dashboard')}
          </button>
          <button className={activeView === 'tasks' ? 'active' : ''} onClick={() => setActiveView('tasks')}>
            {t('tasksTab')}
          </button>
          <button className={activeView === 'settings' ? 'active' : ''} onClick={() => setActiveView('settings')}>
            <Settings size={15} />
            {t('settingsTab')}
          </button>
        </nav>
        <span className={`badge badge-${state.sessionExpired ? 'expired' : state.mode}`}>{currentTitle}</span>
      </div>

      <main className={`layout ${activeView === 'dashboard' ? 'layout-dashboard' : activeView === 'settings' ? 'layout-settings' : 'layout-tasks'}`}>
        {activeView === 'tasks' && (
        <section className="panel panel-left">
          <div className="panel-header">
            <h2>{t('tasksTitle')}</h2>
            <span className="meta">{t('tasksMeta')}</span>
          </div>

          <div className="settings-section">
            <div className="section-title">{t('createTask')}</div>
            <div className="task-create-grid aligned-task-grid">
              <label className="labeled-field title-field">
                <span>{t('taskTitle')}</span>
                <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder={t('taskTitlePlaceholder')} />
              </label>
              <label className="labeled-field">
                <span>{t('taskHours')}</span>
                <input
                  type="number"
                  min={0}
                  max={24}
                  value={taskFocusHours}
                  onChange={(e) => setTaskFocusHours(clampNumber(Number(e.target.value), 0, 24))}
                />
              </label>
              <label className="labeled-field">
                <span>{t('taskMinutes')}</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={taskFocusMinutes}
                  onChange={(e) => setTaskFocusMinutes(clampNumber(Number(e.target.value), 0, 59))}
                />
              </label>
              <label className="labeled-field">
                <span>{t('breakCount')}</span>
                <input
                  type="number"
                  min={0}
                  max={12}
                  value={taskBreakCount}
                  onChange={(e) => setTaskBreakCount(clampNumber(Number(e.target.value), 0, 12))}
                />
              </label>
              <label className="labeled-field">
                <span>{t('breakMinutes')}</span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={taskBreakMinutes}
                  onChange={(e) => setTaskBreakMinutes(clampNumber(Number(e.target.value), 1, 120))}
                />
              </label>
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={taskLunchEnabled}
                  onChange={(e) => setTaskLunchEnabled(e.target.checked)}
                />
                <span>{t('lunch')}</span>
              </label>
              <label className="labeled-field">
                <span>{t('lunchMinutes')}</span>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={taskLunchMinutes}
                  onChange={(e) => setTaskLunchMinutes(clampNumber(Number(e.target.value), 1, 180))}
                  disabled={!taskLunchEnabled}
                />
              </label>
              <button className="primary-button" onClick={addTask}>
                <Check size={16} />
                {t('add')}
              </button>
            </div>

            <TodoEditor
              title={t('taskTodos')}
              items={taskTodos}
              value={taskTodoDraft}
              placeholder={t('todoPlaceholder')}
              emptyLabel={t('todoEmpty')}
              addLabel={t('addTodo')}
              deleteLabel={t('delete')}
              onValueChange={setTaskTodoDraft}
              onAdd={addTaskTodoDraft}
              onToggle={(todoId, completed) =>
                setTaskTodos(taskTodos.map((todo) => (todo.id === todoId ? { ...todo, completed } : todo)))
              }
              onTextChange={(todoId, text) =>
                setTaskTodos(taskTodos.map((todo) => (todo.id === todoId ? { ...todo, text } : todo)))
              }
              onRemove={(todoId) => setTaskTodos(taskTodos.filter((todo) => todo.id !== todoId))}
            />
          </div>

          <div className="settings-section template-section">
            <div className="section-title">{t('templates')}</div>
            <div className="template-actions">
              <button
                className="ghost-button"
                onClick={() => selectedTask && dispatch({ type: 'save-task-template', task: selectedTask })}
                disabled={!selectedTask}
              >
                <Check size={16} />
                {t('saveSelected')}
              </button>
              <span className="meta">{t('templateHint')}</span>
            </div>
            <div className="template-list">
              {state.taskTemplates.length === 0 && <div className="empty compact-empty">{t('noTemplates')}</div>}
              {state.taskTemplates.map((template) => {
                const duration = taskDurationParts(template.focusMinutes)
                return (
                  <div key={template.id} className="template-row">
                    <button className="template-main" onClick={() => dispatch({ type: 'add-task-from-template', template, defaultTitle: t('noTask') })}>
                      <strong>{template.title}</strong>
                      <span>{durationLabel(duration, language)} / {template.breakCount} x {minutesLabel(template.breakMinutes, language)} / Todo {template.todos.length}</span>
                    </button>
                    <button className="ghost-button small icon-button" onClick={() => dispatch({ type: 'remove-task-template', templateId: template.id })} aria-label={t('deleteTemplate')}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="task-list">
            {state.tasks.length === 0 && <div className="empty">{t('noTasks')}</div>}
            {state.tasks.map((task) => {
              const active = task.id === selectedTask?.id
              const duration = taskDurationParts(task.focusMinutes)
              const taskTodoStats = todoStats(task)
              return (
                <div key={task.id} className={`task-row ${active ? 'active' : ''}`}>
                  <button className="task-row-main" onClick={() => dispatch({ type: 'select-task', taskId: task.id })}>
                    <div className="task-row-top">
                      <strong>{task.title}</strong>
                      <span>{durationLabel(duration, language)}</span>
                    </div>
                    <div className="task-row-bottom">
                      <span>{t('breaksShort')}: {task.breakCount} x {minutesLabel(task.breakMinutes, language)}{task.lunchEnabled ? `, ${t('lunch')} ${minutesLabel(task.lunchMinutes, language)}` : ''}</span>
                      <span>{task.notes || t('noNotes')}</span>
                    </div>
                    <div className="task-row-bottom">
                      <span>{t('doneShort')}: {task.completedCount}</span>
                      <span>{t('focusShort')}: {formatTime(task.focusedSeconds ?? 0)}</span>
                      <span>Todo: {taskTodoStats.done}/{taskTodoStats.total}</span>
                    </div>
                  </button>
                  <button className="ghost-button small icon-button task-delete" onClick={() => dispatch({ type: 'remove-task', taskId: task.id })} aria-label={t('deleteTask')}>
                    <Trash2 size={15} />
                  </button>
                </div>
              )
            })}
          </div>
        </section>
        )}

        {activeView === 'dashboard' && (
        <section className="panel panel-center">
          <div className="panel-header">
            <h2>{t('session')}</h2>
            <span className="meta">{selectedTask ? selectedTask.title : t('chooseTask')}</span>
          </div>

          <div className="timer-card">
            <div className="timer-brand">
              <img className="timer-logo" src={logoSrc} alt="" draggable={false} />
              <div className="timer-brand-copy">
                <span className="timer-app-name">{t('appName')}</span>
                <strong>{activeTask ? activeTask.title : t('noTask')}</strong>
                <small>{state.mode === 'idle' ? t('ready') : currentTitle}</small>
              </div>
              <span className={`badge badge-${state.sessionExpired ? 'expired' : state.mode}`}>{currentTitle}</span>
            </div>
            <div className="timer-value">{formatTime(state.remainingSeconds)}</div>
            <div className="timer-subline">
              <span>{currentTitle}</span>
              <span>
                {state.mode === 'focus' && activeTask
                  ? `${t('focusedFor')} ${formatTime(state.sessionFocusedSeconds)}`
                  : state.mode === 'break'
                    ? state.sessionBreakKind === 'lunch'
                      ? t('lunch')
                      : t('breakBlock')
                    : t('ready')}
              </span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${currentProgress}%` }} />
            </div>
          </div>

          {state.mode === 'break' && (
            <div className="secondary-timer-card">
              <div>
                <span>{state.sessionBreakKind === 'lunch' ? t('lunchTimer') : t('breakTimer')}</span>
                <strong>{formatTime(state.breakRemainingSeconds)}</strong>
              </div>
              <button className="ghost-button" onClick={() => dispatch({ type: 'leave-break' })}>
                {t('backToWork')}
              </button>
            </div>
          )}

          {state.sessionExpired && activeTask && (
            <div className="completion-card expired-card">
              <strong>{t('expiredTitle')}</strong>
              <span>{t('expiredCopy')}</span>
              <div className="extension-row">
                <label className="labeled-field">
                  <span>{t('extendBy')}</span>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={extensionMinutes}
                    onChange={(e) => setExtensionMinutes(clampNumber(Number(e.target.value), 1, 1440))}
                  />
                </label>
                <button className="primary-button" onClick={() => dispatch({ type: 'extend-session', minutes: extensionMinutes })}>
                  {t('extendTask')}
                </button>
                <button className="ghost-button" onClick={() => dispatch({ type: 'extend-session', minutes: 15 })}>
                  +{minutesLabel(15, language)}
                </button>
                <button className="danger-button" onClick={() => dispatch({ type: 'complete-active-session', forced: true })}>
                  {t('finishAnyway')}
                </button>
              </div>
            </div>
          )}

          {state.completedTaskTitle && (
            <div className="completion-card">
              <strong>{t('taskCompleted')}: "{state.completedTaskTitle}"</strong>
              <span>{t('extendCopy')}</span>
              <div className="extension-row">
                <label className="labeled-field">
                  <span>{t('extendBy')}</span>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={extensionMinutes}
                    onChange={(e) => setExtensionMinutes(clampNumber(Number(e.target.value), 1, 1440))}
                  />
                </label>
                <button className="primary-button" onClick={() => dispatch({ type: 'extend-completed-task', minutes: extensionMinutes })}>
                  {t('extendTask')}
                </button>
                <button className="ghost-button" onClick={() => dispatch({ type: 'extend-completed-task', minutes: 15 })}>
                  +{minutesLabel(15, language)}
                </button>
              </div>
            </div>
          )}

          {activeTask && (
            <TodoEditor
              title={t('timerTodos')}
              items={activeTask.todos}
              value={timerTodoDraft}
              placeholder={t('todoPlaceholder')}
              emptyLabel={t('todoEmpty')}
              addLabel={t('addTodo')}
              deleteLabel={t('delete')}
              progressLabel={`${t('todoProgress')}: ${activeTodoStats.done} / ${activeTodoStats.total}`}
              onValueChange={setTimerTodoDraft}
              onAdd={() => addTodoToSelected('timer')}
              onToggle={(todoId, completed) => dispatch({ type: 'toggle-task-todo', taskId: activeTask.id, todoId, completed })}
              onTextChange={(todoId, text) => dispatch({ type: 'update-task-todo', taskId: activeTask.id, todoId, text })}
              onRemove={(todoId) => dispatch({ type: 'remove-task-todo', taskId: activeTask.id, todoId })}
            />
          )}

          <div className="controls">
            <button
              className="primary-button"
              onClick={() => dispatch({ type: state.mode === 'paused' ? 'resume' : 'start-focus' })}
              disabled={!selectedTask || (state.mode !== 'idle' && state.mode !== 'paused')}
            >
              <Play size={16} />
              {state.mode === 'paused' ? t('continue') : t('start')}
            </button>
            {!(hasActiveTodos && sessionRunning) && (
              <button className="ghost-button" onClick={() => dispatch({ type: 'stop-session' })}>
                <Square size={16} />
                {t('stop')}
              </button>
            )}
            <button
              className={`ghost-button ${canStartShortBreak ? '' : 'is-disabled'}`}
              onClick={requestShortBreak}
              aria-disabled={!canStartShortBreak}
              title={shortBreakBlockedReason}
            >
              <Coffee size={16} />
              {t('shortBreak')} {minutesLabel(activeTask?.breakMinutes ?? 0, language)}
            </button>
            <button
              className={`ghost-button ${canStartLunch ? '' : 'is-disabled'}`}
              onClick={requestLunch}
              aria-disabled={!canStartLunch}
              title={lunchBlockedReason}
            >
              <Coffee size={16} />
              {t('lunchButton')} {minutesLabel(activeTask?.lunchMinutes ?? 0, language)}
            </button>
          </div>

          <div className="stats-grid">
            <div className="stat-box">
              <span>{t('distractions')}</span>
              <strong>{shortNumber(state.sessionDistractions, language)}</strong>
            </div>
            <div className="stat-box">
              <span>{t('completedTasks')}</span>
              <strong>{shortNumber(state.stats.completedTasks, language)}</strong>
            </div>
            <div className="stat-box">
              <span>{t('taskFocus')}</span>
              <strong>{formatTime(state.sessionFocusedSeconds)}</strong>
            </div>
            <div className="stat-box">
              <span>{t('taskBreaks')}</span>
              <strong>{activeTask ? `${state.sessionShortBreaksTaken} / ${activeTask.breakCount}` : '0 / 0'}</strong>
            </div>
            <div className="stat-box wide-stat">
              <span>{t('currentDomain')}</span>
              <strong>{debugTarget ?? t('noData')}</strong>
            </div>
          </div>
        </section>
        )}

        {activeView === 'tasks' && (
        <section className="panel panel-right">
          <div className="panel-header">
            <h2>{t('rules')}</h2>
            <span className="meta">{t('rulesMeta')}</span>
          </div>

          <div className="settings-section">
            <div className="section-title">{t('distractionMonitoring')}</div>
            <div className="settings-grid">
              <label className="labeled-field">
                <span>{t('notifyAfter')}</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={state.distractionDelaySeconds}
                  onChange={(e) =>
                    dispatch({
                      type: 'set-monitor-settings',
                      patch: { distractionDelaySeconds: clampNumber(Number(e.target.value), 0, 60) }
                    })
                  }
                />
              </label>
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={state.minimizeOnDistract}
                  onChange={(e) =>
                    dispatch({
                      type: 'set-monitor-settings',
                      patch: { minimizeOnDistract: e.target.checked }
                    })
                  }
                />
                <span>{t('minimizeDistraction')}</span>
              </label>
            </div>
          </div>

          <div className="panel-header compact">
            <h3>{t('taskRules')}</h3>
            <span className="meta">{selectedTask ? selectedTask.title : t('createOrChoose')}</span>
          </div>

          {selectedTask ? (
            <div className="task-detail">
              <div className="settings-section">
                <div className="section-title">{t('mainAndTime')}</div>
                <div className="task-edit-grid">
                  <label className="labeled-field title-field">
                    <span>{t('taskTitle')}</span>
                    <input
                      value={selectedTask.title}
                      onChange={(e) => dispatch({ type: 'update-task', taskId: selectedTask.id, patch: { title: e.target.value } })}
                    />
                  </label>
                  <label className="labeled-field">
                    <span>{t('taskHours')}</span>
                    <input
                      type="number"
                      min={0}
                      max={24}
                      value={selectedDuration.hours}
                      onChange={(e) =>
                        dispatch({
                          type: 'update-task',
                          taskId: selectedTask.id,
                          patch: { focusMinutes: combineDurationMinutes(Number(e.target.value), selectedDuration.minutes) }
                        })
                      }
                    />
                  </label>
                  <label className="labeled-field">
                    <span>{t('taskMinutes')}</span>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      value={selectedDuration.minutes}
                      onChange={(e) =>
                        dispatch({
                          type: 'update-task',
                          taskId: selectedTask.id,
                          patch: { focusMinutes: combineDurationMinutes(selectedDuration.hours, Number(e.target.value)) }
                        })
                      }
                    />
                  </label>
                  <label className="labeled-field">
                    <span>{t('breakCount')}</span>
                    <input
                      type="number"
                      min={0}
                      max={12}
                      value={selectedTask.breakCount}
                      onChange={(e) => dispatch({ type: 'update-task', taskId: selectedTask.id, patch: { breakCount: clampNumber(Number(e.target.value), 0, 12) } })}
                    />
                  </label>
                  <label className="labeled-field">
                    <span>{t('breakMinutes')}</span>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={selectedTask.breakMinutes}
                      onChange={(e) => dispatch({ type: 'update-task', taskId: selectedTask.id, patch: { breakMinutes: clampNumber(Number(e.target.value), 1, 120) } })}
                    />
                  </label>
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={selectedTask.lunchEnabled}
                      onChange={(e) => dispatch({ type: 'update-task', taskId: selectedTask.id, patch: { lunchEnabled: e.target.checked } })}
                    />
                    <span>{t('lunch')}</span>
                  </label>
                  <label className="labeled-field">
                    <span>{t('lunchMinutes')}</span>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={selectedTask.lunchMinutes}
                      onChange={(e) => dispatch({ type: 'update-task', taskId: selectedTask.id, patch: { lunchMinutes: clampNumber(Number(e.target.value), 1, 180) } })}
                      disabled={!selectedTask.lunchEnabled}
                    />
                  </label>
                  <button className="danger-button" onClick={() => dispatch({ type: 'remove-task', taskId: selectedTask.id })}>
                    <Trash2 size={16} />
                    {t('delete')}
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={selectedTask.notes}
                  onChange={(e) => dispatch({ type: 'update-task', taskId: selectedTask.id, patch: { notes: e.target.value } })}
                  placeholder={t('taskNotesPlaceholder')}
                />
              </div>

              <TodoEditor
                title={t('taskTodos')}
                items={selectedTask.todos}
                value={selectedTodoDraft}
                placeholder={t('todoPlaceholder')}
                emptyLabel={t('todoEmpty')}
                addLabel={t('addTodo')}
                deleteLabel={t('delete')}
                progressLabel={`${t('todoProgress')}: ${todoStats(selectedTask).done} / ${todoStats(selectedTask).total}`}
                onValueChange={setSelectedTodoDraft}
                onAdd={() => addTodoToSelected('task')}
                onToggle={(todoId, completed) => dispatch({ type: 'toggle-task-todo', taskId: selectedTask.id, todoId, completed })}
                onTextChange={(todoId, text) => dispatch({ type: 'update-task-todo', taskId: selectedTask.id, todoId, text })}
                onRemove={(todoId) => dispatch({ type: 'remove-task-todo', taskId: selectedTask.id, todoId })}
              />

              <div className="settings-section">
                <div className="section-title">{t('selectedTaskRules')}</div>
                <RuleEditor
                  title={t('taskApps')}
                  icon={<ArrowRight size={16} />}
                  items={selectedTask.allowApps}
                  value={taskAppInput}
                  onValueChange={setTaskAppInput}
                  onAdd={() => {
                    pushRule('app', taskAppInput)
                    setTaskAppInput('')
                  }}
                  onRemove={(value) => dispatch({ type: 'remove-task-app', taskId: selectedTask.id, value })}
                  placeholder={t('appsPlaceholder')}
                  emptyLabel={t('noRules')}
                  addLabel={t('add')}
                  deleteLabel={t('deleteRule')}
                  onPickProcess={() => openProcessPicker('task')}
                  processLabel={t('processes')}
                />
                <RuleEditor
                  title={t('taskSites')}
                  icon={<ArrowRight size={16} />}
                  items={selectedTask.allowSites}
                  value={taskSiteInput}
                  onValueChange={setTaskSiteInput}
                  onAdd={() => {
                    pushRule('site', taskSiteInput)
                    setTaskSiteInput('')
                  }}
                  onRemove={(value) => dispatch({ type: 'remove-task-site', taskId: selectedTask.id, value })}
                  placeholder={t('sitesPlaceholder')}
                  emptyLabel={t('noRules')}
                  addLabel={t('add')}
                  deleteLabel={t('deleteRule')}
                />
                <RuleEditor
                  title={t('taskBlockedSites')}
                  icon={<Ban size={16} />}
                  items={selectedTask.blockSites}
                  value={taskBlockInput}
                  onValueChange={setTaskBlockInput}
                  onAdd={() => {
                    pushRule('block', taskBlockInput)
                    setTaskBlockInput('')
                  }}
                  onRemove={(value) => dispatch({ type: 'remove-task-block', taskId: selectedTask.id, value })}
                  placeholder={t('blockPlaceholder')}
                  emptyLabel={t('noRules')}
                  addLabel={t('add')}
                  deleteLabel={t('deleteRule')}
                />
              </div>
            </div>
          ) : (
            <div className="empty">{t('chooseTaskForRules')}</div>
          )}

          <div className="divider" />

          <div className="panel-header compact journal-header">
            <div>
              <h3>{t('journal')}</h3>
              <span className="meta">{t('latestEvents')}</span>
            </div>
            <button className="ghost-button small" onClick={() => dispatch({ type: 'clear-history' })} disabled={state.history.length === 0}>
              <Trash2 size={15} />
              {t('clearJournal')}
            </button>
          </div>
          <div className="feed">
            {state.history.length === 0 && <div className="empty">{t('noEvents')}</div>}
            {state.history.slice(0, 3).map((item) => (
              <div key={item.id} className={`feed-item feed-${item.kind}`}>
                <strong>{item.title}</strong>
                <span>{item.detail}</span>
              </div>
            ))}
          </div>
        </section>
        )}

        {activeView === 'settings' && (
          <section className="panel panel-center settings-panel">
            <div className="panel-header">
              <h2>{t('settingsTitle')}</h2>
              <span className="meta">{t('settingsMeta')}</span>
            </div>
            <div className="settings-section">
              <div className="section-title">
                <Globe2 size={15} />
                {t('language')}
              </div>
              <div className="segmented-control">
                <button className={language === 'ru' ? 'active' : ''} onClick={() => dispatch({ type: 'set-language', language: 'ru' })}>
                  {t('russian')}
                </button>
                <button className={language === 'en' ? 'active' : ''} onClick={() => dispatch({ type: 'set-language', language: 'en' })}>
                  {t('english')}
                </button>
              </div>
            </div>
            <div className="settings-section">
              <div className="section-title">
                <Palette size={15} />
                {t('theme')}
              </div>
              <div className="segmented-control">
                <button className={state.theme === 'dark' ? 'active' : ''} onClick={() => dispatch({ type: 'set-theme', theme: 'dark' })}>
                  {t('darkTheme')}
                </button>
                <button className={state.theme === 'light' ? 'active' : ''} onClick={() => dispatch({ type: 'set-theme', theme: 'light' })}>
                  {t('lightTheme')}
                </button>
              </div>
              <p className="settings-hint">{t('themeHint')}</p>
            </div>
            <div className="settings-section">
              <div className="section-title">
                <CheckSquare size={15} />
                {t('autostart')}
              </div>
              <label className="settings-check-row">
                <input
                  type="checkbox"
                  checked={Boolean(autostartEnabled)}
                  disabled={autostartBusy}
                  onChange={(event) => setAutostart(event.target.checked)}
                />
                <span>{t('autostartHint')}</span>
              </label>
              {autostartError && <p className="settings-hint">{autostartError}</p>}
            </div>
            <div className="settings-section">
              <div className="section-title">
                <RefreshCw size={15} />
                {t('updates')}
              </div>
              <div className="settings-line">
                <span>{t('appVersion')}</span>
                <strong>{appVersion}</strong>
              </div>
              <div className="settings-actions">
                <button className="ghost-button" onClick={() => checkForUpdates(true)} disabled={updateBusy}>
                  <RefreshCw size={16} />
                  {t('checkUpdates')}
                </button>
                {pendingUpdateRef.current && (
                  <button className="primary-button" onClick={installPendingUpdate} disabled={updateBusy}>
                    <Check size={16} />
                    {t('installUpdate')}
                  </button>
                )}
              </div>
              {updateStatus && <p className="settings-hint">{updateStatus}</p>}
              {updateVersion && updateNotes && <p className="settings-hint">{updateNotes}</p>}
            </div>
          </section>
        )}
      </main>

      {processPickerTarget && (
        <div className="modal-backdrop" role="presentation" onClick={() => setProcessPickerTarget(null)}>
          <section className="process-dialog" role="dialog" aria-modal="true" aria-label={t('processes')} onClick={(event) => event.stopPropagation()}>
            <div className="panel-header">
              <div>
                <h2>{t('processes')}</h2>
                <span className="meta">{t('addToTaskApps')}</span>
              </div>
              <button className="ghost-button small icon-button" onClick={() => setProcessPickerTarget(null)} aria-label={t('close')}>
                <X size={16} />
              </button>
            </div>

            <label className="search-box">
              <Search size={16} />
              <input
                value={processSearch}
                onChange={(event) => setProcessSearch(event.target.value)}
                placeholder={t('processFilter')}
                autoFocus
              />
            </label>

            {processPickerError && <div className="empty">{processPickerError}</div>}

            <div className="process-list">
              {!processPickerError && filteredProcesses.length === 0 && (
                <div className="empty">{t('noProcesses')}</div>
              )}
              {filteredProcesses.map((process) => (
                <button key={`${process.processId}-${process.processName}-${process.processPath}`} className="process-row" onClick={() => chooseProcess(process)}>
                  <span>
                    <strong>{process.processName}</strong>
                    <small>PID {process.processId}</small>
                  </span>
                  <em>{process.processPath || t('pathUnavailable')}</em>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function RuleEditor(props: {
  title: string
  icon: ReactNode
  items: string[]
  value: string
  onValueChange: (value: string) => void
  onAdd: () => void
  onRemove: (value: string) => void
  placeholder: string
  emptyLabel: string
  addLabel: string
  deleteLabel: string
  onPickProcess?: () => void
  processLabel?: string
}) {
  return (
    <div className="rule-group">
      <div className="rule-head">
        <div className="rule-title">
          {props.icon}
          <span>{props.title}</span>
        </div>
        <span className="rule-count">{props.items.length}</span>
      </div>
      <div className="field-row compact">
        <input
          value={props.value}
          onChange={(e) => props.onValueChange(e.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              props.onAdd()
            }
          }}
          placeholder={props.placeholder}
        />
        <button className="ghost-button" onClick={props.onAdd}>
          <Plus size={16} />
          {props.addLabel}
        </button>
        {props.onPickProcess && (
          <button className="ghost-button" onClick={props.onPickProcess}>
            <Monitor size={16} />
            {props.processLabel}
          </button>
        )}
      </div>
      <div className="chips">
        {props.items.length === 0 && <span className="muted">{props.emptyLabel}</span>}
        {props.items.map((item) => (
          <button key={item} className="chip" onClick={() => props.onRemove(item)} title={props.deleteLabel}>
            {pillLabel(item)}
            <span>x</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function TodoEditor(props: {
  title: string
  items: TodoItem[]
  value: string
  placeholder: string
  emptyLabel: string
  addLabel: string
  deleteLabel: string
  progressLabel?: string
  onValueChange: (value: string) => void
  onAdd: () => void
  onToggle: (todoId: string, completed: boolean) => void
  onTextChange: (todoId: string, text: string) => void
  onRemove: (todoId: string) => void
}) {
  return (
    <div className="settings-section todo-section">
      <div className="todo-head">
        <div className="section-title">
          <CheckSquare size={15} />
          {props.title}
        </div>
        {props.progressLabel && <span className="meta">{props.progressLabel}</span>}
      </div>
      <div className="field-row compact todo-add-row">
        <input
          value={props.value}
          onChange={(e) => props.onValueChange(e.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              props.onAdd()
            }
          }}
          placeholder={props.placeholder}
        />
        <button className="ghost-button" onClick={props.onAdd}>
          <Plus size={16} />
          {props.addLabel}
        </button>
      </div>
      <div className="todo-list">
        {props.items.length === 0 && <div className="empty compact-empty">{props.emptyLabel}</div>}
        {props.items.map((todo) => (
          <div key={todo.id} className={`todo-row ${todo.completed ? 'completed' : ''}`}>
            <input
              type="checkbox"
              checked={todo.completed}
              onChange={(event) => props.onToggle(todo.id, event.target.checked)}
              aria-label={todo.text}
            />
            <input
              value={todo.text}
              onChange={(event) => props.onTextChange(todo.id, event.target.value)}
              onBlur={() => {
                if (!todo.text.trim()) props.onRemove(todo.id)
              }}
            />
            <button className="ghost-button small icon-button" onClick={() => props.onRemove(todo.id)} aria-label={props.deleteLabel}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
