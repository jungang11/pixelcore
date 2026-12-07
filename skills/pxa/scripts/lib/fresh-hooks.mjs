// Module resolve hook (node:module register): a module imported with `?pxa-fresh=<n>` passes the same query to its
// relative imports, so a custom module and every helper it imports are evaluated again as one fresh instance.
// pxa renders each custom-module asset twice on fresh instances; load-time randomness or state then shows up as a
// failing `deterministic` gate (05 §4.5).
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  const parent = context.parentURL;
  if (!parent || !r.url.startsWith('file:') || !(specifier.startsWith('./') || specifier.startsWith('../'))) return r;
  const tag = new URL(parent).searchParams.get('pxa-fresh');
  if (tag === null) return r;
  const u = new URL(r.url);
  u.searchParams.set('pxa-fresh', tag);
  return { ...r, url: u.href };
}
