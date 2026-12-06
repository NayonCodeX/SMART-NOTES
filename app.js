/* Smart Notes v1.1.0
 * Offline-first notes app. Notes are stored in IndexedDB with a
 * localStorage fallback, so the app works fully offline.
 * Features: notes, pin/favourite/archive, search, categories/tags,
 * colours, to-do checklists, reminders, voice notes (MediaRecorder),
 * speech-to-text dictation (Web Speech API), export/import JSON, share,
 * dark/light mode, PWA install.
 */
'use strict';

var DB_NAME = 'smart-notes';
var STORE = 'notes';
var LS_KEY = 'smart-notes-v1';
var THEME_KEY = 'smart-notes-theme';

var CATEGORIES = ['Personal', 'Work', 'Study', 'Shopping', 'Ideas'];
var COLORS = ['default', 'yellow', 'green', 'blue', 'pink', 'purple'];

/* Normalize any note-shaped object (from storage or import) so a bad
 * field can never break rendering. Returns a clean note or null. */
function normalizeNote(item) {
  if (!item || typeof item !== 'object') return null;
  var tags = item.tags;
  if (!Array.isArray(tags)) tags = typeof tags === 'string' ? tags.split(',') : [];
  tags = tags.map(function (t) { return String(t).trim(); }).filter(Boolean);
  var todos = Array.isArray(item.todos) ? item.todos : [];
  todos = todos.filter(function (t) { return t && typeof t === 'object'; }).map(function (t) {
    return { text: String(t.text || ''), done: !!t.done };
  });
  var recordings = Array.isArray(item.recordings) ? item.recordings : [];
  recordings = recordings.filter(function (r) { return r && typeof r === 'object' && r.dataUrl; });
  var reminderAt = Number(item.reminderAt);
  if (!isFinite(reminderAt)) reminderAt = null;
  var createdAt = Number(item.createdAt);
  if (!isFinite(createdAt)) createdAt = Date.now();
  var updatedAt = Number(item.updatedAt);
  if (!isFinite(updatedAt)) updatedAt = createdAt;
  return {
    id: (typeof item.id === 'string' && item.id) ? item.id : uid(),
    title: String(item.title == null ? '' : item.title),
    body: String(item.body == null ? '' : item.body),
    category: CATEGORIES.indexOf(item.category) !== -1 ? item.category : 'Personal',
    color: COLORS.indexOf(item.color) !== -1 ? item.color : 'default',
    tags: tags,
    todos: todos,
    recordings: recordings,
    reminderAt: reminderAt,
    reminderFired: !!item.reminderFired,
    pinned: !!item.pinned,
    favourite: !!item.favourite,
    archived: !!item.archived,
    createdAt: createdAt,
    updatedAt: updatedAt
  };
}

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
    if (view === 'voice' && !(Array.isArray(n.recordings) && n.recordings.length)) return false;
    if (cat && n.category !== cat) return false;
    if (q) {
      var tags = Array.isArray(n.tags) ? n.tags : [];
      var todosText = (Array.isArray(n.todos) ? n.todos : []).map(function (t) { return t.text || ''; }).join(' ');
      var hay = ((n.title || '') + ' ' + (n.body || '') + ' ' + tags.join(' ') + ' ' + todosText).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });
}

function countWords(text) {
  var t = String(text || '').trim();
  return t === '' ? 0 : t.split(/\s+/).length;
}

function updateStats() {
  var totalWords = 0;
  notes.forEach(function (n) { totalWords += countWords(n.title) + countWords(n.body); });
  var shown = filteredNotes().length;
  var label = notes.length === 1 ? 'note' : 'notes';
  $('statsLine').textContent = notes.length === 0
    ? ''
    : shown + ' of ' + notes.length + ' ' + label + ' • ' + totalWords + ' words';
}

function updateWordCount() {
  var body = $('noteBody').value || '';
  var words = countWords(body);
  $('wordCount').textContent = words === 0 ? '' : words + (words === 1 ? ' word' : ' words') + ' • ' + body.length + ' characters';
}

