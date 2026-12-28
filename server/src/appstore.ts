import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { readFileSync } from "node:fs";
import { config } from "./config";
import { pool, withTransaction } from "./db";
import { isUuid } from "./helpers";
import { HttpError } from "./http";

export const APPLE_PRODUCT_IDS = new Set([
  "net.riabinin.myExpenses.premium.monthly",
  "net.riabinin.myExpenses.premium.yearly",
]);

const PROD_HOST = "https://api.storekit.itunes.apple.com";
const SANDBOX_HOST = "https://api.storekit-sandbox.itunes.apple.com";

export type AppleTransaction = {
  transactionId?: string;
  originalTransactionId?: string;
  bundleId?: string;
  productId?: string;
  purchaseDate?: number;
  originalPurchaseDate?: number;
  expiresDate?: number;
  revocationDate?: number;
  revocationReason?: number;
  appAccountToken?: string;
  environment?: string;
  [key: string]: unknown;
};

let cachedKey: KeyObject | null = null;

function privateKey(): KeyObject {
  if (cachedKey) {
    return cachedKey;
  }
  if (!config.appstoreKeyPath) {
    throw new HttpError(503, "appstore_not_configured", "Проверка покупок App Store не настроена.");
  }
  cachedKey = createPrivateKey(readFileSync(config.appstoreKeyPath, "utf8"));
  return cachedKey;
}

function base64Url(value: Buffer | string): string {
  return Buffer.from(value).toString("base64url");
}

export function isAppStoreConfigured(): boolean {
  return Boolean(
    config.appstoreIssuerId && config.appstoreKeyId && config.appstoreKeyPath,
  );
}

