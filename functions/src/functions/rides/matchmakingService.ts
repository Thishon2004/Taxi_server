import * as admin from "firebase-admin";
import { FieldValue } from "firebase-admin/firestore";

const MAX_DISTANCE_KM = 5;
const DRIVER_RESPONSE_TIMEOUT = 30000; // 30 seconds

export async function triggerMatchmaking(
  rideId: string,
  pickup: { lat: number; lng: number }
) {
  try {
    console.log(`🚗 Starting matchmaking for ride: ${rideId}`);

    // Find nearby drivers
    const nearbyDrivers = await findNearbyDrivers(pickup, MAX_DISTANCE_KM);

    if (nearbyDrivers.length === 0) {
      console.log("❌ No drivers found nearby");
      await updateRideStatus(rideId, "no_drivers_available");
      return;
    }

    console.log(`📍 Found ${nearbyDrivers.length} nearby drivers`);

    // Start the matching process
    await startDriverMatching(rideId, pickup, nearbyDrivers);
  } catch (error) {
    console.error("Matchmaking error:", error);
    await updateRideStatus(rideId, "matchmaking_failed");
  }
}

async function findNearbyDrivers(
  pickup: { lat: number; lng: number },
  maxDistanceKm: number
) {
  console.log("🔍 Finding nearby drivers for pickup:", pickup);

  try {
    // FIX: Use 'isOnline' instead of 'onlineState'
    const driversSnapshot = await admin
      .firestore()
      .collection("drivers")
      .where("isOnline", "==", true) // ← Changed to 'isOnline'
      .get();

    console.log(`📊 Total online drivers: ${driversSnapshot.size}`);

    const nearbyDrivers = [];

    for (const doc of driversSnapshot.docs) {
      const driver = doc.data();

      console.log(`🔍 Driver ${doc.id} FULL DATA:`, JSON.stringify(driver));

      console.log(`🔍 Checking driver: ${doc.id}`, {
        isOnline: driver.isOnline, // ← Updated field name
        currentLocation: driver.currentLocation,
      });

      if (
        driver.currentLocation &&
        driver.currentLocation.latitude &&
        driver.currentLocation.longitude
      ) {
        const distance = calculateDistance(
          pickup.lat,
          pickup.lng,
          driver.currentLocation.latitude, // ← This is correct
          driver.currentLocation.longitude // ← This is correct
        );

        console.log(`📏 Driver ${doc.id} distance: ${distance.toFixed(2)}km`);

        if (distance <= maxDistanceKm) {
          nearbyDrivers.push({
            driverId: doc.id,
            distance,
            ...driver,
          });
          console.log(
            `✅ Driver ${doc.id} added - distance: ${distance.toFixed(2)}km`
          );
        }
      }
    }

    console.log(`🎯 Nearby drivers found: ${nearbyDrivers.length}`);
    return nearbyDrivers.sort((a, b) => a.distance - b.distance);
  } catch (error) {
    console.error("❌ Error finding nearby drivers:", error);
    return [];
  }
}

function calculateDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

async function startDriverMatching(
  rideId: string,
  pickup: any,
  drivers: any[]
) {
  let currentDriverIndex = 0;

  while (currentDriverIndex < drivers.length) {
    const driver = drivers[currentDriverIndex];

    console.log(`📱 Sending ride request to driver: ${driver.driverId}`);

    // Send push notification to driver
    await sendRideRequestToDriver(rideId, driver.driverId, pickup);

    // Wait for driver response or timeout
    const accepted = await waitForDriverResponse(rideId, driver.driverId);

    if (accepted) {
      console.log(`✅ Driver ${driver.driverId} accepted the ride`);
      return; // Ride matched successfully
    }

    console.log(
      `❌ Driver ${driver.driverId} didn't accept, trying next driver`
    );
    currentDriverIndex++;
  }

  // No drivers accepted
  console.log("❌ No drivers accepted the ride");
  await updateRideStatus(rideId, "cancelled_no_drivers");
}

