function normalize(text) {
  return text.replace(/\r\n/g, '\n');
}

function isIdentical(local, upstream) {
  if (local == null || upstream == null) return false;
  return normalize(local) === normalize(upstream);
}

function lineStats(local, upstream) {
  const localLines = normalize(local ?? '').split('\n');
  const upstreamLines = normalize(upstream ?? '').split('\n');
  return {
    local_lines: localLines.length,
    upstream_lines: upstreamLines.length,
    delta: upstreamLines.length - localLines.length,
  };
}

function classifyFile({ localContent, upstreamContent }, mode) {
  if (upstreamContent == null) return 'upstream-missing';
  if (localContent == null) return 'local-missing';
  if (isIdentical(localContent, upstreamContent)) return 'in-sync';
  return mode === 'overwrite' ? 'drift-overwrite' : 'drift-review';
}

function previewSnippet(text, maxLines = 12) {
  if (!text) return '(empty)';
  const lines = normalize(text).split('\n').slice(0, maxLines);
  if (normalize(text).split('\n').length > maxLines) lines.push('…');
  return lines.join('\n');
}

export {
  classifyFile,
  isIdentical,
  lineStats,
  normalize,
  previewSnippet,
};
