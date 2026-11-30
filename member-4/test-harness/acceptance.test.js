'use strict';

/**
 * Bo kiem thu nghiem thu doc lap (Acceptance Test Harness) cho he thong Ecopark Bicycle Parking.
 * - Doc ma nguon trien khai tu bien moi truong IMPL_DIR (mac dinh: ../source-code).
 * - Moi lan chay tao CSDL SQLite tam trong os.tmpdir().
 * - Mau khoi tao server/client va toa do bai mau dung trong test/app.test.js.
 */

const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const test = require('node:test');

const IMPL_DIR = process.env.IMPL_DIR
  ? path.resolve(process.env.IMPL_DIR)
  : path.resolve(__dirname, '../source-code');

const { createServer } = require(path.join(IMPL_DIR, 'server/app'));

const STATION_LOCATIONS = {
  1: { lat: 20.953823, lng: 105.932914 }, // Green Bay Marina
  2: { lat: 20.950889, lng: 105.936712 }, // Spring Park Gate
  3: { lat: 20.946341, lng: 105.934224 }  // Swan Lake Plaza
};

function startTestServer() {
  const dir = mkdtempSync(path.join(tmpdir(), 'ecopark-m4-accept-'));
  const dbPath = path.join(dir, 'test.sqlite');
  const server = createServer({ dbPath, seed: true });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        baseUrl: `http://${address.address}:${address.port}`,
        dbPath,
        dir,
        server,
        async close() {
          await new Promise((done) => server.close(done));
          server.closeDatabase();
          rmSync(dir, { recursive: true, force: true });
        }
      });
    });
  });
}

