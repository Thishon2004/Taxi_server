import * as functions from "firebase-functions";

export function validateCreateRideInput(data: any): void {
  if (!data.passengerId) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Passenger ID is required"
    );
  }

  if (
    !data.pickup ||
    !data.pickup.lat ||
    !data.pickup.lng ||
    !data.pickup.address
  ) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Valid pickup location is required"
    );
  }

  if (
    !data.dropoff ||
    !data.dropoff.lat ||
    !data.dropoff.lng ||
    !data.dropoff.address
  ) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Valid dropoff location is required"
    );
  }

  if (!data.vehicleType) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Vehicle type is required"
    );
  }

  if (!data.paymentMethod) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Payment method is required"
    );
  }

  // Validate coordinates
  if (Math.abs(data.pickup.lat) > 90 || Math.abs(data.pickup.lng) > 180) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Invalid pickup coordinates"
    );
  }

  if (Math.abs(data.dropoff.lat) > 90 || Math.abs(data.dropoff.lng) > 180) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Invalid dropoff coordinates"
    );
  }
}

// utils/validators.ts

/**
 * Validate payment amount - பணத் தொகையை சரிபார்க்கும் function
 */
export const validatePaymentAmount = (amount: number): void => {
  if (amount < 100) {
    throw new Error("குறைந்தபட்ச தொகை ₱100 ஆகும்");
  }

  if (amount > 10000) {
    throw new Error("அதிகபட்ச தொகை ₱10,000 ஆகும்");
  }

  if (!Number.isInteger(amount)) {
    throw new Error("தொகை முழு எண்ணாக இருக்க வேண்டும்");
  }
};

/**
 * Validate user ID - பயனர் ID-ஐ சரிபார்க்கும் function
 */
export const validateUserId = (userId: string): void => {
  if (!userId || typeof userId !== "string") {
    throw new Error("சரியான பயனர் ID தேவை");
  }
};
