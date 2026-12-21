const graphics = __ICONS__
export const logo = __LOGO_URL__
export const $ = (key, doc = document) => doc.getElementById(key)
export const query = (selector, el = document) => el.querySelector(selector)
export const all = (selector, el = document) => [...el.querySelectorAll(selector)]
export const str = (v = '') =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export const write = (node, value) => {
  if (node && node.textContent !== String(value)) node.textContent = value
}
export function ic(name, size = 19) {
  if (!name) return ''
  if (!Object.hasOwn(graphics, name)) throw Error('Symbol fehlt · ' + name)
  const v = name === 'github' ? 16 : 24
  const attr =
    v === 16
      ? 'fill="currentColor"'
      : 'fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"'
  return `<svg class="ic ic-${name}" width="${size}" height="${size}" viewBox="0 0 ${v} ${v}" ${attr} focusable="false" aria-hidden="true">${graphics[name]}</svg>`
}
export function button(action, label, icon = '', opts = {}) {
  const { key = '', kind = '', extra = '', only = false, size = 19, caption = label, hint = label } = opts
  return `<button type="button" class="btn ${only ? 'icon ' : ''}${kind}" data-action="${str(action)}" ${key !== '' ? 'data-key="' + str(key) + '"' : ''} aria-label="${str(label)}" title="${str(hint)}" ${extra}>${ic(icon, size)}${only ? '' : '<span>' + str(caption) + '</span>'}</button>`
}
export const b = (action, label, icon, opts = {}) => button(action, label, icon, { ...opts, only: true })
export const shortcut = (action, label, icon, key, kind = '') =>
  b(action, label, icon, { kind, hint: label + ' (' + key + ')' })
export const link = (url, caption, icon = 'external-link', only = false) =>
  `<a href="${str(url)}" target="_blank" rel="noopener noreferrer" aria-label="${str(caption)}" title="${str(caption)}" class="btn ${only ? 'icon' : ''}">${ic(icon)}${only ? '' : str(caption)}</a>`
export const repo = 'https://github.com/GodModeAI2025/leselicht'
export const github = () => link(repo, 'Leselicht auf GitHub', 'github', true)
export function field(caption, key, html, note = '') {
  return `<div class="field"><label for="${key}">${str(caption)}</label>${html}${note ? '<p class="note">' + str(note) + '</p>' : ''}</div>`
}
export function option(v, label, chosen) {
  return `<option value="${str(v)}"${chosen ? ' selected' : ''}>${str(label)}</option>`
}
export function range(label, name, value, min, max, step, suffix, extra = '') {
  const ident = 'setting-' + name
  return `<div class="metric"><label for="${ident}">${str(label)}</label><output for="${ident}" id="${ident}-output">${str(value)}${str(suffix)}</output></div><div class="rangebox"><input type="range" id="${ident}" data-suffix="${str(suffix)}" data-setting="${name}" value="${value}" min="${min}" max="${max}" step="${step}" aria-valuetext="${value}${str(suffix)}" ${extra}></div>`
}
export function toggle(label, name, checked, note = '') {
  return `<label class="toggle"><span>${str(label)}${note ? '<small>' + str(note) + '</small>' : ''}</span><input type="checkbox" class="switch" data-setting="${name}" aria-label="${str(label)}" ${checked ? 'checked' : ''}></label>`
}
export function setRange(n, value, label) {
  if (!n) return
  if (Number(n.value) !== value) n.value = value
  const { min, max } = n
  n.style.setProperty('--pos', ((Number(n.value) - Number(min)) / (Number(max) - Number(min))) * 100 + '%')
  if (label && n.getAttribute('aria-valuetext') !== label) n.setAttribute('aria-valuetext', label)
}
export function selectButton(btn, state) {
  if (btn) btn.setAttribute('aria-pressed', String(state))
}
export function rename(btn, name, hint = name) {
  if (!btn) return
  btn.setAttribute('aria-label', name)
  btn.title = hint
}
export const dateLabel = (ms) =>
  new Date(ms).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
let toastId
export function tell(message) {
  const toast = $('toast')
  clearTimeout(toastId)
  if (!message) {
    toast.hidden = true
    return
  }
  write(toast, message)
  toast.hidden = false
  toastId = setTimeout(() => {
    toast.hidden = true
  }, 4400)
}
export function announce(message) {
  write($('ann'), message)
}
export const editing = (target) =>
  Boolean(
    target?.closest('input:not([type=range]):not([type=checkbox]),textarea,select,[contenteditable=true]')
  )
export function focusable(el) {
  return !!el?.isConnected && !el.disabled && el.getClientRects().length > 0
}
export function focus(el) {
  if (focusable(el)) el.focus({ preventScroll: true })
}
export function nextFrame(win = window) {
  return new Promise((yes) => win.requestAnimationFrame(yes))
}