export function appStoreJwt(): string {
  if (!isAppStoreConfigured()) {
    throw new HttpError(503, "appstore_not_configured", "Проверка покупок App Store не настроена.");
  }
  const now = Math.floor(Date.now() / 1000);
  const header = {
    alg: "ES256",
    kid: config.appstoreKeyId,
    typ: "JWT",
  };
  const payload = {
    iss: config.appstoreIssuerId,
    iat: now,
    exp: now + 300,
    aud: "appstoreconnect-v1",
    bid: config.appstoreBundleId,
  };
  const input = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`;
  const signature = sign("sha256", Buffer.from(input), {
    key: privateKey(),
    dsaEncoding: "ieee-p1363",
  });
  return `${input}.${base64Url(signature)}`;
}

export function decodeJwsPayload<T>(jws: string): T {
  const parts = jws.split(".");
  if (parts.length < 2) {
    throw new HttpError(400, "invalid_jws", "Некорректная подписанная транзакция.");
  }
  try {
    const json = Buffer.from(parts[1], "base64url").toString("utf8");
    return JSON.parse(json) as T;
  } catch {
    throw new HttpError(400, "invalid_jws", "Не удалось разобрать транзакцию Apple.");
  }
}

export function decodeSignedPayload(jws: string): Record<string, unknown> {
  return decodeJwsPayload<Record<string, unknown>>(jws);
}

async function fetchFromHost(
  host: string,
  transactionId: string,
): Promise<{ status: number; transaction: AppleTransaction | null }> {
  const response = await fetch(
    `${host}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`,
    {
      headers: {
        Authorization: `Bearer ${appStoreJwt()}`,
        Accept: "application/json",
      },
    },
  );
  if (!response.ok) {
    return { status: response.status, transaction: null };
  }
  const data = (await response.json()) as { signedTransactionInfo?: string };
  if (!data.signedTransactionInfo) {
    return { status: 502, transaction: null };
  }
  return {
    status: 200,
    transaction: decodeJwsPayload<AppleTransaction>(data.signedTransactionInfo),
  };
}

export async function fetchAppleTransaction(
  transactionId: string,
  environment?: string | null,
): Promise<AppleTransaction> {
  const isSandbox = environment === "Sandbox";
  const order = isSandbox
    ? [SANDBOX_HOST, PROD_HOST]
    : [PROD_HOST, SANDBOX_HOST];
  let lastStatus = 0;
  for (const host of order) {
    const result = await fetchFromHost(host, transactionId);
    lastStatus = result.status;
    if (result.transaction) {
      return result.transaction;
    }
    // 401/403 означают проблему с ключом, повтор во втором окружении не поможет.
    if (result.status === 401 || result.status === 403) {
      break;
    }
  }
  if (lastStatus === 404 || lastStatus === 400) {
    throw new HttpError(404, "transaction_not_found", "Транзакция App Store не найдена.");
  }
  console.error("App Store Server API error:", lastStatus);
  throw new HttpError(
    502,
    "appstore_unavailable",
    "Не удалось проверить покупку в App Store. Попробуйте ещё раз.",
  );
}

export type AppliedSubscription = {
  userId: string | null;
  active: boolean;
  expiresAt: Date | null;
  status: "active" | "expired" | "revoked";
};

export async function applyAppleTransaction(
  transaction: AppleTransaction,
  options: { forceRevoked?: boolean; expectedUserId?: string } = {},
): Promise<AppliedSubscription> {
  if (!transaction.transactionId || !transaction.originalTransactionId) {
    throw new HttpError(400, "invalid_transaction", "Некорректные данные транзакции Apple.");
  }
  if (transaction.bundleId !== config.appstoreBundleId) {
    throw new HttpError(400, "invalid_transaction", "Транзакция относится к другому приложению.");
  }
  if (!transaction.productId || !APPLE_PRODUCT_IDS.has(transaction.productId)) {
    throw new HttpError(400, "invalid_product", "Неизвестный продукт подписки.");
  }

  const expiresAt =
    typeof transaction.expiresDate === "number"
      ? new Date(transaction.expiresDate)
      : null;
  const revoked =
    Boolean(options.forceRevoked) || typeof transaction.revocationDate === "number";
  const active = !revoked && expiresAt !== null && expiresAt.getTime() > Date.now();
  const status: AppliedSubscription["status"] = revoked
    ? "revoked"
    : active
      ? "active"
      : "expired";

  const token =
    typeof transaction.appAccountToken === "string"
      ? transaction.appAccountToken.toLowerCase()
      : "";
  let userId = isUuid(token) ? token : null;

  if (options.expectedUserId && userId && userId !== options.expectedUserId.toLowerCase()) {
    throw new HttpError(403, "transaction_mismatch", "Покупка относится к другому аккаунту.");
  }

  const applied = await withTransaction(async (client) => {
    if (userId) {
      const exists = await client.query("select id from users where id = $1", [userId]);
      if ((exists.rowCount ?? 0) === 0) {
        userId = null;
      }
    }
    const previous = await client.query<{ user_id: string | null }>(
      "select user_id from apple_subscriptions where original_transaction_id = $1",
      [transaction.originalTransactionId],
    );
    if (!userId) {
      userId = previous.rows[0]?.user_id ?? null;
    }

    if (options.expectedUserId && (!userId || userId !== options.expectedUserId.toLowerCase())) {
      throw new HttpError(403, "transaction_mismatch", "Покупка относится к другому аккаунту.");
    }

    const environment =
      transaction.environment === "Sandbox" ? "Sandbox" : "Production";

    await client.query(
      `insert into apple_subscriptions
         (original_transaction_id, user_id, product_id, environment, status,
          expires_at, app_account_token, last_transaction_id, raw_payload, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, now())
       on conflict (original_transaction_id) do update
       set user_id = coalesce(excluded.user_id, apple_subscriptions.user_id),
           product_id = excluded.product_id,
           environment = excluded.environment,
           status = excluded.status,
           expires_at = excluded.expires_at,
           app_account_token = excluded.app_account_token,
           last_transaction_id = excluded.last_transaction_id,
           raw_payload = excluded.raw_payload,
           updated_at = now()`,
      [
        transaction.originalTransactionId,
        userId,
        transaction.productId,
        environment,
        status,
        expiresAt,
        transaction.appAccountToken ?? null,
        transaction.transactionId,
        JSON.stringify(transaction),
      ],
    );

    if (userId) {
      await client.query(
        `insert into premium_users (user_id, is_active, source, expires_at, note, updated_at)
         values ($1, $2, 'ios', $3, 'Apple subscription', now())
         on conflict (user_id) do update
         set is_active = excluded.is_active,
             source = 'ios',
             expires_at = excluded.expires_at,
             note = excluded.note,
             updated_at = now()`,
        [userId, active, expiresAt],
      );
    }
    return { userId, active, expiresAt, status };
  });

  return applied;
}

export async function getEffectivePremium(
  userId: string,
): Promise<{ isPremium: boolean; premiumUntil: Date | null }> {
  const result = await pool.query<{
    is_premium: boolean;
    premium_until: Date | string | null;
  }>(
    "select is_premium, premium_until from user_effective_premium where user_id = $1",
    [userId],
  );
  const row = result.rows[0];
  return {
    isPremium: Boolean(row?.is_premium),
    premiumUntil: row?.premium_until ? new Date(row.premium_until) : null,
  };
}
