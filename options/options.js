// DOM Elements
const elements = {
  syncEnabled: document.getElementById('syncEnabled'),
  syncWarning: document.getElementById('syncWarning'),
  defaultScope: document.getElementById('defaultScope'),
  status: document.getElementById('status')
};

/**
 * Initialize options page
 */
async function init() {
  try {
    const settings = await Storage.getSettings();

    elements.syncEnabled.checked = settings.syncEnabled || false;
    elements.defaultScope.value = settings.defaultScope || 'domain';
    elements.syncWarning.hidden = !settings.syncEnabled;

    setupEventListeners();
  } catch (error) {
    console.error('Failed to load settings:', error);
    showStatus('Failed to load settings', true);
  }
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  elements.syncEnabled.addEventListener('change', handleSyncChange);
  elements.defaultScope.addEventListener('change', handleDefaultScopeChange);
}

/**
 * Handle sync toggle change
 */
async function handleSyncChange() {
  const syncEnabled = elements.syncEnabled.checked;

  elements.syncWarning.hidden = !syncEnabled;
  showStatus('Migrating data...');

  try {
    await Storage.migrateData(syncEnabled);
    showStatus(
      syncEnabled
        ? 'Notes will now sync across devices'
        : 'Notes are stored locally only'
    );
  } catch (error) {
    console.error('Migration failed:', error);
    elements.syncEnabled.checked = !syncEnabled;
    elements.syncWarning.hidden = syncEnabled;
    showStatus('Migration failed. Please try again.', true);
  }
}

/**
 * Handle default scope change
 */
async function handleDefaultScopeChange() {
  try {
    const settings = await Storage.getSettings();
    settings.defaultScope = elements.defaultScope.value;
    await Storage.saveSettings(settings);
    showStatus('Saved');
  } catch (error) {
    console.error('Failed to save settings:', error);
    showStatus('Failed to save', true);
  }
}

/**
 * Show status message
 * @param {string} message
 * @param {boolean} isError
 */
function showStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.className = `status ${isError ? 'error' : 'success'}`;

  if (!isError) {
    setTimeout(() => {
      elements.status.textContent = '';
      elements.status.className = 'status';
    }, 3000);
  }
}

// Initialize
init();