function makeClient(baseUrl) {
  let cookie = '';
  return {
    async request(pathname, { method = 'GET', body } = {}) {
      const response = await fetch(`${baseUrl}${pathname}`, {
        method,
        headers: {
          ...(cookie ? { Cookie: cookie } : {}),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
        },
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
      const setCookie = response.headers.get('set-cookie');
      if (setCookie) {
        cookie = setCookie.split(';')[0];
      }
      const text = await response.text();
      let payload = null;
      try {
        payload = text ? JSON.parse(text) : null;
      } catch {
        payload = { raw: text };
      }
      return { response, payload };
    }
  };
}

let seq = 0;
function uniqueRegistration(overrides = {}) {
  seq += 1;
  const suffix = String(seq).padStart(4, '0');
  return {
    fullName: 'Nguyen Van Test',
    email: `m4test-${Date.now()}-${seq}@example.test`,
    phone: `098811${suffix}`,
    password: 'Password123',
    identityNumber: `00120500${suffix}`,
    address: 'Thao Nguyen, Ecopark',
    ...overrides
  };
}

async function registerAndVerifyCustomer(baseUrl, overrides = {}) {
  const c = makeClient(baseUrl);
  const regPayload = uniqueRegistration(overrides);
  const reg = await c.request('/api/auth/register', { method: 'POST', body: regPayload });
  assert.equal(reg.response.status, 201);
  const verify = await c.request('/api/auth/verify-email', {
    method: 'POST',
    body: { code: reg.payload.demoCode }
  });
  assert.equal(verify.response.status, 200);
  return { client: c, user: verify.payload.user, raw: regPayload };
}

async function loginAs(baseUrl, email, password) {
  const c = makeClient(baseUrl);
  const res = await c.request('/api/auth/login', {
    method: 'POST',
    body: { email, password }
  });
  assert.equal(res.response.status, 200, `Login failed for ${email}`);
  return { client: c, user: res.payload.user };
}

// ============================================================================
// KICH BAN 1: TAI KHOAN, HO SO & XAC MINH CU DAN (UC001 - UC004, UC015, UC017)
// ============================================================================

test('TC001-01 [UC001/FR-01,FR-03] Dang ky khach hang hop le va xac minh email', async () => {
  const ctx = await startTestServer();
  try {
    const c = makeClient(ctx.baseUrl);
    const data = uniqueRegistration({ fullName: 'Le Thi Hoa' });
    const reg = await c.request('/api/auth/register', { method: 'POST', body: data });
    assert.equal(reg.response.status, 201);
    assert.equal(reg.payload.user.role, 'customer');
    assert.equal(reg.payload.user.email, data.email.toLowerCase());
    assert.ok(reg.payload.demoCode, 'Phai cap ma xac minh email demo');

    const verify = await c.request('/api/auth/verify-email', {
      method: 'POST',
      body: { code: reg.payload.demoCode }
    });
    assert.equal(verify.response.status, 200);
    assert.ok(verify.payload.user.email_verified_at);
  } finally {
    await ctx.close();
  }
});

test('TC001-02 [UC001/FR-03] Dang ky thieu truong, sai dinh dang va trung email/SDT/CCCD', async () => {
  const ctx = await startTestServer();
  try {
    const c = makeClient(ctx.baseUrl);
    const missing = await c.request('/api/auth/register', {
      method: 'POST',
      body: { fullName: 'Nguyen An' }
    });
    assert.equal(missing.response.status, 400);

    const badFormat = await c.request('/api/auth/register', {
      method: 'POST',
      body: uniqueRegistration({ phone: '12345', identityNumber: 'abc' })
    });
    assert.equal(badFormat.response.status, 400);

    const first = uniqueRegistration();
    const ok = await c.request('/api/auth/register', { method: 'POST', body: first });
    assert.equal(ok.response.status, 201);

    const dupEmail = await c.request('/api/auth/register', {
      method: 'POST',
      body: uniqueRegistration({ email: first.email })
    });
    assert.equal(dupEmail.response.status, 409);

    const dupPhone = await c.request('/api/auth/register', {
      method: 'POST',
      body: uniqueRegistration({ phone: first.phone })
    });
    assert.equal(dupPhone.response.status, 409);

    const dupCccd = await c.request('/api/auth/register', {
      method: 'POST',
      body: uniqueRegistration({ identityNumber: first.identityNumber })
    });
    assert.equal(dupCccd.response.status, 409);
  } finally {
    await ctx.close();
  }
});

test('TC002-01 [UC002/FR-01] Dang nhap tung vai tro va dang xuat vo hieu hoa phien', async () => {
  const ctx = await startTestServer();
  try {
    const roles = [
      ['customer@ecopark.test', 'customer123', 'customer', '/api/customer/history'],
      ['staff@ecopark.test', 'staff123', 'staff', '/api/staff/pending-requests'],
      ['admin@ecopark.test', 'admin123', 'admin', '/api/admin/reports']
    ];
    for (const [email, password, expectedRole, protectedPath] of roles) {
      const { client, user } = await loginAs(ctx.baseUrl, email, password);
      assert.equal(user.role, expectedRole);
      const ok = await client.request(protectedPath);
      assert.equal(ok.response.status, 200);

      const logout = await client.request('/api/auth/logout', { method: 'POST' });
      assert.equal(logout.response.status, 200);

      const afterLogout = await client.request(protectedPath);
      assert.equal(afterLogout.response.status, 401);
    }

    // Ho tro dang nhap bang so dien thoai theo Q-02
    const phoneClient = makeClient(ctx.baseUrl);
    const phoneLogin = await phoneClient.request('/api/auth/login', {
      method: 'POST',
      body: { identifier: '0900000003', password: 'customer123' }
    });
    assert.equal(phoneLogin.response.status, 200);
    assert.equal(phoneLogin.payload.user.email, 'customer@ecopark.test');
  } finally {
    await ctx.close();
  }
});

test('TC002-02 [UC002/FR-01] Tu choi sai mat khau va tai khoan bi khoa', async () => {
  const ctx = await startTestServer();
  try {
    const wrong = await makeClient(ctx.baseUrl).request('/api/auth/login', {
      method: 'POST',
      body: { email: 'customer@ecopark.test', password: 'wrong-password' }
    });
    assert.equal(wrong.response.status, 401);

    const { user: newCustomer } = await registerAndVerifyCustomer(ctx.baseUrl);
    const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    const lockRes = await admin.request(`/api/admin/users/${newCustomer.user_id}/status`, {
      method: 'POST',
      body: { status: 'blocked' }
    });
    assert.equal(lockRes.response.status, 200);

    const blockedLogin = await makeClient(ctx.baseUrl).request('/api/auth/login', {
      method: 'POST',
      body: { email: newCustomer.email, password: 'Password123' }
    });
    assert.ok([401, 403].includes(blockedLogin.response.status));
  } finally {
    await ctx.close();
  }
});

test('TC003-01 [UC003/FR-02] Khach hang xem va cap nhat ho so ca nhan; chan sua truong bi khoa', async () => {
  const ctx = await startTestServer();
  try {
    const { client } = await loginAs(ctx.baseUrl, 'customer@ecopark.test', 'customer123');
    const view = await client.request('/api/customer/profile');
    assert.equal(view.response.status, 200);
    assert.equal(view.payload.user.email, 'customer@ecopark.test');

    const res = await client.request('/api/customer/profile', {
      method: 'PATCH',
      body: { fullName: 'Nguyen Ha Linh Updated', address: 'West Bay, Ecopark' }
    });
    assert.equal(res.response.status, 200);
    assert.equal(res.payload.user.full_name, 'Nguyen Ha Linh Updated');
    assert.equal(res.payload.user.profile.address, 'West Bay, Ecopark');

    const lockedTry = await client.request('/api/customer/profile', {
      method: 'PATCH',
      body: { email: 'hacked@ecopark.test' }
    });
    assert.equal(lockedTry.response.status, 403);
  } finally {
    await ctx.close();
  }
});

test('TC004-01 [UC004/FR-24] Khach hang khai bao the cu dan deu vao trang thai pending cho quan tri vien xet', async () => {
  const ctx = await startTestServer();
  try {
    const { client } = await registerAndVerifyCustomer(ctx.baseUrl);
    const pendingRes = await client.request('/api/customer/resident-card', {
      method: 'POST',
      body: { cardNumber: 'ECO-PENDING-001', address: 'Van Giang, Hung Yen' }
    });
    assert.equal(pendingRes.response.status, 200);
    assert.equal(pendingRes.payload.profile.resident_verification_status, 'pending');
    assert.equal(pendingRes.payload.profile.discount_eligible, 0);

    const validRes = await client.request('/api/customer/resident-card', {
      method: 'POST',
      body: { cardNumber: 'ECO-RES-999', address: 'Aqua Bay, Ecopark' }
    });
    assert.equal(validRes.response.status, 200);
    assert.equal(validRes.payload.profile.customer_type, 'resident');
    assert.equal(validRes.payload.profile.resident_verification_status, 'pending');
    assert.equal(validRes.payload.profile.discount_eligible, 0);
  } finally {
    await ctx.close();
  }
});

test('TC004-02 [UC004/FR-24] Khai bao ho so cu dan thieu so the bi tu choi', async () => {
  const ctx = await startTestServer();
  try {
    const { client } = await registerAndVerifyCustomer(ctx.baseUrl);
    const res = await client.request('/api/customer/resident-card', {
      method: 'POST',
      body: { cardNumber: '', address: 'Aqua Bay, Ecopark' }
    });
    assert.equal(res.response.status, 400);
  } finally {
    await ctx.close();
  }
});

// ============================================================================
// KICH BAN 2: TRA CUU BAI/XE & YEU CAU THUE (UC005 - UC008)
// ============================================================================

test('TC005-01 [UC005/FR-04] Danh sach bai hien thi dung so xe san sang (tru xe hong va xe dang giu)', async () => {
  const ctx = await startTestServer();
  try {
    const c = makeClient(ctx.baseUrl);
    const res = await c.request('/api/stations');
    assert.equal(res.response.status, 200);
    const byId = new Map(res.payload.stations.map((s) => [s.station_id, s]));
    // Seed: Bai 1 co ECO-001, ECO-002 (2 san sang); Bai 2 co ECO-003 san sang, ECO-004 dang giu (1 san sang);
    // Bai 3 co ECO-005 hong, ECO-006, ECO-007 san sang (2 san sang)
    assert.equal(byId.get(1).available_bikes, 2);
    assert.equal(byId.get(2).available_bikes, 1);
    assert.equal(byId.get(3).available_bikes, 2);
  } finally {
    await ctx.close();
  }
});

test('TC005-02 [UC005/FR-05] Tim bai gan nguoi dung sap xep dung theo khoang cach', async () => {
  const ctx = await startTestServer();
  try {
    const c = makeClient(ctx.baseUrl);
    const res = await c.request(`/api/stations?lat=${STATION_LOCATIONS[3].lat}&lng=${STATION_LOCATIONS[3].lng}`);
    assert.equal(res.response.status, 200);
    assert.equal(res.payload.stations[0].station_id, 3);
    assert.equal(res.payload.stations[0].distance_km, 0);
    assert.ok(res.payload.stations[0].distance_km <= res.payload.stations[1].distance_km);
  } finally {
    await ctx.close();
  }
});

test('TC006-01 [UC006/FR-06] Tra cuu xe kha dung tai bai loai tru xe dang giu va xe hong', async () => {
  const ctx = await startTestServer();
  try {
    const c = makeClient(ctx.baseUrl);
    const st2 = await c.request('/api/stations/2/bikes');
    assert.equal(st2.response.status, 200);
    const availableSt2 = st2.payload.bikes.filter((b) => b.is_available);
    assert.deepEqual(availableSt2.map((b) => b.bike_code), ['ECO-003']);

    const st3 = await c.request('/api/stations/3/bikes');
    const availableSt3 = st3.payload.bikes.filter((b) => b.is_available);
    assert.deepEqual(availableSt3.map((b) => b.bike_code), ['ECO-006', 'ECO-007']);
  } finally {
    await ctx.close();
  }
});

test('TC007-01 [UC006,UC007/FR-06,FR-07] Hai khach dat cung xe tuan tu: khach thu hai bi tu choi', async () => {
  const ctx = await startTestServer();
  try {
    const { client: c1 } = await registerAndVerifyCustomer(ctx.baseUrl);
    const { client: c2 } = await registerAndVerifyCustomer(ctx.baseUrl);

    const r1 = await c1.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] }
    });
    assert.equal(r1.response.status, 201);

    const r2 = await c2.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] }
    });
    assert.equal(r2.response.status, 409);
  } finally {
    await ctx.close();
  }
});

test('TC007-02 [UC007/FR-07] Gui yeu cau thue hop le tao request pending_pickup va chua tao luot thue', async () => {
  const ctx = await startTestServer();
  try {
    const { client } = await registerAndVerifyCustomer(ctx.baseUrl);
    const res = await client.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 120, userLocation: STATION_LOCATIONS[1] }
    });
    assert.equal(res.response.status, 201);
    assert.equal(res.payload.request.request_status, 'pending_pickup');

    const history = await client.request('/api/customer/history');
    assert.equal(history.payload.pendingRequests.length, 1);
    assert.equal(history.payload.activeRentals.length, 0);

    const bikes = await client.request('/api/stations/1/bikes');
    const eco001 = bikes.payload.bikes.find((b) => b.bike_code === 'ECO-001');
    assert.equal(eco001.is_available, false);
    assert.equal(eco001.held_for_pickup, 1);
  } finally {
    await ctx.close();
  }
});

