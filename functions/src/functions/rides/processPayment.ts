import * as functions from "firebase-functions";
import * as admin from "firebase-admin";
import { processRidePayment } from "../../services/payamentService";

export const processPayment = functions.https.onCall(
  async (
    request: functions.https.CallableRequest<{
      userId: string;
      amount: number;
      rideId: string;
      paymentMethod: string;
    }>
  ) => {
    try {
      const { userId, amount, rideId, paymentMethod } = request.data;

      const paymentResult = await processRidePayment(
        userId,
        amount,
        rideId,
        paymentMethod
      );

      // Update ride with payment info
      await admin.firestore().collection("rides").doc(rideId).update({
        "payment.status": "completed",
        "payment.amount": amount,
        "payment.method": paymentMethod,
        "payment.processedAt": admin.firestore.FieldValue.serverTimestamp(),
      });

      return {
        success: true,
        ...paymentResult,
      };
    } catch (error: any) {
      // Mark payment as failed
      await admin
        .firestore()
        .collection("rides")
        .doc(request.data.rideId)
        .update({
          "payment.status": "failed",
          "payment.error": error.message,
        });

      throw new functions.https.HttpsError("internal", error.message);
    }
  }
);
