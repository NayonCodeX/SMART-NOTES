/* Smart Notes — NCX v1.0
 * Offline-first notes app. Notes are stored in IndexedDB with a
 * localStorage fallback, so the app works fully offline.
 * Features: notes, pin/favourite/archive, search, categories/tags,
 * colours, to-do checklists, reminders, voice notes (MediaRecorder),
 * speech-to-text dictation (Web Speech API), export/import JSON, share,
 * dark/light mode, PWA install.
 */
'use strict';

var DB_NAME = 'ncx-smart-notes';
var STORE = 'notes';
var LS_KEY = 'ncx-smart-notes-v1';

var notes = [];
var editingId = null;
var editorTodos = [];
var editorRecordings = [];
var mediaRecorder = null;
var audioChunks = [];
var deferredInstallPrompt = null;

var $ = function (id) { return document.getElementById(id); };

function uid() {
  return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function toast(msg) {
  var t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(function () { t.classList.add('hidden'); }, 2600);
}

/* ---------- Storage: IndexedDB with localStorage fallback ---------- */
var dbPromise = null;
function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(function (resolve, reject) {
    if (!('indexedDB' in window)) { reject(new Error('no-indexeddb')); return; }
    var req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = function () {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error || new Error('indexeddb-error')); };
  });
  return dbPromise;
}