test('TC007-03 [UC007/FR-07,NFR-03] Hai khach tranh chap dong thoi mot xe va gioi han 1 yeu cau/khach', async () => {
  const ctx = await startTestServer();
  try {
    const { client: c1 } = await registerAndVerifyCustomer(ctx.baseUrl);
    const { client: c2 } = await registerAndVerifyCustomer(ctx.baseUrl);
    const body = { stationId: 1, bikeId: 2, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] };

    const [r1, r2] = await Promise.all([
      c1.request('/api/rental-requests', { method: 'POST', body }),
      c2.request('/api/rental-requests', { method: 'POST', body })
    ]);
    const statuses = [r1.response.status, r2.response.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const winner = r1.response.status === 201 ? c1 : c2;
    const secondTry = await winner.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 3, bikeId: 6, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[3] }
    });
    assert.equal(secondTry.response.status, 409);
  } finally {
    await ctx.close();
  }
});

test('TC007-05 [UC007/Q-04] Thoi han giu xe dung 10 phut theo dac ta Q-04', async () => {
  const ctx = await startTestServer();
  try {
    const { client } = await registerAndVerifyCustomer(ctx.baseUrl);
    const res = await client.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] }
    });
    assert.equal(res.response.status, 201);
    const holdMinutes = Math.round(
      (new Date(res.payload.request.expires_at) - new Date(res.payload.request.created_at)) / 60000
    );
    assert.equal(holdMinutes, 10);
  } finally {
    await ctx.close();
  }
});

test('TC008-01 [UC008/FR-08] Chu yeu cau huy yeu cau dang cho va giai phong xe; huy lap lai bi tu choi', async () => {
  const ctx = await startTestServer();
  try {
    const { client } = await registerAndVerifyCustomer(ctx.baseUrl);
    const reqRes = await client.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] }
    });
    const requestId = reqRes.payload.request.request_id;

    const cancel1 = await client.request(`/api/rental-requests/${requestId}/cancel`, { method: 'POST' });
    assert.equal(cancel1.response.status, 200);
    assert.equal(cancel1.payload.request.request_status, 'cancelled');

    const bikes = await client.request('/api/stations/1/bikes');
    assert.equal(bikes.payload.bikes.find((b) => b.bike_id === 1).is_available, true);

    const cancel2 = await client.request(`/api/rental-requests/${requestId}/cancel`, { method: 'POST' });
    assert.equal(cancel2.response.status, 409);
  } finally {
    await ctx.close();
  }
});

test('TC008-02 [UC008/FR-08] Khach khac khong duoc huy yeu cau va khong huy duoc yeu cau da ban giao', async () => {
  const ctx = await startTestServer();
  try {
    const { client: c1, raw } = await registerAndVerifyCustomer(ctx.baseUrl);
    const { client: c2 } = await registerAndVerifyCustomer(ctx.baseUrl);
    const reqRes = await c1.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] }
    });
    const requestId = reqRes.payload.request.request_id;

    const otherCancel = await c2.request(`/api/rental-requests/${requestId}/cancel`, { method: 'POST' });
    assert.equal(otherCancel.response.status, 403);

    // Ban giao xong roi thu huy
    const { client: staff1 } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');
    await staff1.request('/api/gps-demo/position', {
      method: 'POST',
      body: { customerId: reqRes.payload.request.customer_id, ...STATION_LOCATIONS[1] }
    });
    const handover = await staff1.request('/api/staff/handover', {
      method: 'POST',
      body: {
        requestId,
        depositAmount: 200000,
        identityDocumentType: 'CCCD',
        identityDocumentNumber: raw.identityNumber
      }
    });
    assert.equal(handover.response.status, 201);

    const cancelAfterHandover = await c1.request(`/api/rental-requests/${requestId}/cancel`, { method: 'POST' });
    assert.equal(cancelAfterHandover.response.status, 409);
  } finally {
    await ctx.close();
  }
});

// ============================================================================
// KICH BAN 3: BAN GIAO XE (UC010)
// ============================================================================

test('TC010-01 [UC008,UC010/NFR-03] Huy va ban giao dong thoi chi mot thao tac thanh cong', async () => {
  const ctx = await startTestServer();
  try {
    const { client: cust, user, raw } = await registerAndVerifyCustomer(ctx.baseUrl);
    const { client: staff1 } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');

    const reqRes = await cust.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] }
    });
    const requestId = reqRes.payload.request.request_id;
    await staff1.request('/api/gps-demo/position', {
      method: 'POST',
      body: { customerId: user.user_id, ...STATION_LOCATIONS[1] }
    });

    const [cancelRes, handoverRes] = await Promise.all([
      cust.request(`/api/rental-requests/${requestId}/cancel`, { method: 'POST' }),
      staff1.request('/api/staff/handover', {
        method: 'POST',
        body: {
          requestId,
          depositAmount: 200000,
          identityDocumentType: 'CCCD',
          identityDocumentNumber: raw.identityNumber
        }
      })
    ]);
    const okCount = (cancelRes.response.status === 200 ? 1 : 0) + (handoverRes.response.status === 201 ? 1 : 0);
    assert.equal(okCount, 1);
  } finally {
    await ctx.close();
  }
});

test('TC010-02 [UC010/FR-09,FR-10] Nhan vien dung bai ban giao xe hop le (coc 200k + CCCD khop)', async () => {
  const ctx = await startTestServer();
  try {
    const { client: cust, user, raw } = await registerAndVerifyCustomer(ctx.baseUrl);
    const { client: staff1 } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');

    const reqRes = await cust.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] }
    });
    const requestId = reqRes.payload.request.request_id;
    await staff1.request('/api/gps-demo/position', {
      method: 'POST',
      body: { customerId: user.user_id, ...STATION_LOCATIONS[1] }
    });

    const handover = await staff1.request('/api/staff/handover', {
      method: 'POST',
      body: {
        requestId,
        depositAmount: 200000,
        identityDocumentType: 'CCCD',
        identityDocumentNumber: raw.identityNumber
      }
    });
    assert.equal(handover.response.status, 201);
    assert.equal(handover.payload.rental.rental_status, 'in_progress');

    const db = new DatabaseSync(ctx.dbPath, { readOnly: true });
    const bike = db.prepare('SELECT bike_status FROM bikes WHERE bike_id = 1').get();
    const reqRow = db.prepare('SELECT request_status FROM rental_requests WHERE request_id = ?').get(requestId);
    const depRow = db.prepare('SELECT amount, deposit_status FROM rental_deposits WHERE rental_id = ?').get(handover.payload.rental.rental_id);
    db.close();
    assert.equal(bike.bike_status, 'rented');
    assert.equal(reqRow.request_status, 'converted');
    assert.equal(depRow.amount, 200000);
    assert.equal(depRow.deposit_status, 'held');
  } finally {
    await ctx.close();
  }
});

