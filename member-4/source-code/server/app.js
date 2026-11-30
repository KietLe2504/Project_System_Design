const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const crypto = require('node:crypto');
const { createAppDatabase, hashPassword, now, passwordNeedsRehash, verifyPassword } = require('./db');
const { BASE_PRICES, LATE_FEE_PER_30_MINUTES, calculateTicket, getPricingPolicy } = require('./pricing');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const HOLD_DURATION_MINUTES = 10;
const DEMO_CLOCK_OFFSET_KEY = 'demo_clock_offset_minutes';
const GPS_DEMO_POSITION_KEY = 'gps_demo_position';
const MAX_DEMO_CLOCK_OFFSET_MINUTES = 7 * 24 * 60;
const MIN_DEMO_CLOCK_OFFSET_MINUTES = -24 * 60;
const DEFAULT_STATION_RADIUS_METERS = 180;
const DEFAULT_GPS_DEMO_POSITION = Object.freeze({
  lat: 20.950889,
  lng: 105.936712,
  label: 'GPS hiện tại',
  mode: 'gps',
  updatedAt: null
});
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function createServer(options = {}) {
  const db = options.db || createAppDatabase({ dbPath: options.dbPath, seed: options.seed !== false });
  const sessions = new Map();

  const server = http.createServer(async (req, res) => {
    try {
      const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      if (requestUrl.pathname.startsWith('/api/')) {
        await handleApi({ db, sessions, req, res, requestUrl });
        return;
      }
      serveStatic(req, res, requestUrl);
    } catch (error) {
      sendJson(res, error.statusCode || 500, {
        error: error.publicMessage || 'Unexpected server error',
        details: process.env.NODE_ENV === 'test' ? error.message : undefined
      });
    }
  });

  server.db = db;
  server.closeDatabase = () => db.close();
  return server;
}

async function handleApi(ctx) {
  const { req, res, requestUrl } = ctx;
  const method = req.method || 'GET';
  const pathname = requestUrl.pathname;

  if (method === 'GET' && pathname === '/api/session') {
    const user = getSessionUser(ctx);
    sendJson(res, 200, { user });
    return;
  }

  if (method === 'GET' && pathname === '/api/demo-clock') {
    requireRole(ctx, ['customer', 'staff', 'admin']);
    sendJson(res, 200, getDemoClock(ctx.db));
    return;
  }

  if (method === 'POST' && pathname === '/api/demo-clock') {
    requireRole(ctx, ['staff', 'admin']);
    const body = await readJson(req);
    sendJson(res, 200, setDemoClock(ctx.db, body));
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await readJson(req);
    const result = registerCustomer(ctx, body);
    setSessionCookie(res, ctx.sessions, result.user.user_id);
    sendJson(res, 201, result);
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJson(req);
    const result = login(ctx, body);
    setSessionCookie(res, ctx.sessions, result.user.user_id);
    sendJson(res, 200, result);
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    clearSessionCookie(ctx, res);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/request-email-verification') {
    const user = requireRole(ctx, ['customer']);
    sendJson(res, 200, requestEmailVerification(ctx.db, user));
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/verify-email') {
    const user = requireRole(ctx, ['customer']);
    const body = await readJson(req);
    sendJson(res, 200, { user: verifyEmail(ctx.db, user, body) });
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/request-password-reset') {
    const body = await readJson(req);
    sendJson(res, 200, requestPasswordReset(ctx.db, body));
    return;
  }

  if (method === 'POST' && pathname === '/api/auth/reset-password') {
    const body = await readJson(req);
    sendJson(res, 200, resetPassword(ctx.db, body));
    return;
  }

  if (method === 'GET' && pathname === '/api/bike-types') {
    sendJson(res, 200, { bikeTypes: getBikeTypes(ctx.db) });
    return;
  }

  if (method === 'GET' && pathname === '/api/stations') {
    sendJson(res, 200, { stations: getStations(ctx.db, requestUrl.searchParams) });
    return;
  }

  const stationBikesMatch = pathname.match(/^\/api\/stations\/(\d+)\/bikes$/);
  if (method === 'GET' && stationBikesMatch) {
    sendJson(res, 200, { bikes: getStationBikes(ctx.db, Number(stationBikesMatch[1]), requestUrl.searchParams, getSessionUser(ctx)) });
    return;
  }

  if (method === 'POST' && pathname === '/api/rental-requests') {
    const user = requireRole(ctx, ['customer']);
    const body = await readJson(req);
    sendJson(res, 201, { request: createRentalRequest(ctx.db, user, body) });
    return;
  }

  const requestCancelMatch = pathname.match(/^\/api\/rental-requests\/(\d+)\/cancel$/);
  if (method === 'POST' && requestCancelMatch) {
    const user = requireRole(ctx, ['customer', 'staff', 'admin']);
    sendJson(res, 200, { request: cancelRentalRequest(ctx.db, user, Number(requestCancelMatch[1])) });
    return;
  }

  const requestExchangeMatch = pathname.match(/^\/api\/staff\/rental-requests\/(\d+)\/exchange-bike$/);
  if (method === 'POST' && requestExchangeMatch) {
    const user = requireRole(ctx, ['staff', 'admin']);
    const body = await readJson(req);
    sendJson(res, 200, { request: exchangeRentalRequestBike(ctx.db, user, Number(requestExchangeMatch[1]), body) });
    return;
  }

  const requestRejectMatch = pathname.match(/^\/api\/staff\/rental-requests\/(\d+)\/reject$/);
  if (method === 'POST' && requestRejectMatch) {
    const user = requireRole(ctx, ['staff', 'admin']);
    const body = await readJson(req);
    sendJson(res, 200, { request: rejectRentalRequest(ctx.db, user, Number(requestRejectMatch[1]), body) });
    return;
  }

  if (method === 'GET' && pathname === '/api/customer/profile') {
    const user = requireRole(ctx, ['customer']);
    sendJson(res, 200, { user });
    return;
  }

  if ((method === 'PATCH' || method === 'PUT') && pathname === '/api/customer/profile') {
    const user = requireRole(ctx, ['customer']);
    const body = await readJson(req);
    sendJson(res, 200, { user: updateCustomerProfile(ctx.db, user, body) });
    return;
  }

  if (method === 'POST' && pathname === '/api/customer/resident-card') {
    const user = requireRole(ctx, ['customer']);
    const body = await readJson(req);
    sendJson(res, 200, { profile: submitResidentCard(ctx.db, user, body) });
    return;
  }

  if (method === 'GET' && pathname === '/api/customer/history') {
    const user = requireRole(ctx, ['customer']);
    sendJson(res, 200, getCustomerHistory(ctx.db, user.user_id));
    return;
  }

  const returnConfirmMatch = pathname.match(/^\/api\/customer\/rentals\/(\d+)\/confirm-return$/);
  if (method === 'POST' && returnConfirmMatch) {
    const user = requireRole(ctx, ['customer']);
    const body = await readJson(req);
    sendJson(res, 200, { rental: confirmRentalReturn(ctx.db, user, Number(returnConfirmMatch[1]), body) });
    return;
  }

  if (method === 'GET' && pathname === '/api/gps-demo/sessions') {
    sendJson(res, 200, { sessions: getGpsDemoSessions(ctx.db) });
    return;
  }

  if (method === 'GET' && pathname === '/api/gps-demo/users') {
    sendJson(res, 200, { users: getGpsDemoUsers(ctx.db) });
    return;
  }

  if (method === 'GET' && pathname === '/api/gps-demo/position') {
    const customerId = Number(requestUrl.searchParams.get('customerId') || 0) || null;
    sendJson(res, 200, { position: getGpsDemoPosition(ctx.db, customerId) });
    return;
  }

  if (method === 'POST' && pathname === '/api/gps-demo/position') {
    const body = await readJson(req);
    sendJson(res, 200, { position: setGpsDemoPosition(ctx.db, body) });
    return;
  }

  if (method === 'GET' && pathname === '/api/staff/pending-requests') {
    const user = requireRole(ctx, ['staff', 'admin']);
    sendJson(res, 200, { requests: getPendingRequests(ctx.db, user) });
    return;
  }

  if (method === 'GET' && pathname === '/api/staff/active-rentals') {
    const user = requireRole(ctx, ['staff', 'admin']);
    sendJson(res, 200, { rentals: getActiveRentals(ctx.db, user) });
    return;
  }

  if (method === 'POST' && pathname === '/api/staff/handover') {
    const user = requireRole(ctx, ['staff', 'admin']);
    const body = await readJson(req);
    sendJson(res, 201, { rental: handoverBike(ctx.db, user, body) });
    return;
  }

  if (method === 'POST' && pathname === '/api/staff/return') {
    const user = requireRole(ctx, ['staff', 'admin']);
    const body = await readJson(req);
    sendJson(res, 201, { ticket: returnBike(ctx.db, user, body) });
    return;
  }

  if (method === 'GET' && pathname === '/api/admin/bikes') {
    const user = requireRole(ctx, ['staff', 'admin']);
    sendJson(res, 200, { bikes: getAllBikes(ctx.db, user) });
    return;
  }

  if (method === 'GET' && pathname === '/api/admin/reports') {
    const user = requireRole(ctx, ['staff', 'admin']);
    sendJson(res, 200, getReports(ctx.db, requestUrl.searchParams, user));
    return;
  }

  if (method === 'GET' && pathname === '/api/admin/bike-status-logs') {
    const user = requireRole(ctx, ['staff', 'admin']);
    sendJson(res, 200, { logs: getBikeStatusLogs(ctx.db, requestUrl.searchParams, user) });
    return;
  }

  const userStatusMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/status$/);
  if (method === 'POST' && userStatusMatch) {
    const user = requireRole(ctx, ['admin']);
    const body = await readJson(req);
    sendJson(res, 200, { user: updateUserStatus(ctx.db, user, Number(userStatusMatch[1]), body) });
    return;
  }

  if (method === 'GET' && pathname === '/api/admin/resident-cards') {
    requireRole(ctx, ['admin']);
    sendJson(res, 200, { residentCards: getResidentCards(ctx.db, requestUrl.searchParams) });
    return;
  }

  const residentVerifyMatch = pathname.match(/^\/api\/admin\/resident-cards\/(\d+)\/verify$/);
  if (method === 'POST' && residentVerifyMatch) {
    const user = requireRole(ctx, ['admin']);
    const body = await readJson(req);
    sendJson(res, 200, { residentCard: verifyResidentCard(ctx.db, user, Number(residentVerifyMatch[1]), body) });
    return;
  }

  if (method === 'GET' && pathname === '/api/admin/staff') {
    requireRole(ctx, ['admin']);
    sendJson(res, 200, { staff: getStaffAccounts(ctx.db) });
    return;
  }

  if (method === 'POST' && pathname === '/api/admin/staff') {
    requireRole(ctx, ['admin']);
    const body = await readJson(req);
    sendJson(res, 201, { staff: createStaffAccount(ctx.db, body) });
    return;
  }

  const staffUpdateMatch = pathname.match(/^\/api\/admin\/staff\/(\d+)$/);
  if (method === 'PATCH' && staffUpdateMatch) {
    requireRole(ctx, ['admin']);
    const body = await readJson(req);
    sendJson(res, 200, { staff: updateStaffAccount(ctx.db, Number(staffUpdateMatch[1]), body) });
    return;
  }

  if (method === 'POST' && pathname === '/api/admin/blocked-identities') {
    const user = requireRole(ctx, ['admin']);
    const body = await readJson(req);
    sendJson(res, 201, { blockedIdentity: blockIdentity(ctx.db, user, body) });
    return;
  }

  const blockedIdentityMatch = pathname.match(/^\/api\/admin\/blocked-identities\/([^/]+)$/);
  if (method === 'DELETE' && blockedIdentityMatch) {
    const user = requireRole(ctx, ['admin']);
    sendJson(res, 200, unblockIdentity(ctx.db, user, blockedIdentityMatch[1]));
    return;
  }

  if (method === 'POST' && pathname === '/api/admin/stations') {
    requireRole(ctx, ['admin']);
    const body = await readJson(req);
    sendJson(res, 201, { station: createStation(ctx.db, body) });
    return;
  }

  const stationUpdateMatch = pathname.match(/^\/api\/admin\/stations\/(\d+)$/);
  if (method === 'PATCH' && stationUpdateMatch) {
    requireRole(ctx, ['admin']);
    const body = await readJson(req);
    sendJson(res, 200, { station: updateStation(ctx.db, Number(stationUpdateMatch[1]), body) });
    return;
  }

  if (method === 'POST' && pathname === '/api/admin/bikes') {
    requireRole(ctx, ['admin']);
    const body = await readJson(req);
    sendJson(res, 201, { bike: createBike(ctx.db, body) });
    return;
  }

  const bikeUpdateMatch = pathname.match(/^\/api\/admin\/bikes\/(\d+)$/);
  if (method === 'PATCH' && bikeUpdateMatch) {
    requireRole(ctx, ['admin']);
    const body = await readJson(req);
    sendJson(res, 200, { bike: updateBike(ctx.db, Number(bikeUpdateMatch[1]), body) });
    return;
  }

  const bikeStatusMatch = pathname.match(/^\/api\/admin\/bikes\/(\d+)\/status$/);
  if (method === 'PATCH' && bikeStatusMatch) {
    const user = requireRole(ctx, ['staff', 'admin']);
    const body = await readJson(req);
    sendJson(res, 200, { bike: updateBikeStatus(ctx.db, user, Number(bikeStatusMatch[1]), body) });
    return;
  }

  throw httpError(404, 'Endpoint not found');
}

