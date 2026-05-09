import { ghFetch } from './github-api.js';

async function getLatestCommitSha(owner, repo, branch, token) {
  const data = await ghFetch(`/repos/${owner}/${repo}/branches/${branch}`, token);
  return data.commit.sha;
}

async function getCommitsBetween(owner, repo, baseSha, headSha, token) {
  if (!baseSha || baseSha === headSha) return [];
  try {
    const data = await ghFetch(
      `/repos/${owner}/${repo}/compare/${baseSha}...${headSha}?per_page=50`,
      token,
    );
    return (data.commits ?? []).map((c) => ({
      sha: c.sha,
      message: c.commit.message.split('\n')[0],
      author: c.commit.author.name,
      date: c.commit.author.date,
    }));
  } catch (err) {
    if (err.message.includes('404')) return [];
    throw err;
  }
}

async function getUpstreamFile(owner, repo, branch, path, token) {
  try {
    const data = await ghFetch(
      `/repos/${owner}/${repo}/contents/${encodeURIComponent(path).replaceAll('%2F', '/')}?ref=${encodeURIComponent(branch)}`,
      token,
    );
    if (Array.isArray(data) || !data?.content) return null;
    return Buffer.from(data.content, 'base64').toString('utf8');
  } catch (err) {
    if (err.message.includes('404')) return null;
    throw err;
  }
}

export { getLatestCommitSha, getCommitsBetween, getUpstreamFile };
