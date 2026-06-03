import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // better-sqlite3 — нативный модуль; не бандлить в серверные роуты (напр. /api/me),
  // загружать как внешний require на nodejs-runtime (S0-FND-005, Ф3).
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
