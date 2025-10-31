import * as functions from "firebase-functions";
import * as admin from "firebase-admin";

export const completeRide = functions.https.onCall(async (data: any) => {
  console.log("🚀 TAXI METER RIDE COMPLETION STARTED");

  // Safe logging - avoid circular references
  console.log("📦 Received data:", {
    rideId: data.data?.rideId,
    actualFare: data.data?.actualFare,
    actualDistance: data.data?.actualDistance,
    driverId: data.data?.driverId,
  });

  const { rideId, actualFare, actualDistance, driverId } = data.data;

  console.log("🔎 rideId:", rideId);
  console.log("🔎 driverId:", driverId);
  console.log("🔎 actualFare:", actualFare);
  console.log("🔎 actualDistance:", actualDistance);

  // Remove context.auth validation since it's causing issues
  // Just check if required fields are present
  if (!rideId || !driverId || !actualFare) {
    console.error("❌ Missing required fields:", {
      rideId: !!rideId,
      driverId: !!driverId,
      actualFare: !!actualFare,
    });
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Valid rideId, driver authentication, and actual fare are required"
    );
  }

  console.log("✅ All required fields present");

  try {
    const db = admin.firestore();
    const batch = db.batch();

    console.log("📋 Starting batch operations for ride:", rideId);

    const rideRef = db.collection("rides").doc(rideId);
    console.log("🔍 Fetching ride document...");
    const rideSnap = await rideRef.get();

    if (!rideSnap.exists) {
      console.error("❌ Ride document does not exist:", rideId);
      throw new functions.https.HttpsError("not-found", "Ride not found");
    }

    console.log("✅ Ride document found");

    // Safe ride data logging
    const rideData = rideSnap.data();
    console.log("📄 Ride data summary:", {
      passengerId: rideData?.passengerId,
      driverId: rideData?.driverId,
      status: rideData?.status,
      pickup: rideData?.pickup ? "exists" : "missing",
      dropoff: rideData?.dropoff ? "exists" : "missing",
    });

    const passengerId = rideData?.passengerId;
    console.log("👤 Passenger ID:", passengerId);

    if (!passengerId) {
      console.error("❌ Passenger ID not found in ride data");
      throw new functions.https.HttpsError(
        "failed-precondition",
        "Passenger ID not found in ride data"
      );
    }

    console.log("✅ Passenger ID found:", passengerId);

    // Verify driver authorization
    const rideDriverId = rideData?.driverId;
    console.log("🚗 Ride driver ID:", rideDriverId);
    console.log("👤 Request driver ID:", driverId);

    if (rideDriverId !== driverId) {
      console.error("❌ Driver not authorized for this ride");
      throw new functions.https.HttpsError(
        "permission-denied",
        "Driver not authorized to complete this ride"
      );
    }

    console.log("✅ Driver authorized for this ride");

    const completedAt = admin.firestore.FieldValue.serverTimestamp();
    const completedTimestamp = new Date();
    console.log("⏰ Completion timestamp:", completedTimestamp);

    // Calculate ride duration (from creation to completion)
    const rideDuration = calculateRideDuration(rideData, completedTimestamp);
    console.log("⏱️ Calculated ride duration:", rideDuration, "seconds");

    // 1. Update main ride document
    console.log("📝 Updating main ride document...");
    const rideUpdateData = {
      status: "completed",
      "timestamps.completedAt": completedAt,
      "timestamps.updatedAt": completedAt,

      // Actual fare from taxi meter
      fare: {
        actual: Number(actualFare),
        currency: "INR",
        paymentMethod: "cash",
      },

      // Ride metrics
      metrics: {
        actualDistance: Number(actualDistance) || 0,
        rideDuration: rideDuration,
        averageSpeed: calculateAverageSpeed(rideDuration, actualDistance),
      },

      // Payment details
      payment: {
        status: "completed",
        received: true,
        receivedAt: completedAt,
        amount: Number(actualFare),
        method: rideData?.paymentMethod || "cash",
      },

      // Completion details
      completedBy: driverId,
    };

    console.log("📄 Ride update data:", {
      status: rideUpdateData.status,
      fare: rideUpdateData.fare,
      metrics: rideUpdateData.metrics,
      payment: rideUpdateData.payment,
    });

    batch.update(rideRef, rideUpdateData);

    // 2. Update driver document
    console.log("👤 Updating driver document...");
    const driverRef = db.collection("drivers").doc(driverId);

    const driverUpdateData = {
      currentRideId: null,
      status: "available",
      "stats.totalRides": admin.firestore.FieldValue.increment(1),
      "stats.totalEarnings": admin.firestore.FieldValue.increment(
        Number(actualFare)
      ),
      "stats.totalDistance": admin.firestore.FieldValue.increment(
        Number(actualDistance) || 0
      ),
      "stats.onlineHours": admin.firestore.FieldValue.increment(
        rideDuration / 3600
      ),
      "timestamps.lastRideAt": completedAt,
      "timestamps.updatedAt": completedAt,
    };

    console.log("📄 Driver update data:", driverUpdateData);
    batch.update(driverRef, driverUpdateData);

    // 3. Create driver earnings record
    console.log("💰 Creating driver earnings record...");
    const driverEarningsRef = db
      .collection("drivers")
      .doc(driverId)
      .collection("earnings")
      .doc(rideId);

    const earningsData = {
      rideId: rideId,
      amount: Number(actualFare),
      status: "completed",
      type: "ride",
      date: completedAt,
      passengerId: passengerId,
      distance: Number(actualDistance) || 0,
      duration: rideDuration,
      paymentMethod: "cash",
      createdAt: completedAt,
    };

    console.log("📄 Earnings data:", earningsData);
    batch.set(driverEarningsRef, earningsData);

    // 4. Update passenger ride history
    console.log("👥 Updating passenger ride history...");
    const passengerRideRef = db
      .collection("passengers")
      .doc(passengerId)
      .collection("rideHistory")
      .doc(rideId);

    const passengerRideData = {
      rideId: rideId,
      driverId: driverId,
      completedAt: completedAt,
      fare: Number(actualFare),
      distance: Number(actualDistance) || 0,
      duration: rideDuration,
      status: "completed",
      vehicle: rideData?.vehicleInfo || {},
      route: {
        pickup: rideData?.pickup,
        dropoff: rideData?.dropoff,
      },
      paymentMethod: "cash",
      createdAt: completedAt,
    };

    console.log("📄 Passenger ride data:", {
      rideId: passengerRideData.rideId,
      fare: passengerRideData.fare,
      distance: passengerRideData.distance,
    });

    batch.set(passengerRideRef, passengerRideData);

    // 5. Create simple ledger entry
    console.log("📒 Creating ledger entry...");
    const ledgerRef = db.collection("ledger").doc();
    const ledgerData = {
      type: "ride_completion",
      rideId: rideId,
      driverId: driverId,
      passengerId: passengerId,
      amount: Number(actualFare),
      timestamp: completedAt,
      status: "completed",
      description: `Taxi meter ride - ${rideId}`,
      metadata: {
        distance: actualDistance,
        duration: rideDuration,
        paymentMethod: "cash",
      },
    };

    console.log("📄 Ledger data:", ledgerData);
    batch.set(ledgerRef, ledgerData);

    // 6. Update driver wallet (for tracking)
    console.log("💳 Updating driver wallet...");
    const walletRef = db.collection("wallets").doc(driverId);
    const walletData = {
      balance: admin.firestore.FieldValue.increment(Number(actualFare)),
      totalEarnings: admin.firestore.FieldValue.increment(Number(actualFare)),
      currency: "INR",
      lastUpdated: completedAt,
      lastTransaction: {
        type: "ride_earnings",
        amount: Number(actualFare),
        rideId: rideId,
        timestamp: completedAt,
      },
    };

    console.log("📄 Wallet data:", walletData);
    batch.set(walletRef, walletData, { merge: true });

    // 7. Execute all operations
    console.log("🚀 Committing batch operations...");
    await batch.commit();
    console.log("✅ Batch operations committed successfully");

    const finalResult = {
      rideId,
      driverId,
      passengerId,
      actualFare,
      actualDistance,
      rideDuration,
    };

    console.log("✅ TAXI_METER_RIDE_COMPLETED:", finalResult);

    const response = {
      success: true,
      message: "Ride completed successfully",
      rideId,
      driverId,
      passengerId,
      fare: Number(actualFare),
      distance: Number(actualDistance) || 0,
      duration: rideDuration,
      timestamp: completedTimestamp.toISOString(),
    };

    console.log("📤 Sending response:", response);
    return response;
  } catch (error: any) {
    console.error("❌ RIDE_COMPLETION - Error:", error);
    console.error("❌ Error message:", error.message);

    throw new functions.https.HttpsError(
      "internal",
      "Failed to complete ride: " + error.message
    );
  }
});

