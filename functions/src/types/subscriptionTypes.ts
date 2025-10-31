export interface SubscriptionPlan {
  id: string;
  name: string;
  description: string;
  price: number;
  durationLabel: string;
  taxiPoints: number;
  features: string[];
  isPopular?: boolean;
  durationHours: number;
  type: "hourly" | "daily" | "weekly" | "monthly" | "yearly";
  isActive: boolean;
}

export interface SubscriptionPurchase {
  subscriptionId: string;
  userId: string;
  planId: string;
  amount: number;
  paymentMethod: string;
  status: "pending" | "completed" | "failed";
  purchaseDate: FirebaseFirestore.Timestamp;
  expiryDate: FirebaseFirestore.Timestamp;
  transactionId?: string;
  role: "passenger" | "driver";
}

export interface ActiveSubscription {
  planId: string;
  userId: string;
  purchaseId: string;
  expiryDate: FirebaseFirestore.Timestamp;
  isActive: boolean;
  remainingHours: number;
}