function getDemoClock(db) {
  const row = db.prepare('SELECT setting_value FROM app_settings WHERE setting_key = ?').get(DEMO_CLOCK_OFFSET_KEY);
  const offsetMinutes = clampClockOffset(Number(row?.setting_value || 0));
  const realTime = now();
  const currentTime = new Date(Date.now() + offsetMinutes * 60000).toISOString();
  return {
    currentTime,
    realTime,
    offsetMinutes,
    lateFeePer30Minutes: LATE_FEE_PER_30_MINUTES
  };
}

function setDemoClock(db, body) {
  const current = getDemoClock(db).offsetMinutes;
  const next = body.reset
    ? 0
    : Number.isFinite(Number(body.offsetMinutes))
      ? Number(body.offsetMinutes)
      : current + Number(body.advanceMinutes || 0);
  const offsetMinutes = clampClockOffset(next);
  db.prepare(`
    INSERT INTO app_settings (setting_key, setting_value)
    VALUES (?, ?)
    ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value
  `).run(DEMO_CLOCK_OFFSET_KEY, String(offsetMinutes));
  return getDemoClock(db);
}

function clampClockOffset(value) {
  const minutes = Math.round(Number.isFinite(value) ? value : 0);
  return Math.min(MAX_DEMO_CLOCK_OFFSET_MINUTES, Math.max(MIN_DEMO_CLOCK_OFFSET_MINUTES, minutes));
}

function appNow(db) {
  return getDemoClock(db).currentTime;
}

function appDate(db) {
  return new Date(appNow(db));
}

function gpsDemoPositionKey(customerId = null) {
  const id = Number(customerId || 0);
  return id > 0 ? `${GPS_DEMO_POSITION_KEY}:${id}` : GPS_DEMO_POSITION_KEY;
}

function getGpsDemoPosition(db, customerId = null, fallback = null) {
  const row = db.prepare('SELECT setting_value FROM app_settings WHERE setting_key = ?').get(gpsDemoPositionKey(customerId));
  if (!row?.setting_value) {
    return normalizeGpsDemoPosition(fallback || DEFAULT_GPS_DEMO_POSITION, customerId);
  }
  try {
    return normalizeGpsDemoPosition(JSON.parse(row.setting_value), customerId);
  } catch {
    return normalizeGpsDemoPosition(fallback || DEFAULT_GPS_DEMO_POSITION, customerId);
  }
}

function setGpsDemoPosition(db, body) {
  const location = requiredCustomerLocation(body, 'GPS demo position');
  const customerId = Number(body.customerId || body.customer_id || 0) || null;
  const position = normalizeGpsDemoPosition({
    ...body,
    lat: location.lat,
    lng: location.lng,
    mode: 'gps',
    label: requiredOptionalText(body.label, DEFAULT_GPS_DEMO_POSITION.label),
    updatedAt: now()
  }, customerId);
  db.prepare(`
    INSERT INTO app_settings (setting_key, setting_value)
    VALUES (?, ?)
    ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value
  `).run(gpsDemoPositionKey(customerId), JSON.stringify(position));
  return position;
}

function normalizeGpsDemoPosition(value, customerId = null) {
  const lat = Number(value?.lat ?? value?.latitude);
  const lng = Number(value?.lng ?? value?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ...DEFAULT_GPS_DEMO_POSITION, customerId: Number(customerId || 0) || null };
  }
  return {
    customerId: Number(customerId || value?.customerId || value?.customer_id || 0) || null,
    lat,
    lng,
    label: requiredOptionalText(value.label, DEFAULT_GPS_DEMO_POSITION.label),
    mode: 'gps',
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : null
  };
}

