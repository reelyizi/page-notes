// State
let currentWindowId = null;
let currentTabUrl = null;
let currentDomain = null;
let currentScope = 'domain';
let currentNotes = [];
let selectedNoteId = null;
let saveTimeout = null;

// DOM Elements
const elements = {
  siteName: document.getElementById('siteName'),
  scopeSelector: document.getElementById('scopeSelector'),
  newNoteBtn: document.getElementById('newNoteBtn'),
  notesList: document.getElementById('notesList'),
  emptyState: document.getElementById('emptyState'),
  createFirstNote: document.getElementById('createFirstNote'),
  resizer: document.getElementById('resizer'),
  noteEditor: document.getElementById('noteEditor'),
  editorPlaceholder: document.getElementById('editorPlaceholder'),
  editorContent: document.getElementById('editorContent'),
  noteTitle: document.getElementById('noteTitle'),
  noteContent: document.getElementById('noteContent'),
  deleteNoteBtn: document.getElementById('deleteNoteBtn'),
  saveStatus: document.getElementById('saveStatus')
};

/**
 * Initialize the sidebar
 */
async function init() {
  try {
    // Get current window ID
    const windowInfo = await browser.windows.getCurrent();
    currentWindowId = windowInfo.id;

    // Load settings
    const settings = await Storage.getSettings();
    currentScope = settings.defaultScope || 'domain';
    elements.scopeSelector.value = currentScope;

    // Load saved panel width
    await loadPanelWidth();

    // Load current tab
    await loadCurrentTab();

    // Set up event listeners
    setupEventListeners();

    // Listen for tab changes
    browser.tabs.onActivated.addListener(handleTabActivated);
    browser.tabs.onUpdated.addListener(handleTabUpdated);
  } catch (error) {
    console.error('Failed to initialize sidebar:', error);
    elements.siteName.textContent = 'Error loading';
  }
}

/**
 * Load the current active tab's information
 */
async function loadCurrentTab() {
  try {
    const tabs = await browser.tabs.query({
      windowId: currentWindowId,
      active: true
    });

    if (tabs.length === 0) return;

    const tab = tabs[0];

    // Handle special URLs
    if (!tab.url || tab.url.startsWith('about:') || tab.url.startsWith('moz-extension:')) {
      currentTabUrl = null;
      currentDomain = null;
      elements.siteName.textContent = 'Not available';
      currentNotes = [];
      renderNotesList();
      showEditorPlaceholder();
      return;
    }

    currentTabUrl = normalizeUrl(tab.url);
    currentDomain = getDomain(tab.url);

    // Update UI
    elements.siteName.textContent = currentDomain || 'Unknown Site';

    // Load notes for current scope
    await loadNotes();
  } catch (error) {
    console.error('Failed to load current tab:', error);
  }
}

/**
 * Load notes based on current scope and URL/domain
 */
async function loadNotes() {
  const key = currentScope === 'domain' ? currentDomain : currentTabUrl;

  if (!key) {
    currentNotes = [];
    renderNotesList();
    showEditorPlaceholder();
    return;
  }

  try {
    currentNotes = await Storage.getNotes(currentScope, key);
    selectedNoteId = null;

    renderNotesList();
    showEditorPlaceholder();
  } catch (error) {
    console.error('Failed to load notes:', error);
    currentNotes = [];
    renderNotesList();
  }
}

/**
 * Render the notes list
 */
function renderNotesList() {
  // Clear existing notes (except empty state)
  const existingItems = elements.notesList.querySelectorAll('.note-item');
  existingItems.forEach(item => item.remove());

  if (currentNotes.length === 0) {
    elements.emptyState.hidden = false;
    return;
  }

  elements.emptyState.hidden = true;

  // Sort by updatedAt (most recent first)
  const sortedNotes = [...currentNotes].sort((a, b) => b.updatedAt - a.updatedAt);

  sortedNotes.forEach(note => {
    const item = document.createElement('div');
    item.className = 'note-item';
    item.dataset.noteId = note.id;

    if (note.id === selectedNoteId) {
      item.classList.add('selected');
    }

    const titleSpan = document.createElement('span');
    titleSpan.className = 'note-item-title';
    titleSpan.textContent = note.title || 'Untitled Note';

    const dateSpan = document.createElement('span');
    dateSpan.className = 'note-item-date';
    dateSpan.textContent = formatDate(note.updatedAt);

    item.appendChild(titleSpan);
    item.appendChild(dateSpan);

    item.addEventListener('click', () => selectNote(note.id));

    elements.notesList.appendChild(item);
  });
}

/**
 * Select a note and show in editor
 * @param {string} noteId
 */
function selectNote(noteId) {
  selectedNoteId = noteId;
  const note = currentNotes.find(n => n.id === noteId);

  if (!note) return;

  // Update list selection
  document.querySelectorAll('.note-item').forEach(item => {
    item.classList.toggle('selected', item.dataset.noteId === noteId);
  });

  // Show editor
  elements.editorPlaceholder.hidden = true;
  elements.editorContent.hidden = false;

  // Populate fields
  elements.noteTitle.value = note.title;
  elements.noteContent.value = note.content;
  elements.saveStatus.textContent = 'Saved';
  elements.saveStatus.classList.remove('saving');
}

