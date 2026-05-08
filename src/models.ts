export type SessionMode = 'idle' | 'focus' | 'break' | 'paused'
export type AppLanguage = 'ru' | 'en'
export type AppTheme = 'dark' | 'light'

export interface TodoItem {
  id: string
  text: string
  completed: boolean
}

export interface RuleList {
  apps: string[]
  sites: string[]
  blockedSites: string[]
}

export interface Task {
  id: string
  title: string
  focusMinutes: number
  breakCount: number
  breakMinutes: number
  lunchEnabled: boolean
  lunchMinutes: number
  notes: string
  allowApps: string[]
  allowSites: string[]
  blockSites: string[]
  todos: TodoItem[]
  completedCount: number
  focusedSeconds: number
}

export interface TaskTemplate {
  id: string
  title: string
  focusMinutes: number
  breakCount: number
  breakMinutes: number
  lunchEnabled: boolean
  lunchMinutes: number
  notes: string
  allowApps: string[]
  allowSites: string[]
  blockSites: string[]
  todos: TodoItem[]
}

export interface ActivitySnapshot {
  appName: string
  processPath: string
  windowTitle: string
  url?: string | null
  browser?: string | null
  allowed: boolean
  reason?: string | null
  updatedAt: number
}

export interface DistractionEvent {
  id: string
  appName: string
  processPath: string
  windowTitle: string
  url?: string | null
  reason: string
  minimized: boolean
  when: number
}

export interface ActivityEvent {
  id: string
  kind: 'activity' | 'distraction' | 'session'
  title: string
  detail: string
  when: number
}

export interface Stats {
  distractions: number
  completedTasks: number
  focusSeconds: number
  breakSeconds: number
  sessionsStarted: number
}

export interface AppState {
  language: AppLanguage | null
  theme: AppTheme
  onboardingSeen: boolean
  tasks: Task[]
  taskTemplates: TaskTemplate[]
  selectedTaskId: string | null
  globalAllowApps: string[]
  globalAllowSites: string[]
  globalBlockSites: string[]
  minimizeOnDistract: boolean
  distractionDelaySeconds: number
  mode: SessionMode
  pausedFrom: Exclude<SessionMode, 'paused' | 'idle'> | null
  sessionTaskId: string | null
  remainingSeconds: number
  breakRemainingSeconds: number
  sessionTotalFocusSeconds: number
  sessionFocusedSeconds: number
  sessionSegmentSeconds: number
  sessionSegmentsDone: number
  sessionDistractions: number
  sessionFocusSinceBreakSeconds: number
  sessionShortBreaksTaken: number
  sessionLunchTaken: boolean
  sessionBreakKind: 'short' | 'lunch' | 'manual' | null
  sessionExpired: boolean
  breakEndNoticeKind: 'short' | 'lunch' | null
  completedTaskId: string | null
  completedTaskTitle: string | null
  quickBreakMinutes: number
  currentActivity: ActivitySnapshot | null
  history: ActivityEvent[]
  distractions: DistractionEvent[]
  stats: Stats
}

export interface MonitorPolicy {
  focusActive: boolean
  minimizeOnDistract: boolean
  distractionDelaySeconds: number
  activeTaskId: string | null
  activeTaskTitle: string | null
  browserProcesses: string[]
  globalAllowApps: string[]
  globalAllowSites: string[]
  globalBlockSites: string[]
  taskAllowApps: string[]
  taskAllowSites: string[]
  taskBlockSites: string[]
}

export interface ProcessInfo {
  processId: number
  processName: string
  processPath: string
}