test('TC010-03a [UC010/FR-09,NFR-01] Tu choi ban giao khi nhan vien sai bai, sai CCCD hoac sai tien coc', async () => {
  const ctx = await startTestServer();
  try {
    const { client: cust, user, raw } = await registerAndVerifyCustomer(ctx.baseUrl);
    const { client: staff1 } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');
    const { client: staff2 } = await loginAs(ctx.baseUrl, 'staff@ecopark.test', 'staff123'); // Spring Park (station 2)

    const reqRes = await cust.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] }
    });
    const requestId = reqRes.payload.request.request_id;
    await staff1.request('/api/gps-demo/position', {
      method: 'POST',
      body: { customerId: user.user_id, ...STATION_LOCATIONS[1] }
    });

    const wrongStation = await staff2.request('/api/staff/handover', {
      method: 'POST',
      body: { requestId, depositAmount: 200000, identityDocumentType: 'CCCD', identityDocumentNumber: raw.identityNumber }
    });
    assert.equal(wrongStation.response.status, 403);

    const wrongCccd = await staff1.request('/api/staff/handover', {
      method: 'POST',
      body: { requestId, depositAmount: 200000, identityDocumentType: 'CCCD', identityDocumentNumber: '999999999999' }
    });
    assert.equal(wrongCccd.response.status, 403);

    const wrongDeposit = await staff1.request('/api/staff/handover', {
      method: 'POST',
      body: { requestId, depositAmount: 100000, identityDocumentType: 'CCCD', identityDocumentNumber: raw.identityNumber }
    });
    assert.equal(wrongDeposit.response.status, 400);
  } finally {
    await ctx.close();
  }
});

test('TC010-03b [UC010/FR-09] Nhan vien tu choi ban giao kem ly do va giai phong xe', async () => {
  const ctx = await startTestServer();
  try {
    const { client: cust } = await registerAndVerifyCustomer(ctx.baseUrl);
    const { client: staff1 } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');
    const reqRes = await cust.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] }
    });
    const requestId = reqRes.payload.request.request_id;
    const rejectRes = await staff1.request(`/api/staff/rental-requests/${requestId}/reject`, {
      method: 'POST',
      body: { reason: 'Khach khong xuat trinh duoc CCCD ban goc' }
    });
    assert.equal(rejectRes.response.status, 200);
    assert.equal(rejectRes.payload.request.request_status, 'rejected');
    assert.equal(rejectRes.payload.request.rejection_reason, 'Khach khong xuat trinh duoc CCCD ban goc');

    const bikes = await cust.request('/api/stations/1/bikes');
    assert.equal(bikes.payload.bikes.find((b) => b.bike_id === 1).is_available, true);
  } finally {
    await ctx.close();
  }
});

test('TC010-04 [UC010/FR-10,NFR-03] Hai nhan vien ban giao dong thoi mot yeu cau chi tao toi da 1 luot thue', async () => {
  const ctx = await startTestServer();
  try {
    const { client: cust, user, raw } = await registerAndVerifyCustomer(ctx.baseUrl);
    const { client: staffA } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');
    const { client: adminB } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');

    const reqRes = await cust.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] }
    });
    const requestId = reqRes.payload.request.request_id;
    await staffA.request('/api/gps-demo/position', {
      method: 'POST',
      body: { customerId: user.user_id, ...STATION_LOCATIONS[1] }
    });

    const payload = {
      requestId,
      depositAmount: 200000,
      identityDocumentType: 'CCCD',
      identityDocumentNumber: raw.identityNumber
    };
    const [h1, h2] = await Promise.all([
      staffA.request('/api/staff/handover', { method: 'POST', body: payload }),
      adminB.request('/api/staff/handover', { method: 'POST', body: payload })
    ]);
    assert.deepEqual([h1.response.status, h2.response.status].sort(), [201, 404]);
  } finally {
    await ctx.close();
  }
});

test('TC010-05 [UC010/FR-09,FR-10] Nhan vien doi xe thay the truoc khi ban giao', async () => {
  const ctx = await startTestServer();
  try {
    const { client: cust } = await registerAndVerifyCustomer(ctx.baseUrl);
    const { client: staff1 } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');

    const reqRes = await cust.request('/api/rental-requests', {
      method: 'POST',
      body: { stationId: 1, bikeId: 1, requestedDurationMinutes: 60, userLocation: STATION_LOCATIONS[1] }
    });
    const requestId = reqRes.payload.request.request_id;

    const ex = await staff1.request(`/api/staff/rental-requests/${requestId}/exchange-bike`, {
      method: 'POST',
      body: { bikeId: 2 }
    });
    assert.equal(ex.response.status, 200);
    assert.equal(ex.payload.request.bike_id, 2);

    const bikes = await cust.request('/api/stations/1/bikes');
    assert.equal(bikes.payload.bikes.find((b) => b.bike_id === 1).is_available, true);
    assert.equal(bikes.payload.bikes.find((b) => b.bike_id === 2).is_available, false);
  } finally {
    await ctx.close();
  }
});

// ============================================================================
// KICH BAN 4: TRA XE, TINH PHI & LAP PHIEU (UC011, UC012, UC009)
// ============================================================================

async function createAndHandoverRental(ctx, { stationId = 1, bikeId = 1, duration = 60, customerOverride = {} } = {}) {
  const { client: cust, user, raw } = await registerAndVerifyCustomer(ctx.baseUrl, customerOverride);
  const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
  const reqRes = await cust.request('/api/rental-requests', {
    method: 'POST',
    body: { stationId, bikeId, requestedDurationMinutes: duration, userLocation: STATION_LOCATIONS[stationId] }
  });
  assert.equal(reqRes.response.status, 201);
  await admin.request('/api/gps-demo/position', {
    method: 'POST',
    body: { customerId: user.user_id, ...STATION_LOCATIONS[stationId] }
  });
  const handover = await admin.request('/api/staff/handover', {
    method: 'POST',
    body: {
      requestId: reqRes.payload.request.request_id,
      depositAmount: 200000,
      identityDocumentType: 'CCCD',
      identityDocumentNumber: raw.identityNumber
    }
  });
  assert.equal(handover.response.status, 201);
  return { cust, user, admin, rental: handover.payload.rental };
}

test('TC011-01 [UC011/FR-11,FR-15] Tra xe cung bai dung han tao 1 phieu, xe ve available, coc returned', async () => {
  const ctx = await startTestServer();
  try {
    const { cust, rental } = await createAndHandoverRental(ctx, { stationId: 1, bikeId: 1, duration: 60 });
    const { client: staff1 } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');

    const confirm = await cust.request(`/api/customer/rentals/${rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 1, userLocation: STATION_LOCATIONS[1] }
    });
    assert.equal(confirm.response.status, 200);

    const returnedAt = new Date(new Date(rental.started_at).getTime() + 45 * 60000).toISOString();
    const ret = await staff1.request('/api/staff/return', {
      method: 'POST',
      body: { rentalId: rental.rental_id, returnStationId: 1, returnedAt, bicycleCondition: 'available' }
    });
    assert.equal(ret.response.status, 201);
    assert.equal(ret.payload.ticket.rental_id, rental.rental_id);
    assert.equal(ret.payload.ticket.total_amount, 50000);

    const db = new DatabaseSync(ctx.dbPath, { readOnly: true });
    const bike = db.prepare('SELECT bike_status, station_id FROM bikes WHERE bike_id = 1').get();
    const dep = db.prepare('SELECT deposit_status FROM rental_deposits WHERE rental_id = ?').get(rental.rental_id);
    db.close();
    assert.equal(bike.bike_status, 'available');
    assert.equal(bike.station_id, 1);
    assert.equal(dep.deposit_status, 'returned');
  } finally {
    await ctx.close();
  }
});

test('TC011-02a [UC011/FR-11,Q-09] Tra xe khac bai (bai 1 -> bai 3) cap nhat vi tri xe ve bai 3', async () => {
  const ctx = await startTestServer();
  try {
    const { cust, rental } = await createAndHandoverRental(ctx, { stationId: 1, bikeId: 1, duration: 60 });
    const { client: staff3 } = await loginAs(ctx.baseUrl, 'staff.swanlake@ecopark.test', 'swanlake123');

    const confirm = await cust.request(`/api/customer/rentals/${rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 3, userLocation: STATION_LOCATIONS[3] }
    });
    assert.equal(confirm.response.status, 200);

    const returnedAt = new Date(new Date(rental.started_at).getTime() + 50 * 60000).toISOString();
    const ret = await staff3.request('/api/staff/return', {
      method: 'POST',
      body: { rentalId: rental.rental_id, returnStationId: 3, returnedAt, bicycleCondition: 'available' }
    });
    assert.equal(ret.response.status, 201);

    const db = new DatabaseSync(ctx.dbPath, { readOnly: true });
    const bike = db.prepare('SELECT station_id, bike_status FROM bikes WHERE bike_id = 1').get();
    db.close();
    assert.equal(bike.station_id, 3);
    assert.equal(bike.bike_status, 'available');
  } finally {
    await ctx.close();
  }
});

