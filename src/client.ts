const LRR_URL = process.env.LRR_URL || "http://localhost:3000";
let LRR_API_KEY = process.env.LRR_API_KEY || "";

export function setApiKey(key: string) {
  LRR_API_KEY = key;
}

function authHeader(): Record<string, string> {
  if (!LRR_API_KEY) return {};
  const encoded = Buffer.from(LRR_API_KEY).toString("base64");
  return { Authorization: `Bearer ${encoded}` };
}

async function request<T = unknown>(
  method: string,
  path: string,
  options?: {
    query?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
    form?: Record<string, string | undefined>;
    raw?: boolean;
  }
): Promise<{ data: T; status: number }> {
  const url = new URL(`${LRR_URL}/api${path}`);
  if (options?.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
  }

  const headers: Record<string, string> = { ...authHeader() };

  let body: BodyInit | undefined;
  if (options?.form) {
    const formData = new URLSearchParams();
    for (const [k, v] of Object.entries(options.form)) {
      if (v !== undefined) formData.set(k, v);
    }
    body = formData.toString();
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  } else if (options?.body !== undefined) {
    body = JSON.stringify(options.body);
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(url.toString(), { method, headers, body });

  if (options?.raw) {
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    const buffer = await res.arrayBuffer();
    return { data: buffer as T, status: res.status };
  }

  const json = await res.json();
  return { data: json as T, status: res.status };
}

// Convenience methods
export const api = {
  get<T = unknown>(path: string, query?: Record<string, string | number | boolean | undefined>) {
    return request<T>("GET", path, { query });
  },
  post<T = unknown>(path: string, opts?: { query?: Record<string, string | number | boolean | undefined>; body?: unknown; form?: Record<string, string | undefined> }) {
    return request<T>("POST", path, opts);
  },
  put<T = unknown>(path: string, opts?: { query?: Record<string, string | number | boolean | undefined>; body?: unknown; form?: Record<string, string | undefined> }) {
    return request<T>("PUT", path, opts);
  },
  del<T = unknown>(path: string, query?: Record<string, string | number | boolean | undefined>) {
    return request<T>("DELETE", path, { query });
  },
  getRaw(path: string) {
    return request<ArrayBuffer>("GET", path, { raw: true });
  },
  async upload<T = unknown>(fileBuffer: Buffer, filename: string, fields?: Record<string, string | undefined>): Promise<{ data: T; status: number }> {
    const url = `${LRR_URL}/api/archives/upload`;
    const headers: Record<string, string> = { ...authHeader() };
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(fileBuffer)], { type: "application/octet-stream" });
    formData.set("file", blob, filename);
    if (fields) {
      for (const [k, v] of Object.entries(fields)) {
        if (v !== undefined) formData.set(k, v);
      }
    }
    const res = await fetch(url, { method: "PUT", headers, body: formData });
    const json = await res.json();
    return { data: json as T, status: res.status };
  },
};

export function getApiKey(): string {
  return LRR_API_KEY;
}

export function getBaseUrl(): string {
  return LRR_URL;
}
