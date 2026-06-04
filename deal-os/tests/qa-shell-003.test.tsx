import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { commandsFor, groupCommands } from "../src/shell/command-model";
import { CommandPaletteList } from "../src/shell/command-palette";
import { routePermissionsFor } from "../src/auth/route-guard";

// QA-SHELL-003 (Sprint 1, AC1) — command/search skeleton: команды сгруппированы (Сделка/
// Действие/База знаний/КП) и permission-filtered server-side (UX §3.3). Роль без доступа к
// модулю не получает его команды.
describe("QA-SHELL-003 — command/search (permission-filtered)", () => {
  it("Head получает команды всех групп", () => {
    const groups = groupCommands(commandsFor(routePermissionsFor("head_of_sales")));
    const labels = groups.map((g) => g.label);
    expect(labels).toEqual(["Сделка", "Действие", "База знаний", "КП"]);
  });

  it("Delivery — ограниченный набор: есть Сделка/База знаний, нет КП и действий", () => {
    const cmds = commandsFor(routePermissionsFor("delivery"));
    const ids = cmds.map((c) => c.id);
    expect(ids).toContain("open-deal");
    expect(ids).toContain("open-library");
    expect(ids).not.toContain("prepare-proposal");
    expect(ids).not.toContain("start-training");
    expect(ids).not.toContain("open-approvals");
  });

  it("Sales не получает команду очереди согласований (нет доступа к manager/approvals)", () => {
    const ids = commandsFor(routePermissionsFor("sales_manager")).map((c) => c.id);
    expect(ids).not.toContain("open-approvals");
  });

  it("нет пользователя → нет команд", () => {
    expect(commandsFor(null)).toEqual([]);
  });

  it("палитра рендерит сгруппированные команды для Head", () => {
    const html = renderToStaticMarkup(
      <CommandPaletteList commands={commandsFor(routePermissionsFor("head_of_sales"))} />,
    );
    expect(html).toContain("Сделка");
    expect(html).toContain("Подготовить КП");
    expect(html).toContain("Открыть базу знаний");
    expect(html).toContain('role="listbox"');
  });

  it("палитра без команд показывает явный пустой статус, а не молчит", () => {
    const html = renderToStaticMarkup(<CommandPaletteList commands={[]} />);
    expect(html).toContain("Нет доступных команд");
  });
});
