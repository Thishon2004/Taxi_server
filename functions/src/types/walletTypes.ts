export interface Wallet {
  currentBalance: number;
  currency: string;
  rideCoins: number;
  autoTopup?: {
    enabled: boolean;
    triggerAmount: number;
    topupAmount: number;
  };
}

export interface Transaction {
  transactionId: string;
  userId: string;
  type: "credit" | "debit";
  amount: number;
  description: string;
  status: "pending" | "completed" | "failed";
  paymentMethod: string;
  role: "passenger" | "driver"; // NEW: Added role field
  rideId?: string;
  timestamp: any;
  referenceId?: string;
}

// ... other types remain same, just add role where needed
