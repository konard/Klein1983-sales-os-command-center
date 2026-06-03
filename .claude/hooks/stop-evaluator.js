#!/usr/bin/env node
// Stop — anti-rationalization (шаг 4.5 КвантЛаб, автоматизация).
// Адаптация шага 0.2 под macOS/Node.
//
// ВНИМАНИЕ — доменная адаптация маркеров:
// в этом проекте слова "follow-up", "out of scope", "edge case", "temporary"
// — нормальная продуктовая лексика (follow-up rules, MVP boundaries, QA edge cases).
// Поэтому из стандартного списка методики оставлены ТОЛЬКО маркеры самообмана,
// не пересекающиеся с доменом. Если хук мешает — удалите блок "Stop" в settings.json.
//
// При любой ошибке — не блокируем (выводим {}), чтобы не ломать сессию.
let data = "";
process.stdin.on("data", (c) => (data += c));
process.stdin.on("end", () => {
  const payload = data || "";
  const tail = payload.length > 4000 ? payload.slice(-4000) : payload;
  const markers =
    /pre-existing|works on my machine|good enough|not blocking|won'?t ?fix|это не важно сейчас/i;
  try {
    if (markers.test(tail)) {
      process.stdout.write(
        JSON.stringify({
          decision: "block",
          reason:
            "Anti-rationalization: в ответе маркер самообмана. Перепроверь и докажи, что это не отписка (см. шаг 4.5 КвантЛаб).",
        })
      );
    } else {
      process.stdout.write("{}");
    }
  } catch (e) {
    process.stdout.write("{}");
  }
  process.exit(0);
});