function registerCustomer(ctx, body) {
  const fullName = requiredFullName(body.fullName);
  const email = requiredEmail(body.email);
  const phone = requiredPhone(body.phone);
  const password = requiredText(body.password, 'Password');
  const identityNumber = requiredIdentityNumber(body.identityNumber);
  const address = requiredText(body.address, 'Address');
  const customerType = body.customerType === 'resident' ? 'resident' : 'visitor';
  validatePasswordPolicy(password);
  const identityBlocked = isIdentityBlocked(ctx.db, identityNumber);
  const discountEligible = 0;
  const identityStatus = identityBlocked ? 'blocked' : 'verified';
  const createdAt = now();

  ensureUniqueRegistrationFields(ctx.db, { phone, identityNumber });

  try {
    ctx.db.exec('BEGIN IMMEDIATE');
    const userId = Number(ctx.db.prepare(`
      INSERT INTO users (full_name, email, phone, password_hash, role, status, created_at)
      VALUES (?, ?, ?, ?, 'customer', 'active', ?)
    `).run(fullName, email, phone, hashPassword(password), createdAt).lastInsertRowid);

    ctx.db.prepare(`
      INSERT INTO customer_profiles
        (customer_id, identity_number, address, customer_type, identity_status, discount_eligible, created_at, identity_review_note, identity_reviewed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      identityNumber,
      address,
      customerType,
      identityStatus,
      discountEligible,
      createdAt,
      identityBlocked ? 'CCCD/CMND đang nằm trong danh sách khóa vận hành' : null,
      identityBlocked ? createdAt : null
    );

    if (customerType === 'resident' && body.residentCardNumber) {
      const cardId = Number(ctx.db.prepare(`
        INSERT INTO resident_cards
          (customer_id, card_number, registered_address, verification_status, verified_at, review_note)
        VALUES (?, ?, ?, 'pending', NULL, 'Chờ quản trị viên xác minh')
      `).run(
        userId,
        String(body.residentCardNumber).trim(),
        address
      ).lastInsertRowid);
      ctx.db.prepare('UPDATE customer_profiles SET resident_card_id = ? WHERE customer_id = ?').run(cardId, userId);
    }

    const verificationCode = issueEmailVerificationCode(ctx.db, userId, createdAt);

    ctx.db.exec('COMMIT');
    return {
      user: getUserById(ctx.db, userId),
      demoCode: demoCodePayload(verificationCode)
    };
  } catch (error) {
    ctx.db.exec('ROLLBACK');
    if (String(error.message).includes('UNIQUE')) {
      throw httpError(409, 'Email already belongs to another account');
    }
    throw error;
  }
}

function login(ctx, body) {
  const rawIdentifier = requiredText(body.identifier ?? body.email ?? body.phone, 'Email or phone');
  const password = requiredText(body.password, 'Password');
  const compactPhone = rawIdentifier.replace(/[\s().-]/g, '');
  let user;
  if (/^(0\d{9}|\+84\d{9})$/.test(compactPhone)) {
    const normalizedPhone = compactPhone.startsWith('+84') ? `0${compactPhone.slice(3)}` : compactPhone;
    user = ctx.db.prepare("SELECT * FROM users WHERE phone = ? AND status = 'active'").get(normalizedPhone);
  } else {
    const email = requiredEmail(rawIdentifier);
    user = ctx.db.prepare("SELECT * FROM users WHERE lower(email) = lower(?) AND status = 'active'").get(email);
  }
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw httpError(401, 'Email or password is incorrect');
  }
  if (passwordNeedsRehash(user.password_hash)) {
    ctx.db.prepare('UPDATE users SET password_hash = ? WHERE user_id = ?').run(hashPassword(password), user.user_id);
  }
  ctx.db.prepare('UPDATE users SET last_login_at = ? WHERE user_id = ?').run(now(), user.user_id);
  return { user: getUserById(ctx.db, user.user_id) };
}

function requestEmailVerification(db, user) {
  if (user.email_verified_at) {
    return { ok: true, alreadyVerified: true };
  }
  const code = issueEmailVerificationCode(db, user.user_id, appNow(db));
  return { ok: true, demoCode: demoCodePayload(code) };
}

function verifyEmail(db, user, body) {
  const code = requiredText(body.code, 'Verification code');
  const row = db.prepare(`
    SELECT email_verification_code_hash, email_verification_expires_at
    FROM users
    WHERE user_id = ?
  `).get(user.user_id);
  if (!row?.email_verification_code_hash) {
    throw httpError(400, 'Verification code was not requested');
  }
  if (new Date(row.email_verification_expires_at) <= appDate(db)) {
    throw httpError(400, 'Verification code has expired');
  }
  if (row.email_verification_code_hash !== hashCode(code)) {
    throw httpError(400, 'Verification code is incorrect');
  }
  db.prepare(`
    UPDATE users
    SET email_verified_at = ?,
        email_verification_code_hash = NULL,
        email_verification_expires_at = NULL
    WHERE user_id = ?
  `).run(appNow(db), user.user_id);
  return getUserById(db, user.user_id);
}

function requestPasswordReset(db, body) {
  const email = requiredEmail(body.email);
  const user = db.prepare("SELECT * FROM users WHERE lower(email) = lower(?) AND status = 'active'").get(email);
  if (!user) {
    return { ok: true };
  }
  const code = issuePasswordResetCode(db, user.user_id, appNow(db));
  return { ok: true, demoCode: demoCodePayload(code) };
}

function resetPassword(db, body) {
  const email = requiredEmail(body.email);
  const code = requiredText(body.code, 'Reset code');
  const password = requiredText(body.password, 'Password');
  validatePasswordPolicy(password);
  const user = db.prepare("SELECT * FROM users WHERE lower(email) = lower(?) AND status = 'active'").get(email);
  if (!user?.password_reset_code_hash) {
    throw httpError(400, 'Password reset code was not requested');
  }
  if (new Date(user.password_reset_expires_at) <= appDate(db)) {
    throw httpError(400, 'Password reset code has expired');
  }
  if (user.password_reset_code_hash !== hashCode(code)) {
    throw httpError(400, 'Password reset code is incorrect');
  }
  db.prepare(`
    UPDATE users
    SET password_hash = ?,
        password_reset_code_hash = NULL,
        password_reset_expires_at = NULL
    WHERE user_id = ?
  `).run(hashPassword(password), user.user_id);
  return { ok: true };
}

function issueEmailVerificationCode(db, userId, issuedAt) {
  const code = createDemoCode();
  const expiresAt = new Date(new Date(issuedAt).getTime() + 30 * 60000).toISOString();
  db.prepare(`
    UPDATE users
    SET email_verification_code_hash = ?,
        email_verification_expires_at = ?
    WHERE user_id = ?
  `).run(hashCode(code), expiresAt, userId);
  return code;
}

function issuePasswordResetCode(db, userId, issuedAt) {
  const code = createDemoCode();
  const expiresAt = new Date(new Date(issuedAt).getTime() + 30 * 60000).toISOString();
  db.prepare(`
    UPDATE users
    SET password_reset_code_hash = ?,
        password_reset_expires_at = ?
    WHERE user_id = ?
  `).run(hashCode(code), expiresAt, userId);
  return code;
}

function createDemoCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

function demoCodePayload(code) {
  return process.env.NODE_ENV === 'production' ? undefined : code;
}

function updateCustomerProfile(db, user, body) {
  const lockedFields = [
    'email', 'identityNumber', 'identity_number', 'role', 'status',
    'customerType', 'customer_type', 'discountEligible', 'discount_eligible',
    'userId', 'user_id'
  ];
  for (const field of lockedFields) {
    if (body[field] !== undefined) {
      throw httpError(403, `Field ${field} cannot be modified via profile update`);
    }
  }

  const nextFullName = body.fullName !== undefined ? requiredFullName(body.fullName) : null;
  const nextPhone = body.phone !== undefined ? requiredPhone(body.phone) : null;
  const nextAddress = body.address !== undefined ? requiredText(body.address, 'Address') : null;
  if (!nextFullName && !nextPhone && !nextAddress) {
    throw httpError(400, 'At least one editable field (fullName, phone, address) is required');
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    if (nextPhone) {
      const duplicatePhone = db.prepare('SELECT user_id FROM users WHERE phone = ? AND user_id <> ?').get(nextPhone, user.user_id);
      if (duplicatePhone) {
        throw httpError(409, 'Số điện thoại đã được dùng cho tài khoản khác');
      }
    }
    if (nextFullName || nextPhone) {
      db.prepare(`
        UPDATE users
        SET full_name = COALESCE(?, full_name),
            phone = COALESCE(?, phone)
        WHERE user_id = ?
      `).run(nextFullName, nextPhone, user.user_id);
    }
    if (nextAddress) {
      db.prepare(`
        UPDATE customer_profiles
        SET address = ?
        WHERE customer_id = ?
      `).run(nextAddress, user.user_id);
    }
    db.exec('COMMIT');
    return getUserById(db, user.user_id);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function submitResidentCard(db, user, body) {
  const cardNumber = requiredText(body.cardNumber, 'Resident card number');
  const address = requiredText(body.address, 'Registered address');
  const existing = db.prepare('SELECT * FROM customer_profiles WHERE customer_id = ?').get(user.user_id);
  if (!existing) {
    throw httpError(404, 'Customer profile not found');
  }
  try {
    db.exec('BEGIN IMMEDIATE');
    const cardId = Number(db.prepare(`
      INSERT INTO resident_cards
        (customer_id, card_number, registered_address, verification_status, verified_at, review_note)
      VALUES (?, ?, ?, 'pending', NULL, 'Chờ quản trị viên xác minh')
    `).run(user.user_id, cardNumber, address).lastInsertRowid);
    db.prepare(`
      UPDATE customer_profiles
      SET customer_type = 'resident', resident_card_id = ?, discount_eligible = 0, address = ?
      WHERE customer_id = ?
    `).run(cardId, address, user.user_id);
    db.exec('COMMIT');
    return getUserById(db, user.user_id).profile;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function createRentalRequest(db, user, body) {
  const bikeId = Number(body.bikeId);
  const stationId = Number(body.stationId);
  const requestedDurationMinutes = Number(body.requestedDurationMinutes);
  const pickupLocation = requiredCustomerLocation(body, 'Pickup location');
  try {
    getPricingPolicy(db, requestedDurationMinutes);
  } catch {
    throw httpError(400, 'Rental duration must match an active pricing policy');
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    expirePendingRequests(db);
    const currentTime = appNow(db);

    const profile = db.prepare('SELECT * FROM customer_profiles WHERE customer_id = ?').get(user.user_id);
    if (!user.email_verified_at) {
      throw httpError(403, 'Email must be verified before rental');
    }
    if (!profile || !profile.identity_number || !user.email || profile.identity_status !== 'verified') {
      throw httpError(403, 'Customer identity must be verified before rental');
    }
    if (isIdentityBlocked(db, profile.identity_number)) {
      db.prepare(`
        UPDATE customer_profiles
        SET identity_status = 'blocked', identity_review_note = ?, identity_reviewed_at = ?
        WHERE customer_id = ?
      `).run('CCCD/CMND đang nằm trong danh sách khóa vận hành', currentTime, user.user_id);
      throw httpError(403, 'CCCD/CMND is blocked by operations policy');
    }

    const activeRental = db.prepare(`
      SELECT rental_id FROM rentals WHERE customer_id = ? AND rental_status = 'in_progress'
    `).get(user.user_id);
    if (activeRental) {
      throw httpError(409, 'Customer already has an active rental');
    }

    const pendingCustomerRequest = db.prepare(`
      SELECT request_id FROM rental_requests
      WHERE customer_id = ? AND request_status = 'pending_pickup' AND datetime(expires_at) > datetime(?)
    `).get(user.user_id, currentTime);
    if (pendingCustomerRequest) {
      throw httpError(409, 'Customer already has a pending pickup request');
    }

    const bike = db.prepare(`
      SELECT b.*, s.station_status, s.latitude AS station_latitude, s.longitude AS station_longitude
      FROM bikes b
      JOIN stations s ON s.station_id = b.station_id
      WHERE b.bike_id = ?
    `).get(bikeId);
    if (!bike || bike.station_id !== stationId || bike.bike_status !== 'available' || bike.station_status !== 'active') {
      throw httpError(409, 'Selected bike is not available at this station');
    }
    const pickupDistanceMeters = Math.round(distanceMeters(pickupLocation.lat, pickupLocation.lng, bike.station_latitude, bike.station_longitude));

    const pendingBikeRequest = db.prepare(`
      SELECT request_id FROM rental_requests
      WHERE bike_id = ? AND request_status = 'pending_pickup' AND datetime(expires_at) > datetime(?)
    `).get(bikeId, currentTime);
    if (pendingBikeRequest) {
      throw httpError(409, 'Selected bike is already held for another request');
    }

    const createdAt = currentTime;
    const expiresAt = new Date(appDate(db).getTime() + HOLD_DURATION_MINUTES * 60 * 1000).toISOString();
    const requestId = Number(db.prepare(`
      INSERT INTO rental_requests
        (customer_id, bike_id, pickup_station_id, requested_duration_minutes, request_status, created_at, expires_at,
         pickup_latitude, pickup_longitude, pickup_distance_meters)
      VALUES (?, ?, ?, ?, 'pending_pickup', ?, ?, ?, ?, ?)
    `).run(
      user.user_id,
      bikeId,
      stationId,
      requestedDurationMinutes,
      createdAt,
      expiresAt,
      pickupLocation.lat,
      pickupLocation.lng,
      pickupDistanceMeters
    ).lastInsertRowid);
    db.exec('COMMIT');
    return getPendingRequest(db, requestId);
  } catch (error) {
    db.exec('ROLLBACK');
    if (String(error.message).includes('UNIQUE')) {
      throw httpError(409, 'Selected bike or customer already has an active pickup request');
    }
    throw error;
  }
}

function cancelRentalRequest(db, user, requestId) {
  try {
    db.exec('BEGIN IMMEDIATE');
    expirePendingRequests(db);
    const request = db.prepare(`
      SELECT rr.*, b.bike_code, s.station_name AS pickup_station
      FROM rental_requests rr
      JOIN bikes b ON b.bike_id = rr.bike_id
      JOIN stations s ON s.station_id = rr.pickup_station_id
      WHERE rr.request_id = ?
    `).get(requestId);
    if (!request) {
      throw httpError(404, 'Rental request not found');
    }
    if (user.role === 'customer' && request.customer_id !== user.user_id) {
      throw httpError(403, 'Customers can only cancel their own requests');
    }
    ensureStaffCanAccessStation(user, request.pickup_station_id);
    if (request.request_status !== 'pending_pickup') {
      throw httpError(409, 'Only pending pickup requests can be cancelled');
    }
    db.prepare("UPDATE rental_requests SET request_status = 'cancelled' WHERE request_id = ?").run(requestId);
    db.exec('COMMIT');
    return { ...request, request_status: 'cancelled' };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function rejectRentalRequest(db, user, requestId, body) {
  const reason = requiredText(body?.reason, 'Rejection reason');
  try {
    db.exec('BEGIN IMMEDIATE');
    expirePendingRequests(db);
    const request = db.prepare(`
      SELECT rr.*, b.bike_code, s.station_name AS pickup_station
      FROM rental_requests rr
      JOIN bikes b ON b.bike_id = rr.bike_id
      JOIN stations s ON s.station_id = rr.pickup_station_id
      WHERE rr.request_id = ?
    `).get(requestId);
    if (!request) {
      throw httpError(404, 'Rental request not found');
    }
    ensureStaffCanAccessStation(user, request.pickup_station_id);
    if (request.request_status !== 'pending_pickup') {
      throw httpError(409, 'Only pending pickup requests can be rejected');
    }
    const rejectedAt = appNow(db);
    db.prepare(`
      UPDATE rental_requests
      SET request_status = 'rejected',
          rejection_reason = ?,
          rejected_by = ?,
          rejected_at = ?
      WHERE request_id = ?
    `).run(reason, user.user_id, rejectedAt, requestId);
    db.exec('COMMIT');
    return {
      ...request,
      request_status: 'rejected',
      rejection_reason: reason,
      rejected_by: user.user_id,
      rejected_at: rejectedAt
    };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function exchangeRentalRequestBike(db, user, requestId, body) {
  const nextBikeId = Number(body.bikeId);
  try {
    db.exec('BEGIN IMMEDIATE');
    expirePendingRequests(db);
    const request = db.prepare(`
      SELECT rr.*, b.bike_code AS current_bike_code, s.station_status
      FROM rental_requests rr
      JOIN bikes b ON b.bike_id = rr.bike_id
      JOIN stations s ON s.station_id = rr.pickup_station_id
      WHERE rr.request_id = ?
    `).get(requestId);
    if (!request || request.request_status !== 'pending_pickup') {
      throw httpError(404, 'Pending rental request not found');
    }
    ensureStaffCanAccessStation(user, request.pickup_station_id);
    if (new Date(request.expires_at) <= appDate(db)) {
      throw httpError(409, 'Rental request has expired');
    }
    if (request.station_status !== 'active') {
      throw httpError(409, 'Pickup station is not active');
    }

    const nextBike = db.prepare(`
      SELECT b.*
      FROM bikes b
      WHERE b.bike_id = ? AND b.station_id = ? AND b.bike_status = 'available'
    `).get(nextBikeId, request.pickup_station_id);
    if (!nextBike) {
      throw httpError(409, 'Replacement bike must be available at the pickup station');
    }
    const heldBike = db.prepare(`
      SELECT request_id FROM rental_requests
      WHERE bike_id = ?
        AND request_status = 'pending_pickup'
        AND request_id <> ?
        AND datetime(expires_at) > datetime(?)
    `).get(nextBikeId, requestId, appNow(db));
    if (heldBike) {
      throw httpError(409, 'Replacement bike is already held for another request');
    }

    db.prepare('UPDATE rental_requests SET bike_id = ? WHERE request_id = ?').run(nextBikeId, requestId);
    insertBikeLog(db, {
      bikeId: nextBikeId,
      oldStatus: 'available',
      newStatus: 'available',
      stationId: request.pickup_station_id,
      changedBy: user.user_id,
      reason: `Request REQ${requestId} exchanged from ${request.current_bike_code} to ${nextBike.bike_code}`
    });
    db.exec('COMMIT');
    return getPendingRequest(db, requestId);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function handoverBike(db, user, body) {
  const requestId = Number(body.requestId);
  const depositAmount = Number(body.depositAmount);
  const documentType = requiredText(body.identityDocumentType, 'Identity document type');
  const identityDocumentNumber = requiredText(body.identityDocumentNumber, 'Identity document number');
  const documentHeld = requiredText(body.depositDocumentHeld || body.identityDocumentType, 'Deposit document');

  if (depositAmount !== 200000) {
    throw httpError(400, 'Deposit amount must be exactly 200000 VND');
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    expirePendingRequests(db);
    const currentDate = appDate(db);
    const request = db.prepare(`
      SELECT rr.*, cp.identity_number, b.bike_status, b.station_id, s.station_status
      FROM rental_requests rr
      JOIN customer_profiles cp ON cp.customer_id = rr.customer_id
      JOIN bikes b ON b.bike_id = rr.bike_id
      JOIN stations s ON s.station_id = rr.pickup_station_id
      WHERE rr.request_id = ?
    `).get(requestId);
    if (!request || request.request_status !== 'pending_pickup') {
      throw httpError(404, 'Pending rental request not found');
    }
    ensureStaffCanAccessStation(user, request.pickup_station_id);
    if (new Date(request.expires_at) <= currentDate) {
      throw httpError(409, 'Rental request has expired');
    }
    if (request.identity_number !== identityDocumentNumber) {
      throw httpError(403, 'Identity document does not match customer profile');
    }
    if (request.bike_status !== 'available' || request.station_id !== request.pickup_station_id || request.station_status !== 'active') {
      throw httpError(409, 'Bike cannot be handed over from this station');
    }
    const handoverLocation = getGpsDemoPosition(db, request.customer_id, {
      lat: request.pickup_latitude,
      lng: request.pickup_longitude,
      label: 'GPS hiện tại',
      mode: 'gps'
    });
    const handoverCheck = ensureLocationWithinStation(
      db,
      request.pickup_station_id,
      handoverLocation,
      'Handover'
    );

    const startedAt = currentDate.toISOString();
    db.prepare(`
      UPDATE rental_requests
      SET request_status = 'converted',
          pickup_latitude = ?,
          pickup_longitude = ?,
          pickup_distance_meters = ?
      WHERE request_id = ?
    `).run(handoverLocation.lat, handoverLocation.lng, handoverCheck.distanceMeters, requestId);
    const rentalId = Number(db.prepare(`
      INSERT INTO rentals
        (request_id, customer_id, bike_id, pickup_station_id, picked_up_by,
         planned_duration_minutes, started_at, rental_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'in_progress')
    `).run(
      request.request_id,
      request.customer_id,
      request.bike_id,
      request.pickup_station_id,
      user.user_id,
      request.requested_duration_minutes,
      startedAt
    ).lastInsertRowid);
    db.prepare(`
      INSERT INTO rental_deposits
        (rental_id, amount, document_type, document_reference_masked, deposit_status, collected_at)
      VALUES (?, ?, ?, ?, 'held', ?)
    `).run(rentalId, depositAmount, documentType, maskDocument(documentHeld), startedAt);
    db.prepare("UPDATE bikes SET bike_status = 'rented', last_status_updated_at = ? WHERE bike_id = ?").run(startedAt, request.bike_id);
    insertBikeLog(db, {
      bikeId: request.bike_id,
      oldStatus: 'available',
      newStatus: 'rented',
      stationId: request.pickup_station_id,
      changedBy: user.user_id,
      reason: `Rental ${rentalId} handover`
    });
    db.exec('COMMIT');
    return getRental(db, rentalId);
  } catch (error) {
    db.exec('ROLLBACK');
    if (String(error.message).includes('UNIQUE')) {
      throw httpError(409, 'Bicycle or request already has an active rental');
    }
    throw error;
  }
}

function confirmRentalReturn(db, user, rentalId, body) {
  const returnStationId = Number(body.returnStationId);
  const returnLocation = requiredCustomerLocation(body, 'Return location');
  const returnCheck = ensureLocationWithinStation(db, returnStationId, returnLocation, 'Return');
  const rental = db.prepare(`
    SELECT r.*, b.bike_status, ps.station_name AS pickup_station
    FROM rentals r
    JOIN bikes b ON b.bike_id = r.bike_id
    JOIN stations ps ON ps.station_id = r.pickup_station_id
    WHERE r.rental_id = ?
  `).get(rentalId);
  if (!rental || rental.rental_status !== 'in_progress') {
    throw httpError(404, 'Active rental not found');
  }
  if (Number(rental.customer_id) !== Number(user.user_id)) {
    throw httpError(403, 'Customers can only confirm return for their own rental');
  }
  if (rental.bike_status !== 'rented') {
    throw httpError(409, 'Bicycle must still be in rented status before return confirmation');
  }

  const confirmedAt = appNow(db);
  db.prepare(`
    UPDATE rentals
    SET return_station_id = ?,
        return_confirmed_at = ?,
        return_confirmed_by = ?,
        return_confirmed_latitude = ?,
        return_confirmed_longitude = ?,
        return_distance_meters = ?
    WHERE rental_id = ?
  `).run(
    returnStationId,
    confirmedAt,
    user.user_id,
    returnLocation.lat,
    returnLocation.lng,
    returnCheck.distanceMeters,
    rentalId
  );
  return getCustomerActiveRental(db, rentalId);
}

function returnBike(db, user, body) {
  const rentalId = Number(body.rentalId);
  const returnStationId = Number(body.returnStationId);
  const returnedAt = body.returnedAt ? new Date(body.returnedAt).toISOString() : appNow(db);
  const bicycleCondition = body.bicycleCondition === 'broken' ? 'broken' : 'available';
  const conditionNote = body.conditionNote ? String(body.conditionNote).trim() : 'Returned after customer ride';
  const otherCharge = Number(body.otherCharge ?? body.damageFee ?? 0);
  if (!Number.isFinite(otherCharge) || otherCharge < 0) {
    throw httpError(400, 'Other charge must be a non-negative number');
  }
  if (otherCharge > 0 && bicycleCondition !== 'broken') {
    throw httpError(400, 'Damage or other charge only applies when bicycle condition is broken');
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const rental = db.prepare(`
      SELECT r.*, b.bike_status,
        CASE
          WHEN cp.customer_type = 'resident'
            AND cp.discount_eligible = 1
            AND rc.verification_status = 'verified'
          THEN 1 ELSE 0 END AS resident_discount_eligible
      FROM rentals r
      JOIN customer_profiles cp ON cp.customer_id = r.customer_id
      LEFT JOIN resident_cards rc ON rc.resident_card_id = cp.resident_card_id
      JOIN bikes b ON b.bike_id = r.bike_id
      WHERE r.rental_id = ?
    `).get(rentalId);
    if (!rental || rental.rental_status !== 'in_progress') {
      throw httpError(404, 'Active rental not found');
    }
    if (!rental.return_confirmed_at) {
      throw httpError(409, 'Customer must confirm return at the selected station before ticket issuance');
    }
    if (Number(rental.return_station_id) !== returnStationId) {
      throw httpError(409, 'Return station must match the customer confirmation');
    }

    const station = db.prepare("SELECT * FROM stations WHERE station_id = ? AND station_status = 'active'").get(returnStationId);
    if (!station) {
      throw httpError(400, 'Return station must be active');
    }
    ensureStaffCanAccessStation(user, returnStationId);
    ensureLocationWithinStation(
      db,
      returnStationId,
      { lat: rental.return_confirmed_latitude, lng: rental.return_confirmed_longitude },
      'Return'
    );

    const parkedBikesAtReturn = db.prepare(`
      SELECT COUNT(*) AS count
      FROM bikes
      WHERE station_id = ?
        AND bike_status <> 'rented'
        AND bike_id <> ?
    `).get(returnStationId, rental.bike_id).count;
    if (parkedBikesAtReturn >= station.capacity) {
      throw httpError(409, 'Return station has reached full capacity');
    }

    let pricing;
    try {
      pricing = calculateTicket({
        plannedDurationMinutes: rental.planned_duration_minutes,
        startedAt: rental.started_at,
        returnedAt,
        discountEligible: Boolean(rental.resident_discount_eligible),
        otherCharge,
        db
      });
    } catch (error) {
      throw httpError(400, error.message);
    }

    const ticketNo = `TCK-${returnedAt.slice(0, 10).replace(/-/g, '')}-${String(rentalId).padStart(4, '0')}`;
    db.prepare(`
      UPDATE rentals
      SET return_station_id = ?, returned_by = ?, returned_at = ?, rental_status = 'completed'
      WHERE rental_id = ?
    `).run(returnStationId, user.user_id, returnedAt, rentalId);
    const ticketId = Number(db.prepare(`
      INSERT INTO rental_tickets
        (rental_id, ticket_no, base_fee, resident_discount_amount, late_fee, other_charge, total_amount, issued_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      rentalId,
      ticketNo,
      pricing.baseFee,
      pricing.residentDiscountAmount,
      pricing.lateFee,
      pricing.otherCharge,
      pricing.totalAmount,
      returnedAt
    ).lastInsertRowid);
    if (bicycleCondition === 'broken') {
      db.prepare(`
        UPDATE rental_deposits
        SET deposit_status = 'review', returned_at = NULL
        WHERE rental_id = ?
      `).run(rentalId);
    } else {
      db.prepare(`
        UPDATE rental_deposits
        SET deposit_status = 'returned', returned_at = ?
        WHERE rental_id = ?
      `).run(returnedAt, rentalId);
    }
    db.prepare(`
      UPDATE bikes
      SET station_id = ?, bike_status = ?, last_status_updated_at = ?
      WHERE bike_id = ?
    `).run(returnStationId, bicycleCondition, returnedAt, rental.bike_id);
    insertBikeLog(db, {
      bikeId: rental.bike_id,
      oldStatus: 'rented',
      newStatus: bicycleCondition,
      stationId: returnStationId,
      changedBy: user.user_id,
      reason: conditionNote
    });
    db.exec('COMMIT');
    return getTicket(db, ticketId);
  } catch (error) {
    db.exec('ROLLBACK');
    if (String(error.message).includes('UNIQUE')) {
      throw httpError(409, 'Rental has already been completed');
    }
    throw error;
  }
}

