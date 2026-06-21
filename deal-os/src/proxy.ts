// S1-TE-001 (Ф2) — proxy (Next 16 преемник middleware). Пробрасывает pathname запроса в request-
// заголовок, чтобы СЕРВЕРНЫЙ (app)/layout принял решение onboarding-гейта в одной точке (а не в каждой
// странице — иначе гейт обходится забытой страницей). Proxy НЕ читает БД (edge-safe): только копирует
// путь; решение «куда пускать» принимает layout, имея и пользователя (SQLite), и путь (этот заголовок).

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { PATHNAME_HEADER } from "@/training/onboarding-gate";

export default function proxy(req: NextRequest): NextResponse {
  const headers = new Headers(req.headers);
  headers.set(PATHNAME_HEADER, req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

// Исключаем статику и API: гейт применяется к навигации по экранам (app-маршрутам).
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api).*)"],
};
