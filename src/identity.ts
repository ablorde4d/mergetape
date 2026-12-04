export type Identity = { names: string[]; emails: string[]; githubLogins: string[] };

const NOREPLY = /@users\.noreply\.github\.com$/i;

const norm = (s: string) => s.trim().toLowerCase();

/**
 * True when a commit author (or co-author) is this person. An email match always wins.
 * A name alone only counts when there is no real email to go by (empty or GitHub noreply),
 * so two people who share a name are not merged.
 */
export function isMe(id: Identity, name: string, email: string): boolean {
  const e = norm(email);
  if (e && id.emails.some((x) => norm(x) === e)) return true;
  if (e && NOREPLY.test(e)) {
    const login = e.replace(/@.*$/, '').replace(/^\d+\+/, '');
    if (id.githubLogins.some((l) => norm(l) === login)) return true;
  }
  if (e && !NOREPLY.test(e)) return false;
  const n = norm(name);
  return n !== '' && id.names.some((x) => norm(x) === n);
}
