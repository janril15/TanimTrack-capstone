import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const dictionaryPath = new URL('../js/dashboard-i18n.js', import.meta.url)
const dictionarySource = await readFile(dictionaryPath, 'utf8')
const entries = [...dictionarySource.matchAll(
  /^\s*\['((?:\\.|[^'])*)',\s*'((?:\\.|[^'])*)'\],?\s*$/gm,
)].map(([, key, value]) => [
  key.replace(/\\'/g, "'").replace(/\\\\/g, '\\'),
  value.replace(/\\'/g, "'").replace(/\\\\/g, '\\'),
])

assert.ok(entries.length > 0, 'The translation dictionary should contain entries.')
const keys = entries.map(([key]) => key)
assert.equal(new Set(keys).size, keys.length, 'English translation keys must be unique.')
assert.ok(entries.every(([, value]) => value.trim()), 'Filipino translations must not be empty.')

const requiredKeys = [
  'Home',
  'Scan Plant',
  'Plant Health',
  'Growth Stage',
  'Start Live Camera',
  'Pause Analysis',
  'Garden Logs',
  'Watering Guide',
  'Climate Risk Forecaster',
  'TanimTrack AI is thinking…',
  'Retry',
  'No monitoring records yet. Add a plant scan to start tracking growth and health.',
  'Personal Information',
  'Basic Information',
  'Farming Information',
  'Preferences and Notifications',
  'Full Name',
  'Email Address',
  'Phone Number',
  'Profile Picture',
  'Plants Being Grown',
  'Registered Plants',
  'Preferred Language',
  'Daily Weather Notifications',
  'Daily Weather SMS',
  'Change Phone Number',
  'Send Verification Code',
  'Verify and Update Number',
  'Account unavailable',
  'Not available',
  'Unable to load account information.',
]
for (const key of requiredKeys) {
  assert.ok(keys.includes(key), `Missing Filipino translation for "${key}".`)
}

const landingPage = await readFile(new URL('../index.html', import.meta.url), 'utf8')
const profilePage = await readFile(new URL('../profile-setup.html', import.meta.url), 'utf8')
const authScript = await readFile(new URL('../js/app.js', import.meta.url), 'utf8')
const dashboardPage = await readFile(new URL('../TanimTrack Dashboard/index (1).html', import.meta.url), 'utf8')
const phoneApi = await readFile(new URL('../api/profile-phone.php', import.meta.url), 'utf8')
assert.match(landingPage, /class="feature-screen page-two screen"[^>]*data-i18n-ignore/)
assert.match(landingPage, /class="feature-screen page-three screen"[^>]*data-i18n-ignore/)
assert.match(landingPage, /class="feature-screen page-four screen"[^>]*data-i18n-ignore/)
assert.match(profilePage, /<body lang="en" data-i18n-ignore>/)
assert.match(authScript, /setAuthLanguage\(state\.route !== 'reset'\)/)
for (const [triggerId, panelId] of [
  ['personal-information-trigger', 'personal-information-panel'],
  ['notifications-accordion-trigger', 'notifications-accordion-panel'],
  ['language-accordion-trigger', 'language-accordion-panel'],
]) {
  assert.match(dashboardPage, new RegExp(`id="${triggerId}" aria-expanded="false" aria-controls="${panelId}"`))
  assert.match(dashboardPage, new RegExp(`id="${panelId}"[^>]*aria-hidden="true" inert`))
}
assert.match(dashboardPage, /id="edit-profile-basic-heading"/)
assert.match(dashboardPage, /id="edit-profile-farming-heading"/)
assert.match(dashboardPage, /id="profile-edit-button"/)
assert.doesNotMatch(dashboardPage, /profile-information-section|PROFILE INFORMATION/)
for (const fieldId of [
  'profile-info-email',
  'profile-info-phone',
  'profile-info-picture',
  'edit-profile-name',
  'edit-profile-barangay',
  'edit-profile-age',
  'edit-profile-gender',
  'profile-language-select',
  'daily-weather-notifications',
  'daily-weather-sms',
]) {
  assert.equal(dashboardPage.split(`id="${fieldId}"`).length - 1, 1, `Profile field "${fieldId}" must appear once.`)
}
assert.match(phoneApi, /if \(\$account === null\)/)
assert.match(phoneApi, /UPDATE users SET mobile_number = :mobile_number WHERE id = :id/)

console.log(`Checked ${entries.length} unique English-to-Filipino translation entries and profile settings accordions.`)
