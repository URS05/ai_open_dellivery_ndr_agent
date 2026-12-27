export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`Request failed with status ${status}`);
  }
}

export const token = {
  read: () => sessionStorage.getItem("desk-token") ?? "",
  save: (value: string) => sessionStorage.setItem("desk-token", value),
};

async function send<T>(path: string, init: RequestInit): Promise<T> {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (path.startsWith("/api/ops")) headers.set("Authorization", `Bearer ${token.read()}`);
  const response = await fetch(path, { ...init, headers });
  if (!response.ok) throw new ApiError(response.status);
  return response.json() as Promise<T>;
}

export const get = <T>(path: string) => send<T>(path, { method: "GET" });

export const post = <T>(path: string, body: object = {}) =>
  send<T>(path, { method: "POST", body: JSON.stringify(body) });
