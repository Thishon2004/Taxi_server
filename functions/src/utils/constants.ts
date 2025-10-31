// utils/constants.ts
export const WALLET_CONSTANTS = {
  MIN_TOPUP_AMOUNT: 100,
  MAX_TOPUP_AMOUNT: 10000,
  DAILY_TOPUP_LIMIT: 20000,
  CURRENCY: "PHP",
} as const;

export const TRANSACTION_TYPES = {
  CREDIT: "credit",
  DEBIT: "debit",
} as const;

export const PAYMENT_METHODS = {
  GCASH: "gcash",
  WALLET: "wallet",
  RIDE_COINS: "ride_coins",
} as const;
