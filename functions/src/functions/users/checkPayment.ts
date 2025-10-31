import * as functions from "firebase-functions";
import { checkPaymentEligibility } from "../../services/payamentService";

export const checkPayment = functions.https.onCall(
  async (
    request: functions.https.CallableRequest<{
      userId: string;
      amount: number;
      paymentMethod: string;
    }>
  ) => {
    try {
      const { userId, amount, paymentMethod } = request.data;

      const canPay = await checkPaymentEligibility(
        userId,
        amount,
        paymentMethod
      );

      return {
        success: true,
        canPay,
      };
    } catch (error: any) {
      throw new functions.https.HttpsError("internal", error.message);
    }
  }
);
