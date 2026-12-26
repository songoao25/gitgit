// GitHub Search permits at most five boolean operators per query.
export const GITHUB_SEARCH_MAX_USER_TERMS = 6;

export function userSearchQueries(logins, authorLimit) {
  const queries = [];
  const sampled = logins.slice(0, authorLimit);
  for (let i = 0; i < sampled.length; i += GITHUB_SEARCH_MAX_USER_TERMS) {
    queries.push(sampled.slice(i, i + GITHUB_SEARCH_MAX_USER_TERMS)
      .map(login => `user:${login}`).join(" OR "));
  }
  return queries;
}