test('TC011-02b [UC011/Q-09] Tu choi tra xe vao bai khac da day suc chua', async () => {
  const ctx = await startTestServer();
  try {
    const { cust, admin, rental } = await createAndHandoverRental(ctx, { stationId: 1, bikeId: 1, duration: 60 });
    // Bai 3 hien co 3 xe (ECO-005, 006, 007); dat capacity = 3 (day cho)
    const capRes = await admin.request('/api/admin/stations/3', {
      method: 'PATCH',
      body: { capacity: 3 }
    });
    assert.equal(capRes.response.status, 200);

    await cust.request(`/api/customer/rentals/${rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 3, userLocation: STATION_LOCATIONS[3] }
    });
    const returnedAt = new Date(new Date(rental.started_at).getTime() + 40 * 60000).toISOString();
    const ret = await admin.request('/api/staff/return', {
      method: 'POST',
      body: { rentalId: rental.rental_id, returnStationId: 3, returnedAt, bicycleCondition: 'available' }
    });
    assert.equal(ret.response.status, 409);
  } finally {
    await ctx.close();
  }
});

test('TC011-03 [UC011/FR-11,BR-08,BR-17] Tra xe hu hong chuyen xe sang broken, giu coc review va ghi nhan phi hu hong', async () => {
  const ctx = await startTestServer();
  try {
    const { cust, admin, rental } = await createAndHandoverRental(ctx, { stationId: 1, bikeId: 1, duration: 60 });
    await cust.request(`/api/customer/rentals/${rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 1, userLocation: STATION_LOCATIONS[1] }
    });
    const returnedAt = new Date(new Date(rental.started_at).getTime() + 30 * 60000).toISOString();
    const ret = await admin.request('/api/staff/return', {
      method: 'POST',
      body: {
        rentalId: rental.rental_id,
        returnStationId: 1,
        returnedAt,
        bicycleCondition: 'broken',
        conditionNote: 'Thung lop sau',
        otherCharge: 25000
      }
    });
    assert.equal(ret.response.status, 201);
    assert.equal(ret.payload.ticket.other_charge, 25000);
    assert.equal(ret.payload.ticket.total_amount, 75000);

    const db = new DatabaseSync(ctx.dbPath, { readOnly: true });
    const bike = db.prepare('SELECT bike_status FROM bikes WHERE bike_id = 1').get();
    const dep = db.prepare('SELECT deposit_status, returned_at FROM rental_deposits WHERE rental_id = ?').get(rental.rental_id);
    db.close();
    assert.equal(bike.bike_status, 'broken');
    assert.equal(dep.deposit_status, 'review');
    assert.equal(dep.returned_at, null);
  } finally {
    await ctx.close();
  }
});

test('TC011-04 [UC011/FR-11,FR-15,NFR-03] Chan tra xe khi chua xac nhan, da hoan tat, hoac tra dong thoi', async () => {
  const ctx = await startTestServer();
  try {
    const { cust, admin, rental } = await createAndHandoverRental(ctx, { stationId: 1, bikeId: 1, duration: 60 });
    const returnedAt = new Date(new Date(rental.started_at).getTime() + 30 * 60000).toISOString();

    const noConfirm = await admin.request('/api/staff/return', {
      method: 'POST',
      body: { rentalId: rental.rental_id, returnStationId: 1, returnedAt, bicycleCondition: 'available' }
    });
    assert.equal(noConfirm.response.status, 409);

    await cust.request(`/api/customer/rentals/${rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 1, userLocation: STATION_LOCATIONS[1] }
    });
    const [r1, r2] = await Promise.all([
      admin.request('/api/staff/return', {
        method: 'POST',
        body: { rentalId: rental.rental_id, returnStationId: 1, returnedAt, bicycleCondition: 'available' }
      }),
      admin.request('/api/staff/return', {
        method: 'POST',
        body: { rentalId: rental.rental_id, returnStationId: 1, returnedAt, bicycleCondition: 'available' }
      })
    ]);
    assert.deepEqual([r1.response.status, r2.response.status].sort(), [201, 404]);

    const again = await admin.request('/api/staff/return', {
      method: 'POST',
      body: { rentalId: rental.rental_id, returnStationId: 1, returnedAt, bicycleCondition: 'available' }
    });
    assert.equal(again.response.status, 404);
  } finally {
    await ctx.close();
  }
});

test('TC012-01 [UC012/FR-12,NFR-09] Tinh phi dung cho cac goi 1h/2h/3h, cap ma ticket_no va doc tu pricing_policies', async () => {
  const ctx = await startTestServer();
  try {
    const cases = [
      { bikeId: 1, duration: 60, expectedTotal: 50000 },
      { bikeId: 2, duration: 120, expectedTotal: 70000 },
      { bikeId: 6, stationId: 3, duration: 180, expectedTotal: 100000 }
    ];
    for (const item of cases) {
      const stationId = item.stationId || 1;
      const { cust, admin, rental } = await createAndHandoverRental(ctx, {
        stationId,
        bikeId: item.bikeId,
        duration: item.duration
      });
      await cust.request(`/api/customer/rentals/${rental.rental_id}/confirm-return`, {
        method: 'POST',
        body: { returnStationId: stationId, userLocation: STATION_LOCATIONS[stationId] }
      });
      const returnedAt = new Date(new Date(rental.started_at).getTime() + item.duration * 60000).toISOString();
      const ret = await admin.request('/api/staff/return', {
        method: 'POST',
        body: { rentalId: rental.rental_id, returnStationId: stationId, returnedAt, bicycleCondition: 'available' }
      });
      assert.equal(ret.response.status, 201);
      assert.match(ret.payload.ticket.ticket_no, /^TCK-\d{8}-\d{4}$/);
      assert.equal(ret.payload.ticket.base_fee, item.expectedTotal);
      assert.equal(ret.payload.ticket.late_fee, 0);
      assert.equal(ret.payload.ticket.other_charge, 0);
      assert.equal(ret.payload.ticket.total_amount, item.expectedTotal);
    }

    // Kiem tra NFR-09: cap nhat pricing_policies trong DB co hieu luc ngay
    const db = new DatabaseSync(ctx.dbPath);
    db.prepare('UPDATE pricing_policies SET base_price = 55000 WHERE duration_minutes = 60').run();
    db.close();
    const updatedCase = await createAndHandoverRental(ctx, { stationId: 1, bikeId: 1, duration: 60 });
    await updatedCase.cust.request(`/api/customer/rentals/${updatedCase.rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 1, userLocation: STATION_LOCATIONS[1] }
    });
    const retUpdated = await updatedCase.admin.request('/api/staff/return', {
      method: 'POST',
      body: {
        rentalId: updatedCase.rental.rental_id,
        returnStationId: 1,
        returnedAt: new Date(new Date(updatedCase.rental.started_at).getTime() + 60 * 60000).toISOString(),
        bicycleCondition: 'available'
      }
    });
    assert.equal(retUpdated.response.status, 201);
    assert.equal(retUpdated.payload.ticket.base_fee, 55000);
    assert.equal(retUpdated.payload.ticket.total_amount, 55000);
  } finally {
    await ctx.close();
  }
});

