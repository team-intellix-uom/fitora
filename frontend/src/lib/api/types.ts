/** UUID string as returned by the backend. */
export type UUID = string;

/** Spring-style page response. CONTRACT: keep in sync with docs/contracts.md. */
export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface PageParams {
  /** zero-based */
  page?: number;
  size?: number;
  /** e.g. "createdAt,desc" */
  sort?: string;
}

/** RFC 7807 ProblemDetail as sent by the backend. */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  code?: string;
  detail?: string;
  instance?: string;
  fieldErrors?: FieldError[];
}

export interface FieldError {
  field: string;
  message: string;
  code?: string;
}
