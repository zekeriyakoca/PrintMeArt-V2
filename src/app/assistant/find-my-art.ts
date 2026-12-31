/**
 * "Find my art": the visitor describes a work in their own words and the assistant picks prints from the catalogue.
 * Here is what the assistant is told about the list the visitor is on, and how its answer is read. Nothing here
 * touches the page. Loaded with the chat panel, never with the page.
 */

/** The assistant's key at Assistant.API; its definition is scripts/assistant/definitions/find-my-art.json */
export const FIND_MY_ART = 'find-my-art';

/** As many works as one answer may show: the definition's limit, and half of what the catalogue search takes by id */
export const MAX_FINDS = 12;

/** One work the assistant picked, and why, in the visitor's language */
export interface ArtFind {
  id: number;
  reason: string;
}

/** An existing artwork the visitor means that is not among the prints */
export interface MissingArtwork {
  title: string | null;
  artist: string | null;
  museum: string | null;
}

/** `data` of an answer, read: only what can be shown */
export interface ArtAnswer {
  finds: ArtFind[];
  missing: MissingArtwork | null;
}

/** The list as the visitor has it when a message leaves */
export interface ListState {
  language: string;
  searchTerm?: string;
  /** The names as the visitor reads them */
  category?: string;
  /** Artist, museum or collection the list is narrowed to, with the name of its group */
  filter?: { group: string; name: string };
  /** A paper, frame or other option the list is narrowed to */
  option?: string;
  resultCount?: number;
}

const text = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

/**
 * What of an answer can be shown: product ids that are whole numbers, each once, at most twelve, best first as the
 * assistant gave them; and the artwork it says we do not have, when it names at least a title or an artist
 */
export function readArtAnswer(data: unknown): ArtAnswer {
  const raw = data && typeof data === 'object' ? (data as { items?: unknown; notInCatalogue?: unknown }) : {};
  const finds: ArtFind[] = [];
  for (const item of Array.isArray(raw.items) ? raw.items : []) {
    const { id, reason } = (item && typeof item === 'object' ? item : {}) as { id?: unknown; reason?: unknown };
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0 || finds.some((find) => find.id === id)) continue;
    finds.push({ id, reason: text(reason, 300) ?? '' });
    if (finds.length === MAX_FINDS) break;
  }
  const wanted = (raw.notInCatalogue && typeof raw.notInCatalogue === 'object' ? raw.notInCatalogue : {}) as Record<string, unknown>;
  const missing: MissingArtwork = { title: text(wanted['title'], 200), artist: text(wanted['artist'], 120), museum: text(wanted['museum'], 120) };
  return { finds, missing: missing.title || missing.artist ? missing : null };
}

/** What the request page opens with: 'The Night Watch, Rembrandt van Rijn (Rijksmuseum)' */
export function askedFor(missing: MissingArtwork): string {
  const work = [missing.title, missing.artist].filter(Boolean).join(', ');
  return missing.museum ? `${work} (${missing.museum})` : work;
}

/** The context of a message: the language, and what the list is searched and narrowed by, in words */
export function buildFindContext(list: ListState): Record<string, unknown> {
  return {
    language: list.language,
    where: 'The list of art prints in the shop',
    searchTerm: list.searchTerm?.trim() || null,
    category: list.category ?? null,
    filter: list.filter ? `${list.filter.group}: ${list.filter.name}` : null,
    option: list.option ?? null,
    ...(list.resultCount === undefined ? {} : { printsInThisList: list.resultCount }),
  };
}
