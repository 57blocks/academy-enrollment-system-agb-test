export const PAGE_SIZE = 50;

export const pageCount = (total: number): number => Math.max(1, Math.ceil(total / PAGE_SIZE));

/** The page to show for a requested one: never past the last page (rows may have been removed since the URL was saved). */
export const clampPage = (page: number, total: number): number => Math.min(Math.max(1, page), pageCount(total));