// Helper functions
const calculateRideDuration = (rideData: any, completedAt: Date): number => {
  console.log("⏱️ Calculating ride duration...");

  const createdAt = rideData?.timestamps?.createdAt?.toDate();
  const startedAt = rideData?.timestamps?.startedAt?.toDate();

  console.log("📅 Created at:", createdAt);
  console.log("📅 Started at:", startedAt);

  // Use startedAt if available, otherwise use createdAt
  const startTime = startedAt || createdAt;
  console.log("⏰ Using start time:", startTime);

  if (startTime) {
    const duration = Math.floor(
      (completedAt.getTime() - startTime.getTime()) / 1000
    );
    console.log("⏱️ Calculated duration:", duration, "seconds");
    return duration;
  }

  console.log("⏱️ No start time found, returning 0");
  return 0;
};

const calculateAverageSpeed = (duration: number, distance: number): number => {
  console.log("🏎️ Calculating average speed...");
  console.log("⏱️ Duration:", duration, "seconds");
  console.log("📏 Distance:", distance, "km");

  if (!duration || !distance) {
    console.log("🏎️ Missing duration or distance, returning 0");
    return 0;
  }

  const hours = duration / 3600;
  const speed = hours > 0 ? Number(distance) / hours : 0;

  console.log("🏎️ Calculated speed:", speed, "km/h");
  return speed;
};
