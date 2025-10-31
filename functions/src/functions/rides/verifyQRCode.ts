// functions/src/functions/rides/verifyQRCode.ts
import { onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { validateQRCode } from "../../services/qrService";

export const verifyQRCode = onCall(
  {
    maxInstances: 10,
    region: "us-central1",
    timeoutSeconds: 60,
    memory: "256MiB",
    minInstances: 0, // Add this to control cold starts
  },
  async (request) => {
    logger.info("verifyQRCode function invoked", {
      timestamp: new Date().toISOString(),
      auth: request.auth ? true : false,
    });

    try {
      const { qrCode, rideId } = request.data;

      // Validate input
      if (!qrCode || typeof qrCode !== "string") {
        logger.warn("Invalid QR code input", { qrCode: typeof qrCode });
        return {
          isValid: false,
          reason: "QR code is required and must be a string",
        };
      }

      if (!rideId || typeof rideId !== "string") {
        logger.warn("Invalid ride ID input", { rideId: typeof rideId });
        return {
          isValid: false,
          reason: "Ride ID is required",
        };
      }

      // Validate authentication
      if (!request.auth) {
        logger.warn("Unauthorized access attempt");
        return {
          isValid: false,
          reason: "Driver must be authenticated",
        };
      }

      logger.info("Verifying QR code for ride:", {
        rideId,
        qrCodeLength: qrCode.length,
        driverId: request.auth.uid,
      });

      // Use your existing util function
      const result = validateQRCode(qrCode);

      logger.info("QR code validation result:", {
        rideId,
        isValid: result.isValid,
        passengerId: result.passengerId,
      });

      return result;
    } catch (error: any) {
      logger.error("QR verification error:", {
        error: error.message,
        stack: error.stack,
      });

      return {
        isValid: false,
        reason: "Internal server error during QR verification",
      };
    }
  }
);
