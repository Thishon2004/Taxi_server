import * as admin from "firebase-admin";
import { Wallet, Transaction } from "../types/walletTypes";
import { validatePaymentAmount, validateUserId } from "../utils/validators";

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

if (!admin.apps.length) {
  admin.initializeApp();
}

/**
 * Get collection name based on role
 */
const getCollectionName = (role: "passenger" | "driver"): string => {
  return role === "driver" ? "drivers" : "users";
};

/**
 * Get user's wallet balance
 */
export const getWalletBalance = async (
  userId: string,
  role: "passenger" | "driver" = "passenger"
): Promise<Wallet> => {
  validateUserId(userId);

  try {
    const collectionName = getCollectionName(role);
    const userDoc = await db.collection(collectionName).doc(userId).get();

    if (!userDoc.exists) {
      throw new Error("User not found");
    }

    const userData = userDoc.data();
    const wallet = userData?.wallet;

    // First time user - initialize wallet
    if (!wallet) {
      return await initializeWallet(userId, role);
    }

    return wallet;
  } catch (error) {
    console.error("Error getting wallet balance:", error);
    throw error;
  }
};

/**
 * Initialize wallet for new passenger/driver
 */
export const initializeWallet = async (
  userId: string,
  role: "passenger" | "driver" = "passenger"
): Promise<Wallet> => {
  const defaultWallet: Wallet = {
    currentBalance: 0,
    currency: "PHP",
    rideCoins: 0,
    autoTopup: {
      enabled: false,
      triggerAmount: 200,
      topupAmount: 1000,
    },
  };

  try {
    const collectionName = getCollectionName(role);
    await db.collection(collectionName).doc(userId).set(
      {
        wallet: defaultWallet,
      },
      { merge: true }
    );

    return defaultWallet;
  } catch (error) {
    console.error("Error initializing wallet:", error);
    throw error;
  }
};

/**
 * Add funds to wallet
 */
export const addFunds = async (
  userId: string,
  amount: number,
  paymentMethod: string,
  role: "passenger" | "driver" = "passenger"
): Promise<Transaction> => {
  validateUserId(userId);
  validatePaymentAmount(amount);

  try {
    // Daily limit check
    await checkDailyTopupLimit(userId, amount, role);

    // Create transaction record
    const transaction = await createTransaction({
      userId,
      type: "credit",
      amount,
      description: `${paymentMethod} Top-up`,
      status: "completed",
      paymentMethod,
      role,
    });

    // Update wallet balance
    await updateWalletBalance(userId, amount, "credit", role);

    console.log(`Added ₱${amount} to ${role} ${userId} wallet`);

    return transaction;
  } catch (error) {
    console.error("Error adding funds:", error);

    // Create failed transaction record
    await createTransaction({
      userId,
      type: "credit",
      amount,
      description: `${paymentMethod} Top-up`,
      status: "failed",
      paymentMethod,
      role,
    });

    throw error;
  }
};

/**
 * Deduct ride fare from wallet
 */
export const deductRideFare = async (
  userId: string,
  amount: number,
  rideId: string,
  role: "passenger" | "driver" = "passenger"
): Promise<Transaction> => {
  validateUserId(userId);

  try {
    // Check sufficient balance
    const wallet = await getWalletBalance(userId, role);
    if (wallet.currentBalance < amount) {
      throw new Error("Insufficient balance for ride payment");
    }

    // Create transaction record
    const transaction = await createTransaction({
      userId,
      type: "debit",
      amount: -amount,
      description: `Ride Payment - ${rideId}`,
      status: "completed",
      paymentMethod: "wallet",
      rideId,
      role,
    });

    // Update wallet balance
    await updateWalletBalance(userId, amount, "debit", role);

    console.log(
      `Deducted ₱${amount} from ${role} ${userId} for ride ${rideId}`
    );

    return transaction;
  } catch (error) {
    console.error("Error deducting ride fare:", error);

    // Create failed transaction record
    await createTransaction({
      userId,
      type: "debit",
      amount: -amount,
      description: `Ride Payment Failed - ${rideId}`,
      status: "failed",
      paymentMethod: "wallet",
      rideId,
      role,
    });

    throw error;
  }
};