function render() {
  var grid = $('notesGrid');
  var list = filteredNotes();
  updateStats();
  $('emptyState').classList.toggle('hidden', list.length !== 0);
  grid.innerHTML = '';
  list.forEach(function (n) {
    var card = document.createElement('article');
    card.className = 'note';
    card.setAttribute('data-color', n.color || 'default');
    card.setAttribute('data-pinned', n.pinned ? 'true' : 'false');
    var todos = Array.isArray(n.todos) ? n.todos : [];
    var done = todos.filter(function (t) { return t.done; }).length;
    var total = todos.length;
    var reminder = (isFinite(Number(n.reminderAt)) && n.reminderAt) ? '<span>⏰ ' + escapeHtml(new Date(n.reminderAt).toLocaleString()) + '</span>' : '';
    var voice = (Array.isArray(n.recordings) && n.recordings.length) ? '<span>🎙 ' + n.recordings.length + ' voice</span>' : '';
    var tags = Array.isArray(n.tags) ? n.tags : [];
    card.innerHTML =
      '<h3>' + (n.pinned ? '📌 ' : '') + (n.favourite ? '⭐ ' : '') + escapeHtml(n.title || 'Untitled') + '</h3>' +
      '<p>' + escapeHtml((n.body || '').slice(0, 220)) + '</p>' +
      (total ? '<p class="meta">✅ ' + done + '/' + total + ' done</p>' : '') +
      '<div class="meta"><span>' + escapeHtml(n.category || 'Personal') + '</span>' + reminder + voice +
      (tags || []).map(function (t) { return '<span class="tag">#' + escapeHtml(t) + '</span>'; }).join('') + '</div>' +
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
  editorTodos = n ? (Array.isArray(n.todos) ? n.todos : []).map(function (t) { return { text: t.text, done: !!t.done }; }) : [];
  editorRecordings = n ? (Array.isArray(n.recordings) ? n.recordings : []).slice() : [];
  $('editorTitle').textContent = n ? 'Edit Note / নোট সম্পাদনা' : 'New Note / নতুন নোট';
  $('noteTitle').value = n ? (n.title || '') : '';
  $('noteBody').value = n ? (n.body || '') : '';
  $('noteCategory').value = n && CATEGORIES.indexOf(n.category) !== -1 ? n.category : 'Personal';
  $('noteColor').value = n && COLORS.indexOf(n.color) !== -1 ? n.color : 'default';
  $('noteTags').value = n ? (Array.isArray(n.tags) ? n.tags : []).join(', ') : '';
  $('noteReminder').value = n && n.reminderAt ? toLocalInput(new Date(n.reminderAt)) : '';
  $('deleteBtn').style.display = n ? '' : 'none';
  renderEditorTodos();
  renderRecordings();
  updateWordCount();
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
  var nonEmptyTodos = editorTodos.filter(function (t) { return t.text.trim(); });
  if (!title && !body && nonEmptyTodos.length === 0) { toast('Write something first / আগে কিছু লিখুন'); return; }
  var reminderVal = $('noteReminder').value;
  var note = {
    id: editingId || uid(),
    title: title || 'Untitled',
    body: body,
    category: CATEGORIES.indexOf($('noteCategory').value) !== -1 ? $('noteCategory').value : 'Personal',
    color: COLORS.indexOf($('noteColor').value) !== -1 ? $('noteColor').value : 'default',
    tags: $('noteTags').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
    todos: nonEmptyTodos,
    recordings: editorRecordings,
    reminderAt: reminderVal ? new Date(reminderVal).getTime() : null,
    reminderFired: false,
    pinned: false, favourite: false, archived: false,
    createdAt: Date.now(), updatedAt: Date.now()
  };
  var existing = editingId ? notes.find(function (x) { return x.id === editingId; }) : null;
  if (existing) {
    note.pinned = existing.pinned; note.favourite = existing.favourite;
    note.archived = existing.archived; note.createdAt = existing.createdAt;
    /* Keep reminderFired unless the reminder time actually changed. */
    note.reminderFired = (existing.reminderAt === note.reminderAt) ? !!existing.reminderFired : false;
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
    var mimeType = '';
    if (window.MediaRecorder && typeof MediaRecorder.isTypeSupported === 'function') {
      var candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      for (var i = 0; i < candidates.length; i++) {
        if (MediaRecorder.isTypeSupported(candidates[i])) { mimeType = candidates[i]; break; }
      }
    }
    try {
      mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType: mimeType }) : new MediaRecorder(stream);
    } catch (e) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      toast('Voice recording failed to start on this device');
      return;
    }
    mediaRecorder.ondataavailable = function (e) { if (e.data.size) audioChunks.push(e.data); };
    mediaRecorder.onstop = function () {
      stream.getTracks().forEach(function (t) { t.stop(); });
      if (!audioChunks.length) { toast('Recording was empty — nothing saved'); return; }
      var blob = new Blob(audioChunks, { type: (mediaRecorder && mediaRecorder.mimeType) || 'audio/webm' });
      if (!blob.size) { toast('Recording was empty — nothing saved'); return; }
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
  var triedFallback = false;
  var rec;
  function start(lang) {
    rec = new SR();
    rec.lang = lang;
    rec.interimResults = false;
    rec.onresult = function (e) {
      var text = e.results[0][0].transcript;
      var body = $('noteBody');
      body.value = (body.value ? body.value + ' ' : '') + text;
      toast('Dictation added');
    };
    rec.onerror = function () {
      if (!triedFallback) {
        triedFallback = true;
        try { start('en-US'); return; } catch (e2) { /* fall through to failure toast */ }
      }
      toast('Dictation failed — try again');
    };
    rec.start();
  }
  try { start('bn-BD'); toast('Listening… / শুনছি…'); } catch (e) { toast('Dictation failed — try again'); }
}

/* ---------- Reminders ---------- */
function maybeAskNotification() {
  if ('Notification' in window && Notification.permission === 'default') {
    var p;
    try { p = Notification.requestPermission(); } catch (e) { p = null; }
    if (p && typeof p.catch === 'function') p.catch(function () {});
  }
}
function checkReminders() {
  var now = Date.now();
  var due = [];
  notes.forEach(function (n) {
    if (n.archived) return;
    if (n.reminderAt && !n.reminderFired && n.reminderAt <= now) {
      n.reminderFired = true;
      due.push(n);
    }
  });
  if (!due.length) return;
  saveAll();
  var first = due[0];
  var msg = '⏰ Reminder: ' + (first.title || 'Note') + (due.length > 1 ? ' (+' + (due.length - 1) + ' more)' : '');
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(msg, { body: (first.body || '').slice(0, 100) }); } catch (e) { toast(msg); }
  } else {
    toast(msg);
  }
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
        var hadId = item && typeof item.id === 'string' && !!item.id;
        var hadCreated = item && isFinite(Number(item.createdAt));
        var note = normalizeNote(item);
        if (!note || (!note.title && !note.body)) return;
        /* Dedupe: same id already stored, same title+body+createdAt, or —
         * for files with neither id nor createdAt — same title+body. */
        var dup = notes.some(function (x) {
          if (x.id === note.id) return true;
          if (x.title === note.title && x.body === note.body) {
            if (x.createdAt === note.createdAt) return true;
            if (!hadId && !hadCreated) return true;
          }
          return false;
        });
        if (dup) return;
        notes.push(note); /* append in file order */
        added++;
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
  var saved = localStorage.getItem(THEME_KEY);
  if (!saved) {
    /* No saved choice: follow the system preference. */
    saved = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', saved);
  $('themeBtn').textContent = saved === 'dark' ? '☀️' : '🌙';
  var meta = $('themeColorMeta');
  if (meta) meta.setAttribute('content', saved === 'dark' ? '#17171a' : '#f8f8fa');
}

