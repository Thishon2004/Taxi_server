import * as functions from "firebase-functions";
import {
  getWalletBalance,
  getTransactionHistory,
} from "../../services/walletService";

export const getWallet = functions.https.onCall(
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
      const { role = "passenger", limit } = request.data;

      const wallet = await getWalletBalance(userId, role);
      const transactions = await getTransactionHistory(userId, role, limit);

      return {
        success: true,
        wallet,
        transactions,
      };
    } catch (error: any) {
      throw new functions.https.HttpsError("internal", error.message);
    }
  }
);
