(() => {
  'use strict'

  const endpoint = '/api/plant-care-checklist.php'

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[character])
  }

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
      cache: 'no-store',
      ...options,
    })
    const result = await response.json()
    if (!response.ok || result?.success !== true) {
      throw new Error(result?.message || 'Unable to load or save this care checklist.')
    }
    return result
  }

  function render(container, result) {
    const items = Array.isArray(result.items) ? result.items : []
    const completedCount = items.filter((item) => item.is_completed === true).length
    const progressPercent = items.length ? Math.round((completedCount / items.length) * 100) : 0
    container.dataset.scanId = result.scan_id
    container.dataset.plantId = result.plant_id || ''
    container.dataset.loadedScanId = result.scan_id
    const list = items.length
      ? `<ul class="care-checklist-items">${items.map((item) => {
        const done = item.is_completed === true
        return `<li class="care-checklist-item${done ? ' is-completed' : ''}" data-care-item="${escapeHtml(item.id)}">
          <label class="care-checklist-task"><input type="checkbox" data-care-complete ${done ? 'checked' : ''}><span>${escapeHtml(item.task_text)}</span></label>
          <div class="care-checklist-reminder">
            <label><span>Reminder date and time (optional)</span><input type="datetime-local" data-care-due value="${escapeHtml(item.due_local || '')}" ${done ? 'disabled' : ''}></label>
            <button type="button" class="care-checklist-save" data-care-save ${done ? 'disabled' : ''}>Save reminder</button>
            <span class="care-checklist-task-status" data-care-status>${done ? 'Completed' : (item.due_at ? `Reminder set: ${escapeHtml(item.due_at)}` : 'Pending')}</span>
          </div>
        </li>`
      }).join('')}</ul>`
      : '<p class="care-checklist-empty">This scan did not include specific care recommendations.</p>'
    const progress = items.length
      ? `<div class="care-checklist-progress" role="progressbar" aria-label="Care checklist progress" aria-valuemin="0" aria-valuemax="${items.length}" aria-valuenow="${completedCount}" aria-valuetext="${completedCount} of ${items.length} tasks completed">
          <span data-care-progress-fill style="width: ${progressPercent}%"></span>
        </div>`
      : ''
    container.innerHTML = `<div class="care-checklist-heading"><div><h3>RECOMMENDED PLANT CARE CHECKLIST</h3><p>Suggestions reflect this scan's observations and are not a confirmed diagnosis.</p></div>
        ${items.length ? `<strong class="care-checklist-counter" data-care-counter aria-live="polite">${completedCount}/${items.length} Completed</strong>` : ''}
      </div>${progress}
      <p class="care-checklist-feedback" data-care-feedback role="status" aria-live="polite"></p>${list}`
  }

  function updateProgress(container) {
    const checkboxes = [...container.querySelectorAll('[data-care-complete]')]
    const total = checkboxes.length
    const completed = checkboxes.filter((checkbox) => checkbox.checked).length
    const counter = container.querySelector('[data-care-counter]')
    const progress = container.querySelector('[role="progressbar"]')
    const fill = container.querySelector('[data-care-progress-fill]')
    if (counter) counter.textContent = `${completed}/${total} Completed`
    if (progress) {
      progress.setAttribute('aria-valuenow', String(completed))
      progress.setAttribute('aria-valuetext', `${completed} of ${total} tasks completed`)
    }
    if (fill) fill.style.width = `${total ? Math.round((completed / total) * 100) : 0}%`
  }

  function setFeedback(container, message, isError = false) {
    const feedback = container.querySelector('[data-care-feedback]')
    if (!feedback) return
    feedback.textContent = message
    feedback.dataset.kind = isError ? 'error' : ''
  }

  async function load(container, scanId, { force = false } = {}) {
    if (!container || !scanId) return
    if (!force && container.dataset.loadedScanId === scanId) return
    container.innerHTML = '<p class="care-checklist-empty">Loading care recommendations…</p>'
    try {
      const result = await request(endpoint, {
        method: 'POST',
        body: JSON.stringify({ action: 'ensure', scan_id: scanId }),
      })
      render(container, result)
      bind(container)
    } catch (error) {
      container.innerHTML = `<p class="care-checklist-error" role="alert">${escapeHtml(error.message || 'Unable to load this care checklist.')}</p>`
      delete container.dataset.loadedScanId
    }
  }

  async function loadByTask(container, taskId) {
    if (!container || !taskId) return null
    try {
      const result = await request(`${endpoint}?task_id=${encodeURIComponent(taskId)}`)
      await load(container, result.scan_id, { force: true })
      return result
    } catch (error) {
      container.innerHTML = `<p class="care-checklist-error" role="alert">${escapeHtml(error.message || 'Unable to open this care checklist.')}</p>`
      return null
    }
  }

  function bind(container) {
    if (container.dataset.handlersBound !== 'true') {
      container.dataset.handlersBound = 'true'
      container.addEventListener('change', async (event) => {
        const checkbox = event.target.closest('[data-care-complete]')
        if (!checkbox) return
        const row = checkbox.closest('[data-care-item]')
        const completed = checkbox.checked
        checkbox.disabled = true
        try {
          await request(endpoint, {
            method: 'POST',
            body: JSON.stringify({ action: 'complete', item_id: row.dataset.careItem, completed }),
          })
          row.classList.toggle('is-completed', completed)
          const dueInput = row.querySelector('[data-care-due]')
          const saveButton = row.querySelector('[data-care-save]')
          const status = row.querySelector('[data-care-status]')
          if (dueInput) dueInput.disabled = completed
          if (saveButton) saveButton.disabled = completed
          if (status) {
            status.textContent = completed
              ? 'Completed'
              : (dueInput?.value ? `Reminder set: ${dueInput.value}` : 'Pending')
          }
          checkbox.disabled = false
          updateProgress(container)
          setFeedback(container, 'Checklist task updated.')
        } catch (error) {
          checkbox.checked = !completed
          checkbox.disabled = false
          setFeedback(container, error.message || 'Unable to update this task.', true)
        }
      })
      container.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-care-save]')
        if (!button) return
        const row = button.closest('[data-care-item]')
        const input = row.querySelector('[data-care-due]')
        const previous = input.dataset.savedValue || ''
        button.disabled = true
        try {
          await request(endpoint, {
            method: 'POST',
            body: JSON.stringify({
              action: 'schedule',
              item_id: row.dataset.careItem,
              due_at: input.value || null,
            }),
          })
          await load(container, container.dataset.scanId, { force: true })
        } catch (error) {
          input.value = previous
          button.disabled = false
          setFeedback(container, error.message || 'Unable to save this reminder.', true)
        }
      })
    }
    container.querySelectorAll('[data-care-due]').forEach((input) => { input.dataset.savedValue = input.value })
  }

  window.TanimTrackCareChecklist = { load, loadByTask }
})()
