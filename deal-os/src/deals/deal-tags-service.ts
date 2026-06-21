// Issue #3 — deal_tags service (сквозной срез). Свободные метки-ярлыки на сделке.
//  - все мутации — ТОЛЬКО через central write helper (validate→redact→tx→AuditLog+AnalyticsEvent);
//  - валидация метки — Zod в validate(): пустая/слишком длинная бросает ДО любой записи (raw в лог не попадёт);
//  - доступ — server-side entity-guard сделки (canEdit для мутаций, canView для чтения);
//  - чужая сделка → EntityAccessError → 404 (приватность: не раскрываем существование).
// Audit-действия: deal_tag.add / deal_tag.remove. Аналитика: deal_tag_added / deal_tag_removed.

import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client";
import { dealTags } from "../db/schema";
import { commitWrite } from "../data/write-helper";
import { canEditDeal, canViewDeal, EntityAccessError, type CurrentUser } from "../auth/entity-guard";
import { loadVisibleDeal } from "./deal-access";
import { TAG_LABEL_MAX } from "./deal-tags-shared";

export type DealTag = typeof dealTags.$inferSelect;

// Лимит длины метки — общий для сервера (Zod ниже) и клиента (maxLength в острове). См. deal-tags-shared.
export { TAG_LABEL_MAX };

/** Вход add-метки. trim перед проверками; пустая/слишком длинная → ZodError (до записи). */
export const dealTagInputSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Метка не может быть пустой")
    .max(TAG_LABEL_MAX, `Метка не длиннее ${TAG_LABEL_MAX} символов`),
});

export type DealTagInput = z.infer<typeof dealTagInputSchema>;

/** Гард мутации: пользователь должен ВИДЕТЬ и РЕДАКТИРОВАТЬ сделку, иначе 404 (приватность). */
function assertEdit(db: Db, user: CurrentUser, dealId: string) {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canEditDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return deal;
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

export interface AddDealTagResult {
  ok: true;
  id: string;
  label: string;
  auditId: string;
}

/**
 * Добавить метку на сделку. Доступ (canEdit) проверяется ДО commitWrite; валидация метки —
 * внутри validate() (пустая/слишком длинная → ошибка до любой записи). Пишет audit deal_tag.add.
 */
export function addDealTag(
  db: Db,
  user: CurrentUser,
  dealId: string,
  input: { label: string },
): AddDealTagResult {
  assertEdit(db, user, dealId);

  const id = `dtag_${dealId}_${randomSuffix()}`;
  const res = commitWrite(db, {
    // Валидация ДО записи: невалидная метка бросает ZodError здесь, ничего не пишется/логируется.
    validate: () => dealTagInputSchema.parse(input),
    mutate: (tx, validated) => {
      tx.insert(dealTags)
        .values({
          id,
          dealId,
          label: validated.label,
          createdByUserId: user.id,
        })
        .run();
    },
    audit: {
      actorUserId: user.id,
      action: "deal_tag.add",
      entityType: "deal_tag",
      entityId: id,
      newValueSummary: `label=${input.label}`,
      reason: "Добавлена метка на сделку",
      privacyClass: "client_confidential",
    },
    analytics: {
      eventName: "deal_tag_added",
      userId: user.id,
      dealId,
      entityType: "deal_tag",
      entityId: id,
    },
  });

  return { ok: true, id, label: res.validated.label, auditId: res.auditId };
}

/** Загрузить метку, доступную пользователю для редактирования. tagId должен принадлежать dealId. */
function loadTagEditable(db: Db, user: CurrentUser, dealId: string, tagId: string): DealTag {
  assertEdit(db, user, dealId);
  const row = db.select().from(dealTags).where(eq(dealTags.id, tagId)).all()[0];
  // Нет метки ИЛИ метка чужой сделки → 404 (не подтверждаем существование, не трогаем чужое).
  if (!row || row.dealId !== dealId) {
    throw new EntityAccessError("deal_tag", tagId);
  }
  return row;
}

export interface RemoveDealTagResult {
  ok: true;
  id: string;
  auditId: string;
}

/** Снять метку со сделки. Доступ (canEdit) + принадлежность метки сделке проверяются ДО записи. */
export function removeDealTag(
  db: Db,
  user: CurrentUser,
  dealId: string,
  tagId: string,
): RemoveDealTagResult {
  const tag = loadTagEditable(db, user, dealId, tagId);

  const res = commitWrite(db, {
    validate: () => ({ tagId }),
    mutate: (tx) => {
      tx.delete(dealTags).where(eq(dealTags.id, tagId)).run();
    },
    audit: {
      actorUserId: user.id,
      action: "deal_tag.remove",
      entityType: "deal_tag",
      entityId: tagId,
      oldValueSummary: `label=${tag.label}`,
      reason: "Снята метка со сделки",
      privacyClass: "client_confidential",
    },
    analytics: {
      eventName: "deal_tag_removed",
      userId: user.id,
      dealId,
      entityType: "deal_tag",
      entityId: tagId,
    },
  });

  return { ok: true, id: tagId, auditId: res.auditId };
}

/** Список меток сделки (read). Свежие — первыми. Чужая сделка → EntityAccessError (404). */
export function listDealTags(db: Db, user: CurrentUser, dealId: string): DealTag[] {
  const deal = loadVisibleDeal(db, user, dealId);
  if (!deal || !canViewDeal(user, { ownerUserId: deal.ownerUserId })) {
    throw new EntityAccessError("deal", dealId);
  }
  return db
    .select()
    .from(dealTags)
    .where(eq(dealTags.dealId, dealId))
    .orderBy(desc(dealTags.createdAt))
    .all();
}
