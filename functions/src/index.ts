import { setGlobalOptions } from "firebase-functions/v2";
setGlobalOptions({ maxInstances: 10 });

// Subscription functions
export { purchaseSubscription } from "./functions/subscriptions/purchaseSubscription";
export { getActiveSubscription } from "./functions/subscriptions/getActiveSubscription";
export { getSubscriptionPlans } from "./functions/subscriptions/getSubscriptionPlan";

// Your existing functions
export { createRide } from "./functions/rides/createRide";
export { driverAccept } from "./functions/rides/driverAccept";
export { verifyQRCode } from "./functions/rides/verifyQRCode";
export { completeRide } from "./functions/rides/completeRide";
export { getWallet } from "./functions/users/getWallet";
export { addFundsToWallet } from "./functions/users/addFunds";
export { getTransactions } from "./functions/users/getTransactions";
