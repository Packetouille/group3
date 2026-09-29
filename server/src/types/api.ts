export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: string;
  message: string;
  details?: ValidationErrorDetail[];
  requestId?: string;
}

export interface ValidationErrorDetail {
  field: string;
  message: string;
  code: string;
}
