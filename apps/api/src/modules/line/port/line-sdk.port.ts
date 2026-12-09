/** The owner's profile as the gateway reads it: phone, e-mail and the rest never leave the session file. */
export interface SdkProfile {
  mid: string;
  displayName: string;
  picturePath?: string | undefined;
}
/** One signed-in LINEJS client. */
export interface SdkClient {
  readonly profile: SdkProfile | undefined;
  /** Asks LINE (one getProfile call): proves the session still works. */
  getProfile(): Promise<SdkProfile>;
  chats(): Promise<{ mid: unknown; name: unknown }[]>;
  /** LINE's reply: the sent message (its `id`, and `to` unless E2EE left it out). */
  sendText(to: string, text: string): Promise<unknown>;
  close(): void;
}
export interface SdkLoginEvents {
  qr(url: string): void;
  pin(pin: string): void;
}
/** LINEJS itself, the edge of the SDK gateway: restore the saved session, sign in by QR, forget the session. */
export abstract class LineSdk {
  /** The client of the saved session, without a network call; null when nothing is saved. */
  abstract restore(): Promise<SdkClient | null>;
  /** QR login. Saves the session only once it succeeds; `signal` stops it and nothing is saved. */
  abstract login(on: SdkLoginEvents, signal: AbortSignal): Promise<SdkClient>;
  abstract forget(): Promise<void>;
}
