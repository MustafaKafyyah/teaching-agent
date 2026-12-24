export class HttpError extends Error {
  status: 400 | 403 | 404 | 409 | 429 | 502 | 503 | 504
  constructor(status: HttpError['status'], message: string) {
    super(message)
    this.status = status
  }
}