function getStations(db, searchParams) {
  expirePendingRequests(db);
  const currentTime = appNow(db);
  const lat = Number(searchParams.get('lat'));
  const lng = Number(searchParams.get('lng'));
  const typeId = Number(searchParams.get('typeId') || 0);
  const rows = db.prepare(`
    SELECT
      s.*,
      COUNT(b.bike_id) AS total_bikes,
      SUM(CASE WHEN b.bike_status = 'available'
        AND NOT EXISTS (
          SELECT 1 FROM rental_requests rr
          WHERE rr.bike_id = b.bike_id
            AND rr.request_status = 'pending_pickup'
            AND datetime(rr.expires_at) > datetime(?)
        )
      THEN 1 ELSE 0 END) AS available_bikes,
      SUM(CASE WHEN b.bike_status = 'rented' THEN 1 ELSE 0 END) AS rented_bikes,
      SUM(CASE WHEN b.bike_status = 'broken' THEN 1 ELSE 0 END) AS broken_bikes
    FROM stations s
    LEFT JOIN bikes b ON b.station_id = s.station_id
      AND (? = 0 OR b.bike_type_id = ?)
    GROUP BY s.station_id
    ORDER BY s.station_name
  `).all(currentTime, typeId, typeId);
  return rows.map((row) => ({
    ...row,
    distance_km: Number.isFinite(lat) && Number.isFinite(lng)
      ? Number(haversineKm(lat, lng, row.latitude, row.longitude).toFixed(2))
      : null
  })).sort((a, b) => {
    if (a.distance_km == null || b.distance_km == null) return a.station_id - b.station_id;
    return a.distance_km - b.distance_km;
  });
}

