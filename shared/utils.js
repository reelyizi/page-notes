/**
 * Extract domain (hostname) from URL
 * @param {string} url - Full URL
 * @returns {string|null} Domain without protocol, or null if invalid
 */
function getDomain(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch (e) {
    return null;
  }
}

/**
 * Normalize URL for storage (removes fragment, keeps query params)
 * @param {string} url - Full URL
 * @returns {string} Normalized URL
 */
function normalizeUrl(url) {
  try {
    const urlObj = new URL(url);
    urlObj.hash = '';
    return urlObj.href;
  } catch (e) {
    return url;
  }
}

/**
 * Generate storage key for notes
 * @param {string} scope - "domain" or "url"
 * @param {string} value - Domain or URL
 * @returns {string} Storage key
 */
function getStorageKey(scope, value) {
  return `notes:${scope}:${value}`;
}

/**
 * Generate UUID v4
 * @returns {string} UUID
 */
function generateId() {
  return crypto.randomUUID();
}

/**
 * Escape HTML to prevent XSS
 * @param {string} text - Text to escape
 * @returns {string} Escaped HTML
 */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * Format timestamp to relative date string
 * @param {number} timestamp - Unix timestamp in milliseconds
 * @returns {string} Formatted date
 */
function formatDate(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now - date;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffHours === 0) {
      const diffMins = Math.floor(diffMs / (1000 * 60));
      if (diffMins < 1) return 'Just now';
      return `${diffMins}m ago`;
    }
    return `${diffHours}h ago`;
  }
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;

  return date.toLocaleDateString();
}
