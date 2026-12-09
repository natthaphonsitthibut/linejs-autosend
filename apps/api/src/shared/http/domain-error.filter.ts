import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { DomainError, DomainErrorKind } from '#shared/errors/domain-error.js';

const status: Record<DomainErrorKind, HttpStatus> = {
  bad_request: HttpStatus.BAD_REQUEST,
  unauthorized: HttpStatus.UNAUTHORIZED,
  forbidden: HttpStatus.FORBIDDEN,
  not_found: HttpStatus.NOT_FOUND,
  conflict: HttpStatus.CONFLICT,
  too_many: HttpStatus.TOO_MANY_REQUESTS,
  unavailable: HttpStatus.SERVICE_UNAVAILABLE,
};
/** Framework errors (unknown route, a pipe rejecting a path parameter) get a plain Thai message by status. */
const framework: Partial<Record<number, { code: string; message: string }>> = {
  400: { code: 'BAD_REQUEST', message: 'คำขอไม่ถูกต้อง' },
  404: { code: 'NOT_FOUND', message: 'ไม่พบสิ่งที่ร้องขอ' },
};
/** The part of Express's response the filter uses (keeps express types out of the build). */
interface Reply {
  status(code: number): { json(body: unknown): void };
}
const internal = { code: 'INTERNAL', message: 'ระบบขัดข้อง โปรดลองอีกครั้ง' };

/** The one place errors become HTTP: { error: { code, message } }, never a stack trace or SQL. */
@Catch()
export class DomainErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('Http');
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Reply>();
    if (error instanceof DomainError) {
      res.status(status[error.kind]).json({ error: { code: error.code, message: error.message } });
      return;
    }
    if (error instanceof HttpException && error.getStatus() < 500) {
      const code = error.getStatus();
      res.status(code).json({ error: framework[code] ?? { code: `HTTP_${code}`, message: 'คำขอไม่ถูกต้อง' } });
      return;
    }
    this.log.error(error instanceof Error ? error.name : 'unknown error');
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: internal });
  }
}
