import * as functions from "firebase-functions";
import { addFunds } from "../../services/walletService";

export const addFundsToWallet = functions.https.onCall(
  async (
    request: functions.https.CallableRequest<{
      amount: number;
      paymentMethod: string;
      role?: "passenger" | "driver";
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
      const { amount, paymentMethod, role = "passenger" } = request.data;

      const transaction = await addFunds(userId, amount, paymentMethod, role);

      return {
        success: true,
        transaction,
        message: `₱${amount} added successfully to your wallet`,
      };
    } catch (error: any) {
      throw new functions.https.HttpsError("internal", error.message);
    }
  }
);
