import * as functions from "firebase-functions";
import { getTransactionHistory } from "../../services/walletService";

export const getTransactions = functions.https.onCall(
  async (
    request: functions.https.CallableRequest<{
      role?: "passenger" | "driver";
      limit?: number;
    }>
  ) => {
    try {
      if (!request.auth) {
        throw new functions.https.HttpsError(
          "unauthenticated",
          "User must be logged in"
        );
      }

      const userId = request.auth.uid;
      const { role = "passenger", limit = 20 } = request.data;

      const transactions = await getTransactionHistory(userId, role, limit);

      return {
        success: true,
        transactions,
        count: transactions.length,
      };
    } catch (error: any) {
      throw new functions.https.HttpsError("internal", error.message);
    }
  }
);
