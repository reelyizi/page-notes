/**
 * Storage abstraction that handles local/sync preference
 */
const Storage = {
  /**
   * Get the active storage area based on user preference
   * @returns {Promise<browser.storage.StorageArea>}
   */
  async getStorageArea() {
    const { settings } = await browser.storage.local.get('settings');
    if (settings?.syncEnabled) {
      return browser.storage.sync;
    }
    return browser.storage.local;
  },

  /**
   * Get settings (always from local storage)
   * @returns {Promise<Object>}
   */
  async getSettings() {
    const { settings } = await browser.storage.local.get('settings');
    return settings || { syncEnabled: false, defaultScope: 'domain' };
  },

  /**
   * Save settings
   * @param {Object} settings
   */
  async saveSettings(settings) {
    await browser.storage.local.set({ settings });
  },

  /**
   * Get notes for a specific domain or URL
   * @param {string} scope - "domain" or "url"
   * @param {string} key - Domain or URL
   * @returns {Promise<Note[]>}
   */
  async getNotes(scope, key) {
    const storage = await this.getStorageArea();
    const storageKey = getStorageKey(scope, key);
    const result = await storage.get(storageKey);
    return result[storageKey] || [];
  },

  /**
   * Save notes for a specific domain or URL
   * @param {string} scope - "domain" or "url"
   * @param {string} key - Domain or URL
   * @param {Note[]} notes - Array of notes
   */
  async saveNotes(scope, key, notes) {
    const storage = await this.getStorageArea();
    const storageKey = getStorageKey(scope, key);

    await storage.set({ [storageKey]: notes });
    await this.updateIndex(storageKey, notes.length > 0);
  },

  /**
   * Update the note index
   * @param {string} storageKey
   * @param {boolean} hasNotes - Whether there are notes for this key
   */
  async updateIndex(storageKey, hasNotes) {
    const storage = await this.getStorageArea();
    const { noteIndex = [] } = await storage.get('noteIndex');

    const indexSet = new Set(noteIndex);

    if (hasNotes) {
      indexSet.add(storageKey);
    } else {
      indexSet.delete(storageKey);
    }

    await storage.set({ noteIndex: Array.from(indexSet) });
  },

  /**
   * Create a new note
   * @param {string} scope
   * @param {string} key
   * @param {string} title
   * @param {string} content
   * @returns {Promise<Note>}
   */
  async createNote(scope, key, title, content) {
    const notes = await this.getNotes(scope, key);
    const now = Date.now();

    const newNote = {
      id: generateId(),
      title: title || 'Untitled Note',
      content: content || '',
      scope,
      key,
      createdAt: now,
      updatedAt: now
    };

    notes.push(newNote);
    await this.saveNotes(scope, key, notes);

    return newNote;
  },

  /**
   * Update an existing note
   * @param {string} scope
   * @param {string} key
   * @param {string} noteId
   * @param {Object} updates - { title?, content? }
   * @returns {Promise<Note|null>}
   */
  async updateNote(scope, key, noteId, updates) {
    const notes = await this.getNotes(scope, key);
    const noteIndex = notes.findIndex(n => n.id === noteId);

    if (noteIndex === -1) return null;

    notes[noteIndex] = {
      ...notes[noteIndex],
      ...updates,
      updatedAt: Date.now()
    };

    await this.saveNotes(scope, key, notes);
    return notes[noteIndex];
  },

  /**
   * Delete a note
   * @param {string} scope
   * @param {string} key
   * @param {string} noteId
   * @returns {Promise<boolean>}
   */
  async deleteNote(scope, key, noteId) {
    const notes = await this.getNotes(scope, key);
    const filteredNotes = notes.filter(n => n.id !== noteId);

    if (filteredNotes.length === notes.length) return false;

    await this.saveNotes(scope, key, filteredNotes);
    return true;
  },

  /**
   * Migrate data between local and sync storage
   * @param {boolean} toSync - Direction of migration
   */
  async migrateData(toSync) {
    const source = toSync ? browser.storage.local : browser.storage.sync;
    const target = toSync ? browser.storage.sync : browser.storage.local;

    const data = await source.get(null);
    const { settings, ...notesData } = data;

    // Filter out only note-related keys
    const noteKeys = Object.keys(notesData).filter(
      k => k.startsWith('notes:') || k === 'noteIndex'
    );

    const notesToMigrate = {};
    for (const key of noteKeys) {
      notesToMigrate[key] = notesData[key];
    }

    if (Object.keys(notesToMigrate).length > 0) {
      await target.set(notesToMigrate);
    }

    const currentSettings = await this.getSettings();
    await this.saveSettings({ ...currentSettings, syncEnabled: toSync });
  }
};
