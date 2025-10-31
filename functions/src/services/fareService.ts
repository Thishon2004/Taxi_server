import * as admin from "firebase-admin";

interface PricingRules {
  baseFare: number;
  costPerKm: number;
  costPerMinute: number;
  vehicleMultipliers: {
    [key: string]: number;
  };
}

export async function calculateEstimatedFare(
  pickup: { lat: number; lng: number },
  dropoff: { lat: number; lng: number },
  vehicleType: string
): Promise<number> {
  try {
    // Get pricing rules from system_config
    const configDoc = await admin
      .firestore()
      .collection("system_config")
      .doc("global")
      .get();

    const pricingRules = (configDoc.data()?.pricingRules as PricingRules) || {
      baseFare: 50,
      costPerKm: 15,
      costPerMinute: 2,
      vehicleMultipliers: {
        standard: 1.0,
        premium: 1.5,
        xl: 1.8,
      },
    };

    // Calculate distance (simplified - in production use Google Distance Matrix API)
    const distance = calculateHaversineDistance(pickup, dropoff);

    // Calculate time (simplified - assume 2 minutes per km in traffic)
    const estimatedTime = distance * 2; // minutes

    // Calculate base fare
    let fare = pricingRules.baseFare;
    fare += distance * pricingRules.costPerKm;
    fare += estimatedTime * pricingRules.costPerMinute;

    // Apply vehicle multiplier
    const multiplier = pricingRules.vehicleMultipliers[vehicleType] || 1.0;
    fare *= multiplier;

    // Round to nearest whole number
    return Math.round(fare);
  } catch (error) {
    console.error("Fare calculation error:", error);
    // Return default fare if calculation fails
    return 100;
  }
}

function calculateHaversineDistance(
  point1: { lat: number; lng: number },
  point2: { lat: number; lng: number }
): number {
  const R = 6371; // Earth radius in km
  const dLat = ((point2.lat - point1.lat) * Math.PI) / 180;
  const dLng = ((point2.lng - point1.lng) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((point1.lat * Math.PI) / 180) *
      Math.cos((point2.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c; // Distance in km

  return distance;
}
