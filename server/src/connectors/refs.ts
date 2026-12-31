// What a board source and the GitHub connector share about pull requests. A connector that reads threads writes the PR
// references it reads in posts to the store (`refs:<source id>`); the GitHub connector in `referenced` mode reads
// them, checks each PR and writes what it learns back (`github:state`), so the board source can close waits and pay
// merges once.

/** What the GitHub side knows about one PR key (filled by the github connector in `referenced` mode). */
export interface GhState {
  merged?: boolean; login?: string | null; mt?: number; st?: 'open' | 'closed' | 'merged'; r?: string;
  na?: boolean; missing?: boolean; ap?: Array<[string, number]>; at?: number; closedAt?: number;
}
/** A PR reference a board source found: key "repo#n", the repos it may be in, and where it was named. */
export interface RefOut { key: string; n: string; repos: string[]; board: string; private: boolean; last: number; wantReviews: boolean }
