function splitList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

const DEFAULT_CORS_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://sergey4396-family-money-c82b.twc1.net",
  "https://budget.riabinin.net",
];

export const config = {
  port: Number(process.env.PORT ?? 4200),
  host: process.env.HOST ?? "127.0.0.1",
  databaseUrl: process.env.DATABASE_URL ?? "",
  databaseSsl: (process.env.DATABASE_SSL ?? "disable").toLowerCase(),
  corsOrigins: splitList(process.env.CORS_ORIGINS).length
    ? splitList(process.env.CORS_ORIGINS)
    : DEFAULT_CORS_ORIGINS,
  sessionTtlDays: Number(process.env.SESSION_TTL_DAYS ?? 90),
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS ?? 10),
  internalApiKey: process.env.INTERNAL_API_KEY ?? "",
  appstoreIssuerId: process.env.APPSTORE_ISSUER_ID ?? "",
  appstoreKeyId: process.env.APPSTORE_KEY_ID ?? "",
  appstoreKeyPath: process.env.APPSTORE_KEY_PATH ?? "",
  appstoreBundleId: process.env.APPSTORE_BUNDLE_ID ?? "net.riabinin.myExpenses",
};
