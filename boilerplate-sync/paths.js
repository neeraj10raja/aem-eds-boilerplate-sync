function isRepoRelativePath(filePath) {
  if (typeof filePath !== 'string') return false;
  const trimmed = filePath.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('\\')) return false;
  if (trimmed.includes('\\')) return false;
  if (trimmed.includes('\0')) return false;
  const segments = trimmed.split('/');
  if (segments.some((s) => s === '..' || s === '.')) return false;
  if (/^[A-Za-z]:[\\/]/.test(trimmed)) return false;
  return true;
}

function validatePathList(paths, label) {
  const invalid = (paths ?? []).filter((p) => !isRepoRelativePath(p));
  if (invalid.length > 0) {
    throw new Error(`${label} contains invalid paths (must be repo-relative, no .., no absolute, no backslash): ${invalid.join(', ')}`);
  }
  return paths ?? [];
}

export { isRepoRelativePath, validatePathList };
