// S0-FND-005 — GET /api/me. Возвращает текущего пользователя (auth-stub), его роль и
// route-permissions (§15.2 /api/me). Логика — в чистых функциях auth/* (тестируются без HTTP).
//
// nodejs runtime + force-dynamic: читаем заголовки запроса и SQLite на каждый запрос.
import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { routePermissionsFor } from "@/auth/route-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const userId = resolveCurrentUserId(request.headers);
  const user = loadCurrentUser(getDb(), userId);

  if (!user) {
    // Стаб: пользователь не выбран/не найден. Подсказка — как выбрать (dev).
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "no_current_user",
          message:
            "Текущий пользователь не задан. Укажите заголовок x-deal-os-user-id или env DEAL_OS_USER_ID (после npm run db:seed).",
        },
      },
      { status: 401 },
    );
  }

  return NextResponse.json({
    ok: true,
    data: {
      user,
      routePermissions: routePermissionsFor(user.role),
    },
  });
}
