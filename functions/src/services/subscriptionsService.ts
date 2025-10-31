import * as admin from "firebase-admin";
import {
  SubscriptionPlan,
  SubscriptionPurchase,
  ActiveSubscription,
} from "../types/subscriptionTypes";
import { deductRideFare } from "./walletService";

// Initialize Firebase Admin
if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

export class SubscriptionService {
  /**
   * Get all available subscription plans
   */
  async getSubscriptionPlans(): Promise<SubscriptionPlan[]> {
    try {
      const plansSnapshot = await db
        .collection("subscriptionPlans")
        .where("isActive", "==", true)
        .orderBy("price", "asc")
        .get();

      if (plansSnapshot.empty) {
        // ✅ AUTO-INITIALIZE PLANS IF COLLECTION IS EMPTY
        console.log(
          "No subscription plans found, initializing default plans..."
        );
        await this.initializeDefaultPlans();

        // Get plans again after initialization
        const newPlansSnapshot = await db
          .collection("subscriptionPlans")
          .where("isActive", "==", true)
          .orderBy("price", "asc")
          .get();

        return newPlansSnapshot.docs.map(
          (doc) => ({ id: doc.id, ...doc.data() } as SubscriptionPlan)
        );
      }

      return plansSnapshot.docs.map(
        (doc) => ({ id: doc.id, ...doc.data() } as SubscriptionPlan)
      );
    } catch (error) {
      console.error("Error getting subscription plans:", error);
      return this.getDefaultPlans();
    }
  }

  /**
   * Initialize default subscription plans in Firestore
   */
  async initializeDefaultPlans(): Promise<void> {
    try {
      const defaultPlans = this.getDefaultPlans();

      const batch = db.batch();

      defaultPlans.forEach((plan) => {
        const planRef = db.collection("subscriptionPlans").doc(plan.id);
        batch.set(planRef, plan);
      });

      await batch.commit();
      console.log("✅ Default subscription plans initialized successfully");
    } catch (error) {
      console.error("❌ Error initializing default plans:", error);
      throw error;
    }
  }

  /**
   * Purchase subscription plan
   */
  async purchaseSubscription(
    userId: string,
    planId: string,
    paymentMethod: string = "wallet",
    role: "passenger" | "driver" = "passenger"
  ): Promise<SubscriptionPurchase> {
    try {
      console.log(`🔄 Purchasing subscription: ${planId} for user ${userId}`);

      // 1. Get plan details
      const plan = await this.getPlanById(planId);
      if (!plan) {
        throw new Error("Subscription plan not found");
      }

      // 2. Process payment using backend wallet service
      const transaction = await deductRideFare(
        userId,
        plan.price,
        `subscription_${planId}`,
        role
      );

      // 3. Calculate expiry date
      const purchaseDate = new Date();
      const expiryDate = new Date(
        purchaseDate.getTime() + plan.durationHours * 60 * 60 * 1000
      );

      // 4. Create subscription purchase record
      const purchaseId = `sub_${Date.now()}_${Math.random()
        .toString(36)
        .substr(2, 9)}`;

      const purchaseData: SubscriptionPurchase = {
        subscriptionId: purchaseId,
        userId,
        planId,
        amount: plan.price,
        paymentMethod,
        status: "completed",
        purchaseDate: admin.firestore.Timestamp.fromDate(purchaseDate),
        expiryDate: admin.firestore.Timestamp.fromDate(expiryDate),
        transactionId: transaction.transactionId,
        role,
      };

      await db
        .collection("subscriptionPurchases")
        .doc(purchaseId)
        .set(purchaseData);

      // 5. Update active subscription
      await this.updateActiveSubscription(
        userId,
        planId,
        purchaseId,
        expiryDate
      );

      console.log(`✅ Subscription purchased: ${plan.name} for user ${userId}`);

      return purchaseData;
    } catch (error: any) {
      console.error("❌ Error purchasing subscription:", error);

      // Create failed purchase record
      await this.createFailedPurchase(
        userId,
        planId,
        paymentMethod,
        error.message,
        role
      );

      throw error;
    }
  }

  /**
   * Get user's active subscription
   */
  async getActiveSubscription(
    userId: string
  ): Promise<ActiveSubscription | null> {
    try {
      const activeSubDoc = await db
        .collection("activeSubscriptions")
        .doc(userId)
        .get();

      if (!activeSubDoc.exists) {
        return null;
      }

      const activeSub = activeSubDoc.data() as ActiveSubscription;

      // Check if subscription is still active
      const now = new Date();
      const expiryDate = activeSub.expiryDate.toDate();

      if (expiryDate < now) {
        // Subscription expired, update status
        await db.collection("activeSubscriptions").doc(userId).update({
          isActive: false,
        });
        return null;
      }

      // Calculate remaining hours
      const remainingMs = expiryDate.getTime() - now.getTime();
      const remainingHours = Math.ceil(remainingMs / (1000 * 60 * 60));

      return {
        ...activeSub,
        remainingHours,
      };
    } catch (error) {
      console.error("Error getting active subscription:", error);
      return null;
    }
  }

