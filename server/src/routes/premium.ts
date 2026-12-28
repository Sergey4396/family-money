import { Router } from "express";
import {
  applyAppleTransaction,
  decodeJwsPayload,
  decodeSignedPayload,
  fetchAppleTransaction,
  getEffectivePremium,
} from "../appstore";
import { currentUser, requireAuth } from "../auth";
import { handle, HttpError } from "../http";

const router = Router();

router.post(
  "/ios/verify",
  requireAuth,
  handle(async (req, res) => {
    const user = currentUser(req);
    const payload = (req.body ?? {}) as Record<string, unknown>;
    const transactionId =
      typeof payload.transactionId === "string" ? payload.transactionId.trim() : "";
    if (!transactionId || transactionId.length > 120) {
      throw new HttpError(400, "invalid_transaction", "Не передан идентификатор покупки.");
    }

    const transaction = await fetchAppleTransaction(transactionId);
    const applied = await applyAppleTransaction(transaction, {
      expectedUserId: user.id,
    });
    const premium = await getEffectivePremium(user.id);
    res.json({
      isPremium: premium.isPremium,
      premiumUntil: premium.premiumUntil?.toISOString() ?? null,
      productId: transaction.productId,
      originalTransactionId: transaction.originalTransactionId,
      status: applied.status,
    });
  }),
);

router.post(
  "/ios/notifications",
  handle(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const signedPayload =
      typeof body.signedPayload === "string" ? body.signedPayload : "";
    if (!signedPayload) {
      throw new HttpError(400, "invalid_notification", "Нет подписанного уведомления.");
    }

    const outer = decodeSignedPayload(signedPayload);
    const notificationType =
      typeof outer.notificationType === "string" ? outer.notificationType : "";
    const data = (outer.data ?? {}) as Record<string, unknown>;
    const signedTransactionInfo =
      typeof data.signedTransactionInfo === "string"
        ? data.signedTransactionInfo
        : "";
    if (!notificationType || !signedTransactionInfo) {
      throw new HttpError(400, "invalid_notification", "Некорректное уведомление Apple.");
    }

    const hinted = decodeJwsPayload<{ transactionId?: string }>(signedTransactionInfo);
    if (!hinted.transactionId) {
      throw new HttpError(400, "invalid_notification", "В уведомлении нет транзакции.");
    }

    // Проверяем данные через App Store Server API, чтобы нельзя было подделать webhook.
    const environment =
      typeof data.environment === "string" ? data.environment : null;
    const transaction = await fetchAppleTransaction(hinted.transactionId, environment);
    await applyAppleTransaction(transaction, {
      forceRevoked: notificationType === "REFUND" || notificationType === "REVOKE",
    });

    res.json({ ok: true });
  }),
);

export default router;