test('TC012-02 [UC012/FR-13] Tinh phu thu tra muon theo bien (TAM cho Q-07): +0m=0, +1m=30k, +30m=30k, +31m=60k', async () => {
  const ctx = await startTestServer();
  try {
    const cases = [
      { bikeId: 1, actualMinutes: 60, expectedLate: 0, expectedTotal: 50000 },
      { bikeId: 2, actualMinutes: 61, expectedLate: 30000, expectedTotal: 80000 },
      { bikeId: 6, stationId: 3, actualMinutes: 90, expectedLate: 30000, expectedTotal: 80000 },
      { bikeId: 7, stationId: 3, actualMinutes: 91, expectedLate: 60000, expectedTotal: 110000 }
    ];
    for (const item of cases) {
      const stationId = item.stationId || 1;
      const { cust, admin, rental } = await createAndHandoverRental(ctx, {
        stationId,
        bikeId: item.bikeId,
        duration: 60
      });
      await cust.request(`/api/customer/rentals/${rental.rental_id}/confirm-return`, {
        method: 'POST',
        body: { returnStationId: stationId, userLocation: STATION_LOCATIONS[stationId] }
      });
      const returnedAt = new Date(new Date(rental.started_at).getTime() + item.actualMinutes * 60000).toISOString();
      const ret = await admin.request('/api/staff/return', {
        method: 'POST',
        body: { rentalId: rental.rental_id, returnStationId: stationId, returnedAt, bicycleCondition: 'available' }
      });
      assert.equal(ret.response.status, 201);
      assert.equal(ret.payload.ticket.late_fee, item.expectedLate);
      assert.equal(ret.payload.ticket.total_amount, item.expectedTotal);
    }
  } finally {
    await ctx.close();
  }
});

test('TC012-03 [UC012/FR-14] Uu dai cu dan 40% khi duoc admin xac minh va khong giam khi pending', async () => {
  const ctx = await startTestServer();
  try {
    const { client: adminAcc } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    async function verifyCustomerCard(customerId) {
      const cards = await adminAcc.request('/api/admin/resident-cards?status=pending');
      const card = cards.payload.residentCards.find((c) => Number(c.customer_id) === Number(customerId));
      assert.ok(card, `Must have pending card for customer ${customerId}`);
      const res = await adminAcc.request(`/api/admin/resident-cards/${card.resident_card_id}/verify`, {
        method: 'POST',
        body: { decision: 'verified' }
      });
      assert.equal(res.response.status, 200);
    }

    // 1. Cu dan da xac minh boi admin: 1h dung han -> 50.000 - 20.000 = 30.000
    const res1 = await createAndHandoverRental(ctx, {
      stationId: 1,
      bikeId: 1,
      duration: 60,
      customerOverride: { customerType: 'resident', residentCardNumber: 'ECO-RES-101', address: 'Aqua Bay, Ecopark' }
    });
    await verifyCustomerCard(res1.user.user_id);
    await res1.cust.request(`/api/customer/rentals/${res1.rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 1, userLocation: STATION_LOCATIONS[1] }
    });
    const t1 = await res1.admin.request('/api/staff/return', {
      method: 'POST',
      body: {
        rentalId: res1.rental.rental_id,
        returnStationId: 1,
        returnedAt: new Date(new Date(res1.rental.started_at).getTime() + 60 * 60000).toISOString(),
        bicycleCondition: 'available'
      }
    });
    assert.equal(t1.payload.ticket.resident_discount_amount, 20000);
    assert.equal(t1.payload.ticket.total_amount, 30000);

    // 2. Cu dan da xac minh boi admin: 2h tre 31 phut -> 70.000 - 28.000 + 60.000 = 102.000
    const res2 = await createAndHandoverRental(ctx, {
      stationId: 1,
      bikeId: 2,
      duration: 120,
      customerOverride: { customerType: 'resident', residentCardNumber: 'ECO-RES-102', address: 'West Bay, Ecopark' }
    });
    await verifyCustomerCard(res2.user.user_id);
    await res2.cust.request(`/api/customer/rentals/${res2.rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 1, userLocation: STATION_LOCATIONS[1] }
    });
    const t2 = await res2.admin.request('/api/staff/return', {
      method: 'POST',
      body: {
        rentalId: res2.rental.rental_id,
        returnStationId: 1,
        returnedAt: new Date(new Date(res2.rental.started_at).getTime() + 151 * 60000).toISOString(),
        bicycleCondition: 'available'
      }
    });
    assert.equal(t2.payload.ticket.base_fee, 70000);
    assert.equal(t2.payload.ticket.resident_discount_amount, 28000);
    assert.equal(t2.payload.ticket.late_fee, 60000);
    assert.equal(t2.payload.ticket.total_amount, 102000);

    // 3. Cu dan chua duoc admin duyet (pending): khong giam -> 50.000
    const res3 = await createAndHandoverRental(ctx, {
      stationId: 3,
      bikeId: 6,
      duration: 60,
      customerOverride: { customerType: 'resident', residentCardNumber: 'ECO-PENDING-999', address: 'Aqua Bay, Ecopark' }
    });
    await res3.cust.request(`/api/customer/rentals/${res3.rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 3, userLocation: STATION_LOCATIONS[3] }
    });
    const t3 = await res3.admin.request('/api/staff/return', {
      method: 'POST',
      body: {
        rentalId: res3.rental.rental_id,
        returnStationId: 3,
        returnedAt: new Date(new Date(res3.rental.started_at).getTime() + 40 * 60000).toISOString(),
        bicycleCondition: 'available'
      }
    });
    assert.equal(t3.payload.ticket.resident_discount_amount, 0);
    assert.equal(t3.payload.ticket.total_amount, 50000);
  } finally {
    await ctx.close();
  }
});

test('TC012-04 [UC012/FR-12] Tu choi tinh phi khi moc tra truoc moc giao', async () => {
  const ctx = await startTestServer();
  try {
    const { cust, admin, rental } = await createAndHandoverRental(ctx, { stationId: 1, bikeId: 1, duration: 60 });
    await cust.request(`/api/customer/rentals/${rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 1, userLocation: STATION_LOCATIONS[1] }
    });
    const invalidReturnTime = new Date(new Date(rental.started_at).getTime() - 5 * 60000).toISOString();
    const res = await admin.request('/api/staff/return', {
      method: 'POST',
      body: { rentalId: rental.rental_id, returnStationId: 1, returnedAt: invalidReturnTime, bicycleCondition: 'available' }
    });
    assert.equal(res.response.status, 400);
  } finally {
    await ctx.close();
  }
});

