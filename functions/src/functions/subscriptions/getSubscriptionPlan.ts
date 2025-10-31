import * as functions from "firebase-functions";
import { SubscriptionService } from "../../services/subscriptionsService";
import * as admin from "firebase-admin";

const subscriptionService = new SubscriptionService();

if (!admin.apps.length) {
  admin.initializeApp();
}

export const getSubscriptionPlans = functions.https.onCall(
  async (request: functions.https.CallableRequest) => {
    try {
      const plans = await subscriptionService.getSubscriptionPlans();

      return {
        success: true,
        plans,
        count: plans.length,
      };
    } catch (error: any) {
      console.error("❌ Get subscription plans error:", error);
      throw new functions.https.HttpsError("internal", error.message);
    }
  }
);
