/* Anonymous aggregate counters only: event name + count, nothing
   else. No user id, login, repo, IP, UA or timestamp per person is
   stored by us; Cloudflare Analytics Engine aggregates by event.
   Binding AE (dataset gitgit_events) declared in site/wrangler.toml.
   Free tier write quota is far above gitgit traffic; no KV writes. */
export function countEvent(env, event) {
  try {
    env.AE?.writeDataPoint({ indexes: [event], blobs: [event], doubles: [1] });
  } catch { /* stats must never break the action */ }
}
