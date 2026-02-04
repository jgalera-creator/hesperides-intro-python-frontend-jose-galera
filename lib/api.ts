const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function apiGet<T>(path: string): Promise<T> {
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const res = await fetch(url, { cache: "no-store" });

  const text = await res.text();

  if (!res.ok) {
    console.error("apiGet failed", { url, status: res.status, text });
    throw new Error(`apiGet ${res.status}: ${text.slice(0, 300)}`);
  }

  if (!text) {
    throw new Error(`apiGet empty body for ${url}`);
  }

  return JSON.parse(text) as T;
}
