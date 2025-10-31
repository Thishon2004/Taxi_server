import * as functions from "firebase-functions";
import { SubscriptionService } from "../../services/subscriptionsService";
import * as admin from "firebase-admin";

const subscriptionService = new SubscriptionService();

if (!admin.apps.length) {
  admin.initializeApp();
}

export const purchaseSubscription = functions.https.onCall(
  async (
    request: functions.https.CallableRequest<{
      planId: string;
      paymentMethod?: string;
      role?: "passenger" | "driver";
    }>
  ) => {
    try {
      // Authentication check
      if (!request.auth) {
        throw new functions.https.HttpsError(
          "unauthenticated",
          "User must be logged in"
        );
      }

      const userId = request.auth.uid;
      const {
        planId,
        paymentMethod = "wallet",
        role = "passenger",
      } = request.data;

      // Validate input
      if (!planId) {
        throw new functions.https.HttpsError(
          "invalid-argument",
          "Plan ID is required"
        );
      }

      // Process subscription purchase
      const purchase = await subscriptionService.purchaseSubscription(
        userId,
        planId,
        paymentMethod,
        role
      );

      return {
        success: true,
        purchase,
        message: `${purchase.planId} subscription purchased successfully!`,
      };
    } catch (error: any) {
      console.error("❌ Purchase subscription error:", error);

      // Return specific error messages
      if (error.message.includes("Insufficient balance")) {
        throw new functions.https.HttpsError(
          "failed-precondition",
          error.message
        );
      }
      if (error.message.includes("not found")) {
        throw new functions.https.HttpsError("not-found", error.message);
      }

      throw new functions.https.HttpsError(
        "internal",
        error.message || "Failed to purchase subscription"
      );
    }
  }
);
