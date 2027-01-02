/** A `fetch` double that answers from a queue and records what it was sent. */
export interface RecordedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
  redirect: string | undefined;
}

export type Reply =
  | { status?: number; body?: unknown; text?: string; headers?: Record<string, string> }
  | Error;

const NO_BODY_STATUSES = new Set([204, 205, 304]);

export function fetchDouble(...replies: Reply[]) {
  const requests: RecordedRequest[] = [];
  const queue = [...replies];

  const fetchImpl: typeof fetch = async (input, init) => {
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries((init?.headers ?? {}) as Record<string, string>)) {
      headers[name.toLowerCase()] = value;
    }
    requests.push({
      url: String(input),
      method: init?.method ?? 'GET',
      headers,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      redirect: init?.redirect,
    });
    // The last reply repeats, so a test can queue one answer for many calls.
    const reply = queue.length > 1 ? queue.shift()! : (queue[0] ?? { body: { data: {} } });
    if (reply instanceof Error) throw reply;
    const status = reply.status ?? 200;
    const text = reply.text ?? (reply.body === undefined ? '' : JSON.stringify(reply.body));
    return new Response(NO_BODY_STATUSES.has(status) ? null : text, {
      status,
      headers: reply.headers,
    });
  };

  return {
    fetch: fetchImpl,
    requests,
    last: () => requests[requests.length - 1],
  };
}