function getStationBikes(db, stationId, searchParams, user = null) {
  expirePendingRequests(db);
  const currentTime = appNow(db);
  const typeId = Number(searchParams.get('typeId') || 0);
  const rows = db.prepare(`
    SELECT b.*, bt.type_name, bt.description,
      rr.request_id AS held_request_id,
      rr.customer_id AS held_customer_id,
      ru.full_name AS held_customer_name,
      ar.rental_id AS active_rental_id,
      ar.customer_id AS active_rental_customer_id,
      au.full_name AS active_rental_customer_name
    FROM bikes b
    JOIN bike_types bt ON bt.bike_type_id = b.bike_type_id
    LEFT JOIN rental_requests rr ON rr.request_id = (
      SELECT request_id
      FROM rental_requests
      WHERE bike_id = b.bike_id
        AND request_status = 'pending_pickup'
        AND datetime(expires_at) > datetime(?)
      ORDER BY created_at DESC
      LIMIT 1
    )
    LEFT JOIN users ru ON ru.user_id = rr.customer_id
    LEFT JOIN rentals ar ON ar.rental_id = (
      SELECT rental_id
      FROM rentals
      WHERE bike_id = b.bike_id
        AND rental_status = 'in_progress'
      ORDER BY started_at DESC
      LIMIT 1
    )
    LEFT JOIN users au ON au.user_id = ar.customer_id
    WHERE b.station_id = ?
      AND (? = 0 OR b.bike_type_id = ?)
    ORDER BY b.bike_code
  `).all(currentTime, stationId, typeId, typeId);
  return rows.map((bike) => ({
    ...bike,
    held_for_pickup: bike.held_request_id ? 1 : 0,
    is_current_customer_hold: user?.role === 'customer' && Number(bike.held_customer_id) === Number(user.user_id) ? 1 : 0,
    is_current_customer_rental: user?.role === 'customer' && Number(bike.active_rental_customer_id) === Number(user.user_id) ? 1 : 0,
    unavailable_reason: bike.held_request_id
      ? (user?.role === 'customer' && Number(bike.held_customer_id) === Number(user.user_id) ? 'held_by_you' : 'held_by_other')
      : bike.bike_status === 'rented'
        ? (user?.role === 'customer' && Number(bike.active_rental_customer_id) === Number(user.user_id) ? 'rented_by_you' : 'rented_by_other')
        : bike.bike_status,
    is_available: bike.bike_status === 'available' && !bike.held_request_id
  }));
}

function getBikeTypes(db) {
  return db.prepare('SELECT * FROM bike_types WHERE active = 1 ORDER BY type_name').all();
}

function getCustomerHistory(db, customerId) {
  expirePendingRequests(db);
  const currentTime = appNow(db);
  const currentDate = new Date(currentTime);
  const pendingRequests = db.prepare(`
    SELECT rr.*, b.bike_code, s.station_name AS pickup_station
    FROM rental_requests rr
    JOIN bikes b ON b.bike_id = rr.bike_id
    JOIN stations s ON s.station_id = rr.pickup_station_id
    WHERE rr.customer_id = ? AND rr.request_status = 'pending_pickup'
    ORDER BY rr.created_at DESC
  `).all(customerId).map((item) => ({
    ...item,
    pickup_deadline_minutes: minutesBetween(currentDate, new Date(item.expires_at))
  }));
  const activeRentals = db.prepare(`
    SELECT r.*, b.bike_code, ps.station_name AS pickup_station, rs.station_name AS return_station,
      rd.deposit_status, rd.amount AS deposit_amount
    FROM rentals r
    JOIN bikes b ON b.bike_id = r.bike_id
    JOIN stations ps ON ps.station_id = r.pickup_station_id
    LEFT JOIN stations rs ON rs.station_id = r.return_station_id
    JOIN rental_deposits rd ON rd.rental_id = r.rental_id
    WHERE r.customer_id = ? AND r.rental_status = 'in_progress'
    ORDER BY r.started_at DESC
  `).all(customerId).map((item) => decorateRentalTiming(item, currentDate, db));
  return {
    pendingRequests,
    activeRentals,
    completedRentals: db.prepare(`
      SELECT r.*, b.bike_code, ps.station_name AS pickup_station, rs.station_name AS return_station,
        rt.ticket_id, rt.ticket_no, rt.base_fee, rt.resident_discount_amount, rt.late_fee, rt.other_charge, rt.total_amount, rt.issued_at
      FROM rentals r
      JOIN bikes b ON b.bike_id = r.bike_id
      JOIN stations ps ON ps.station_id = r.pickup_station_id
      LEFT JOIN stations rs ON rs.station_id = r.return_station_id
      JOIN rental_tickets rt ON rt.rental_id = r.rental_id
      WHERE r.customer_id = ? AND r.rental_status = 'completed'
      ORDER BY r.returned_at DESC
    `).all(customerId),
    archivedRequests: db.prepare(`
      SELECT rr.*, b.bike_code, s.station_name AS pickup_station
      FROM rental_requests rr
      JOIN bikes b ON b.bike_id = rr.bike_id
      JOIN stations s ON s.station_id = rr.pickup_station_id
      WHERE rr.customer_id = ? AND rr.request_status IN ('cancelled', 'expired', 'rejected')
      ORDER BY rr.created_at DESC
      LIMIT 5
    `).all(customerId)
  };
}

function getCustomerActiveRental(db, rentalId) {
  const currentDate = appDate(db);
  const rental = db.prepare(`
    SELECT r.*, b.bike_code, ps.station_name AS pickup_station, rs.station_name AS return_station,
      rd.deposit_status, rd.amount AS deposit_amount
    FROM rentals r
    JOIN bikes b ON b.bike_id = r.bike_id
    JOIN stations ps ON ps.station_id = r.pickup_station_id
    LEFT JOIN stations rs ON rs.station_id = r.return_station_id
    JOIN rental_deposits rd ON rd.rental_id = r.rental_id
    WHERE r.rental_id = ? AND r.rental_status = 'in_progress'
  `).get(rentalId);
  return rental ? decorateRentalTiming(rental, currentDate, db) : null;
}

function getPendingRequests(db, user = null) {
  expirePendingRequests(db);
  const stationScope = scopedStationId(user);
  return db.prepare(`
    SELECT rr.*, u.full_name, cp.identity_number, cp.customer_type,
      CASE
        WHEN cp.customer_type = 'resident'
          AND cp.discount_eligible = 1
          AND rc.verification_status = 'verified'
        THEN 1 ELSE 0 END AS discount_eligible,
      b.bike_code, bt.type_name, s.station_name AS pickup_station
    FROM rental_requests rr
    JOIN users u ON u.user_id = rr.customer_id
    JOIN customer_profiles cp ON cp.customer_id = rr.customer_id
    LEFT JOIN resident_cards rc ON rc.resident_card_id = cp.resident_card_id
    JOIN bikes b ON b.bike_id = rr.bike_id
    JOIN bike_types bt ON bt.bike_type_id = b.bike_type_id
    JOIN stations s ON s.station_id = rr.pickup_station_id
    WHERE rr.request_status = 'pending_pickup'
      AND (? IS NULL OR rr.pickup_station_id = ?)
    ORDER BY rr.created_at ASC
  `).all(stationScope, stationScope);
}

function getPendingRequest(db, requestId) {
  return db.prepare(`
    SELECT rr.*, b.bike_code, s.station_name AS pickup_station
    FROM rental_requests rr
    JOIN bikes b ON b.bike_id = rr.bike_id
    JOIN stations s ON s.station_id = rr.pickup_station_id
    WHERE rr.request_id = ?
  `).get(requestId);
}

function getActiveRentals(db, user = null) {
  const currentDate = appDate(db);
  const stationScope = scopedStationId(user);
  return db.prepare(`
    SELECT r.*, u.full_name, b.bike_code, ps.station_name AS pickup_station, rs.station_name AS return_station,
      rd.amount AS deposit_amount
    FROM rentals r
    JOIN users u ON u.user_id = r.customer_id
    JOIN bikes b ON b.bike_id = r.bike_id
    JOIN stations ps ON ps.station_id = r.pickup_station_id
    LEFT JOIN stations rs ON rs.station_id = r.return_station_id
    JOIN rental_deposits rd ON rd.rental_id = r.rental_id
    WHERE r.rental_status = 'in_progress'
      AND (? IS NULL OR r.pickup_station_id = ? OR r.return_station_id = ?)
    ORDER BY r.started_at ASC
  `).all(stationScope, stationScope, stationScope).map((item) => decorateRentalTiming(item, currentDate, db));
}

function getGpsDemoUsers(db) {
  const users = db.prepare(`
    SELECT
      u.user_id,
      u.full_name,
      u.email,
      u.role,
      cp.customer_type,
      cp.identity_status,
      COALESCE(pending.pending_count, 0) AS pending_count,
      COALESCE(active.active_count, 0) AS active_count
    FROM users u
    JOIN customer_profiles cp ON cp.customer_id = u.user_id
    LEFT JOIN (
      SELECT customer_id, COUNT(*) AS pending_count
      FROM rental_requests
      WHERE request_status = 'pending_pickup'
      GROUP BY customer_id
    ) pending ON pending.customer_id = u.user_id
    LEFT JOIN (
      SELECT customer_id, COUNT(*) AS active_count
      FROM rentals
      WHERE rental_status = 'in_progress'
      GROUP BY customer_id
    ) active ON active.customer_id = u.user_id
    WHERE u.role = 'customer'
    ORDER BY active.active_count DESC, pending.pending_count DESC, u.full_name ASC
  `).all();
  return users.map((user) => ({
    ...user,
    position: getGpsDemoPosition(db, user.user_id)
  }));
}

function getGpsDemoSessions(db) {
  expirePendingRequests(db);
  const currentDate = appDate(db);
  const pickupSessions = db.prepare(`
    SELECT
      'request' AS session_type,
      'pickup' AS flow,
      'request-' || rr.request_id AS session_key,
      rr.request_id,
      NULL AS rental_id,
      rr.request_status AS workflow_status,
      rr.customer_id,
      u.full_name AS customer_name,
      b.bike_id,
      b.bike_code,
      b.bike_status,
      bt.type_name,
      rr.pickup_station_id AS pickup_station_id,
      ps.station_name AS pickup_station,
      rr.pickup_station_id AS target_station_id,
      ps.station_name AS target_station,
      ps.latitude AS target_latitude,
      ps.longitude AS target_longitude,
      ps.station_radius_meters AS target_radius_meters,
      rr.pickup_latitude,
      rr.pickup_longitude,
      rr.created_at AS started_at,
      rr.expires_at AS deadline_at,
      rr.pickup_distance_meters AS last_distance_meters,
      NULL AS return_confirmed_at,
      NULL AS return_station_id,
      NULL AS return_station
    FROM rental_requests rr
    JOIN users u ON u.user_id = rr.customer_id
    JOIN bikes b ON b.bike_id = rr.bike_id
    JOIN bike_types bt ON bt.bike_type_id = b.bike_type_id
    JOIN stations ps ON ps.station_id = rr.pickup_station_id
    WHERE rr.request_status = 'pending_pickup'
    ORDER BY rr.created_at ASC
  `).all();
  const returnSessions = db.prepare(`
    SELECT
      'rental' AS session_type,
      'return' AS flow,
      'rental-' || r.rental_id AS session_key,
      r.request_id,
      r.rental_id,
      r.rental_status AS workflow_status,
      r.customer_id,
      u.full_name AS customer_name,
      b.bike_id,
      b.bike_code,
      b.bike_status,
      bt.type_name,
      r.pickup_station_id,
      ps.station_name AS pickup_station,
      COALESCE(r.return_station_id, r.pickup_station_id) AS target_station_id,
      COALESCE(rs.station_name, ps.station_name) AS target_station,
      COALESCE(rs.latitude, ps.latitude) AS target_latitude,
      COALESCE(rs.longitude, ps.longitude) AS target_longitude,
      COALESCE(rs.station_radius_meters, ps.station_radius_meters) AS target_radius_meters,
      r.started_at,
      datetime(r.started_at, '+' || r.planned_duration_minutes || ' minutes') AS deadline_at,
      r.return_distance_meters AS last_distance_meters,
      r.return_confirmed_at,
      r.return_station_id,
      rs.station_name AS return_station
    FROM rentals r
    JOIN users u ON u.user_id = r.customer_id
    JOIN bikes b ON b.bike_id = r.bike_id
    JOIN bike_types bt ON bt.bike_type_id = b.bike_type_id
    JOIN stations ps ON ps.station_id = r.pickup_station_id
    LEFT JOIN stations rs ON rs.station_id = r.return_station_id
    WHERE r.rental_status = 'in_progress'
    ORDER BY r.started_at ASC
  `).all().map((item) => decorateRentalTiming(item, currentDate));
  return [...pickupSessions, ...returnSessions].map((session) => decorateGpsDemoSession(db, session));
}

