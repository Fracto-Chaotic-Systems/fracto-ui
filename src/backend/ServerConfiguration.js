/** Drafts remain in memory and preserve literal environment strings. */
export function configuration_change(name, action, value) {
  return action === "set" ? { name, action, value } : { name, action };
}
