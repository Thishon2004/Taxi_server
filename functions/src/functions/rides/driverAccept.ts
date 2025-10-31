import * as functions from "firebase-functions";
import * as admin from "firebase-admin";

export const driverAccept = functions.https.onCall(async (data: any) => {
  console.log("🚀 DRIVER ACCEPT FUNCTION STARTED");

  const { rideId, driverId } = data.data || {};

  console.log("🔎 rideId:", rideId);
  console.log("🔎 driverId:", driverId);

  if (!rideId || !driverId) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Valid rideId and driverId are required"
    );
  }

  try {
    const rideRef = admin.firestore().collection("rides").doc(rideId);
    const rideSnap = await rideRef.get();

    if (!rideSnap.exists) {
      throw new functions.https.HttpsError("not-found", "Ride not found");
    }

    const rideData = rideSnap.data();
    const passengerId = rideData?.passengerId;

    if (!passengerId) {
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Passenger ID not found in ride data"
      );
    }

    // Update ride status and initialize chat in a batch
    const batch = admin.firestore().batch();

    // Update ride document
    batch.update(rideRef, {
      driverId,
      status: "accepted",
      chatId: rideId,
      "timestamps.acceptedAt": admin.firestore.FieldValue.serverTimestamp(),
      "timestamps.updatedAt": admin.firestore.FieldValue.serverTimestamp(),
    });

    // Create chat document
    const chatRef = admin.firestore().collection("chats").doc(rideId);
    const chatData = {
      metadata: {
        rideId,
        driverId,
        passengerId,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        isActive: true,
      },
      messages: [],
    };
    batch.set(chatRef, chatData);

    // Commit both operations
    await batch.commit();

    console.log("✅ DRIVER_ACCEPT - Ride accepted and chat initialized:", {
      rideId,
      driverId,
      passengerId,
    });

    return {
      success: true,
      message: "Ride accepted successfully",
      rideId,
      driverId,
      passengerId,
      chatId: rideId,
    };
  } catch (error: any) {
    console.error("❌ DRIVER_ACCEPT - Error:", error);
    throw new functions.https.HttpsError("internal", "Failed to accept ride");
  }
});
