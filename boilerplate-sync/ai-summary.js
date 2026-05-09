const MODELS_ENDPOINT = 'https://models.inference.ai.azure.com/chat/completions';
const DEFAULT_MODEL = 'gpt-4o';
const RETRY_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function wait(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

const SYSTEM_PROMPT = `You are an expert reviewer of Adobe AEM Edge Delivery Services boilerplate updates.
Given the upstream and local versions of a file from a forked EDS site, summarize what the upstream change does in 1-2 short sentences.
Categorize the change as one of: "performance", "security", "bug-fix", "feature", "refactor", "breaking-change", "unknown".
Respond with valid JSON only — no markdown, no code fences. Required shape:
{
  "category": "performance" | "security" | "bug-fix" | "feature" | "refactor" | "breaking-change" | "unknown",
  "summary": "one to two sentences",
  "risk": "low" | "medium" | "high"
}`;

function buildPrompt(filePath, localContent, upstreamContent, commits) {
  const truncate = (text, max = 4000) => (text.length > max ? `${text.slice(0, max)}\n…[truncated]` : text);
  const commitLog = commits.length
    ? commits.map((c) => `- ${c.sha.slice(0, 7)} ${c.message}`).join('\n')
    : '(no commit metadata available)';

  return `## File
${filePath}

## Upstream commits since last sync
${commitLog}

## Local version (your fork)
\`\`\`
${truncate(localContent)}
\`\`\`

## Upstream version (adobe/aem-boilerplate)
\`\`\`
${truncate(upstreamContent)}
\`\`\``;
}

async function summarizeChange({
  filePath,
  localContent,
  upstreamContent,
  commits = [],
  token,
  model = DEFAULT_MODEL,
}) {
  let lastError;

  for (let attempt = 0; attempt <= 3; attempt += 1) {
    const res = await fetch(MODELS_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildPrompt(filePath, localContent, upstreamContent, commits) },
        ],
        temperature: 0.1,
        max_tokens: 512,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const raw = data.choices?.[0]?.message?.content ?? '{}';
      try {
        return JSON.parse(raw);
      } catch {
        return { category: 'unknown', summary: raw.slice(0, 200), risk: 'medium' };
      }
    }

    const text = await res.text().catch(() => '');
    lastError = new Error(`GitHub Models ${res.status}: ${text.slice(0, 200)}`);
    if (!RETRY_STATUSES.has(res.status) || attempt === 3) throw lastError;

    await wait(2000 * 2 ** attempt);
  }

  throw lastError;
}

export { buildPrompt, summarizeChange };
