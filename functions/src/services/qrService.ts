// functions/src/services/qrService.ts
import * as crypto from "crypto";
import * as functions from "firebase-functions";

// Get QR secret with fallback for local development
const getQRSecret = (): string => {
  try {
    const secret = functions.config().qr?.secret;
    if (!secret) {
      throw new Error("QR secret not configured");
    }
    return secret;
  } catch (error) {
    // Fallback for local development or if config fails
    const fallbackSecret = process.env.QR_SECRET || "local-dev-secret-only";
    console.warn("Using fallback QR secret for development");
    return fallbackSecret;
  }
};

export async function generateRideQR(passengerId: string): Promise<string> {
  const timestamp = Date.now();
  const expiry = timestamp + 30 * 60 * 1000; // 30 minutes expiry

  const QR_SECRET = getQRSecret();
  const data = `${passengerId}:${timestamp}:${expiry}`;
  const signature = crypto
    .createHmac("sha256", QR_SECRET)
    .update(data)
    .digest("hex");

  return `${data}:${signature}`;
}

export function validateQRCode(qrCode: string): {
  isValid: boolean;
  passengerId?: string;
  reason?: string;
} {
  try {
    const QR_SECRET = getQRSecret();
    const parts = qrCode.split(":");

    if (parts.length !== 4) {
      return {
        isValid: false,
        reason: "Invalid QR code format",
      };
    }

    const [passengerId, timestamp, expiry, signature] = parts;

    // Verify signature
    const data = `${passengerId}:${timestamp}:${expiry}`;
    const expectedSignature = crypto
      .createHmac("sha256", QR_SECRET)
      .update(data)
      .digest("hex");

    if (signature !== expectedSignature) {
      return {
        isValid: false,
        reason: "Invalid signature",
      };
    }

    // Check expiry
    if (Date.now() > parseInt(expiry)) {
      return {
        isValid: false,
        reason: "QR code expired",
      };
    }

    return {
      isValid: true,
      passengerId,
    };
  } catch (error) {
    console.error("QR validation error:", error);
    return {
      isValid: false,
      reason: "Verification failed",
    };
  }
}
