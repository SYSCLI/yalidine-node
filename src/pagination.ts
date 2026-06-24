// List endpoints return a slice of the data plus a `has_more` flag and a set of
// links. Page wraps that slice and knows how to fetch the one after it, so
// callers walk results with nextPage() or the paginate() iterator on a resource.

export interface PageLinks {
  self?: string;
  next?: string;
  prev?: string;
}

export interface ListResponse<T> {
  has_more: boolean;
  total_data: number;
  data: T[];
  links?: PageLinks;
}

export class Page<T> {
  readonly data: T[];
  readonly hasMore: boolean;
  /** Total rows across every page, as reported by the API. */
  readonly total: number;
  readonly links: PageLinks;

  constructor(
    response: ListResponse<T>,
    private readonly fetchByLink: (link: string) => Promise<Page<T>>,
  ) {
    this.data = response.data ?? [];
    this.hasMore = response.has_more ?? false;
    this.total = response.total_data ?? this.data.length;
    this.links = response.links ?? {};
  }

  /** The next page, or undefined when this is the last one. */
  async nextPage(): Promise<Page<T> | undefined> {
    if (!this.hasMore || !this.links.next) return undefined;
    return this.fetchByLink(this.links.next);
  }
}