  /**
   * Check if user has active subscription
   */
  async hasActiveSubscription(userId: string): Promise<boolean> {
    const activeSub = await this.getActiveSubscription(userId);
    return activeSub !== null && activeSub.isActive;
  }

  // ==================== PRIVATE HELPER METHODS ====================

  private async getPlanById(planId: string): Promise<SubscriptionPlan | null> {
    try {
      const planDoc = await db
        .collection("subscriptionPlans")
        .doc(planId)
        .get();
      if (!planDoc.exists) {
        return null;
      }
      return { id: planDoc.id, ...planDoc.data() } as SubscriptionPlan;
    } catch (error) {
      console.error("Error getting plan by ID:", error);
      return null;
    }
  }

  private async updateActiveSubscription(
    userId: string,
    planId: string,
    purchaseId: string,
    expiryDate: Date
  ): Promise<void> {
    const activeSubData: ActiveSubscription = {
      planId,
      userId,
      purchaseId,
      expiryDate: admin.firestore.Timestamp.fromDate(expiryDate),
      isActive: true,
      remainingHours: 0,
    };

    await db.collection("activeSubscriptions").doc(userId).set(activeSubData);
  }

  private async createFailedPurchase(
    userId: string,
    planId: string,
    paymentMethod: string,
    errorMessage: string,
    role: "passenger" | "driver"
  ): Promise<void> {
    const failedPurchaseId = `sub_failed_${Date.now()}`;
    await db.collection("subscriptionPurchases").doc(failedPurchaseId).set({
      subscriptionId: failedPurchaseId,
      userId,
      planId,
      amount: 0,
      paymentMethod,
      status: "failed",
      purchaseDate: admin.firestore.Timestamp.now(),
      error: errorMessage,
      role,
    });
  }

  private getDefaultPlans(): SubscriptionPlan[] {
    return [
      {
        id: "per_12h",
        name: "12 Hours",
        description: "Taxi Plan for half a day",
        price: 50,
        durationLabel: "12 hours",
        taxiPoints: 0.25,
        features: [
          "Unlimited Rides for 12 hours",
          "Access Premium App Features",
          "Basic Customer Support",
          "Earn Rewards (0.25 Taxi Points)",
        ],
        durationHours: 12,
        type: "hourly",
        isActive: true,
      },
      {
        id: "daily",
        name: "Daily",
        description: "Perfect for regular shifts",
        price: 100,
        durationLabel: "24 hours",
        taxiPoints: 0.5,
        features: [
          "Unlimited Rides for 24 hours",
          "Access Premium App Features",
          "Basic Customer Support",
          "Earn Rewards (0.50 Taxi Points)",
        ],
        durationHours: 24,
        type: "daily",
        isActive: true,
      },
      {
        id: "weekly",
        name: "Weekly",
        description: "Save more on a week-long plan",
        price: 200,
        durationLabel: "A Week",
        taxiPoints: 0.75,
        features: [
          "Unlimited Rides for a Week",
          "Access Premium App Features",
          "Basic Customer Support",
          "Earn Rewards (0.75 Taxi Points)",
        ],
        isPopular: true,
        durationHours: 168,
        type: "weekly",
        isActive: true,
      },
      {
        id: "monthly",
        name: "Monthly",
        description: "Best value for daily commitment",
        price: 300,
        durationLabel: "A Month",
        taxiPoints: 1.0,
        features: [
          "Unlimited Rides for a Month",
          "Access Premium App Features",
          "Basic Customer Support",
          "Earn Rewards (1 Taxi Point)",
        ],
        durationHours: 720,
        type: "monthly",
        isActive: true,
      },
      {
        id: "yearly",
        name: "Yearly",
        description: "Ultimate savings with annual commitment",
        price: 400,
        durationLabel: "A Year",
        taxiPoints: 1.0,
        features: [
          "Unlimited Rides for a Year",
          "Access Premium App Features",
          "Basic Customer Support",
          "Earn Rewards (1 Taxi Point)",
        ],
        durationHours: 8760,
        type: "yearly",
        isActive: true,
      },
    ];
  }
}

export const subscriptionService = new SubscriptionService();
