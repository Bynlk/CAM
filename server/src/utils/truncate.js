const MAX_SIZE = 32 * 1024; // 32KB

function truncate(text, maxSize = MAX_SIZE) {
  if (!text) return { text: '', truncated: false };
  if (text.length <= maxSize) return { text, truncated: false };
  return {
    text: text.slice(0, maxSize) + '\n... [truncated]',
    truncated: true,
  };
}

module.exports = { truncate, MAX_SIZE };
