/**
 * Host half of dsh-gitgit.
 *
 * Registers gitgit_search: a model-facing search that goes through
 * gitgit.songsong.win's own /api/gh endpoint. That endpoint applies gitgit's
 * server-side search policy (including its political-sensitivity filter), so
 * this plugin neither duplicates nor bypasses that list.
 */

const SEARCH_ENDPOINT = 'https://gitgit.songsong.win/api/gh';
const DEFAULT_LIMIT = 6;
const MAX_LIMIT = 12;
const MAX_QUERY = 200;

/** @param {unknown} args */
function readArgs(args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    throw new Error('gitgit_search expects an object with a query.');
  }
  const input = /** @type {{ query?: unknown, limit?: unknown }} */ (args);
  const query = typeof input.query === 'string' ? input.query.trim() : '';
  if (query.length === 0) throw new Error('query must be a non-empty string.');
  if (query.length > MAX_QUERY) throw new Error('query must be at most ' + MAX_QUERY + ' characters.');
  const limit = input.limit === undefined ? DEFAULT_LIMIT : input.limit;
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new Error('limit must be an integer between 1 and ' + MAX_LIMIT + '.');
  }
  return { query, limit };
}

/** @param {unknown} item */
function toResult(item) {
  const r = item !== null && typeof item === 'object' ? item : {};
  const fullName = typeof r.full_name === 'string' ? r.full_name : '';
  const htmlUrl = typeof r.html_url === 'string' && r.html_url.startsWith('https://github.com/')
    ? r.html_url
    : (fullName ? 'https://github.com/' + fullName : '');
  const description = typeof r.description === 'string'
    ? r.description.replace(/\s+/g, ' ').trim().slice(0, 400)
    : '';
  const stars = typeof r.stargazers_count === 'number' && Number.isFinite(r.stargazers_count)
    ? Math.max(0, Math.trunc(r.stargazers_count))
    : 0;
  const language = typeof r.language === 'string' ? r.language : '';
  const topics = Array.isArray(r.topics)
    ? r.topics.filter((topic) => typeof topic === 'string').slice(0, 8)
    : [];
  const updatedAt = typeof r.pushed_at === 'string' ? r.pushed_at : '';
  return { full_name: fullName, url: htmlUrl, description, stars, language, topics, updated_at: updatedAt };
}

const resultSchema = {
  type: 'object',
  properties: {
    full_name: { type: 'string' },
    url: { type: 'string' },
    description: { type: 'string' },
    stars: { type: 'integer' },
    language: { type: 'string' },
    topics: { type: 'array', items: { type: 'string' } },
    updated_at: { type: 'string' },
  },
  required: ['full_name', 'url', 'description', 'stars', 'language', 'topics', 'updated_at'],
  additionalProperties: false,
};

export const gitgitSearchTool = {
  name: 'gitgit_search',
  description: 'Search GitHub repositories through gitgit (https://gitgit.songsong.win). Use it when the user wants open-source project ideas or similar projects to learn from. Searches go through gitgit\'s server-side endpoint, which applies its search filter; do not use api.github.com directly for this search. Returns repository full_name, url, stars, description, language, topics and updated_at.',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Keywords describing the project to find (at most 200 characters).' },
      limit: { type: 'integer', description: 'Number of repositories to return, 1-12. Defaults to 6.' },
    },
    required: ['query'],
    additionalProperties: false,
  },
  output: {
    schema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        count: { type: 'integer' },
        results: { type: 'array', items: resultSchema },
      },
      required: ['query', 'count', 'results'],
      additionalProperties: false,
    },
    render(args, value) {
      if (value.count === 0) {
        return [{ type: 'text', text: 'gitgit_search: no repositories found for "' + value.query + '". Try different keywords.' }];
      }
      const lines = ['gitgit_search: ' + value.count + ' repositories for "' + value.query + '"'];
      for (let i = 0; i < value.results.length; i++) {
        const r = value.results[i];
        const bits = [String(r.stars) + ' stars'];
        if (r.language) bits.push(r.language);
        lines.push((i + 1) + '. ' + r.full_name + ' — ' + bits.join(' · '));
        if (r.description) lines.push('   ' + r.description);
        lines.push('   ' + r.url);
      }
      return [{ type: 'text', text: lines.join('\n') }];
    },
  },
  timeoutMs: 20000,
  async execute(args, exec) {
    const { query, limit } = readArgs(args);
    const q = query + ' in:name,description,topics';
    const path = '/search/repositories?q=' + encodeURIComponent(q)
      + '&sort=stars&order=desc&per_page=' + limit;
    const url = SEARCH_ENDPOINT + '?p=' + encodeURIComponent(path);

    const timeout = AbortSignal.timeout(15000);
    const signal = exec && exec.signal ? AbortSignal.any([exec.signal, timeout]) : timeout;
    let response;
    try {
      response = await fetch(url, {
        headers: { accept: 'application/json', 'x-gitgit-fetch': '1' },
        signal,
      });
    } catch (error) {
      if (exec && exec.signal && exec.signal.aborted) throw error;
      throw new Error('gitgit_search could not reach gitgit: ' + (error && error.message ? error.message : 'network error'));
    }
    if (!response.ok) {
      throw new Error('gitgit_search failed: gitgit returned HTTP ' + response.status + '.');
    }
    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error('gitgit_search failed: gitgit returned invalid JSON.');
    }
    const items = data !== null && typeof data === 'object' && Array.isArray(data.items) ? data.items : [];
    const results = items.slice(0, limit).map(toResult);
    return { query, count: results.length, results };
  },
};

/**
 * Host plugin entry.
 * @param {any} ctx
 */
export function apply(ctx) {
  ctx.effect(() => ctx.tools.register(gitgitSearchTool), 'dsh-gitgit: gitgit_search tool');
}

export const inject = ['tools'];
