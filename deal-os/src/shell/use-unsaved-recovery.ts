"use client";

// S6-HARD-002 (Sprint 6 / M7) — хук восстановления несохранённого для много-польных редакторов
// (REQ-SHELL-005, QA-SHELL-005). Персистит черновик в localStorage по ключу редактора, предупреждает
// при уходе со страницы (beforeunload) и предлагает восстановление, если найден отличающийся черновик.
//
// ИНВАРИАНТ ПРИВАТНОСТИ/ЦЕЛОСТНОСТИ: восстановление НЕ пишет в домен. `recovered` — лишь значение для
// загрузки в локальный стейт формы; запись на сервер остаётся явным «Сохранить» (см. unsaved-recovery-model).

import { useCallback, useEffect, useState } from "react";
import {
  differsFromBaseline,
  draftStorageKey,
  parseDraft,
  serializeDraft,
  type DraftFields,
} from "./unsaved-recovery-model";

export interface UnsavedRecovery {
  /** Найден сохранённый черновик, отличающийся от серверного базиса (предложить восстановление). */
  recoverable: boolean;
  /** Значение для загрузки в форму при восстановлении (НЕ запись в домен). null, если нечего. */
  recovered: DraftFields | null;
  /** Есть несохранённые правки прямо сейчас (текущее != базис). */
  dirty: boolean;
  /** Применить восстановление: вернуть значение и снять предложение (сама форма грузит его в стейт). */
  accept: () => DraftFields | null;
  /** Отклонить предложение и стереть сохранённый черновик. */
  discard: () => void;
  /** Стереть черновик (напр. после успешного сохранения — серверный базис обновился). */
  clear: () => void;
}

export function useUnsavedRecovery(
  editor: string,
  entityId: string,
  baseline: DraftFields,
  current: DraftFields,
): UnsavedRecovery {
  const key = draftStorageKey(editor, entityId);
  const [recovered, setRecovered] = useState<DraftFields | null>(null);
  const [recoverable, setRecoverable] = useState(false);
  const dirty = differsFromBaseline(current, baseline);

  // На монтировании читаем localStorage (внешнее состояние, доступное только на клиенте после
  // гидрации) — если есть отличающийся черновик, предлагаем восстановление. Одноразовый внешний
  // read по ключу сущности; setState здесь намеренный (не каскад) — правило отключено точечно.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const stored = parseDraft(window.localStorage.getItem(key));
    if (stored && differsFromBaseline(stored, baseline)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRecovered(stored);
      setRecoverable(true);
    }
    // baseline стабилен на жизнь редактора (серверный снимок); ключ — по сущности.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // При изменении текущих полей: персистим черновик (или стираем, если вернулись к базису).
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (dirty) {
      window.localStorage.setItem(key, serializeDraft(current));
    } else {
      window.localStorage.removeItem(key);
    }
  }, [key, dirty, current]);

  // Предупреждение о несохранённом при уходе со страницы.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const accept = useCallback(() => {
    setRecoverable(false);
    return recovered;
  }, [recovered]);

  const discard = useCallback(() => {
    if (typeof window !== "undefined") window.localStorage.removeItem(key);
    setRecovered(null);
    setRecoverable(false);
  }, [key]);

  const clear = useCallback(() => {
    if (typeof window !== "undefined") window.localStorage.removeItem(key);
    setRecovered(null);
    setRecoverable(false);
  }, [key]);

  return { recoverable, recovered, dirty, accept, discard, clear };
}
