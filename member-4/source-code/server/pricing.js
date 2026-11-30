const BASE_PRICES = new Map([
  [60, 50000],
  [120, 70000],
  [180, 100000]
]);

const LATE_FEE_PER_30_MINUTES = 30000;
const RESIDENT_DISCOUNT_RATE = 0.4;

function getPricingPolicy(db, durationMinutes) {
  const duration = Number(durationMinutes);
  if (db) {
    const row = db.prepare(`
      SELECT duration_minutes, base_price, late_fee_per_30min, resident_discount_rate
      FROM pricing_policies
      WHERE duration_minutes = ? AND active = 1
      ORDER BY effective_from DESC, policy_id DESC
      LIMIT 1
    `).get(duration);
    if (row) {
      return row;
    }
    // If pricing_policies table has active policies configured, only allow durations present there
    const activeCount = db.prepare('SELECT COUNT(*) AS count FROM pricing_policies WHERE active = 1').get().count;
    if (activeCount > 0) {
      throw new Error('Unsupported rental duration');
    }
  }
  const price = BASE_PRICES.get(duration);
  if (!price) {
    throw new Error('Unsupported rental duration');
  }
  return {
    duration_minutes: duration,
    base_price: price,
    late_fee_per_30min: LATE_FEE_PER_30_MINUTES,
    resident_discount_rate: RESIDENT_DISCOUNT_RATE
  };
}

function getBasePrice(durationMinutes, db = null) {
  return getPricingPolicy(db, durationMinutes).base_price;
}

function calculateTicket({
  plannedDurationMinutes,
  startedAt,
  returnedAt,
  discountEligible,
  otherCharge = 0,
  db = null
}) {
  const policy = getPricingPolicy(db, plannedDurationMinutes);
  const baseFee = Number(policy.base_price);
  const start = new Date(startedAt);
  const end = new Date(returnedAt);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw new Error('Returned time must be after started time');
  }

  const rawOtherCharge = Number(otherCharge ?? 0);
  if (!Number.isFinite(rawOtherCharge) || rawOtherCharge < 0) {
    throw new Error('Other charge must be a non-negative number');
  }
  const normalizedOtherCharge = Math.round(rawOtherCharge);

  const plannedEnd = new Date(start.getTime() + Number(plannedDurationMinutes) * 60 * 1000);
  const lateMilliseconds = Math.max(0, end.getTime() - plannedEnd.getTime());
  const lateBlocks = lateMilliseconds === 0 ? 0 : Math.ceil(lateMilliseconds / (30 * 60 * 1000));
  const lateFee = lateBlocks * Number(policy.late_fee_per_30min);
  const residentDiscountAmount = discountEligible ? Math.round(baseFee * Number(policy.resident_discount_rate)) : 0;
  const totalAmount = baseFee - residentDiscountAmount + lateFee + normalizedOtherCharge;

  return {
    baseFee,
    residentDiscountAmount,
    lateFee,
    otherCharge: normalizedOtherCharge,
    totalAmount,
    lateBlocks,
    lateMinutes: Math.ceil(lateMilliseconds / 60000)
  };
}

module.exports = {
  BASE_PRICES,
  LATE_FEE_PER_30_MINUTES,
  RESIDENT_DISCOUNT_RATE,
  calculateTicket,
  getBasePrice,
  getPricingPolicy
};
