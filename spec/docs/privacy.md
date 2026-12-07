# Privacy

The office mirrors work from tools where not everyone can see everything (private boards, private repos, DMs).
The rule: **the office never shows a person text they could not read at the source.**

1. **Per-viewer feeds.** The server builds each snapshot and each live update for one viewer.
2. **Restricted items.** Every event, wait, task title and score history line carries the visibility of its
   source. For a viewer without access, the server sends the item with `"redacted": true` and **removes** `text`,
   `full_text`, `summary`, `refs`, `follow_ups`, `links`, `subject.title`, `subject.url` and `subject.ref`. What
   stays: kind, time, people
   involved and points. So the office can still play a merge or a wait, and scores still add up, without leaking
   what it was about.
3. **Access is the source's.** Connectors resolve access from the source (board membership, repo visibility,
   channel membership) or from configuration when the source cannot tell. When in doubt, a connector marks an
   item `restricted`.
4. **Defaults.** Private boards and private repositories are `restricted` by default. An admin can mark a source
   public in `office.yaml`; the server never does that on its own.
5. **No credentials leave the server.** Connector tokens live in environment variables or a secret store. Feeds,
   packs, logs and client builds never contain them.
6. **Logs.** Servers do not log feed bodies, action texts or tokens. Error logs name ids, not content.
