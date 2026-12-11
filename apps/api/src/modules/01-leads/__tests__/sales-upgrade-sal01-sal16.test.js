'use strict';

/**
 * Module 01 — /sales Upgrade Verification Suite (SAL-01 -> SAL-16)
 * Tests real Prisma/SQLite queries, RBAC, PII anonymization, optimistic concurrency (409),
 * Daily Work Log (Asia/Ho_Chi_Minh), Workload Dispatch Radar, Loss/Risk Intelligence,
 * and Shift Briefing URL alignment.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const V2_ROOT = path.resolve(__dirname, '../../../../../..');
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  `file:${path.join(V2_ROOT, 'packages/database/prisma/independent_v2.db').replace(/\\/g, '/')}`;

if (!require.extensions['.ts']) {
  require.extensions['.ts'] = function compileTs(mod, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const transpiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
      fileName: filename,
    });
    mod._compile(transpiled.outputText, filename);
  };
}

const origResolve = Module._resolveFilename;
Module._resolveFilename = function resolveSalTest(request, parent, isMain, options) {
  if (request === '@toantrung/contracts') {
    return path.join(V2_ROOT, 'packages/contracts/src/common/index.ts');
  }
  if (request.startsWith('@toantrung/contracts/')) {
    const sub = request.slice('@toantrung/contracts/'.length);
    return path.join(V2_ROOT, 'packages/contracts/src', sub, 'index.ts');
  }
  if (request === '@toantrung/database') {
    return path.join(V2_ROOT, 'packages/database/src/index.ts');
  }
  try {
    return origResolve.call(this, request, parent, isMain, options);
  } catch (err) {
    if (request.startsWith('.') && parent && parent.filename) {
      const candidateTs = path.resolve(path.dirname(parent.filename), `${request}.ts`);
      if (fs.existsSync(candidateTs)) return candidateTs;
      const candidateIndexTs = path.resolve(path.dirname(parent.filename), request, 'index.ts');
      if (fs.existsSync(candidateIndexTs)) return candidateIndexTs;
    }
    throw err;
  }
};

const { prisma, ConcurrencyConflictError } = require('@toantrung/database');
const {
  ForbiddenSalesAccessError,
  getSalesActivityDashboard,
} = require('../sales-activity.service.ts');
const {
  confirmReceiveLead,
} = require('../lead-lifecycle-mutations.service.ts');
const {
  reassignLeadSales,
} = require('../lead-bulk-and-mutations.service.ts');
const {
  getShiftBriefingForUser,
} = require('../../../core/notifications/delivery.service.ts');

function getVnYmd(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

test('SAL-01..SAL-16: Backend sales upgrade dashboard, actions, RBAC, PII & daily work log', async (t) => {
  const uniqueTag = `SALQA_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const createdLeadIds = [];
  const createdUserIds = [];

  const ensureRole = async (roleCode, roleName) => {
    let role = await prisma.role.findUnique({ where: { roleCode } });
    if (!role) {
      role = await prisma.role.create({ data: { roleCode, roleName } });
    }
    return role;
  };

  const makeActor = async ({ roleCode, roleName, fullName, specialtyGroup, isOnline, isReceivingLeads }) => {
    const role = await ensureRole(roleCode, roleName);
    const email = `${uniqueTag.toLowerCase()}_${roleCode.toLowerCase()}_${createdUserIds.length}@toantrung.test`;
    const u = await prisma.user.create({
      data: {
        roleId: role.id,
        fullName,
        email,
        passwordHash: 'test-hash-not-used',
        department: roleCode.includes('MKT') || roleCode === 'ADS' ? 'marketing' : 'sales',
        specialtyGroup: specialtyGroup || null,
        isOnline: Boolean(isOnline),
        isReceivingLeads: isReceivingLeads !== false,
        isActive: true,
      },
    });
    createdUserIds.push(u.id);
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      roleCode,
      roleName,
      avatarUrl: null,
      department: u.department,
      csrfToken: 'test-csrf',
    };
  };

  t.after(async () => {
    if (createdLeadIds.length > 0) {
      await prisma.priceCheckAlert.deleteMany({ where: { leadId: { in: createdLeadIds } } });
      await prisma.leadActivity.deleteMany({ where: { leadId: { in: createdLeadIds } } });
      await prisma.leadProduct.deleteMany({ where: { leadId: { in: createdLeadIds } } });
      await prisma.notification.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.lead.deleteMany({ where: { id: { in: createdLeadIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  });

  const adminActor = await makeActor({
    roleCode: 'ADMIN',
    roleName: 'Quản trị viên',
    fullName: `Admin ${uniqueTag}`,
  });
  const salesLeadActor = await makeActor({
    roleCode: 'SALES_LEAD',
    roleName: 'Trưởng phòng Sales',
    fullName: `Trưởng phòng ${uniqueTag}`,
    specialtyGroup: 'led_screen',
    isOnline: true,
  });
  const salesA = await makeActor({
    roleCode: 'SALES',
    roleName: 'Nhân viên Kinh doanh',
    fullName: `Sales A ${uniqueTag}`,
    specialtyGroup: 'led_screen',
    isOnline: true,
    isReceivingLeads: true,
  });
  const salesB = await makeActor({
    roleCode: 'SALES',
    roleName: 'Nhân viên Kinh doanh',
    fullName: `Sales B ${uniqueTag}`,
    specialtyGroup: 'electronic_board',
    isOnline: false,
    isReceivingLeads: true,
  });
  const mktActor = await makeActor({
    roleCode: 'MKT_STAFF',
    roleName: 'Nhân viên Marketing',
    fullName: `MKT ${uniqueTag}`,
  });
  const designerActor = await makeActor({
    roleCode: 'DESIGNER',
    roleName: 'Designer',
    fullName: `Designer ${uniqueTag}`,
  });

  const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const todayVn = getVnYmd(new Date());
  const todayMiddayUtc = new Date(`${todayVn}T10:15:00+07:00`);

  const piiPhone = '0987654321';
  const piiEmail = 'bi-mat-khach@congty-thung-test.vn';
  const piiCompany = `Công Ty Mật ${uniqueTag}`;
  const piiAddress = `99 Đường Tuyệt Mật Quận 1 ${uniqueTag}`;

  // Lead 1: Chờ tiếp nhận + cần quản lý chú ý (needsManagerAttention)
  const leadUnreceived = await prisma.lead.create({
    data: {
      leadCode: `TT-QA-${uniqueTag}-1`,
      companyName: piiCompany,
      contactName: 'Anh Bảo Mật',
      projectName: `Dự án Hội trường ${uniqueTag}`,
      phone: piiPhone,
      email: piiEmail,
      installationAddress: piiAddress,
      contactChannel: 'form_web',
      sourceWebsite: 'toantrung.com.vn',
      pipelineStatus: 'new_lead',
      assignedSalesId: salesA.id,
      receivedAt: null,
      needsManagerAttention: true,
      autoReassignCount: 2,
      contactedAt: twoDaysAgo,
      createdAt: twoDaysAgo,
    },
  });
  createdLeadIds.push(leadUnreceived.id);

  // Lead 2: Dự án "im ắng" > 7 ngày (đã nhận nhưng chưa có ghi chú mới)
  const leadStale = await prisma.lead.create({
    data: {
      leadCode: `TT-QA-${uniqueTag}-2`,
      companyName: `Công Ty Im Ắng ${uniqueTag}`,
      contactName: 'Chị Theo Dõi',
      projectName: `Sảnh LED ${uniqueTag}`,
      phone: '0911222333',
      contactChannel: 'hotline',
      sourceWebsite: 'bangled.vn',
      pipelineStatus: 'quoting',
      assignedSalesId: salesA.id,
      receivedAt: tenDaysAgo,
      receivedByUserId: salesA.id,
      statusChangedAt: tenDaysAgo,
      createdAt: tenDaysAgo,
      updatedAt: tenDaysAgo,
    },
  });
  createdLeadIds.push(leadStale.id);

  // Lead 3: Báo giá quá 7 ngày chưa phản hồi
  const leadQuoteOverdue = await prisma.lead.create({
    data: {
      leadCode: `TT-QA-${uniqueTag}-3`,
      companyName: `Công Ty Báo Giá ${uniqueTag}`,
      contactName: 'Anh Báo Giá',
      projectName: `P3 Hội trường ${uniqueTag}`,
      phone: '0933444555',
      contactChannel: 'zalo',
      sourceWebsite: 'manhinhled.net.vn',
      pipelineStatus: 'quote_sent',
      assignedSalesId: salesA.id,
      receivedAt: tenDaysAgo,
      receivedByUserId: salesA.id,
      firstQuoteSentAt: tenDaysAgo,
      quoteRespondedAt: null,
      statusChangedAt: tenDaysAgo,
      createdAt: tenDaysAgo,
    },
  });
  createdLeadIds.push(leadQuoteOverdue.id);

  // Lead 4: Thất bại có lostReason + Mở lại reopenCount > 0 + PriceCheckAlert active & removed
  const leadLostAndAlert = await prisma.lead.create({
    data: {
      leadCode: `TT-QA-${uniqueTag}-4`,
      companyName: `Công Ty Mất Khách ${uniqueTag}`,
      contactName: 'Anh Khảo Giá',
      projectName: `Màn hình LED Dò Giá ${uniqueTag}`,
      phone: '0966777888',
      contactChannel: 'fanpage',
      pipelineStatus: 'lost',
      lostReason: `Giá chưa tốt (${uniqueTag})`,
      reopenCount: 1,
      assignedSalesId: salesB.id,
      receivedAt: twoDaysAgo,
      createdAt: twoDaysAgo,
    },
  });
  createdLeadIds.push(leadLostAndAlert.id);

  // Active & Removed PriceCheckAlerts on lead 4 (SAL-12: only active returned)
  await prisma.priceCheckAlert.create({
    data: {
      leadId: leadLostAndAlert.id,
      phone: leadLostAndAlert.phone,
      companyName: piiCompany,
      reason: `Đối thủ hỏi giá ${piiPhone} tại ${piiAddress}`,
      status: 'active',
      createdByUserId: salesB.id,
    },
  });
  await prisma.priceCheckAlert.create({
    data: {
      leadId: leadLostAndAlert.id,
      phone: leadLostAndAlert.phone,
      companyName: piiCompany,
      reason: `Cảnh báo cũ đã gỡ ${uniqueTag}`,
      status: 'removed',
      createdByUserId: salesB.id,
      removedByUserId: adminActor.id,
      removedAt: new Date(),
    },
  });

  // LeadActivity hôm nay theo Asia/Ho_Chi_Minh cho Daily Work Log (SAL-09, SAL-10)
  await prisma.leadActivity.createMany({
    data: [
      {
        leadId: leadUnreceived.id,
        actionType: 'confirm_receive',
        actionById: salesA.id,
        actorType: 'user',
        note: `Tiếp nhận buổi sáng ${uniqueTag}`,
        createdAt: todayMiddayUtc,
      },
      {
        leadId: leadQuoteOverdue.id,
        actionType: 'add_note',
        actionById: salesA.id,
        actorType: 'user',
        note: `Ghi chú liên hệ ${piiPhone} / ${piiCompany}`,
        createdAt: todayMiddayUtc,
      },
      {
        leadId: leadLostAndAlert.id,
        actionType: 'reopen_lead',
        actionById: salesLeadActor.id,
        actorType: 'user',
        oldStatus: 'lost',
        newStatus: 'quoting',
        note: `Mở lại đàm phán ${uniqueTag}`,
        createdAt: todayMiddayUtc,
      },
      {
        leadId: leadLostAndAlert.id,
        actionType: 'price_check_alert',
        actionById: salesB.id,
        actorType: 'user',
        note: `Cảnh báo đối thủ dò giá ${uniqueTag}`,
        createdAt: todayMiddayUtc,
      },
    ],
  });

  // SAL-01 & SAL-06 & SAL-09 & SAL-11 & SAL-12: Admin / Giám đốc kiểm tra dashboard đầy đủ 4 khối
  const adminUrl = new URL(`http://localhost:3000/api/v1/sales/activity?preset=30D&dailyDate=${todayVn}`);
  const adminRes = await getSalesActivityDashboard(adminActor, adminUrl);

  assert.ok(adminRes.actionNeeded.pendingReceive.leadIds.includes(leadUnreceived.id));
  assert.ok(adminRes.actionNeeded.overdueFollowUp.leadIds.includes(leadStale.id));
  assert.ok(adminRes.actionNeeded.quoteOverdue7d.leadIds.includes(leadQuoteOverdue.id));

  // Khối 2: workloadRadar & managerAttentionLeads khớp openLeadCount với /leads
  const salesARadar = adminRes.workloadRadar.find((r) => r.salesId === salesA.id);
  assert.ok(salesARadar, 'workloadRadar must include Sales A');
  assert.equal(salesARadar.openLeadCount, 3); // leads 1, 2, 3
  assert.equal(salesARadar.pendingReceiveCount, 1);
  assert.equal(salesARadar.staleLeadCount, 1); // lead 2 (lead 3 also >7d, let's check <=2 -> actually lead 3 was quoting/quote_sent without act, so staleLeadCount >= 1)
  assert.ok(salesARadar.staleLeadCount >= 1);
  assert.ok(
    adminRes.managerAttentionLeads.some((m) => m.leadId === leadUnreceived.id),
    'SAL-07: needsManagerAttention lead must surface in managerAttentionLeads',
  );

  // SAL-09: Daily Work Log theo Asia/Ho_Chi_Minh lọc đúng Sales A & tổng khớp timeline
  const dailySalesAUrl = new URL(
    `http://localhost:3000/api/v1/sales/activity?preset=30D&salesId=${salesA.id}&dailyDate=${todayVn}`,
  );
  const dailySalesARes = await getSalesActivityDashboard(salesLeadActor, dailySalesAUrl);
  assert.equal(dailySalesARes.dailyWorkLog.timeline.length, dailySalesARes.dailyWorkLog.summary.totalCount);
  assert.equal(dailySalesARes.dailyWorkLog.summary.receivedCount, 1);
  assert.equal(dailySalesARes.dailyWorkLog.summary.noteCount, 1);
  assert.equal(dailySalesARes.dailyWorkLog.teamDailyBreakdown.some((r) => r.salesId === salesA.id && r.totalActions === 2), true);

  // SAL-10: Lọc actionGroup = 'handover' và 'risk' chỉ trả đúng actionType trong nhóm
  const handoverGroupRes = await getSalesActivityDashboard(
    adminActor,
    new URL(`http://localhost:3000/api/v1/sales/activity?preset=30D&actionGroup=handover`),
  );
  assert.ok(
    handoverGroupRes.activities.every((a) =>
      ['reassign_sales', 'auto_reassign', 'confirm_receive'].includes(a.actionType),
    ),
    'SAL-10: handover group must only return handover action types',
  );
  const riskGroupRes = await getSalesActivityDashboard(
    adminActor,
    new URL(`http://localhost:3000/api/v1/sales/activity?preset=30D&actionGroup=risk`),
  );
  assert.ok(riskGroupRes.activities.length >= 1);
  assert.ok(
    riskGroupRes.activities.every((a) =>
      ['mark_spam', 'restore_spam', 'price_check_alert'].includes(a.actionType),
    ),
    'SAL-10: risk group must only return risk action types',
  );

  // SAL-11: Tổng count ở lostReasons khớp 100% kpis.lostCount
  const sumLostReasons = adminRes.lossAndRisk.lostReasons.reduce((s, r) => s + r.count, 0);
  assert.equal(sumLostReasons, adminRes.kpis.lostCount);
  assert.ok(adminRes.lossAndRisk.lostReasons.some((r) => r.reason === `Giá chưa tốt (${uniqueTag})`));

  // SAL-12: Radar Dò giá chỉ lấy status = 'active' và Reopened leads hiện đúng
  const leadAlerts = adminRes.lossAndRisk.activePriceCheckAlerts.filter((a) => a.leadId === leadLostAndAlert.id);
  assert.equal(leadAlerts.length, 1);
  assert.ok(!leadAlerts[0].reason.includes('Cảnh báo cũ đã gỡ'));
  assert.ok(adminRes.lossAndRisk.reopenedLeads.some((r) => r.leadId === leadLostAndAlert.id && r.reopenCount === 1));

  // SAL-02 & SAL-03: confirm_receive ghi receivedAt + concurrency 409 khi gửi lại expectedVersion cũ
  const confRes = await confirmReceiveLead(salesA, leadUnreceived.id, leadUnreceived.version);
  assert.equal(confRes.lead.pipelineStatus, 'new_lead');
  assert.ok(confRes.lead.receivedAt);
  await assert.rejects(
    () => confirmReceiveLead(salesA, leadUnreceived.id, leadUnreceived.version),
    (err) => err instanceof ConcurrencyConflictError,
    'SAL-03: stale expectedVersion must trigger ConcurrencyConflictError (409)',
  );

  // SAL-07: Điều phối nhanh (reassign_sales) ghi activity & notification
  const reassRes = await reassignLeadSales(salesLeadActor, leadUnreceived.id, {
    expectedVersion: confRes.lead.version,
    toSalesId: salesB.id,
    reasonCategory: 'Không đúng thế mạnh',
    reasonDetail: `Chuyển bảng điện tử sang Sales B (${uniqueTag})`,
  });
  assert.equal(reassRes.lead.assignedSalesId, salesB.id);

  // SAL-04: Ghi chú chăm sóc nhanh xóa stale warning ngay lập tức; quote_responded xóa quoteOverdue7d
  await prisma.leadActivity.create({
    data: {
      leadId: leadStale.id,
      actionType: 'add_note',
      actionById: salesA.id,
      actorType: 'user',
      note: 'Đã gọi — khách hẹn tuần sau',
    },
  });
  await prisma.lead.update({
    where: { id: leadQuoteOverdue.id },
    data: { quoteRespondedAt: new Date(), version: { increment: 1 } },
  });
  const afterCareRes = await getSalesActivityDashboard(
    salesA,
    new URL(`http://localhost:3000/api/v1/sales/activity?preset=30D&dailyDate=${todayVn}`),
  );
  assert.equal(afterCareRes.actionNeeded.overdueFollowUp.leadIds.includes(leadStale.id), false);
  assert.equal(afterCareRes.actionNeeded.quoteOverdue7d.leadIds.includes(leadQuoteOverdue.id), false);

  // SAL-08: SALES thường ẩn Khối 2 & DESIGNER bị chặn truy cập (403); SALES không được reassign Lead của người khác
  assert.equal(afterCareRes.workloadRadar.length, 0);
  assert.equal(afterCareRes.managerAttentionLeads.length, 0);
  await assert.rejects(
    () => getSalesActivityDashboard(designerActor, new URL('http://localhost:3000/api/v1/sales/activity')),
    (err) => err instanceof ForbiddenSalesAccessError,
    'SAL-08: DESIGNER must be forbidden from /sales/activity',
  );
  await assert.rejects(
    () =>
      reassignLeadSales(salesA, leadUnreceived.id, {
        expectedVersion: reassRes.lead.version,
        toSalesId: salesA.id,
        reasonCategory: 'Bận',
        reasonDetail: 'Thử kéo Lead không thuộc phạm vi',
      }),
    /chỉ được phép thao tác|không có quyền/i,
    'SAL-08: SALES cannot reassign lead outside own scope',
  );

  // SAL-13: MKT_STAFF / ADS / MKT_LEAD bị ẩn danh PII triệt để trên cả 4 khối JSON
  const mktRes = await getSalesActivityDashboard(
    mktActor,
    new URL(`http://localhost:3000/api/v1/sales/activity?preset=30D&dailyDate=${todayVn}`),
  );
  assert.equal(mktRes.scope.isAnonymized, true);
  const mktJson = JSON.stringify(mktRes);
  assert.equal(mktJson.includes(piiPhone), false, 'SAL-13: phone leaked to anonymized MKT role');
  assert.equal(mktJson.includes(piiEmail), false, 'SAL-13: email leaked to anonymized MKT role');
  assert.equal(mktJson.includes(piiCompany), false, 'SAL-13: companyName leaked to anonymized MKT role');
  assert.equal(mktJson.includes(piiAddress), false, 'SAL-13: address leaked to anonymized MKT role');
  assert.equal(mktJson.includes('quoteValueVnd'), false, 'SAL-14: no financial quoteValueVnd leaked');
  assert.equal(mktJson.includes('dealValueVnd'), false, 'SAL-14: no financial dealValueVnd leaked');

  // SAL-01 / SAL-05 / Shift briefing anonymization & URL links
  const mktBriefing = await getShiftBriefingForUser(mktActor.id, 'MKT_STAFF');
  const mktBriefingJson = JSON.stringify(mktBriefing);
  assert.equal(mktBriefingJson.includes(piiPhone), false, 'Shift briefing must anonymize phone for MKT');

  // Static invariant checks (SAL-05, SAL-15, SAL-16)
  const dashboardSrc = fs.readFileSync(
    path.join(V2_ROOT, 'apps/web/src/app/(workspace)/dashboard/page.tsx'),
    'utf8',
  );
  assert.ok(dashboardSrc.includes('/sales?briefing=1'), 'SAL-05: /dashboard briefing bar must link to /sales?briefing=1');
  assert.equal(dashboardSrc.includes('Chuyển giao Lead 2 chiều'), false, 'SAL-05: duplicate handover table removed from /dashboard');

  const deliverySrc = fs.readFileSync(
    path.join(V2_ROOT, 'apps/api/src/core/notifications/delivery.service.ts'),
    'utf8',
  );
  assert.ok(deliverySrc.includes('/sales?briefing=1'));
  assert.equal(deliverySrc.includes('/leads?briefing=1'), false, 'Shift digest links must migrate from /leads?briefing=1 to /sales?briefing=1');

  const modalsSrc = fs.readFileSync(
    path.join(V2_ROOT, 'apps/web/src/modules/01-leads/SalesQuickActionModals.tsx'),
    'utf8',
  );
  assert.ok(modalsSrc.includes("e.key === 'Escape'"), 'SAL-16: SalesQuickActionModals must handle Escape');
});
