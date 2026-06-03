// S0-FND-001 — нейтральный editorial-shell placeholder (Sprint 0, AC1).
// НЕ landing/hero, НЕ AI-magic, role-зависимый вход НЕ кодируется (это Sprint 1).
// Задача экрана: подтвердить, что дизайн-система v1 (белый/золото/serif/hairline)
// корректно подключена. Канон — Design System Tokens v1.

const APP_VERSION = "0.1.0";

// Палитра статусов «Здоровья портфеля» — каждый статус: цвет + текст + глиф (a11y: не только цвет).
const STATUSES: { label: string; glyph: string; colorClass: string }[] = [
  { label: "В норме", glyph: "✓", colorClass: "text-success" },
  { label: "Требует внимания", glyph: "!", colorClass: "text-warning" },
  { label: "Под риском", glyph: "△", colorClass: "text-risk" },
  { label: "Критично", glyph: "✕", colorClass: "text-risk" },
  { label: "Заблокировано", glyph: "⦸", colorClass: "text-ink-secondary" },
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-full max-w-3xl flex-col px-8 py-16 md:px-10 md:py-24">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-accent-strong">
        Внутренний Deal OS
      </p>

      <h1 className="mt-4 text-balance font-serif text-5xl leading-[1.05] tracking-tight text-ink md:text-6xl">
        Sales OS Command&nbsp;Center
      </h1>

      <hr className="mt-8 border-0 border-t border-line" />

      <p className="mt-8 max-w-[68ch] text-[15px] leading-7 text-ink-secondary">
        Технический фундамент. На этом этапе поднят безопасный субстрат приложения —
        хранение, миграции, сидирование, валидация, логирование и тесты. Рабочие модули
        интерфейса (Сводка дня, Сделки, Студия&nbsp;КП, База знаний, Обучение, Советник,
        Руководителю, Настройки) появятся в следующих спринтах.
      </p>

      <section className="mt-12" aria-labelledby="palette-heading">
        <p
          id="palette-heading"
          className="text-[11px] font-medium uppercase tracking-[0.18em] text-ink-secondary"
        >
          Палитра статусов
        </p>
        <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-3 text-[14px]">
          {STATUSES.map((s) => (
            <li key={s.label} className="flex items-center gap-2 text-ink">
              <span aria-hidden className={`${s.colorClass} font-semibold`}>
                {s.glyph}
              </span>
              <span>{s.label}</span>
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-auto pt-16">
        <hr className="border-0 border-t border-line" />
        <p className="mt-4 text-[13px] text-ink-secondary">
          <span className="tabular">Sprint&nbsp;0 · Foundation · v{APP_VERSION}</span>
        </p>
      </footer>
    </main>
  );
}
