(() => {
  'use strict'

  const TOTAL_STEPS = 3
  const PROFILE_URL = new URL('api/profile.php', new URL('/', window.location.origin))
  const DASHBOARD_URL = new URL('TanimTrack Dashboard/index (1).html', new URL('/', window.location.origin))
  const LOGIN_URL = new URL('index.html#signin', new URL('/', window.location.origin))
  const BARANGAYS = [
    'Bagbaguin', 'Balasing', 'Buenavista', 'Bulac', 'Camangyanan', 'Catmon',
    'Caypombo', 'Caysio', 'Guyong', 'Lalakhan', 'Mag-asawang Sapa',
    'Mahabang Parang', 'Manggahan', 'Parada', 'Poblacion', 'Pulong Buhangin',
    'San Gabriel', 'San Jose Patag', 'San Vicente', 'Silangan', 'Sta. Clara',
    'Sta. Cruz', 'Tabing Bakod', 'Tumana',
  ]
  const MULTI_OPTIONS = {
    currentGardeningPractices: [
      'Watering', 'Weeding', 'Pruning', 'Fertilizing/composting',
      'Pest and disease management', 'Other',
    ],
    commonPlantProblems: ['Plant diseases', 'Pest problems', 'No known problems', 'Not sure', 'Other'],
    weatherRelatedRisks: [
      'Heavy rain/flooding', 'Dry periods/water shortage', 'Extreme heat',
      'Strong winds/typhoons', 'None experienced', 'Not sure', 'Other',
    ],
  }
  const API_MULTI_KEYS = {
    currentGardeningPractices: 'current_gardening_practices',
    commonPlantProblems: 'common_plant_problems',
    weatherRelatedRisks: 'weather_related_risks',
  }
  const EMPTY_DATA = {
    barangay: '',
    municipality: 'Santa Maria',
    province: 'Bulacan',
    profilePhoto: null,
    currentGardeningPractices: [],
    commonPlantProblems: [],
    weatherRelatedRisks: [],
  }
  const STEP_COPY = [
    ['Set Up Your Profile', 'Set your location to personalize TanimTrack.'],
    ['Gardening Profile', 'Share your current gardening practices and common challenges.'],
    ['Review and Confirm', 'Check your responses before saving them to your profile.'],
  ]

  const content = document.querySelector('#step-content')
  const title = document.querySelector('#profile-title')
  const subtitle = document.querySelector('.profile-subtitle')
  const meta = document.querySelector('#step-meta')
  const progress = document.querySelector('#progress-fill')
  const state = { step: 1, data: { ...EMPTY_DATA }, errors: {}, saveError: '', storageKey: '', saving: false }

  function escapeHtml(value) {
    return String(value).replace(/[&<>'"]/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;',
    })[character])
  }

  function profilePictureUrl(path) {
    if (typeof path !== 'string' || !/^uploads\/profile\/[a-f0-9]{32}\.(?:jpg|png|webp)$/i.test(path)) return ''
    const url = new URL(path, new URL('/', window.location.origin))
    url.searchParams.set('v', Date.now().toString())
    return url.href
  }

  function readDraft(storageKey) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
    } catch (error) {
      console.warn('Unable to read the profile setup draft:', error)
      return {}
    }
  }

  function persistDraft() {
    if (!state.storageKey) return
    try {
      localStorage.setItem(state.storageKey, JSON.stringify({
        ...state.data,
        currentStep: state.step,
      }))
    } catch (error) {
      console.warn('Unable to save the profile setup draft:', error)
    }
  }

  function normalizeData(profile, saved) {
    const serverGarden = profile.gardening_profile && typeof profile.gardening_profile === 'object'
      ? profile.gardening_profile
      : {}
    const data = { ...EMPTY_DATA }

    const savedBarangay = typeof saved.barangay === 'string' ? saved.barangay : profile.barangay
    data.barangay = BARANGAYS.includes(savedBarangay) ? savedBarangay : ''
    data.profilePhoto = profile.profile_picture || null

    for (const [field, options] of Object.entries(MULTI_OPTIONS)) {
      const apiKey = API_MULTI_KEYS[field]
      const draftValue = saved[field]
      const serverValue = serverGarden[apiKey]
      const value = Array.isArray(draftValue) ? draftValue : serverValue
      data[field] = Array.isArray(value) ? value.filter(item => options.includes(item)) : []
    }

    data.municipality = 'Santa Maria'
    data.province = 'Bulacan'
    return data
  }

  function fieldError(field) {
    return state.errors[field] ? `<span class="field-error" id="error-${field}">${escapeHtml(state.errors[field])}</span>` : ''
  }

  function inputField(label, field, options = {}) {
    const type = options.type || 'text'
    const required = options.required ? ' <span class="asterisk">*</span>' : ''
    const attributes = [
      `type="${type}"`,
      `name="${field}"`,
      `data-field="${field}"`,
      `value="${escapeHtml(state.data[field])}"`,
      options.placeholder ? `placeholder="${escapeHtml(options.placeholder)}"` : '',
      options.maxlength ? `maxlength="${options.maxlength}"` : '',
      options.min !== undefined ? `min="${options.min}"` : '',
      options.max !== undefined ? `max="${options.max}"` : '',
      options.step !== undefined ? `step="${options.step}"` : '',
      options.required && !options.readonly ? 'required' : '',
      options.readonly ? 'readonly aria-readonly="true"' : '',
      options.required ? 'aria-required="true"' : '',
      state.errors[field] ? 'aria-invalid="true"' : '',
      state.errors[field] ? `aria-describedby="error-${field}"` : '',
    ].filter(Boolean).join(' ')
    return `<label class="profile-field"><span class="field-label">${label}${required}</span><input class="profile-input${state.errors[field] ? ' has-error' : ''}" ${attributes}>${fieldError(field)}</label>`
  }

  function selectionGroup(label, field, helpText) {
    const selected = state.data[field]
    const buttons = MULTI_OPTIONS[field].map(option => (
      `<button type="button" class="selection-pill${selected.includes(option) ? ' selected' : ''}" data-toggle="${field}" data-value="${escapeHtml(option)}" aria-pressed="${selected.includes(option)}">${escapeHtml(option)}</button>`
    )).join('')
    return `<section class="profile-field selection-section" role="group" aria-label="${escapeHtml(label)}"><span class="field-label">${escapeHtml(label)} <span class="optional-label">(optional; select all that apply)</span></span><p class="field-help">${escapeHtml(helpText)}</p><div class="selection-grid">${buttons}</div></section>`
  }

  function stepActions(backLabel = 'BACK', nextLabel = 'CONTINUE') {
    return `<div class="step-actions"><button type="button" class="back-button" data-action="back">${backLabel}</button><button type="button" class="profile-continue-button" data-action="continue">${nextLabel} <span class="button-arrow" aria-hidden="true">→</span></button></div>`
  }

  function renderAvatar() {
    const pictureUrl = profilePictureUrl(state.data.profilePhoto)
    if (pictureUrl) {
      return `<img src="${escapeHtml(pictureUrl)}" alt="Profile photo preview" class="profile-avatar-image">`
    }
    return '<svg viewBox="0 0 120 120" class="profile-avatar-svg" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="rgba(53,86,62,0.12)" stroke="#2a3f2d" stroke-width="2.5"/><circle cx="60" cy="48" r="18" fill="none" stroke="#2a3f2d" stroke-width="2.6"/><path d="M38 86c4-11 18-18 22-18s18 7 22 18" fill="none" stroke="#2a3f2d" stroke-width="2.6" stroke-linecap="round"/></svg>'
  }

  function renderStepOne() {
    return `<div class="profile-photo-wrap"><button type="button" class="profile-avatar-button" data-action="choose-photo" aria-label="Upload optional profile photo">${renderAvatar()}<span class="profile-camera-badge" aria-hidden="true">▣</span></button><input id="photo-input" type="file" accept="image/jpeg,image/png,image/webp" hidden><div class="profile-upload-text">Upload profile photo <span class="optional-label">(optional)</span></div><div class="profile-upload-hint">JPG, PNG, WebP · Max 5MB</div></div><div class="profile-form"><label class="profile-field"><span class="field-label">Barangay <span class="asterisk">*</span></span><select class="profile-input profile-select${state.errors.barangay ? ' has-error' : ''}" name="barangay" data-field="barangay" required aria-required="true"><option value="">Select your barangay</option>${BARANGAYS.map(barangay => `<option value="${escapeHtml(barangay)}" ${state.data.barangay === barangay ? 'selected' : ''}>${escapeHtml(barangay)}</option>`).join('')}</select>${fieldError('barangay')}</label>${inputField('Municipality', 'municipality', { readonly: true, required: true })}${inputField('Province', 'province', { readonly: true, required: true })}</div>${state.errors.general ? `<p class="form-feedback error" role="alert">${escapeHtml(state.errors.general)}</p>` : ''}<button type="button" class="profile-continue-button" data-action="continue">CONTINUE <span class="button-arrow" aria-hidden="true">→</span></button>`
  }

  function renderStepTwo() {
    return `<div class="profile-step-content step-two-content">${selectionGroup('Current Gardening Practices', 'currentGardeningPractices', 'Select any practices you currently use.')}${selectionGroup('Common Plant Diseases and Pest Problems', 'commonPlantProblems', 'Select any problems you commonly experience.')}${selectionGroup('Weather-Related Risks Experienced', 'weatherRelatedRisks', 'Select any risks you have experienced.')}${stepActions()}</div>`
  }

  function renderStepThree() {
    const location = `Barangay ${state.data.barangay}, Santa Maria, Bulacan`
    const photoUrl = profilePictureUrl(state.data.profilePhoto)
    return `<div class="profile-step-content review-content"><div class="review-card"><div class="review-profile-picture">${photoUrl ? `<img src="${escapeHtml(photoUrl)}" alt="Profile photo">` : '<span aria-label="No profile photo">No photo</span>'}</div><dl class="review-list">${reviewRow('Location', location)}${reviewRow('Current Gardening Practices', state.data.currentGardeningPractices)}${reviewRow('Common Plant Diseases and Pest Problems', state.data.commonPlantProblems)}${reviewRow('Weather-Related Risks Experienced', state.data.weatherRelatedRisks)}</dl></div><div class="review-edit-actions"><button type="button" class="back-button" data-edit-step="1">EDIT LOCATION</button><button type="button" class="back-button" data-edit-step="2">EDIT GARDENING PROFILE</button></div>${state.saveError ? `<p class="form-feedback error" role="alert">${escapeHtml(state.saveError)}</p>` : ''}<div class="step-actions"><button type="button" class="back-button" data-action="back">BACK</button><button type="button" class="profile-continue-button" data-action="finish" ${state.saving ? 'disabled' : ''}>${state.saving ? 'SAVING…' : 'COMPLETE REGISTRATION'}</button></div></div>`
  }

  function displayValue(value) {
    if (Array.isArray(value)) return value.length ? value.join(', ') : 'Not provided'
    if (typeof value !== 'string') return value === null || value === undefined ? 'Not provided' : String(value)
    return value.trim() ? value.trim() : 'Not provided'
  }

  function reviewRow(label, value) {
    return `<div class="review-row"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(displayValue(value))}</dd></div>`
  }

  function render() {
    title.textContent = STEP_COPY[state.step - 1][0]
    subtitle.textContent = STEP_COPY[state.step - 1][1]
    meta.textContent = `Step ${state.step} of ${TOTAL_STEPS}`
    progress.style.width = `${(state.step / TOTAL_STEPS) * 100}%`
    const body = [renderStepOne, renderStepTwo, renderStepThree][state.step - 1]()
    const feedback = state.saveError && state.step !== 3
      ? `<p class="form-feedback error" role="alert">${escapeHtml(state.saveError)}</p>`
      : ''
    content.innerHTML = `${feedback}${body}`
    persistDraft()
    const photoInput = content.querySelector('#photo-input')
    if (photoInput) photoInput.addEventListener('change', handlePhotoChange)
  }

  function validateStepOne() {
    state.errors = {}
    if (!BARANGAYS.includes(state.data.barangay)) state.errors.barangay = 'Select a barangay in Santa Maria.'
    if (state.data.municipality !== 'Santa Maria' || state.data.province !== 'Bulacan') {
      state.errors.general = 'The profile location could not be verified. Please reload and try again.'
    }
    return Object.keys(state.errors).length === 0
  }

  function clearFieldError(field) {
    delete state.errors[field]
    const input = content.querySelector(`[data-field="${field}"]`)
    if (input) {
      input.classList.remove('has-error')
      input.removeAttribute('aria-invalid')
    }
    content.querySelector(`#error-${field}`)?.remove()
    if (field === 'barangay' && state.errors.general) delete state.errors.general
  }

  function handleFieldChange(event) {
    const target = event.target
    const field = target.dataset.field
    if (!field || !Object.prototype.hasOwnProperty.call(state.data, field)) return
    state.data[field] = target.value
    clearFieldError(field)
    state.saveError = ''
    persistDraft()
  }

  function handleSelection(event) {
    const button = event.target.closest('button[data-toggle]')
    if (button) {
      const field = button.dataset.toggle
      const value = button.dataset.value
      if (!MULTI_OPTIONS[field] || !MULTI_OPTIONS[field].includes(value)) return
      const selected = state.data[field]
      state.data[field] = selected.includes(value)
        ? selected.filter(item => item !== value)
        : [...selected, value]
      const isSelected = state.data[field].includes(value)
      button.classList.toggle('selected', isSelected)
      button.setAttribute('aria-pressed', String(isSelected))
      state.saveError = ''
      persistDraft()
      return
    }

    const editButton = event.target.closest('button[data-edit-step]')
    if (editButton) {
      state.step = Number(editButton.dataset.editStep)
      state.errors = {}
      state.saveError = ''
      render()
      return
    }

    const action = event.target.closest('button[data-action]')?.dataset.action
    if (action === 'choose-photo') {
      content.querySelector('#photo-input')?.click()
    } else if (action === 'back') {
      if (state.step > 1) {
        state.step -= 1
        state.errors = {}
        state.saveError = ''
        render()
      } else {
        window.location.assign(new URL('index.html#register', new URL('/', window.location.origin)))
      }
    } else if (action === 'continue') {
      if (state.step === 1 && !validateStepOne()) {
        render()
        return
      }
      if (state.step < TOTAL_STEPS) {
        state.step += 1
        state.errors = {}
        state.saveError = ''
        render()
      }
    } else if (action === 'finish') {
      finishSetup()
    }
  }

  async function handlePhotoChange(event) {
    const input = event.target
    const file = input.files && input.files[0]
    input.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      state.saveError = 'Choose a JPG, PNG, or WebP image no larger than 5MB.'
      render()
      return
    }

    const formData = new FormData()
    formData.append('profile_picture', file)
    try {
      const response = await fetch(PROFILE_URL, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        body: formData,
      })
      const result = await response.json()
      if (response.status === 401) {
        window.location.replace(LOGIN_URL)
        return
      }
      if (!response.ok || !result.success || !profilePictureUrl(result.profile_picture)) {
        throw new Error(result.message || 'Unable to save the profile photo.')
      }
      state.data.profilePhoto = result.profile_picture
      state.saveError = ''
      persistDraft()
      render()
    } catch (error) {
      console.error('Unable to upload the profile photo:', error)
      state.saveError = error.message || 'Unable to upload the profile photo. Please try again.'
      render()
    }
  }

  function toApiGardeningProfile() {
    const profile = {}
    for (const [field, key] of Object.entries(API_MULTI_KEYS)) profile[key] = state.data[field]
    return profile
  }

  async function finishSetup() {
    if (state.saving) return
    state.saving = true
    state.saveError = ''
    render()
    try {
      const response = await fetch(PROFILE_URL, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          barangay: state.data.barangay,
          municipality: 'Santa Maria',
          province: 'Bulacan',
          gardening_profile: toApiGardeningProfile(),
        }),
      })
      const result = await response.json()
      if (response.status === 401) {
        window.location.replace(LOGIN_URL)
        return
      }
      if (!response.ok || !result.success) {
        const firstError = result.errors && Object.values(result.errors).find(Boolean)
        throw new Error(firstError || result.message || 'Unable to save your profile.')
      }
      localStorage.removeItem(state.storageKey)
      window.location.assign(result.login_required ? LOGIN_URL : DASHBOARD_URL)
    } catch (error) {
      console.error('Unable to save the profile:', error)
      state.saveError = error.message || 'Unable to save your profile. Please try again.'
      state.saving = false
      render()
    }
  }

  async function initialize() {
    content.innerHTML = '<p class="form-feedback" role="status">Loading your profile…</p>'
    try {
      const response = await fetch(PROFILE_URL, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      })
      const result = await response.json()
      if (response.status === 401) {
        window.location.replace(LOGIN_URL)
        return
      }
      if (!response.ok || !result.success || !result.profile) {
        throw new Error(result.message || 'Unable to load your profile.')
      }

      state.storageKey = `tanodbukid_profile_setup:${result.profile.id}`
      const draft = readDraft(state.storageKey)
      state.data = normalizeData(result.profile, draft)
      state.step = Number.isInteger(draft.currentStep) && draft.currentStep >= 1 && draft.currentStep <= 4
        ? Math.min(draft.currentStep, TOTAL_STEPS)
        : 1
      render()
    } catch (error) {
      console.error('Unable to load the profile setup:', error)
      content.innerHTML = `<p class="form-feedback error" role="alert">${escapeHtml(error.message || 'Unable to load your profile. Please sign in again.')}</p><a class="profile-continue-button" href="${escapeHtml(LOGIN_URL.href)}">RETURN TO SIGN IN</a>`
    }
  }

  content.addEventListener('input', handleFieldChange)
  content.addEventListener('change', handleFieldChange)
  content.addEventListener('click', handleSelection)
  document.querySelector('[data-profile-back]').addEventListener('click', () => {
    if (state.step > 1) {
      state.step -= 1
      state.errors = {}
      render()
    } else {
      window.location.assign(new URL('index.html#register', new URL('/', window.location.origin)))
    }
  })

  initialize()
})()
