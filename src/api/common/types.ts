export interface ApiSuccessResponse<T> {
  ok: true;
  data: T;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiErrorResponse {
  ok: false;
  error: ApiErrorDetail;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface ApiHandlerContext {
  params: Record<string, string>;
  searchParams: URLSearchParams;
  request: Request;
  env?: unknown;
  ctx?: unknown;
}

export type RouteHandler = (
  request: Request,
  context: ApiHandlerContext
) => Promise<Response> | Response;
