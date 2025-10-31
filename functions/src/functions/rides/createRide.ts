import * as functions from "firebase-functions";
import * as admin from "firebase-admin";
import { validateCreateRideInput } from "../../utils/validators";
import { calculateEstimatedFare } from "../../services/fareService";
import { generateRideQR } from "../../services/qrService";
import { FieldValue } from "firebase-admin/firestore";
import { triggerMatchmaking } from "./matchmakingService";

// Initialize Firebase Admin if not already done
if (!admin.apps.length) {
  admin.initializeApp();
}

interface CreateRideRequest {
  passengerId: string;
  pickup: {
    lat: number;
    lng: number;
    address: string;
  };
  dropoff: {
    lat: number;
    lng: number;
    address: string;
  };
  vehicleType: string;
  paymentMethod: string;
}

export const createRide = functions.https.onCall(
  async (request: functions.https.CallableRequest<CreateRideRequest>) => {
    const data = request.data;
    // const context = request.auth;

    // 1. Authentication check
    // if (!context || context.uid !== data.passengerId) {
    //   throw new functions.https.HttpsError("unauthenticated", "Unauthorized.");
    // }

    try {
      // 2. Input validation
      validateCreateRideInput(data);

      // 3. Check for active rides
      await checkActiveRides(data.passengerId);

      // 4. Check wallet balance if using ride coins
      if (data.paymentMethod === "ride_coins") {
        await checkWalletBalance(data.passengerId);
      }

      // 5. Calculate estimated fare
      const estimatedFare = await calculateEstimatedFare(
        data.pickup,
        data.dropoff,
        data.vehicleType
      );

      // 6. Generate QR code
      const qrCode = await generateRideQR(data.passengerId);

      // 7. Create ride document
      const rideId = await createRideDocument(data, estimatedFare, qrCode);

      // 8. Trigger matchmaking
      await triggerMatchmaking(rideId, data.pickup);

      return {
        success: true,
        rideId,
        estimatedFare,
        status: "requested",
      };
    } catch (error: any) {
      console.error("❌ Create ride FULL error:", error);
      console.error("❌ Error stack:", error.stack);
      console.error("❌ Error message:", error.message);

      throw new functions.https.HttpsError("internal", "Ride creation failed");
    }
  }
);

// Helper functions (keep the same)
async function checkActiveRides(passengerId: string): Promise<void> {
  const activeRide = await admin
    .firestore()
    .collection("rides")
    .where("passengerId", "==", passengerId)
    .where("status", "in", [
      "requested",
      "matched",
      "accepted",
      "enroute_pickup",
      "arrived",
      "in_progress",
    ])
    .get();

  if (!activeRide.empty) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "You already have an active ride"
    );
  }
}

async function checkWalletBalance(passengerId: string): Promise<void> {
  const userDoc = await admin
    .firestore()
    .collection("users")
    .doc(passengerId)
    .get();

  const wallet = userDoc.data()?.wallet;
  if (!wallet || wallet.rideCoins <= 0) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Insufficient ride coins"
    );
  }
}

async function createRideDocument(
  data: CreateRideRequest,
  estimatedFare: number,
  qrCode: string
): Promise<string> {
  const rideRef = admin.firestore().collection("rides").doc();

  const rideData = {
    rideId: rideRef.id,
    passengerId: data.passengerId,
    driverId: null,
    status: "requested",
    pickup: data.pickup,
    dropoff: data.dropoff,
    vehicleType: data.vehicleType,
    paymentMethod: data.paymentMethod,
    fare: {
      estimated: estimatedFare,
      final: null,
    },
    qrCode,
    timestamps: {
      requestedAt: FieldValue.serverTimestamp(),
    },
  };

  await rideRef.set(rideData);
  return rideRef.id;
}
