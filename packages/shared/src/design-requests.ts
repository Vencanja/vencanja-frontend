export const DESIGN_REQUEST_STYLES = ['romantic', 'modern', 'boho', 'editorial', 'illustration'] as const;
export const DESIGN_REQUEST_BUDGETS = ['upTo50', 'from50to100', 'from100to200', 'over200'] as const;
export const DESIGN_REQUEST_STATUSES = ['received', 'in_progress', 'review', 'done'] as const;

export type DesignRequestStatus = (typeof DESIGN_REQUEST_STATUSES)[number];

export const isDesignRequestStatus = (value: unknown): value is DesignRequestStatus =>
  typeof value === 'string' && (DESIGN_REQUEST_STATUSES as readonly string[]).includes(value);
