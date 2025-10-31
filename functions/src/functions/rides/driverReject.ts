import * as functions from "firebase-functions";
import * as admin from "firebase-admin";
import { FieldValue } from "firebase-admin/firestore";

export const rejectRide = functions.https.onCall(async (data: any) => {
  const { rideId, driverId } = data;

  try {
    console.log(`❌ Rejecting ride ${rideId} by driver ${driverId}`);

    // Clear driver's pending ride immediately
    await admin.firestore().collection("drivers").doc(driverId).update({
      pendingRideId: null,
      pendingRideAt: null,
    });

    // Add to rejected drivers list
    await admin
      .firestore()
      .collection("rides")
      .doc(rideId)
      .update({
        rejectedByDrivers: FieldValue.arrayUnion(driverId),
      });

    return { success: true, message: "Ride rejected successfully" };
  } catch (error: any) {
    console.error("Reject ride error:", error);
    throw new functions.https.HttpsError("internal", "Failed to reject ride");
  }
});