/**
 * Get transaction history
 */
export const getTransactionHistory = async (
  userId: string,
  role: "passenger" | "driver" = "passenger",
  limit: number = 20
): Promise<Transaction[]> => {
  validateUserId(userId);

  try {
    const transactionsSnapshot = await db
      .collection("transactions")
      .where("userId", "==", userId)
      .where("role", "==", role)
      .orderBy("timestamp", "desc")
      .limit(limit)
      .get();

    return transactionsSnapshot.docs.map((doc) => doc.data() as Transaction);
  } catch (error) {
    console.error("Error getting transaction history:", error);
    throw error;
  }
};

/**
 * Transfer funds from passenger to driver (ride payment)
 */
export const transferRidePayment = async (
  passengerId: string,
  driverId: string,
  amount: number,
  rideId: string
): Promise<{
  passengerTransaction: Transaction;
  driverTransaction: Transaction;
}> => {
  try {
    // Deduct from passenger
    const passengerTransaction = await deductRideFare(
      passengerId,
      amount,
      rideId,
      "passenger"
    );

    // Add to driver
    const driverTransaction = await addFunds(
      driverId,
      amount,
      "ride_payment",
      "driver"
    );

    console.log(
      `Transferred ₱${amount} from passenger ${passengerId} to driver ${driverId} for ride ${rideId}`
    );

    return { passengerTransaction, driverTransaction };
  } catch (error) {
    console.error("Error transferring ride payment:", error);
    throw error;
  }
};

// ==================== HELPER FUNCTIONS ====================

/**
 * Check daily top-up limit
 */
const checkDailyTopupLimit = async (
  userId: string,
  newAmount: number,
  role: "passenger" | "driver" = "passenger"
): Promise<void> => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const transactionsSnapshot = await db
    .collection("transactions")
    .where("userId", "==", userId)
    .where("role", "==", role)
    .where("type", "==", "credit")
    .where("status", "==", "completed")
    .where("timestamp", ">=", admin.firestore.Timestamp.fromDate(today))
    .get();

  const todayTotal = transactionsSnapshot.docs.reduce((total, doc) => {
    const transaction = doc.data() as Transaction;
    return total + transaction.amount;
  }, 0);

  if (todayTotal + newAmount > 20000) {
    throw new Error("Daily top-up limit of ₱20,000 exceeded");
  }
};

/**
 * Create transaction record
 */
const createTransaction = async (
  transactionData: Omit<Transaction, "transactionId" | "timestamp">
): Promise<Transaction> => {
  const transactionId = `txn_${Date.now()}_${Math.random()
    .toString(36)
    .substr(2, 9)}`;
  const timestamp = admin.firestore.Timestamp.now();

  const transaction: Transaction = {
    ...transactionData,
    transactionId,
    timestamp,
  };

  try {
    await db.collection("transactions").doc(transactionId).set(transaction);
    return transaction;
  } catch (error) {
    console.error("Error creating transaction:", error);
    throw error;
  }
};

/**
 * Update wallet balance
 */
const updateWalletBalance = async (
  userId: string,
  amount: number,
  operation: "credit" | "debit",
  role: "passenger" | "driver" = "passenger"
): Promise<void> => {
  const updateAmount = operation === "credit" ? amount : -amount;
  const collectionName = getCollectionName(role);

  const updateData = {
    "wallet.currentBalance": admin.firestore.FieldValue.increment(updateAmount),
  };

  try {
    await db.collection(collectionName).doc(userId).update(updateData);
  } catch (error) {
    console.error("Error updating wallet balance:", error);
    throw error;
  }
};