function decorateGpsDemoSession(db, session) {
  const fallback = session.flow === 'pickup'
    ? { lat: session.pickup_latitude, lng: session.pickup_longitude, label: 'GPS hiện tại', mode: 'gps' }
    : { lat: session.target_latitude, lng: session.target_longitude, label: 'GPS hiện tại', mode: 'gps' };
  const position = getGpsDemoPosition(db, session.customer_id, fallback);
  const distance = distanceMeters(position.lat, position.lng, session.target_latitude, session.target_longitude);
  return {
    ...session,
    user_latitude: position.lat,
    user_longitude: position.lng,
    user_position_updated_at: position.updatedAt,
    last_distance_meters: Math.round(distance)
  };
}

function getRental(db, rentalId) {
  return db.prepare(`
    SELECT r.*, u.full_name, b.bike_code, s.station_name AS pickup_station
    FROM rentals r
    JOIN users u ON u.user_id = r.customer_id
    JOIN bikes b ON b.bike_id = r.bike_id
    JOIN stations s ON s.station_id = r.pickup_station_id
    WHERE r.rental_id = ?
  `).get(rentalId);
}

function getTicket(db, ticketId) {
  return db.prepare(`
    SELECT rt.*, r.customer_id, r.bike_id, r.return_station_id, b.bike_code, s.station_name AS return_station
    FROM rental_tickets rt
    JOIN rentals r ON r.rental_id = rt.rental_id
    JOIN bikes b ON b.bike_id = r.bike_id
    JOIN stations s ON s.station_id = r.return_station_id
    WHERE rt.ticket_id = ?
  `).get(ticketId);
}

function decorateRentalTiming(item, currentDate, db = null) {
  const startedAt = new Date(item.started_at);
  const plannedEnd = new Date(startedAt.getTime() + Number(item.planned_duration_minutes || 0) * 60000);
  const remainingMinutes = minutesBetween(currentDate, plannedEnd);
  const lateMinutes = Math.max(0, -remainingMinutes);
  const lateBlocks = lateMinutes === 0 ? 0 : Math.ceil(lateMinutes / 30);
  let lateFeePerBlock = LATE_FEE_PER_30_MINUTES;
  if (db) {
    try {
      lateFeePerBlock = Number(getPricingPolicy(db, item.planned_duration_minutes).late_fee_per_30min);
    } catch {
      lateFeePerBlock = LATE_FEE_PER_30_MINUTES;
    }
  }
  return {
    ...item,
    current_time: currentDate.toISOString(),
    planned_end_at: plannedEnd.toISOString(),
    elapsed_minutes: Math.max(0, minutesBetween(startedAt, currentDate)),
    remaining_minutes: remainingMinutes,
    late_minutes: lateMinutes,
    estimated_late_fee: lateBlocks * lateFeePerBlock
  };
}

function minutesBetween(start, end) {
  const startTime = new Date(start).getTime();
  const endTime = new Date(end).getTime();
  if (Number.isNaN(startTime) || Number.isNaN(endTime)) return 0;
  return Math.ceil((endTime - startTime) / 60000);
}

function getAllBikes(db, user = null) {
  const currentTime = appNow(db);
  const stationScope = scopedStationId(user);
  return db.prepare(`
    SELECT b.*, bt.type_name, s.station_name,
      EXISTS (
        SELECT 1 FROM rental_requests rr
        WHERE rr.bike_id = b.bike_id
          AND rr.request_status = 'pending_pickup'
          AND datetime(rr.expires_at) > datetime(?)
      ) AS held_for_pickup
    FROM bikes b
    JOIN bike_types bt ON bt.bike_type_id = b.bike_type_id
    JOIN stations s ON s.station_id = b.station_id
    WHERE (? IS NULL OR b.station_id = ?)
    ORDER BY b.bike_code
  `).all(currentTime, stationScope, stationScope);
}

function parseReportDateBound(rawValue, isEnd) {
  if (!rawValue) return null;
  const text = String(rawValue).trim();
  if (!text) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? `${text}${isEnd ? 'T23:59:59.999Z' : 'T00:00:00.000Z'}`
    : text;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    throw httpError(400, 'Invalid report date filter');
  }
  return parsed.toISOString();
}

function getReports(db, searchParams, user = null) {
  const period = ['day', 'week', 'month'].includes(searchParams.get('period')) ? searchParams.get('period') : 'day';
  const stationScope = scopedStationId(user);
  const stationId = stationScope || Number(searchParams.get('stationId') || 0);
  const bikeId = Number(searchParams.get('bikeId') || 0);
  const fromIso = parseReportDateBound(searchParams.get('from'), false);
  const toIso = parseReportDateBound(searchParams.get('to'), true);
  if (fromIso && toIso && fromIso > toIso) {
    throw httpError(400, 'Invalid date range: from must be before or equal to to');
  }
  const grouping = period === 'month' ? "%Y-%m" : period === 'week' ? "%Y-W%W" : "%Y-%m-%d";
  const rows = db.prepare(`
    SELECT strftime(?, r.returned_at) AS period_label,
      COUNT(r.rental_id) AS rental_count,
      SUM(CASE WHEN rt.late_fee > 0 THEN 1 ELSE 0 END) AS late_count,
      SUM(rt.base_fee) AS base_revenue,
      SUM(rt.resident_discount_amount) AS resident_discounts,
      SUM(rt.late_fee) AS late_revenue,
      SUM(rt.other_charge) AS other_revenue,
      SUM(rt.total_amount) AS total_revenue
    FROM rentals r
    JOIN rental_tickets rt ON rt.rental_id = r.rental_id
    WHERE r.rental_status = 'completed'
      AND (? = 0 OR r.return_station_id = ? OR r.pickup_station_id = ?)
      AND (? = 0 OR r.bike_id = ?)
      AND (? IS NULL OR datetime(r.returned_at) >= datetime(?))
      AND (? IS NULL OR datetime(r.returned_at) <= datetime(?))
    GROUP BY period_label
    ORDER BY period_label DESC
  `).all(grouping, stationId, stationId, stationId, bikeId, bikeId, fromIso, fromIso, toIso, toIso)
    .map((row) => ({
      ...row,
      late_rate: row.rental_count ? Number((((row.late_count || 0) / row.rental_count) * 100).toFixed(2)) : 0
    }));
  const fleet = db.prepare(`
    SELECT bike_status, COUNT(*) AS count
    FROM bikes
    GROUP BY bike_status
  `).all();
  const totals = rows.reduce((acc, row) => {
    acc.rental_count += row.rental_count || 0;
    acc.late_count += row.late_count || 0;
    acc.total_revenue += row.total_revenue || 0;
    acc.late_revenue += row.late_revenue || 0;
    return acc;
  }, { rental_count: 0, late_count: 0, total_revenue: 0, late_revenue: 0 });
  totals.late_rate = totals.rental_count
    ? Number(((totals.late_count / totals.rental_count) * 100).toFixed(2))
    : 0;
  return { period, from: fromIso, to: toIso, rows, fleet: stationScope ? fleetForStation(db, stationScope) : fleet, totals };
}

function fleetForStation(db, stationId) {
  return db.prepare(`
    SELECT bike_status, COUNT(*) AS count
    FROM bikes
    WHERE station_id = ?
    GROUP BY bike_status
  `).all(stationId);
}

function getBikeStatusLogs(db, searchParams, user = null) {
  const limit = Math.min(Math.max(Number(searchParams.get('limit') || 12), 1), 50);
  const stationScope = scopedStationId(user);
  return db.prepare(`
    SELECT l.*, b.bike_code, s.station_name, u.full_name AS changed_by_name
    FROM bike_status_logs l
    JOIN bikes b ON b.bike_id = l.bike_id
    JOIN stations s ON s.station_id = l.station_id
    JOIN users u ON u.user_id = l.changed_by
    WHERE (? IS NULL OR l.station_id = ?)
    ORDER BY l.changed_at DESC, l.log_id DESC
    LIMIT ?
  `).all(stationScope, stationScope, limit);
}

function createStation(db, body) {
  const stationName = requiredText(body.stationName, 'Station name');
  const address = requiredText(body.address, 'Address');
  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);
  const capacity = Number(body.capacity);
  const stationRadiusMeters = normalizeStationRadius(body.stationRadiusMeters);
  const status = ['active', 'paused', 'maintenance'].includes(body.stationStatus) ? body.stationStatus : 'active';
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || capacity < 1) {
    throw httpError(400, 'Station coordinates and capacity must be valid');
  }
  const stationId = Number(db.prepare(`
    INSERT INTO stations (station_name, address, latitude, longitude, capacity, station_radius_meters, station_status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(stationName, address, latitude, longitude, capacity, stationRadiusMeters, status).lastInsertRowid);
  return db.prepare('SELECT * FROM stations WHERE station_id = ?').get(stationId);
}

function updateStation(db, stationId, body) {
  try {
    db.exec('BEGIN IMMEDIATE');
    expirePendingRequests(db);
    const existing = db.prepare('SELECT * FROM stations WHERE station_id = ?').get(stationId);
    if (!existing) throw httpError(404, 'Station not found');
    const next = {
      station_name: body.stationName ? String(body.stationName).trim() : existing.station_name,
      address: body.address ? String(body.address).trim() : existing.address,
      latitude: Number.isFinite(Number(body.latitude)) ? Number(body.latitude) : existing.latitude,
      longitude: Number.isFinite(Number(body.longitude)) ? Number(body.longitude) : existing.longitude,
      capacity: Number.isFinite(Number(body.capacity)) ? Number(body.capacity) : existing.capacity,
      station_radius_meters: Number.isFinite(Number(body.stationRadiusMeters))
        ? normalizeStationRadius(body.stationRadiusMeters)
        : existing.station_radius_meters,
      station_status: ['active', 'paused', 'maintenance'].includes(body.stationStatus) ? body.stationStatus : existing.station_status
    };
    const currentBikeCount = db.prepare('SELECT COUNT(*) AS count FROM bikes WHERE station_id = ?').get(stationId).count;
    if (next.capacity < currentBikeCount) {
      throw httpError(409, 'Station capacity cannot be lower than current bikes at that station');
    }
    if (next.station_status !== 'active') {
      const availableBikes = db.prepare(`
        SELECT COUNT(*) AS count FROM bikes WHERE station_id = ? AND bike_status = 'available'
      `).get(stationId).count;
      const pendingRequests = db.prepare(`
        SELECT COUNT(*) AS count FROM rental_requests
        WHERE pickup_station_id = ? AND request_status = 'pending_pickup'
      `).get(stationId).count;
      if (availableBikes > 0 || pendingRequests > 0) {
        throw httpError(409, 'Cannot deactivate station while available bikes or pending requests remain');
      }
    }
    db.prepare(`
      UPDATE stations
      SET station_name = ?, address = ?, latitude = ?, longitude = ?, capacity = ?, station_radius_meters = ?, station_status = ?
      WHERE station_id = ?
    `).run(next.station_name, next.address, next.latitude, next.longitude, next.capacity, next.station_radius_meters, next.station_status, stationId);
    const updated = db.prepare('SELECT * FROM stations WHERE station_id = ?').get(stationId);
    db.exec('COMMIT');
    return updated;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function createBike(db, body) {
  const stationId = Number(body.stationId);
  const bikeTypeId = Number(body.bikeTypeId);
  const bikeCode = requiredText(body.bikeCode, 'Bike code').toUpperCase();
  const bikeStatus = ['available', 'broken', 'retired'].includes(body.bikeStatus) ? body.bikeStatus : 'available';
  const station = db.prepare('SELECT station_id FROM stations WHERE station_id = ?').get(stationId);
  const type = db.prepare('SELECT bike_type_id FROM bike_types WHERE bike_type_id = ?').get(bikeTypeId);
  if (!station || !type) {
    throw httpError(400, 'Station and bike type must exist');
  }
  try {
    const updatedAt = appNow(db);
    const bikeId = Number(db.prepare(`
      INSERT INTO bikes (station_id, bike_type_id, bike_code, bike_status, last_status_updated_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(stationId, bikeTypeId, bikeCode, bikeStatus, updatedAt).lastInsertRowid);
    return getAllBikes(db).find((bike) => bike.bike_id === bikeId);
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) {
      throw httpError(409, 'Bike code already exists');
    }
    throw error;
  }
}

