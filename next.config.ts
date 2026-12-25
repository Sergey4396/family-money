import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Статический экспорт (как в eng app и «Семейных планах»): сайт можно выложить
  // на обычный хостинг, а данные и авторизация живут в собственном API на Timeweb.
  output: "export",
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