/**
 * Create a new note
 */
async function createNewNote() {
  const key = currentScope === 'domain' ? currentDomain : currentTabUrl;

  if (!key) {
    alert('Cannot create notes on this page.');
    return;
  }

  try {
    const note = await Storage.createNote(currentScope, key, 'Untitled Note', '');
    currentNotes.push(note);

    renderNotesList();
    selectNote(note.id);

    // Focus title for immediate editing
    elements.noteTitle.focus();
    elements.noteTitle.select();
  } catch (error) {
    console.error('Failed to create note:', error);
    alert('Failed to create note. Please try again.');
  }
}

/**
 * Save the current note (debounced)
 */
function saveCurrentNote() {
  if (!selectedNoteId) return;

  elements.saveStatus.textContent = 'Saving...';
  elements.saveStatus.classList.add('saving');

  // Debounce saves
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(async () => {
    try {
      const key = currentScope === 'domain' ? currentDomain : currentTabUrl;

      await Storage.updateNote(currentScope, key, selectedNoteId, {
        title: elements.noteTitle.value || 'Untitled Note',
        content: elements.noteContent.value
      });

      // Update local cache
      const noteIndex = currentNotes.findIndex(n => n.id === selectedNoteId);
      if (noteIndex !== -1) {
        currentNotes[noteIndex].title = elements.noteTitle.value || 'Untitled Note';
        currentNotes[noteIndex].content = elements.noteContent.value;
        currentNotes[noteIndex].updatedAt = Date.now();
      }

      renderNotesList();
      elements.saveStatus.textContent = 'Saved';
      elements.saveStatus.classList.remove('saving');
    } catch (error) {
      console.error('Failed to save note:', error);
      elements.saveStatus.textContent = 'Error saving';
      elements.saveStatus.classList.remove('saving');
    }
  }, 500);
}

/**
 * Delete the current note
 */
async function deleteCurrentNote() {
  if (!selectedNoteId) return;

  const confirmed = confirm('Are you sure you want to delete this note?');
  if (!confirmed) return;

  try {
    const key = currentScope === 'domain' ? currentDomain : currentTabUrl;
    await Storage.deleteNote(currentScope, key, selectedNoteId);

    // Update local cache
    currentNotes = currentNotes.filter(n => n.id !== selectedNoteId);
    selectedNoteId = null;

    renderNotesList();
    showEditorPlaceholder();
  } catch (error) {
    console.error('Failed to delete note:', error);
    alert('Failed to delete note. Please try again.');
  }
}

/**
 * Show the editor placeholder
 */
function showEditorPlaceholder() {
  elements.editorPlaceholder.hidden = false;
  elements.editorContent.hidden = true;
  elements.noteTitle.value = '';
  elements.noteContent.value = '';
}

/**
 * Handle scope change (domain <-> URL)
 */
async function handleScopeChange() {
  currentScope = elements.scopeSelector.value;
  await loadNotes();
}

/**
 * Handle tab activation
 */
async function handleTabActivated(activeInfo) {
  if (activeInfo.windowId !== currentWindowId) return;
  await loadCurrentTab();
}

/**
 * Handle tab updates (URL change)
 */
async function handleTabUpdated(tabId, changeInfo, tab) {
  if (tab.windowId !== currentWindowId || !tab.active) return;
  if (changeInfo.url) {
    await loadCurrentTab();
  }
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  elements.scopeSelector.addEventListener('change', handleScopeChange);
  elements.newNoteBtn.addEventListener('click', createNewNote);
  elements.createFirstNote.addEventListener('click', createNewNote);
  elements.deleteNoteBtn.addEventListener('click', deleteCurrentNote);

  // Auto-save on input
  elements.noteTitle.addEventListener('input', saveCurrentNote);
  elements.noteContent.addEventListener('input', saveCurrentNote);

  // Set up resizer
  setupResizer();
}

/**
 * Set up the resizable divider
 */
function setupResizer() {
  let isResizing = false;
  let startX = 0;
  let startWidth = 0;

  elements.resizer.addEventListener('mousedown', (e) => {
    isResizing = true;
    startX = e.clientX;
    startWidth = elements.notesList.offsetWidth;
    elements.resizer.classList.add('dragging');
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isResizing) return;

    const diff = e.clientX - startX;
    const newWidth = Math.min(Math.max(startWidth + diff, 80), 250);
    elements.notesList.style.width = newWidth + 'px';
  });

  document.addEventListener('mouseup', () => {
    if (!isResizing) return;
    isResizing = false;
    elements.resizer.classList.remove('dragging');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';

    // Save the new width
    const currentWidth = elements.notesList.offsetWidth;
    browser.storage.local.set({ notesListWidth: currentWidth });
  });
}

/**
 * Load saved panel width
 */
async function loadPanelWidth() {
  try {
    const { notesListWidth } = await browser.storage.local.get('notesListWidth');
    if (notesListWidth) {
      elements.notesList.style.width = notesListWidth + 'px';
    }
  } catch (error) {
    console.error('Failed to load panel width:', error);
  }
}

// Initialize when DOM is ready
init();
