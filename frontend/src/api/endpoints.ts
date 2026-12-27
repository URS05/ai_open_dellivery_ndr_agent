import { post } from "./client";
import type { ChatData, Detail, NewPerson, Person } from "./types";

export const paths = {
  me: "/api/ops/me",
  cases: "/api/ops/cases",
  case: (id: string) => `/api/ops/cases/${id}`,
  metrics: "/api/ops/metrics",
  analytics: (days: number) => `/api/ops/analytics?days=${days}`,
  health: "/api/ops/health",
  users: "/api/ops/users",
  chat: (token: string) => `/api/chat/${token}`,
};

export const login = (email: string, password: string) =>
  post<{ token: string }>("/api/auth/login", { email, password });

export const caseAction = (id: string, action: string, body?: object) =>
  post<Detail>(`${paths.case(id)}/${action}`, body);

export const addPerson = (person: NewPerson) => post<Person>(paths.users, person);

export const disablePerson = (email: string) =>
  post<Person>(`${paths.users}/${encodeURIComponent(email)}/disable`);

export const chatAction = (token: string, action: "messages" | "language", body: object) =>
  post<ChatData>(`${paths.chat(token)}/${action}`, body);