function lsSave() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(notes)); } catch (e) { /* storage full */ }
}
function lsLoad() {
  try {
    var raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

function saveAll() {
  lsSave();
  openDb().then(function (db) {
    var tx = db.transaction(STORE, 'readwrite');
    var store = tx.objectStore(STORE);
    store.clear();
    notes.forEach(function (n) { store.put(n); });
  }).catch(function () { /* localStorage already saved */ });
}

function loadAll() {
  return openDb().then(function (db) {
    return new Promise(function (resolve) {
      var req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      req.onsuccess = function () { resolve(req.result || []); };
      req.onerror = function () { resolve(lsLoad()); };
    });
  }).catch(function () { return Promise.resolve(lsLoad()); });
}

/* ---------- Rendering ---------- */
function filteredNotes() {
  var q = ($('searchInput').value || '').trim().toLowerCase();
  var cat = $('categoryFilter').value;
  var view = $('viewFilter').value;
  var list = notes.slice().sort(function (a, b) {
    if ((b.pinned ? 1 : 0) !== (a.pinned ? 1 : 0)) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
  return list.filter(function (n) {
    if (view === 'archived' && !n.archived) return false;
    if (view !== 'archived' && n.archived) return false;
    if (view === 'pinned' && !n.pinned) return false;
    if (view === 'favourite' && !n.favourite) return false;
    if (view === 'reminders' && !n.reminderAt) return false;
    if (view === 'voice' && !(n.recordings && n.recordings.length)) return false;
    if (cat && n.category !== cat) return false;
    if (q) {
      var hay = ((n.title || '') + ' ' + (n.body || '') + ' ' + (n.tags || []).join(' ')).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });
}

function render() {
  var grid = $('notesGrid');
  var list = filteredNotes();
  $('emptyState').classList.toggle('hidden', list.length !== 0);
  grid.innerHTML = '';
  list.forEach(function (n) {
    var card = document.createElement('article');
    card.className = 'note';
    card.setAttribute('data-color', n.color || 'default');
    var done = (n.todos || []).filter(function (t) { return t.done; }).length;
    var total = (n.todos || []).length;
    var reminder = n.reminderAt ? '<span>⏰ ' + escapeHtml(new Date(n.reminderAt).toLocaleString()) + '</span>' : '';
    var voice = (n.recordings && n.recordings.length) ? '<span>🎙 ' + n.recordings.length + ' voice</span>' : '';
    card.innerHTML =
      '<h3>' + (n.pinned ? '📌 ' : '') + (n.favourite ? '⭐ ' : '') + escapeHtml(n.title || 'Untitled') + '</h3>' +
      '<p>' + escapeHtml((n.body || '').slice(0, 220)) + '</p>' +
      (total ? '<p class="meta">✅ ' + done + '/' + total + ' done</p>' : '') +
      '<div class="meta"><span>' + escapeHtml(n.category || 'Personal') + '</span>' + reminder + voice +
      (n.tags || []).map(function (t) { return '<span class="tag">#' + escapeHtml(t) + '</span>'; }).join('') + '</div>' +
      '<div class="card-btns">' +
      '<button type="button" data-act="pin">' + (n.pinned ? 'Unpin' : 'Pin') + '</button>' +
      '<button type="button" data-act="fav">' + (n.favourite ? '★ Faved' : '☆ Fav') + '</button>' +
      '<button type="button" data-act="archive">' + (n.archived ? 'Unarchive' : 'Archive') + '</button>' +
      '<button type="button" data-act="del">Delete</button>' +
      '</div>';
    card.addEventListener('click', function (e) {
      var act = e.target && e.target.getAttribute ? e.target.getAttribute('data-act') : null;
      if (act === 'pin') { n.pinned = !n.pinned; n.updatedAt = Date.now(); saveAll(); render(); return; }
      if (act === 'fav') { n.favourite = !n.favourite; n.updatedAt = Date.now(); saveAll(); render(); return; }
      if (act === 'archive') { n.archived = !n.archived; n.updatedAt = Date.now(); saveAll(); render(); return; }
      if (act === 'del') {
        if (confirm('Delete this note? / এই নোটটি মুছে ফেলবেন?')) {
          notes = notes.filter(function (x) { return x.id !== n.id; });
          saveAll(); render(); toast('Note deleted');
        }
        return;
      }
      openEditor(n.id);
    });
    grid.appendChild(card);
  });
}

/* ---------- Editor ---------- */
function renderEditorTodos() {
  var box = $('todoList');
  box.innerHTML = '';
  editorTodos.forEach(function (t, i) {
    var row = document.createElement('div');
    row.className = 'todo-item';
    row.innerHTML =
      '<input type="checkbox"' + (t.done ? ' checked' : '') + ' aria-label="Done">' +
      '<input type="text" value="' + escapeHtml(t.text) + '" aria-label="To-do text">' +
      '<button type="button" aria-label="Remove to-do">✕</button>';
    var cb = row.querySelector('input[type="checkbox"]');
    var tx = row.querySelector('input[type="text"]');
    var rm = row.querySelector('button');
    cb.addEventListener('change', function () { t.done = cb.checked; });
    tx.addEventListener('input', function () { t.text = tx.value; });
    rm.addEventListener('click', function () { editorTodos.splice(i, 1); renderEditorTodos(); });
    box.appendChild(row);
  });
}

function renderRecordings() {
  var box = $('recordings');
  box.innerHTML = '';
  editorRecordings.forEach(function (r, i) {
    var wrap = document.createElement('div');
    var audio = document.createElement('audio');
    audio.controls = true;
    audio.src = r.dataUrl;
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn small';
    del.textContent = 'Delete recording';
    del.addEventListener('click', function () { editorRecordings.splice(i, 1); renderRecordings(); });
    wrap.appendChild(audio);
    wrap.appendChild(del);
    box.appendChild(wrap);
  });
}

function openEditor(id) {
  var n = id ? notes.find(function (x) { return x.id === id; }) : null;
  editingId = id || null;
  editorTodos = n ? (n.todos || []).map(function (t) { return { text: t.text, done: !!t.done }; }) : [];
  editorRecordings = n ? (n.recordings || []).slice() : [];
  $('editorTitle').textContent = n ? 'Edit Note / নোট সম্পাদনা' : 'New Note / নতুন নোট';
  $('noteTitle').value = n ? (n.title || '') : '';
  $('noteBody').value = n ? (n.body || '') : '';
  $('noteCategory').value = n ? (n.category || 'Personal') : 'Personal';
  $('noteColor').value = n ? (n.color || 'default') : 'default';
  $('noteTags').value = n ? (n.tags || []).join(', ') : '';
  $('noteReminder').value = n && n.reminderAt ? toLocalInput(new Date(n.reminderAt)) : '';
  $('deleteBtn').style.display = n ? '' : 'none';
  renderEditorTodos();
  renderRecordings();
  $('editorModal').classList.remove('hidden');
  $('noteTitle').focus();
}

function toLocalInput(d) {
  var pad = function (v) { return String(v).padStart(2, '0'); };
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function closeEditor() {
  $('editorModal').classList.add('hidden');
  stopRecording();
  editingId = null;
}

function saveEditor() {
  var title = $('noteTitle').value.trim();
  var body = $('noteBody').value.trim();
  if (!title && !body && editorTodos.length === 0) { toast('Write something first / আগে কিছু লিখুন'); return; }
  var reminderVal = $('noteReminder').value;
  var note = {
    id: editingId || uid(),
    title: title || 'Untitled',
    body: body,
    category: $('noteCategory').value,
    color: $('noteColor').value,
    tags: $('noteTags').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
    todos: editorTodos.filter(function (t) { return t.text.trim(); }),
    recordings: editorRecordings,
    reminderAt: reminderVal ? new Date(reminderVal).getTime() : null,
    pinned: false, favourite: false, archived: false,
    createdAt: Date.now(), updatedAt: Date.now()
  };
  var existing = editingId ? notes.find(function (x) { return x.id === editingId; }) : null;
  if (existing) {
    note.pinned = existing.pinned; note.favourite = existing.favourite;
    note.archived = existing.archived; note.createdAt = existing.createdAt;
    notes = notes.map(function (x) { return x.id === editingId ? note : x; });
  } else {
    notes.unshift(note);
  }
  saveAll();
  closeEditor();
  render();
  toast('Note saved / নোট সংরক্ষিত হয়েছে');
  if (note.reminderAt) { maybeAskNotification(); }
}

/* ---------- Voice recording & dictation ---------- */
function voiceSupportText() {
  var rec = !!(navigator.mediaDevices && window.MediaRecorder);
  var sr = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  var msg = rec ? 'Recording: supported on this device.' : 'Recording: NOT supported in this browser — try Chrome on Android.';
  msg += sr ? ' Dictation: supported.' : ' Dictation: NOT supported in this browser — try Chrome.';
  $('voiceSupport').textContent = msg;
}

function startRecording() {
  if (!(navigator.mediaDevices && window.MediaRecorder)) {
    toast('Voice recording is not supported in this browser');
    return;
  }
  navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = function (e) { if (e.data.size) audioChunks.push(e.data); };
    mediaRecorder.onstop = function () {
      stream.getTracks().forEach(function (t) { t.stop(); });
      var blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      var reader = new FileReader();
      reader.onloadend = function () {
        editorRecordings.push({ dataUrl: reader.result, createdAt: Date.now() });
        renderRecordings();
        toast('Voice note recorded');
      };
      reader.readAsDataURL(blob);
    };
    mediaRecorder.start();
    $('recBtn').disabled = true;
    $('stopRecBtn').disabled = false;
    toast('Recording… / রেকর্ড হচ্ছে…');
  }).catch(function () { toast('Microphone permission denied'); });
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') { mediaRecorder.stop(); }
  $('recBtn').disabled = false;
  $('stopRecBtn').disabled = true;
}

function dictate() {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('Dictation is not supported in this browser — try Chrome'); return; }
  var rec = new SR();
  rec.lang = 'bn-BD';
  rec.interimResults = false;
  rec.onresult = function (e) {
    var text = e.results[0][0].transcript;
    var body = $('noteBody');
    body.value = (body.value ? body.value + ' ' : '') + text;
    toast('Dictation added');
  };
  rec.onerror = function () { toast('Dictation failed — try again'); };
  try { rec.start(); toast('Listening… / শুনছি…'); } catch (e) { toast('Dictation failed — try again'); }
}

/* ---------- Reminders ---------- */
function maybeAskNotification() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(function () {});
  }
}
function checkReminders() {
  var now = Date.now();
  notes.forEach(function (n) {
    if (n.reminderAt && !n.reminderFired && n.reminderAt <= now) {
      n.reminderFired = true;
      saveAll();
      var msg = '⏰ Reminder: ' + (n.title || 'Note');
      if ('Notification' in window && Notification.permission === 'granted') {
        try { new Notification(msg, { body: (n.body || '').slice(0, 100) }); } catch (e) { toast(msg); }
      } else {
        toast(msg);
      }
    }
  });
}

/* ---------- Export / Import / Share ---------- */
function download(filename, text, type) {
  var blob = new Blob([text], { type: type || 'application/json' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function exportNotes() {
  download('smart-notes-export.json', JSON.stringify(notes, null, 2));
  toast('Exported ' + notes.length + ' notes');
}

function importNotes(file) {
  var reader = new FileReader();
  reader.onload = function () {
    try {
      var data = JSON.parse(reader.result);
      if (!Array.isArray(data)) throw new Error('not an array');
      var added = 0;
      data.forEach(function (item) {
        if (item && (item.title || item.body)) {
          item.id = uid();
          item.createdAt = item.createdAt || Date.now();
          item.updatedAt = Date.now();
          notes.unshift(item);
          added++;
        }
      });
      saveAll(); render();
      toast('Imported ' + added + ' notes');
    } catch (e) { toast('Import failed — invalid JSON file'); }
  };
  reader.readAsText(file);
}

function shareCurrentNote() {
  var title = $('noteTitle').value.trim() || 'Smart Note';
  var text = title + '\n' + $('noteBody').value;
  if (navigator.share) {
    navigator.share({ title: title, text: text }).catch(function () {});
  } else if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(function () { toast('Note copied to clipboard'); });
  } else {
    toast('Sharing is not supported in this browser');
  }
}

/* ---------- Theme & PWA ---------- */
function applyTheme() {
  var saved = localStorage.getItem('ncx-theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  $('themeBtn').textContent = saved === 'dark' ? '☀️' : '🌙';
}

function toggleTheme() {
  var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  localStorage.setItem('ncx-theme', cur);
  applyTheme();
}

function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* offline still works via storage */ });
  }
}

