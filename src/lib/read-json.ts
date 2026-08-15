/** Parse a fetch Response as JSON without throwing on empty bodies. */
export async function readResponseJson<T = Record<string, unknown>>(
  res: Response
): Promise<T> {
  const text = await res.text();
  if (!text.trim()) {
    throw new Error(
      res.status === 401
        ? "Please sign in again"
        : `Server returned an empty response (${res.status})`
    );
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Server returned invalid JSON (${res.status})`);
  }
}
