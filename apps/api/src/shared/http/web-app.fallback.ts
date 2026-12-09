/** The parts of an Express request and response the fallback reads (kept small so it can be tested alone). */
interface PageRequest {
  method: string;
  path: string;
  headers: { accept?: string | undefined };
}
interface PageResponse {
  sendFile(file: string, options: { root: string }): void;
}

/**
 * The web app routes its pages in the browser (/rounds, /history, /rounds/1/edit …). A page opened directly or
 * reloaded reaches the server first: answer it with index.html. The API, real files (a path with an extension)
 * and anything that is not a GET for an HTML page go on to the next handler.
 */
export function webAppFallback(webDir: string) {
  return (req: PageRequest, res: PageResponse, next: () => void) => {
    const page =
      (req.method === 'GET' || req.method === 'HEAD') &&
      !/^\/api(\/|$)/.test(req.path) &&
      !/\.[^/]+$/.test(req.path) &&
      (req.headers.accept ?? '').includes('text/html');
    if (page) res.sendFile('index.html', { root: webDir });
    else next();
  };
}