test('TC009-01 & TC009-02 [UC009/FR-15,FR-16,NFR-02] Khach chi xem duoc lich su va phieu cua chinh minh', async () => {
  const ctx = await startTestServer();
  try {
    const { cust: custA, admin, rental } = await createAndHandoverRental(ctx, { stationId: 1, bikeId: 1, duration: 60 });
    await custA.request(`/api/customer/rentals/${rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 1, userLocation: STATION_LOCATIONS[1] }
    });
    await admin.request('/api/staff/return', {
      method: 'POST',
      body: {
        rentalId: rental.rental_id,
        returnStationId: 1,
        returnedAt: new Date(new Date(rental.started_at).getTime() + 45 * 60000).toISOString(),
        bicycleCondition: 'available'
      }
    });

    const histA = await custA.request('/api/customer/history');
    assert.equal(histA.response.status, 200);
    assert.equal(histA.payload.completedRentals.length, 1);
    assert.equal(histA.payload.completedRentals[0].total_amount, 50000);

    const { client: custB } = await registerAndVerifyCustomer(ctx.baseUrl);
    const histB = await custB.request('/api/customer/history');
    assert.equal(histB.response.status, 200);
    assert.equal(histB.payload.completedRentals.length, 0);
    assert.equal(histB.payload.pendingRequests.length, 0);
  } finally {
    await ctx.close();
  }
});

// ============================================================================
// KICH BAN 5: QUAN TRI DOI XE, BAI XE, CU DAN & TAI KHOAN (UC013 - UC017)
// ============================================================================

test('TC013-01 & TC013-02 [UC013/FR-17,NFR-01] Nhan vien/Admin tra cuu xe theo pham vi; khach hang bi tu choi', async () => {
  const ctx = await startTestServer();
  try {
    const { client: cust } = await loginAs(ctx.baseUrl, 'customer@ecopark.test', 'customer123');
    const denied = await cust.request('/api/admin/bikes');
    assert.equal(denied.response.status, 403);

    const { client: staff1 } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');
    const st1Bikes = await staff1.request('/api/admin/bikes');
    assert.equal(st1Bikes.response.status, 200);
    assert.ok(st1Bikes.payload.bikes.every((b) => b.station_id === 1));

    const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    const allBikes = await admin.request('/api/admin/bikes');
    assert.equal(allBikes.payload.bikes.length, 7);
  } finally {
    await ctx.close();
  }
});

test('TC014-01 [UC014/FR-18,Q-20] Cap nhat trang thai xe hop le (available/broken/retired) va luu nhat ky', async () => {
  const ctx = await startTestServer();
  try {
    const { client: staff1 } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');
    const toBroken = await staff1.request('/api/admin/bikes/1/status', {
      method: 'PATCH',
      body: { bikeStatus: 'broken', reason: 'Kiem tra phanh truoc' }
    });
    assert.equal(toBroken.response.status, 200);
    assert.equal(toBroken.payload.bike.bike_status, 'broken');

    const toRetired = await staff1.request('/api/admin/bikes/1/status', {
      method: 'PATCH',
      body: { bikeStatus: 'retired', reason: 'Ngung su dung theo Q-20' }
    });
    assert.equal(toRetired.response.status, 200);
    assert.equal(toRetired.payload.bike.bike_status, 'retired');

    const logs = await staff1.request('/api/admin/bike-status-logs');
    assert.equal(logs.response.status, 200);
    assert.equal(logs.payload.logs[0].new_status, 'retired');
  } finally {
    await ctx.close();
  }
});

test('TC014-02a [UC014/FR-18,BR-03] Chan nhan vien sai bai va chan doi trang thai xe dang thue', async () => {
  const ctx = await startTestServer();
  try {
    const { client: staff2 } = await loginAs(ctx.baseUrl, 'staff@ecopark.test', 'staff123');
    const wrongStation = await staff2.request('/api/admin/bikes/1/status', {
      method: 'PATCH',
      body: { bikeStatus: 'broken', reason: 'Thu sai bai' }
    });
    assert.equal(wrongStation.response.status, 403);

    const { rental } = await createAndHandoverRental(ctx, { stationId: 1, bikeId: 1, duration: 60 });
    assert.equal(rental.rental_status, 'in_progress');
    const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    const overrideRented = await admin.request('/api/admin/bikes/1/status', {
      method: 'PATCH',
      body: { bikeStatus: 'available', reason: 'Thu doi khi dang thue' }
    });
    assert.equal(overrideRented.response.status, 409);
  } finally {
    await ctx.close();
  }
});

test('TC014-02b [UC014/BR-02] Tu choi chuyen thu cong available -> rented khi khong co luot thue', async () => {
  const ctx = await startTestServer();
  try {
    const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    const res = await admin.request('/api/admin/bikes/1/status', {
      method: 'PATCH',
      body: { bikeStatus: 'rented', reason: 'Thu chuyen sai quy tac BR-02' }
    });
    assert.ok([400, 409].includes(res.response.status));
  } finally {
    await ctx.close();
  }
});

test('TC015-01 [UC015/FR-24] Quan tri vien duyet va tu choi ho so cu dan cho xet; chan duyet lai', async () => {
  const ctx = await startTestServer();
  try {
    const c1 = await registerAndVerifyCustomer(ctx.baseUrl, {
      customerType: 'resident',
      residentCardNumber: 'ECO-CARD-15A',
      address: 'Aqua Bay, Ecopark'
    });
    const c2 = await registerAndVerifyCustomer(ctx.baseUrl, {
      customerType: 'resident',
      residentCardNumber: 'ECO-CARD-15B',
      address: 'West Bay, Ecopark'
    });

    const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    const list = await admin.request('/api/admin/resident-cards?status=pending');
    assert.equal(list.response.status, 200);
    const card1 = list.payload.residentCards.find((c) => Number(c.customer_id) === Number(c1.user.user_id));
    const card2 = list.payload.residentCards.find((c) => Number(c.customer_id) === Number(c2.user.user_id));
    assert.ok(card1 && card2);

    const approve = await admin.request(`/api/admin/resident-cards/${card1.resident_card_id}/verify`, {
      method: 'POST',
      body: { decision: 'verified', note: 'Hop le' }
    });
    assert.equal(approve.response.status, 200);
    assert.equal(approve.payload.residentCard.verification_status, 'verified');
    assert.equal(approve.payload.residentCard.discount_eligible, 1);

    // Duyet lai lan 2 bi tu choi 409
    const doubleReview = await admin.request(`/api/admin/resident-cards/${card1.resident_card_id}/verify`, {
      method: 'POST',
      body: { decision: 'rejected', reason: 'Thu sua' }
    });
    assert.equal(doubleReview.response.status, 409);

    // Tu choi khong co ly do -> 400
    const missingReason = await admin.request(`/api/admin/resident-cards/${card2.resident_card_id}/verify`, {
      method: 'POST',
      body: { decision: 'rejected' }
    });
    assert.equal(missingReason.response.status, 400);

    const reject = await admin.request(`/api/admin/resident-cards/${card2.resident_card_id}/verify`, {
      method: 'POST',
      body: { decision: 'rejected', reason: 'Khong trung khop thong tin cu dan' }
    });
    assert.equal(reject.response.status, 200);
    assert.equal(reject.payload.residentCard.verification_status, 'rejected');
    assert.equal(reject.payload.residentCard.discount_eligible, 0);
  } finally {
    await ctx.close();
  }
});

test('TC016-01 [UC016/FR-19] Quan tri vien them bai moi va sua thong tin bai', async () => {
  const ctx = await startTestServer();
  try {
    const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    const created = await admin.request('/api/admin/stations', {
      method: 'POST',
      body: {
        stationName: 'Aqua Bay South',
        address: 'Aqua Bay, Ecopark',
        latitude: 20.942,
        longitude: 105.939,
        capacity: 15
      }
    });
    assert.equal(created.response.status, 201);
    const updated = await admin.request(`/api/admin/stations/${created.payload.station.station_id}`, {
      method: 'PATCH',
      body: { stationName: 'Aqua Bay North', capacity: 20 }
    });
    assert.equal(updated.response.status, 200);
    assert.equal(updated.payload.station.station_name, 'Aqua Bay North');
    assert.equal(updated.payload.station.capacity, 20);
  } finally {
    await ctx.close();
  }
});

test('TC016-02a [UC016/FR-19,NFR-01] Tu choi nhan vien sua bai va tu choi capacity nho hon so xe hien tai', async () => {
  const ctx = await startTestServer();
  try {
    const { client: staff1 } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');
    const staffTry = await staff1.request('/api/admin/stations/1', {
      method: 'PATCH',
      body: { capacity: 10 }
    });
    assert.equal(staffTry.response.status, 403);

    const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    // Bai 1 dang co 2 xe
    const badCap = await admin.request('/api/admin/stations/1', {
      method: 'PATCH',
      body: { capacity: 1 }
    });
    assert.equal(badCap.response.status, 409);
  } finally {
    await ctx.close();
  }
});

test('TC016-02b [UC016/BR-16] Tu choi tam dung bai khi bai van con xe san sang/da dat', async () => {
  const ctx = await startTestServer();
  try {
    const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    const pauseRes = await admin.request('/api/admin/stations/1', {
      method: 'PATCH',
      body: { stationStatus: 'paused' }
    });
    assert.equal(pauseRes.response.status, 409);
  } finally {
    await ctx.close();
  }
});

test('TC017-01 [UC017/FR-20] Quan tri vien cap tai khoan nhan vien va phan cong/doi bai', async () => {
  const ctx = await startTestServer();
  try {
    const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    const res = await admin.request('/api/admin/staff', {
      method: 'POST',
      body: {
        fullName: 'Tran Nhan Vien',
        email: 'newstaff@ecopark.test',
        phone: '0912345678',
        password: 'Password123',
        stationId: 1
      }
    });
    assert.equal(res.response.status, 201);
    assert.equal(res.payload.staff.station_id, 1);

    const newStaff = await loginAs(ctx.baseUrl, 'newstaff@ecopark.test', 'Password123');
    assert.equal(newStaff.user.role, 'staff');

    const reassigned = await admin.request(`/api/admin/staff/${res.payload.staff.staff_id}`, {
      method: 'PATCH',
      body: { stationId: 3 }
    });
    assert.equal(reassigned.response.status, 200);
    assert.equal(reassigned.payload.staff.station_id, 3);

    const list = await admin.request('/api/admin/staff');
    assert.equal(list.response.status, 200);
    assert.ok(list.payload.staff.some((s) => s.email === 'newstaff@ecopark.test' && s.station_id === 3));
  } finally {
    await ctx.close();
  }
});

test('TC017-02 [UC017/FR-20,NFR-01] Khoa/mo tai khoan, chan khach/nhan vien va chan admin tu khoa minh', async () => {
  const ctx = await startTestServer();
  try {
    const { client: staff1 } = await loginAs(ctx.baseUrl, 'staff.greenbay@ecopark.test', 'greenbay123');
    const denied = await staff1.request('/api/admin/users/4/status', {
      method: 'POST',
      body: { status: 'blocked' }
    });
    assert.equal(denied.response.status, 403);

    const { client: admin, user: adminUser } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    const selfLock = await admin.request(`/api/admin/users/${adminUser.user_id}/status`, {
      method: 'POST',
      body: { status: 'blocked' }
    });
    assert.equal(selfLock.response.status, 409);

    const lockCustomer = await admin.request('/api/admin/users/4/status', {
      method: 'POST',
      body: { status: 'blocked' }
    });
    assert.equal(lockCustomer.response.status, 200);
    assert.equal(lockCustomer.payload.user.status, 'blocked');
  } finally {
    await ctx.close();
  }
});

// ============================================================================
// KICH BAN 6: THONG KE (UC018)
// ============================================================================

test('TC018-01 [UC018/FR-21] Thong ke theo ngay/tuan/thang va theo xe khop du lieu biet truoc', async () => {
  const ctx = await startTestServer();
  try {
    const { client: cust } = await loginAs(ctx.baseUrl, 'customer@ecopark.test', 'customer123');
    const custDenied = await cust.request('/api/admin/reports');
    assert.equal(custDenied.response.status, 403);

    const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    const before = await admin.request('/api/admin/reports?period=day');
    assert.equal(before.response.status, 200);
    // Seed co 1 luot da hoan tat: 70000 - 28000 + 30000 = 72000
    assert.equal(before.payload.totals.rental_count, 1);
    assert.equal(before.payload.totals.total_revenue, 72000);

    // Tao them 1 luot hoan tat tri gia 50.000 cho bikeId=2
    const r = await createAndHandoverRental(ctx, { stationId: 1, bikeId: 2, duration: 60 });
    await r.cust.request(`/api/customer/rentals/${r.rental.rental_id}/confirm-return`, {
      method: 'POST',
      body: { returnStationId: 1, userLocation: STATION_LOCATIONS[1] }
    });
    await admin.request('/api/staff/return', {
      method: 'POST',
      body: {
        rentalId: r.rental.rental_id,
        returnStationId: 1,
        returnedAt: new Date(new Date(r.rental.started_at).getTime() + 45 * 60000).toISOString(),
        bicycleCondition: 'available'
      }
    });

    const afterMonth = await admin.request('/api/admin/reports?period=month');
    assert.equal(afterMonth.payload.totals.rental_count, 2);
    assert.equal(afterMonth.payload.totals.total_revenue, 122000);
    assert.equal(afterMonth.payload.totals.late_count, 1);
    assert.equal(afterMonth.payload.totals.late_rate, 50);

    const byBike2 = await admin.request('/api/admin/reports?period=week&bikeId=2');
    assert.equal(byBike2.payload.totals.rental_count, 1);
    assert.equal(byBike2.payload.totals.total_revenue, 50000);

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayOnly = await admin.request(`/api/admin/reports?period=day&from=${todayStr}&to=${todayStr}`);
    assert.equal(todayOnly.response.status, 200);
    assert.equal(todayOnly.payload.totals.rental_count, 1);
    assert.equal(todayOnly.payload.totals.total_revenue, 50000);
  } finally {
    await ctx.close();
  }
});

test('TC018-02 [UC018/FR-21] Tu choi khoang thoi gian thong ke nguoc/khong hop le', async () => {
  const ctx = await startTestServer();
  try {
    const { client: admin } = await loginAs(ctx.baseUrl, 'admin@ecopark.test', 'admin123');
    const res = await admin.request('/api/admin/reports?period=day&from=2026-12-31&to=2026-01-01');
    assert.equal(res.response.status, 400);
  } finally {
    await ctx.close();
  }
});

// ============================================================================
// KICH BAN 7: KIEM TRA NFR BAO MAT & QUYEN RIENG TU (NFR-01, NFR-02)
// ============================================================================

test('NFR-01 [NFR-01] Mat khau duoc luu dang bam PBKDF2, khong luu van ban thuan', async () => {
  const ctx = await startTestServer();
  try {
    const db = new DatabaseSync(ctx.dbPath, { readOnly: true });
    const rows = db.prepare('SELECT email, password_hash FROM users').all();
    db.close();
    assert.ok(rows.length >= 5);
    for (const row of rows) {
      assert.ok(row.password_hash.startsWith('pbkdf2_sha256$'), `Mat khau cua ${row.email} khong dung PBKDF2`);
      assert.ok(!row.password_hash.includes('123'));
    }
  } finally {
    await ctx.close();
  }
});

test('NFR-02-GPS [NFR-02] API GPS demo khong duoc de lo danh sach email khach hang khi chua dang nhap (Ky vong fail)', async () => {
  const ctx = await startTestServer();
  try {
    const res = await makeClient(ctx.baseUrl).request('/api/gps-demo/users');
    assert.ok([401, 403].includes(res.response.status), `/api/gps-demo/users tra HTTP ${res.response.status} va de lo ${res.payload?.users?.length || 0} ho so khach hang khi chua dang nhap`);
  } finally {
    await ctx.close();
  }
});
