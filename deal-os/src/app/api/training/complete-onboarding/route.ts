// S1-TE-002 (Ф2, AC4) — POST /api/training/complete-onboarding. Принимает отправку active-check,
// при зачёте выставляет onboarding_completed=true (через central write helper) и открывает гейт (AC5).
// Логика — в чистом сервисе/грейдере training/*; здесь только HTTP-обвязка (как /api/me).
//
// Никаких внешних отправок (AC15 non-waivable) — пишем только в свою БД/логи.
import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { loadCurrentUser, resolveCurrentUserId } from "@/auth/current-user";
import { completeOnboarding } from "@/training/onboarding-service";
import type { OnboardingSubmission } from "@/training/onboarding-check";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  const user = loadCurrentUser(getDb(), resolveCurrentUserId(request.headers));
  if (!user) {
    return NextResponse.json(
      { ok: false, error: { code: "no_current_user", message: "Текущий пользователь не задан." } },
      { status: 401 },
    );
  }

  let body: OnboardingSubmission | null = null;
  try {
    const parsed = (await request.json()) as unknown;
    if (parsed && typeof parsed === "object" && "answers" in parsed) {
      const answers = (parsed as { answers: unknown }).answers;
      if (answers && typeof answers === "object") {
        body = { answers: answers as Record<string, string> };
      }
    }
  } catch {
    body = null; // невалидный JSON → трактуем как пустую (пассивную) отправку
  }

  const result = completeOnboarding(getDb(), user.id, body);
  if (!result.ok) {
    // Пройдено не было — гейт остаётся закрытым (422).
    return NextResponse.json({ ok: false, data: result }, { status: 422 });
  }
  return NextResponse.json({ ok: true, data: result });
}
