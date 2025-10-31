// services/paymentService.ts
import { getWalletBalance } from "./walletService";

/**
 * Process ride payment - ரைட் கட்டணத்தை process செய்யும் function
 */
export const processRidePayment = async (
  userId: string,
  amount: number,
  rideId: string,
  paymentMethod: string
): Promise<any> => {
  try {
    switch (paymentMethod) {
      case "wallet":
        // Direct deduction from wallet - வாலட்டில் இருந்து நேரடியாக கழிக்க
        const { deductRideFare } = await import("./walletService.js");
        return await deductRideFare(userId, amount, rideId);

      case "gcash":
        // For GCash - ride completion time-ல் process செய்ய
        // இப்போது mock செய்ய
        return await reserveGCashPayment(userId, amount, rideId);

      case "ride_coins":
        // Ride coins use செய்ய
        return await processRideCoinsPayment(userId, amount, rideId);

      default:
        throw new Error("தவறான பேமெண்ட் மெத்தட்");
    }
  } catch (error) {
    console.error("ரைட் கட்டணம் process செய்யும் போது பிழை:", error);
    throw error;
  }
};

/**
 * Check if user can pay for ride - பயனரால் ரைட் கட்டணம் செலுத்த முடியுமா என்று சரிபார்க்க
 */
export const checkPaymentEligibility = async (
  userId: string,
  amount: number,
  paymentMethod: string
): Promise<boolean> => {
  try {
    if (paymentMethod === "wallet") {
      const wallet = await getWalletBalance(userId);
      return wallet.currentBalance >= amount;
    }

    // GCash and ride_coins always eligible for now
    // GCash மற்றும் ride_coins-க்கு இப்போது எப்போதும் eligible
    return true;
  } catch (error) {
    console.error("பேமெண்ட் எலிஜிபிலிட்டி சரிபார்க்கும் போது பிழை:", error);
    return false;
  }
};

// ==================== HELPER FUNCTIONS - உதவி functions ====================

/**
 * Reserve GCash payment (mock) - GCash பேமெண்ட்டை reserve செய்ய (mock)
 */
const reserveGCashPayment = async (
  userId: string,
  amount: number,
  rideId: string
): Promise<any> => {
  // GCash API கிடைக்கும் வரை mock செய்ய
  return {
    success: true,
    paymentMethod: "gcash",
    amount,
    rideId,
    status: "reserved",
    message: "GCash பேமெண்ட் reserve செய்யப்பட்டது",
  };
};

/**
 * Process ride coins payment - ரைட் coins use செய்ய
 */
const processRideCoinsPayment = async (
  userId: string,
  amount: number,
  rideId: string
): Promise<any> => {
  // Ride coins logic - இன்னும் implement செய்ய வேண்டும்
  return {
    success: true,
    paymentMethod: "ride_coins",
    amount,
    rideId,
    status: "completed",
    message: "ரைட் coins use செய்யப்பட்டது",
  };
};
