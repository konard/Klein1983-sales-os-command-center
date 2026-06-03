#!/usr/bin/env node
// PreToolUse(Bash) — блокирует опасные команды до выполнения.
// Адаптация шага 0.2 КвантЛаб под macOS/Node (оригинал — PowerShell).
// При любой ошибке разбора — молча пропускаем (exit 0), чтобы не ломать сессию.
let data = "";
process.stdin.on("data", (c) => (data += c));
process.stdin.on("end", () => {
  let cmd = "";
  try {
    cmd = (JSON.parse(data).tool_input || {}).command || "";
  } catch (e) {
    process.exit(0);
  }
  if (!cmd) process.exit(0);

  const block = (msg) => {
    process.stderr.write("Blocked: " + msg);
    process.exit(2); // exit 2 = блокировать вызов в Claude Code
  };

  if (/git\s+(push|rebase)\b.*\b(main|master|prod)\b/.test(cmd))
    block("push/rebase в защищённую ветку.");
  if (/rm\s+-rf?\s+(\/|~|\*)/.test(cmd)) block("опасный rm -rf.");
  if (/(^|\s)(>|>>)\s*\.env\b/.test(cmd)) block("запись в .env.");

  process.exit(0);
});