function toggleTheme() {
  var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, cur);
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
  /* Block note creation until the stored notes have loaded, so a note
   * created early can never be overwritten by the load. */
  $('fab').disabled = true;
  loadAll().then(function (loaded) {
    notes = (loaded || []).map(function (n) { return normalizeNote(n); }).filter(Boolean);
    render();
    $('fab').disabled = false;
    setInterval(checkReminders, 30000);
    checkReminders();
  });

  $('themeBtn').addEventListener('click', toggleTheme);
  $('menuBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    $('menu').classList.toggle('hidden');
  });
  document.addEventListener('click', function (e) {
    var menu = $('menu');
    if (!menu.classList.contains('hidden') && e.target !== menu && !menu.contains(e.target) && e.target !== $('menuBtn')) {
      menu.classList.add('hidden');
    }
  });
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
  $('noteBody').addEventListener('input', updateWordCount);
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
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('editorModal').classList.contains('hidden')) closeEditor();
  });

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredInstallPrompt = e;
    $('installBtn').classList.remove('hidden');
  });
  $('installBtn').addEventListener('click', function () {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then(function () {
      deferredInstallPrompt = null;
      $('installBtn').classList.add('hidden');
    });
  });
  window.addEventListener('appinstalled', function () {
    deferredInstallPrompt = null;
    $('installBtn').classList.add('hidden');
  });
});
