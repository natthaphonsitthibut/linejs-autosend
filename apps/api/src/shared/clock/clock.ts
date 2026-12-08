/** The current time, injected so tests can set it (never `new Date()` in a rule that depends on time). */
export abstract class Clock {
  abstract now(): Date;
}
export class SystemClock extends Clock {
  now() {
    return new Date();
  }
}
