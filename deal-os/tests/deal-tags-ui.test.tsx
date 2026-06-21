// Issue #3 — UI меток сделки (SSR-рендер клиентского острова). Проверяет: метки видны чипами;
// контролы добавления/снятия показываются только при canEdit (read-only для тех, кто не вправе
// редактировать). Источник acceptance: «метки видны и редактируются на карточке».

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DealTagsEditor } from "../src/deals/deal-tags-editor";

const TAGS = [
  { id: "dtag_1", label: "VIP" },
  { id: "dtag_2", label: "горящий" },
];

describe("DealTagsEditor — SSR рендер меток", () => {
  it("метки видны чипами; при canEdit есть поле и кнопка добавления + кнопки снятия", () => {
    const html = renderToStaticMarkup(
      <DealTagsEditor dealId="deal_x" initialTags={TAGS} canEdit={true} />,
    );
    expect(html).toContain("VIP");
    expect(html).toContain("горящий");
    expect(html).toContain('data-testid="deal-tags"');
    // контролы редактирования
    expect(html).toContain("Добавить");
    expect(html).toContain("Новая метка");
    expect(html).toContain("Снять метку VIP");
    expect(html).toContain("Снять метку горящий");
  });

  it("read-only (canEdit=false): метки видны, но контролов добавления/снятия нет", () => {
    const html = renderToStaticMarkup(
      <DealTagsEditor dealId="deal_x" initialTags={TAGS} canEdit={false} />,
    );
    expect(html).toContain("VIP");
    expect(html).toContain("горящий");
    expect(html).not.toContain("Добавить");
    expect(html).not.toContain("Новая метка");
    expect(html).not.toContain("Снять метку");
  });

  it("пустой список → подсказка «Меток пока нет», но добавление доступно при canEdit", () => {
    const html = renderToStaticMarkup(
      <DealTagsEditor dealId="deal_x" initialTags={[]} canEdit={true} />,
    );
    expect(html).toContain("Меток пока нет");
    expect(html).toContain("Добавить");
  });
});
