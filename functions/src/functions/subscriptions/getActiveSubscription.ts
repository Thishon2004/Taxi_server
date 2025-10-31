import * as functions from "firebase-functions";
import { SubscriptionService } from "../../services/subscriptionsService";
import * as admin from "firebase-admin";

if (!admin.apps.length) {
  admin.initializeApp();
}

const subscriptionService = new SubscriptionService();

export const getActiveSubscription = functions.https.onCall(
  async (request: functions.https.CallableRequest) => {
    try {
      if (!request.auth) {
        throw new functions.https.HttpsError(
          "unauthenticated",
          "User must be logged in"
        );
      }

      const userId = request.auth.uid;
      const activeSubscription =
        await subscriptionService.getActiveSubscription(userId);

      return {
        success: true,
        activeSubscription,
        hasActiveSubscription: activeSubscription !== null,
      };
    } catch (error: any) {
      console.error("❌ Get active subscription error:", error);
      throw new functions.https.HttpsError("internal", error.message);
    }
  }
);
