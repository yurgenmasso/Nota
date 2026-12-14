const noteEl = document.getElementById('note');
const pinBtn = document.getElementById('pinBtn');
const collapseBtn = document.getElementById('collapseBtn');
const collapseIconDown = document.getElementById('collapseIconDown');
const collapseIconUp = document.getElementById('collapseIconUp');
const minimizeBtn = document.getElementById('minimizeBtn');
const maximizeBtn = document.getElementById('maximizeBtn');
const closeBtn = document.getElementById('closeBtn');
const copyBtn = document.getElementById('copyBtn');
const clearBtn = document.getElementById('clearBtn');
const opacityRange = document.getElementById('opacityRange');
const opacityValue = document.getElementById('opacityValue');
const collapsedPreview = document.getElementById('collapsedPreview');

let saveTimer = null;
let clearTimer = null;
let copyTimer = null;
let collapsed = false;

function firstLine(text) {
  const line = (text || '').split(/\r?\n/).map((s) => s.trim()).find((s) => s.length > 0);
  return line || 'Nota vacía';
}

function updateCollapsedPreview() {
  collapsedPreview.textContent = firstLine(noteEl.value);
  collapsedPreview.title = firstLine(noteEl.value);
}

function persistText() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    window.nota.saveText(noteEl.value);
    updateCollapsedPreview();
  }, 150);
  updateCollapsedPreview();
}

function applyState(payload) {
  if (!payload) return;
  if (typeof payload.pinned === 'boolean') {
    pinBtn.classList.toggle('is-active', payload.pinned);
    pinBtn.title = payload.pinned ? 'Siempre encima: activado' : 'Siempre encima: desactivado';
  }
  if (typeof payload.opacity === 'number') {
    const pct = Math.round(payload.opacity * 100);
    opacityRange.value = String(pct);
    opacityValue.textContent = pct + '%';
  }
  if (typeof payload.collapsed === 'boolean') {
    collapsed = payload.collapsed;
    document.body.classList.toggle('collapsed', collapsed);
    collapseIconDown.style.display = collapsed ? 'none' : '';
    collapseIconUp.style.display = collapsed ? '' : 'none';
    collapseBtn.title = collapsed ? 'Expandir' : 'Colapsar';
    updateCollapsedPreview();
  }
}

async function init() {
  try {
    const state = await window.nota.getState();
    if (state) {
      if (typeof state.text === 'string') noteEl.value = state.text;
      applyState(state);
    }
  } catch (_) {
    // Keep defaults if state cannot be loaded.
  }
  updateCollapsedPreview();
}

noteEl.addEventListener('input', persistText);

// Paste plain text only: strip any HTML/styles coming from web pages.
noteEl.addEventListener('paste', (event) => {
  event.preventDefault();
  const data = event.clipboardData || window.clipboardData;
  if (!data) return;
  const text = data.getData('text/plain');
  if (!text) return;
  const start = noteEl.selectionStart || 0;
  const end = noteEl.selectionEnd || 0;
  noteEl.setRangeText(text, start, end, 'end');
  noteEl.dispatchEvent(new Event('input', { bubbles: true }));
});

pinBtn.addEventListener('click', () => {
  window.nota.windowAction('toggle-pin');
});

collapseBtn.addEventListener('click', () => {
  window.nota.windowAction('toggle-collapse');
});

minimizeBtn.addEventListener('click', () => {
  window.nota.windowAction('minimize');
});

maximizeBtn.addEventListener('click', () => {
  window.nota.windowAction('toggle-maximize');
});

closeBtn.addEventListener('click', () => {
  window.nota.windowAction('close');
});

copyBtn.addEventListener('click', async () => {
  const text = noteEl.value;
  try {
    window.nota.copyAll(text);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text).catch(() => {});
    }
  } catch (_) {
    // Main process clipboard is the primary path.
  }
  const original = 'Copiar todo';
  copyBtn.textContent = '¡Copiado!';
  copyBtn.classList.add('is-done');
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copyBtn.textContent = original;
    copyBtn.classList.remove('is-done');
  }, 1400);
});

clearBtn.addEventListener('click', () => {
  if (!clearBtn.classList.contains('is-confirm')) {
    clearBtn.textContent = '¿Seguro?';
    clearBtn.classList.add('is-confirm');
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
      clearBtn.textContent = 'Limpiar';
      clearBtn.classList.remove('is-confirm');
    }, 2600);
    return;
  }
  clearTimeout(clearTimer);
  noteEl.value = '';
  noteEl.dispatchEvent(new Event('input', { bubbles: true }));
  window.nota.saveText('');
  clearBtn.textContent = 'Limpiar';
  clearBtn.classList.remove('is-confirm');
  noteEl.focus();
});

opacityRange.addEventListener('input', () => {
  const pct = Number(opacityRange.value);
  opacityValue.textContent = pct + '%';
  window.nota.saveOpacity(pct / 100);
});

window.nota.onStateChanged(applyState);
window.nota.onMaximizeChanged((isMax) => {
  maximizeBtn.title = isMax ? 'Restaurar' : 'Maximizar / Restaurar';
});

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'w') {
    event.preventDefault();
    window.nota.windowAction('close');
  }
});

init();
