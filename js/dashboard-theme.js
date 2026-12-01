const STORAGE_KEY = 'tanimtrack-dashboard-theme'
const TOGGLE_SELECTOR = '[data-dashboard-theme-toggle]'

function applyDashboardTheme(theme) {
  const isDark = theme === 'dark'
  document.documentElement.dataset.dashboardTheme = isDark ? 'dark' : 'light'
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light'

  document.querySelectorAll(TOGGLE_SELECTOR).forEach((toggle) => {
    toggle.checked = isDark
    toggle.setAttribute('aria-checked', String(isDark))
  })
}

function storedTheme() {
  return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light'
}

applyDashboardTheme(storedTheme())

document.addEventListener('DOMContentLoaded', () => {
  applyDashboardTheme(storedTheme())
})

document.addEventListener('change', (event) => {
  if (!(event.target instanceof HTMLInputElement) || !event.target.matches(TOGGLE_SELECTOR)) return

  const theme = event.target.checked ? 'dark' : 'light'
  localStorage.setItem(STORAGE_KEY, theme)
  applyDashboardTheme(theme)
})

window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY) applyDashboardTheme(event.newValue === 'dark' ? 'dark' : 'light')
})
