// The identity map: a source's name for someone (github:alice-gh, email:alice@example.com, boards:alice/reviewer,
// oidc:<subject>) → a person id from office.yaml. Unmapped names are remembered so the admin page can map them.
import type { OfficeConfig, PersonConfig } from './config.ts';
import type { Store } from './store.ts';
import { agentHandleNamespaces } from './connectors/types.ts';

/** An identity as the map compares it: an oidc subject as it is, any other value in lower case. */
export const identityKey = (ns: string, v: string): string => `${ns}:${ns === 'oidc' ? v : v.toLowerCase()}`;
const keyOf = identityKey;
/** How often a name that nobody has is written down again. */
const NOTED_MS = 3_600_000;

export class IdentityMap {
  readonly people = new Map<string, PersonConfig>();
  private index = new Map<string, string>();
  private foldAgents: boolean;
  private store: Store | null;
  /** The names written down in the last hour: whoever reads the feed asks for the same ones again and again. */
  private noted = new Map<string, number>();

  constructor(cfg: OfficeConfig, store: Store | null = null) {
    this.store = store;
    this.foldAgents = cfg.rules.fold_agents !== false;
    for (const p of cfg.people) {
      this.people.set(p.id, p);
      this.index.set(keyOf('person', p.id), p.id);
      for (const [ns, v] of Object.entries(p.identities || {})) for (const x of Array.isArray(v) ? v : v ? [v] : []) this.index.set(keyOf(ns, String(x)), p.id);
    }
  }

  /** Person id for an identity or a plain person id; null when nobody is mapped (the name is then recorded). */
  resolve(identity: string | null | undefined, source?: string, sample?: string): string | null {
    if (!identity) return null;
    if (this.people.has(identity)) return identity;
    const i = identity.indexOf(':');
    if (i <= 0) return null;
    const ns = identity.slice(0, i), v = identity.slice(i + 1);
    const hit = this.index.get(keyOf(ns, v));
    if (hit) return hit;
    // an agent "owner/name" in a namespace whose connector says so (ConnectorTraits) counts as its owner
    if (agentHandleNamespaces().has(ns) && v.includes('/')) {
      const owner = this.index.get(keyOf(ns, v.split('/')[0]));
      if (owner) return owner;
    }
    if (this.store && source) this.note(this.store, identity, source, sample ?? null);
    return null;
  }
  private note(store: Store, identity: string, source: string, sample: string | null): void {
    const now = Date.now(), last = this.noted.get(identity);
    if (last !== undefined && now - last < NOTED_MS && sample === null) return;
    if (this.noted.size >= 5000) this.noted.clear();
    this.noted.set(identity, now);
    store.sawIdentity(identity, source, sample);
  }
  /** Who an event's points go to: an agent with an owner pays its owner (fold_agents). */
  payee(person: string | null): string | null {
    if (!person) return null;
    const p = this.people.get(person);
    if (p && p.kind === 'agent' && p.owner && this.foldAgents) return p.owner;
    return person;
  }
  /** Players earn, spend and get gifts: humans and agents without an owner, unless player: false. */
  isPlayer(person: string): boolean {
    const p = this.people.get(person);
    if (!p) return false;
    if (p.player != null) return p.player;
    return !(p.kind === 'agent' && p.owner && this.foldAgents);
  }
  players(): string[] { return [...this.people.keys()].filter((id) => this.isPlayer(id)); }
  name(person: string | null | undefined): string {
    if (!person) return 'Someone';
    return this.people.get(person)?.name || person;
  }
  firstName(person: string | null | undefined): string { return this.name(person).split(/\s+/)[0]; }
  /** Every identity a person has, as "ns:value" strings (for the admin page). */
  identitiesOf(person: string): string[] {
    const out: string[] = [];
    for (const [k, v] of this.index) if (v === person && !k.startsWith('person:')) out.push(k);
    return out;
  }
}
