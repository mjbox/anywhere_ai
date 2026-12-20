export function restorePlan(t, host, boot) {
  if (!t.active) return "skip";
  if (!t.persist || host !== t.host || !boot || !t.boot) return "wait";
  if (boot === t.boot) return t.pending ? "pending" : "attach";
  return t.auto ? "new" : "wait";
}