function updateBike(db, bikeId, body) {
  const existing = db.prepare('SELECT * FROM bikes WHERE bike_id = ?').get(bikeId);
  if (!existing) throw httpError(404, 'Bike not found');
  if (existing.bike_status === 'rented' && body.stationId && Number(body.stationId) !== existing.station_id) {
    throw httpError(409, 'Rented bikes cannot be moved manually');
  }
  const stationId = Number(body.stationId || existing.station_id);
  const bikeTypeId = Number(body.bikeTypeId || existing.bike_type_id);
  const bikeCode = body.bikeCode ? String(body.bikeCode).trim().toUpperCase() : existing.bike_code;
  db.prepare(`
    UPDATE bikes
    SET station_id = ?, bike_type_id = ?, bike_code = ?, last_status_updated_at = ?
    WHERE bike_id = ?
  `).run(stationId, bikeTypeId, bikeCode, appNow(db), bikeId);
  return getAllBikes(db).find((bike) => bike.bike_id === bikeId);
}

function updateBikeStatus(db, user, bikeId, body) {
  const nextStatus = body.bikeStatus;
  if (!['available', 'rented', 'broken', 'retired'].includes(nextStatus)) {
    throw httpError(400, 'Bike status must be available, rented, broken or retired');
  }
  const reason = requiredText(body.reason || 'Manual status update', 'Status change reason');

  try {
    db.exec('BEGIN IMMEDIATE');
    expirePendingRequests(db);
    const existing = db.prepare('SELECT * FROM bikes WHERE bike_id = ?').get(bikeId);
    if (!existing) throw httpError(404, 'Bike not found');
    ensureStaffCanAccessStation(user, existing.station_id);
    if (nextStatus === 'rented' && existing.bike_status !== 'rented') {
      throw httpError(409, 'Bike can only transition to rented through rental handover');
    }
    if (existing.bike_status === 'rented' && nextStatus !== 'rented') {
      const activeRental = db.prepare(`
        SELECT rental_id FROM rentals WHERE bike_id = ? AND rental_status = 'in_progress'
      `).get(bikeId);
      if (activeRental) {
        throw httpError(409, 'Finish active rental before changing rented bike status');
      }
    }
    const heldRequest = db.prepare(`
      SELECT request_id FROM rental_requests
      WHERE bike_id = ? AND request_status = 'pending_pickup'
    `).get(bikeId);
    if (heldRequest && nextStatus !== existing.bike_status) {
      throw httpError(409, 'Cancel or resolve active pickup request before changing bike status');
    }
    db.prepare('UPDATE bikes SET bike_status = ?, last_status_updated_at = ? WHERE bike_id = ?')
      .run(nextStatus, appNow(db), bikeId);
    insertBikeLog(db, {
      bikeId,
      oldStatus: existing.bike_status,
      newStatus: nextStatus,
      stationId: existing.station_id,
      changedBy: user.user_id,
      reason
    });
    db.exec('COMMIT');
    return getAllBikes(db).find((bike) => bike.bike_id === bikeId);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function updateUserStatus(db, actor, userId, body) {
  const nextStatus = body.status === 'blocked' ? 'blocked' : 'active';
  const existing = db.prepare('SELECT user_id, role FROM users WHERE user_id = ?').get(userId);
  if (!existing) throw httpError(404, 'User not found');
  if (existing.user_id === actor.user_id && nextStatus !== 'active') {
    throw httpError(409, 'Admin cannot block the current session account');
  }
  db.prepare('UPDATE users SET status = ? WHERE user_id = ?').run(nextStatus, userId);
  return getUserById(db, userId);
}

function getResidentCards(db, searchParams) {
  const status = searchParams.get('status');
  return db.prepare(`
    SELECT rc.*, u.full_name, u.email, u.phone, cp.identity_number, cp.customer_type, cp.discount_eligible
    FROM resident_cards rc
    JOIN customer_profiles cp ON cp.customer_id = rc.customer_id
    JOIN users u ON u.user_id = rc.customer_id
    WHERE (? IS NULL OR rc.verification_status = ?)
    ORDER BY rc.resident_card_id DESC
  `).all(status || null, status || null);
}

function verifyResidentCard(db, actor, cardId, body) {
  const decision = body?.decision;
  if (!['verified', 'rejected'].includes(decision)) {
    throw httpError(400, 'Verification decision must be verified or rejected');
  }
  const note = String(body?.note ?? body?.reason ?? '').trim();
  if (decision === 'rejected' && !note) {
    throw httpError(400, 'Rejection reason is required');
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const card = db.prepare('SELECT * FROM resident_cards WHERE resident_card_id = ?').get(cardId);
    if (!card) {
      throw httpError(404, 'Resident card not found');
    }
    if (card.verification_status !== 'pending') {
      throw httpError(409, 'Resident card has already been reviewed');
    }
    const reviewedAt = appNow(db);
    db.prepare(`
      UPDATE resident_cards
      SET verification_status = ?,
          verified_by = ?,
          verified_at = ?,
          review_note = ?
      WHERE resident_card_id = ?
    `).run(decision, actor.user_id, reviewedAt, note || null, cardId);
    db.prepare(`
      UPDATE customer_profiles
      SET customer_type = 'resident',
          resident_card_id = ?,
          discount_eligible = ?
      WHERE customer_id = ?
    `).run(cardId, decision === 'verified' ? 1 : 0, card.customer_id);
    const updated = db.prepare(`
      SELECT rc.*, u.full_name, u.email, cp.discount_eligible
      FROM resident_cards rc
      JOIN users u ON u.user_id = rc.customer_id
      JOIN customer_profiles cp ON cp.customer_id = rc.customer_id
      WHERE rc.resident_card_id = ?
    `).get(cardId);
    db.exec('COMMIT');
    return updated;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function getStaffAccounts(db) {
  return db.prepare(`
    SELECT u.user_id, u.full_name, u.email, u.phone, u.role, u.status, u.created_at,
      s.staff_id, s.staff_code, s.staff_role, s.station_id, s.active, st.station_name
    FROM staff s
    JOIN users u ON u.user_id = s.staff_id
    LEFT JOIN stations st ON st.station_id = s.station_id
    ORDER BY u.user_id ASC
  `).all();
}

function getStaffAccountById(db, staffId) {
  return db.prepare(`
    SELECT u.user_id, u.full_name, u.email, u.phone, u.role, u.status, u.created_at,
      s.staff_id, s.staff_code, s.staff_role, s.station_id, s.active, st.station_name
    FROM staff s
    JOIN users u ON u.user_id = s.staff_id
    LEFT JOIN stations st ON st.station_id = s.station_id
    WHERE s.staff_id = ?
  `).get(staffId);
}

function createStaffAccount(db, body) {
  const fullName = requiredFullName(body.fullName);
  const email = requiredEmail(body.email);
  const phone = requiredPhone(body.phone);
  const password = requiredText(body.password, 'Password');
  validatePasswordPolicy(password);
  const stationId = Number(body.stationId);
  const staffRole = ['staff', 'manager', 'operator'].includes(body.staffRole) ? body.staffRole : 'staff';
  const createdAt = appNow(db);

  try {
    db.exec('BEGIN IMMEDIATE');
    const station = db.prepare("SELECT station_id FROM stations WHERE station_id = ? AND station_status = 'active'").get(stationId);
    if (!station) {
      throw httpError(400, 'Assigned station must exist and be active');
    }
    const existingPhone = db.prepare('SELECT user_id FROM users WHERE phone = ?').get(phone);
    if (existingPhone) {
      throw httpError(409, 'Số điện thoại đã được dùng cho tài khoản khác');
    }
    const existingEmail = db.prepare('SELECT user_id FROM users WHERE lower(email) = lower(?)').get(email);
    if (existingEmail) {
      throw httpError(409, 'Email already belongs to another account');
    }
    const userId = Number(db.prepare(`
      INSERT INTO users (full_name, email, phone, password_hash, role, status, created_at, email_verified_at)
      VALUES (?, ?, ?, ?, 'staff', 'active', ?, ?)
    `).run(fullName, email, phone, hashPassword(password), createdAt, createdAt).lastInsertRowid);
    const staffCode = body.staffCode
      ? String(body.staffCode).trim().toUpperCase()
      : `STF-${String(userId).padStart(4, '0')}`;
    db.prepare(`
      INSERT INTO staff (staff_id, staff_code, staff_role, station_id, active)
      VALUES (?, ?, ?, ?, 1)
    `).run(userId, staffCode, staffRole, stationId);
    const created = getStaffAccountById(db, userId);
    db.exec('COMMIT');
    return created;
  } catch (error) {
    db.exec('ROLLBACK');
    if (String(error.message).includes('UNIQUE')) {
      throw httpError(409, 'Staff email, phone or code already exists');
    }
    throw error;
  }
}

function updateStaffAccount(db, staffId, body) {
  try {
    db.exec('BEGIN IMMEDIATE');
    const existing = getStaffAccountById(db, staffId);
    if (!existing) {
      throw httpError(404, 'Staff account not found');
    }
    let nextStationId = existing.station_id;
    if (body.stationId !== undefined && body.stationId !== null) {
      const candidateStationId = Number(body.stationId);
      const station = db.prepare("SELECT station_id FROM stations WHERE station_id = ? AND station_status = 'active'").get(candidateStationId);
      if (!station) {
        throw httpError(400, 'Assigned station must exist and be active');
      }
      nextStationId = candidateStationId;
    }
    const nextActive = body.active !== undefined ? (body.active ? 1 : 0) : existing.active;
    const nextRole = ['staff', 'manager', 'operator', 'admin'].includes(body.staffRole) ? body.staffRole : existing.staff_role;
    db.prepare(`
      UPDATE staff
      SET station_id = ?, active = ?, staff_role = ?
      WHERE staff_id = ?
    `).run(nextStationId, nextActive, nextRole, staffId);
    if (body.active !== undefined) {
      db.prepare('UPDATE users SET status = ? WHERE user_id = ?').run(nextActive ? 'active' : 'blocked', staffId);
    }
    const updated = getStaffAccountById(db, staffId);
    db.exec('COMMIT');
    return updated;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function blockIdentity(db, user, body) {
  const identityNumber = requiredIdentityNumber(body.identityNumber);
  const reason = requiredText(body.reason || 'Blocked by operations policy', 'Block reason');
  const blockedAt = appNow(db);
  db.prepare(`
    INSERT INTO blocked_identities (identity_number, reason, blocked_by, blocked_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(identity_number) DO UPDATE SET
      reason = excluded.reason,
      blocked_by = excluded.blocked_by,
      blocked_at = excluded.blocked_at
  `).run(identityNumber, reason, user.user_id, blockedAt);
  db.prepare(`
    UPDATE customer_profiles
    SET identity_status = 'blocked',
        discount_eligible = 0,
        identity_review_note = ?,
        identity_reviewed_at = ?
    WHERE identity_number = ?
  `).run(reason, blockedAt, identityNumber);
  return db.prepare('SELECT * FROM blocked_identities WHERE identity_number = ?').get(identityNumber);
}

function unblockIdentity(db, user, identityNumberValue) {
  const identityNumber = requiredIdentityNumber(decodeURIComponent(identityNumberValue));
  db.prepare('DELETE FROM blocked_identities WHERE identity_number = ?').run(identityNumber);
  db.prepare(`
    UPDATE customer_profiles
    SET identity_status = 'verified',
        identity_review_note = ?,
        identity_reviewed_at = ?
    WHERE identity_number = ? AND identity_status = 'blocked'
  `).run(`Unblocked by ${user.email}`, appNow(db), identityNumber);
  return { ok: true };
}

function expirePendingRequests(db) {
  const currentTime = appNow(db);
  db.prepare(`
    UPDATE rental_requests
    SET request_status = 'expired'
    WHERE request_status = 'pending_pickup'
      AND datetime(expires_at) <= datetime(?)
  `).run(currentTime);
}

function insertBikeLog(db, { bikeId, oldStatus, newStatus, stationId, changedBy, reason }) {
  db.prepare(`
    INSERT INTO bike_status_logs
      (bike_id, old_status, new_status, station_id, changed_by, reason, changed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(bikeId, oldStatus, newStatus, stationId, changedBy, reason, appNow(db));
}

function scopedStationId(user) {
  if (!user || user.role !== 'staff') return null;
  return Number(user.staff?.station_id || 0) || -1;
}

function ensureStaffCanAccessStation(user, stationId) {
  const stationScope = scopedStationId(user);
  if (stationScope === null) return;
  if (Number(stationId) !== stationScope) {
    throw httpError(403, 'Staff can only process records at their assigned station');
  }
}

function getSessionUser(ctx) {
  const cookies = parseCookies(ctx.req);
  const token = cookies.ecopark_session;
  const userId = token ? ctx.sessions.get(token) : null;
  return userId ? getUserById(ctx.db, userId) : null;
}

function requireRole(ctx, roles) {
  const user = getSessionUser(ctx);
  if (!user) {
    throw httpError(401, 'Authentication required');
  }
  if (user.status !== 'active') {
    throw httpError(403, 'This account is blocked');
  }
  if (!roles.includes(user.role)) {
    throw httpError(403, 'This account cannot perform that action');
  }
  return user;
}

function getUserById(db, userId) {
  const user = db.prepare(`
    SELECT user_id, full_name, email, phone, role, status, created_at, last_login_at, email_verified_at
    FROM users
    WHERE user_id = ?
  `).get(userId);
  if (!user) return null;
  if (user.role === 'customer') {
    user.profile = db.prepare(`
      SELECT cp.*, rc.card_number, rc.verification_status AS resident_verification_status
      FROM customer_profiles cp
      LEFT JOIN resident_cards rc ON rc.resident_card_id = cp.resident_card_id
      WHERE cp.customer_id = ?
    `).get(userId);
    if (user.profile) {
      user.profile.discount_eligible = residentDiscountEligible(user.profile) ? 1 : 0;
    }
  } else {
    user.staff = db.prepare('SELECT * FROM staff WHERE staff_id = ?').get(userId);
  }
  return user;
}

function residentDiscountEligible(profile) {
  return profile?.customer_type === 'resident'
    && Number(profile.discount_eligible) === 1
    && profile.resident_verification_status === 'verified';
}

function setSessionCookie(res, sessions, userId) {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, userId);
  res.setHeader('Set-Cookie', `ecopark_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`);
}

function clearSessionCookie(ctx, res) {
  const token = parseCookies(ctx.req).ecopark_session;
  if (token) ctx.sessions.delete(token);
  res.setHeader('Set-Cookie', 'ecopark_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  return Object.fromEntries(header.split(';').filter(Boolean).map((part) => {
    const [name, ...value] = part.trim().split('=');
    return [name, decodeURIComponent(value.join('='))];
  }));
}

function serveStatic(req, res, requestUrl) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendPlain(res, 405, 'Method not allowed');
    return;
  }

  const vendorPath = resolveVendorPath(requestUrl.pathname);
  const filePath = vendorPath || resolvePublicPath(requestUrl.pathname);
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    const indexPath = path.join(PUBLIC_DIR, 'index.html');
    sendFile(res, indexPath);
    return;
  }
  sendFile(res, filePath);
}

function resolvePublicPath(urlPath) {
  const requested = urlPath === '/' ? '/index.html' : decodeURIComponent(urlPath);
  const filePath = path.normalize(path.join(PUBLIC_DIR, requested));
  return filePath.startsWith(PUBLIC_DIR) ? filePath : null;
}

function resolveVendorPath(urlPath) {
  const gsapMatch = urlPath.match(/^\/vendor\/gsap\/(gsap\.min\.js)$/);
  if (gsapMatch) {
    return path.join(ROOT_DIR, 'node_modules', 'gsap', 'dist', gsapMatch[1]);
  }
  const threeMatch = urlPath.match(/^\/vendor\/(three\.[a-z0-9.-]+\.js)$/);
  if (threeMatch) {
    return path.join(ROOT_DIR, 'node_modules', 'three', 'build', threeMatch[1]);
  }
  const leafletMatch = urlPath.match(/^\/vendor\/leaflet\/(leaflet\.(?:css|js))$/);
  if (leafletMatch) {
    return path.join(ROOT_DIR, 'node_modules', 'leaflet', 'dist', leafletMatch[1]);
  }
  const iconMatch = urlPath.match(/^\/vendor\/icons\/([a-z0-9-]+\.svg)$/);
  if (iconMatch) {
    return path.join(ROOT_DIR, 'node_modules', 'lucide-static', 'icons', iconMatch[1]);
  }
  return null;
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function sendPlain(res, statusCode, message) {
  res.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(message);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(httpError(413, 'Request body is too large'));
      }
    });
    req.on('end', () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(httpError(400, 'Request body must be valid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function requiredText(value, label) {
  const normalized = String(value || '').trim();
  if (!normalized) {
    throw httpError(400, `${label} is required`);
  }
  return normalized;
}

function requiredOptionalText(value, fallback) {
  const normalized = String(value || '').trim();
  return normalized || fallback;
}

function requiredEmail(value) {
  const email = requiredText(value, 'Email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError(400, 'Email format is invalid');
  }
  return email;
}

function requiredFullName(value) {
  const fullName = requiredText(value, 'Full name').replace(/\s+/g, ' ');
  if (fullName.length < 2 || fullName.length > 80) {
    throw httpError(400, 'Họ tên phải dài từ 2 đến 80 ký tự');
  }
  if (!/^[\p{L}][\p{L}' -]*(?:\s+[\p{L}][\p{L}' -]*)+$/u.test(fullName)) {
    throw httpError(400, 'Họ tên phải gồm chữ cái và ít nhất hai phần tên');
  }
  return fullName;
}

function requiredPhone(value) {
  const raw = requiredText(value, 'Phone');
  const compact = raw.replace(/[\s().-]/g, '');
  if (!/^(0\d{9}|\+84\d{9})$/.test(compact)) {
    throw httpError(400, 'Số điện thoại phải là số Việt Nam 10 chữ số, ví dụ 0912345678');
  }
  return compact.startsWith('+84') ? `0${compact.slice(3)}` : compact;
}

function requiredIdentityNumber(value) {
  const normalized = requiredText(value, 'Identity number').replace(/[\s-]/g, '');
  if (!/^\d{9}(\d{3})?$/.test(normalized)) {
    throw httpError(400, 'CCCD/CMND phải gồm 9 hoặc 12 chữ số');
  }
  return normalized;
}

function validatePasswordPolicy(password) {
  const value = String(password || '');
  if (value.length < 8 || !/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    throw httpError(400, 'Mật khẩu phải có ít nhất 8 ký tự, gồm chữ và số');
  }
}

function requiredCustomerLocation(body, label) {
  const source = body.userLocation || body.location || body;
  const lat = Number(source.customerLatitude ?? source.latitude ?? source.lat);
  const lng = Number(source.customerLongitude ?? source.longitude ?? source.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw httpError(400, `${label} is required`);
  }
  return { lat, lng };
}

function ensureLocationWithinStation(db, stationId, location, actionLabel) {
  const station = db.prepare("SELECT * FROM stations WHERE station_id = ? AND station_status = 'active'").get(Number(stationId));
  if (!station) {
    throw httpError(400, `${actionLabel} station must be active`);
  }
  const radiusMeters = stationRadiusMeters(station);
  const distanceMetersValue = distanceMeters(location.lat, location.lng, station.latitude, station.longitude);
  if (distanceMetersValue > radiusMeters) {
    throw httpError(403, `${actionLabel} location must be within ${radiusMeters}m of ${station.station_name}`);
  }
  return { station, radiusMeters, distanceMeters: Math.round(distanceMetersValue) };
}

function stationRadiusMeters(station) {
  return normalizeStationRadius(station?.station_radius_meters);
}

function normalizeStationRadius(value) {
  const radius = Math.round(Number(value || DEFAULT_STATION_RADIUS_METERS));
  if (!Number.isFinite(radius)) return DEFAULT_STATION_RADIUS_METERS;
  return Math.min(500, Math.max(60, radius));
}

function evaluateResidentCard(cardNumber, address) {
  const card = String(cardNumber || '').trim();
  if (!card) {
    return { status: 'pending', note: 'Chưa cung cấp số thẻ cư dân' };
  }
  const addressText = String(address || '').toLowerCase();
  const cardText = card.toLowerCase();
  if (cardText.includes('reject') || cardText.includes('bad') || cardText.includes('fake')) {
    return { status: 'rejected', note: 'Thẻ cư dân không khớp quy định demo' };
  }
  if (cardText.includes('pending') || !addressText.includes('ecopark')) {
    return { status: 'pending', note: 'Thẻ cư dân cần nhân sự rà soát' };
  }
  return { status: 'verified', note: null };
}

function isIdentityBlocked(db, identityNumber) {
  return Boolean(db.prepare('SELECT identity_number FROM blocked_identities WHERE identity_number = ?').get(identityNumber));
}

function ensureUniqueRegistrationFields(db, { phone, identityNumber }) {
  const existingPhone = db.prepare('SELECT user_id FROM users WHERE phone = ?').get(phone);
  if (existingPhone) {
    throw httpError(409, 'Số điện thoại đã được dùng cho tài khoản khác');
  }
  const existingIdentity = db.prepare('SELECT customer_id FROM customer_profiles WHERE identity_number = ?').get(identityNumber);
  if (existingIdentity) {
    throw httpError(409, 'CCCD/CMND đã được dùng cho tài khoản khác');
  }
}

function maskDocument(value) {
  const normalized = String(value || '').replace(/\s+/g, '');
  return `***${normalized.slice(-6)}`;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const radius = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(a));
}

function distanceMeters(lat1, lon1, lat2, lon2) {
  return haversineKm(Number(lat1), Number(lon1), Number(lat2), Number(lon2)) * 1000;
}

function toRad(value) {
  return value * Math.PI / 180;
}

function httpError(statusCode, publicMessage) {
  const error = new Error(publicMessage);
  error.statusCode = statusCode;
  error.publicMessage = publicMessage;
  return error;
}

module.exports = {
  createServer,
  getStations,
  getStationBikes
};