/* ---------- Init ---------- */
document.addEventListener('DOMContentLoaded', function () {
  applyTheme();
  voiceSupportText();
  registerSW();
  loadAll().then(function (loaded) {
    notes = loaded || [];
    render();
  });
  setInterval(checkReminders, 30000);
  checkReminders();

  $('themeBtn').addEventListener('click', toggleTheme);
  $('newNoteBtn').addEventListener('click', function () { openEditor(null); });
  $('fab').addEventListener('click', function () { openEditor(null); });
  $('closeEditorBtn').addEventListener('click', closeEditor);
  $('editorForm').addEventListener('submit', function (e) { e.preventDefault(); saveEditor(); });
  $('deleteBtn').addEventListener('click', function () {
    if (editingId && confirm('Delete this note?')) {
      notes = notes.filter(function (x) { return x.id !== editingId; });
      saveAll(); closeEditor(); render(); toast('Note deleted');
    }
  });
  $('shareBtn').addEventListener('click', shareCurrentNote);
  $('searchInput').addEventListener('input', render);
  $('categoryFilter').addEventListener('change', render);
  $('viewFilter').addEventListener('change', render);
  $('exportBtn').addEventListener('click', exportNotes);
  $('importBtn').addEventListener('click', function () { $('importFile').click(); });
  $('importFile').addEventListener('change', function (e) {
    if (e.target.files && e.target.files[0]) importNotes(e.target.files[0]);
    e.target.value = '';
  });
  $('addTodoBtn').addEventListener('click', function () {
    var v = $('todoInput').value.trim();
    if (v) { editorTodos.push({ text: v, done: false }); $('todoInput').value = ''; renderEditorTodos(); }
  });
  $('todoInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); $('addTodoBtn').click(); }
  });
  $('recBtn').addEventListener('click', startRecording);
  $('stopRecBtn').addEventListener('click', stopRecording);
  $('dictateBtn').addEventListener('click', dictate);
  $('editorModal').addEventListener('click', function (e) {
    if (e.target === $('editorModal')) closeEditor();
  });

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredInstallPrompt = e;
    $('installBtn').classList.remove('hidden');
  });
  $('installBtn').addEventListener('click', function () {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then(function () { deferredInstallPrompt = null; });
  });
});