async function waitForDriverResponse(
  rideId: string,
  driverId: string
): Promise<boolean> {
  return new Promise((resolve) => {
    let responded = false;

    // Listen for driver acceptance OR rejection
    const unsubscribe = admin
      .firestore()
      .collection("rides")
      .doc(rideId)
      .onSnapshot((snapshot) => {
        const ride = snapshot.data();

        // ✅ ACCEPTED - Driver accepted
        if (ride?.driverId === driverId && ride?.status === "accepted") {
          responded = true;
          resolve(true);
          unsubscribe();
        }

        // ✅ REJECTED - Driver rejected (added to rejected list)
        if (ride?.rejectedByDrivers?.includes(driverId)) {
          responded = true;
          resolve(false);
          unsubscribe();
        }

        // ✅ CANCELLED - Ride cancelled by passenger
        if (ride?.status === "cancelled") {
          responded = true;
          resolve(false);
          unsubscribe();
        }
      });

    // Timeout after 30 seconds (only if no response)
    setTimeout(() => {
      if (!responded) {
        console.log(`⏰ Timeout for driver: ${driverId}`);
        resolve(false);
        unsubscribe();
      }
    }, DRIVER_RESPONSE_TIMEOUT);
  });
}
async function sendRideRequestToDriver(
  rideId: string,
  driverId: string,
  pickup: any
) {
  try {
    console.log(`📲 Sending FCM to driver ${driverId}`);

    // Get driver's FCM token
    const driverDoc = await admin
      .firestore()
      .collection("drivers")
      .doc(driverId)
      .get();
    const driverData = driverDoc.data();

    if (!driverData?.fcmToken) {
      console.log(`❌ No FCM token for driver: ${driverId}`);
      return;
    }

    console.log(`✅ FCM Token found: ${driverData.fcmToken}`);

    // Update driver's pending ride
    await admin.firestore().collection("drivers").doc(driverId).update({
      pendingRideId: rideId,
      pendingRideAt: FieldValue.serverTimestamp(),
    });

    // Get ride details
    const rideDoc = await admin
      .firestore()
      .collection("rides")
      .doc(rideId)
      .get();
    const rideData = rideDoc.data();

    // ✅ CORRECT FCM MESSAGE FORMAT
    const message: any = {
      token: driverData.fcmToken,
      notification: {
        title: "🚗 New Ride Request",
        body: `Pickup: ${pickup.address?.substring(0, 30)}...`,
      },
      data: {
        rideId: rideId,
        type: "ride_request",
        pickupAddress: pickup.address,
        pickupLat: pickup.lat.toString(),
        pickupLng: pickup.lng.toString(),
        estimatedFare: rideData?.fare?.estimated?.toString() || "100",
        timestamp: Date.now().toString(),
      },
      android: {
        priority: "high",
        notification: {
          // ✅ CORRECT Android notification fields
          title: "🚗 New Ride Request",
          body: `Pickup: ${pickup.address?.substring(0, 30)}...`,
          channelId: "ride_requests_channel",
          // Use 'default_sound' instead of 'sound'
          // Use 'default_vibration_pattern' instead of 'vibrationPattern'
        },
      },
      apns: {
        payload: {
          aps: {
            sound: "default",
            badge: 1,
            alert: {
              title: "🚗 New Ride Request",
              body: `Pickup: ${pickup.address?.substring(0, 30)}...`,
            },
            // iOS critical alert
            "interruption-level": "critical",
          },
        },
      },
      webpush: {
        headers: {
          Urgency: "high",
        },
        notification: {
          title: "🚗 New Ride Request",
          body: `Pickup: ${pickup.address?.substring(0, 30)}...`,
          icon: "/icon.png",
        },
      },
    };

    console.log("📤 Sending FCM message...");

    // Send FCM
    const response = await admin.messaging().send(message);
    console.log(`✅ FCM sent successfully:`, response);
  } catch (error: any) {
    console.error(`❌ FCM error:`, error);

    // More detailed error logging
    if (error.errorInfo) {
      console.error("FCM Error details:", error.errorInfo);
    }
  }
}

async function updateRideStatus(rideId: string, status: string) {
  await admin.firestore().collection("rides").doc(rideId).update({
    status,
    matchmakingStatus: "completed",
  });
}
