(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char]));
  const productionMode = window.MT_FRONTEND_MODE === "production";

  const roleNames = {
    management:"Management",
    hr_admin:"HR Admin",
    hr_intern:"HR Intern",
    oic:"OIC",
    contractor:"Independent Contractor",
    independent_contractor:"Independent Contractor",
    intern:"General Intern"
  };
  const state = {
    role:"management",
    page:"dashboard",
    data: clone(window.MOCK_DATA),
    profileTab:"overview",
    docTab:"Contracts",
    manpowerTab:"Current",
    hrInternManpowerTab:"Personnel",
    reportTab:"Manpower",
    requestFilter:"All",
    footprintSearch:"",
    hrAdminPersonnelSearch:"",
    hrAdminPersonnelStatus:"All statuses",
    hrAdminManpowerTab:"Personnel",
    hrAdminManpowerSearch:"",
    hrAdminOjtTab:"Applications",
    hrAdminOjtSearch:"",
    hrAdminOjtStatus:"All statuses",
    hrAdminAttendanceTab:"OJT",
    hrAdminAttendanceSearch:"",
    hrAdminReportSearch:"",
    hrAdminReportStatus:"All statuses",
    hrAdminReportFrom:"",
    hrAdminReportTo:"",
    hrAdminAnnouncementSearch:"",
    hrAdminAnnouncementAudience:"All audiences",
    hrAdminAnnouncementStatus:"All statuses",
    hrAdminCalendarSearch:"",
    hrAdminCalendarMonth:"All months",
    hrAdminDocumentSearch:"",
    hrAdminDocumentStatus:"All statuses",
    managementFinanceSearch:"",
    managementFinanceStatus:"All statuses",
    oicPersonnelSearch:"",
    oicOjtSearch:"",
    oicOjtStatus:"All statuses",
    oicTimeSearch:"",
    oicTimeStatus:"All statuses",
    profilesByAccount:{},
    acknowledgementsByAccount:{},
    contractorRecordsByAccount:{},
    hrInternRecordsByAccount:{},
    profileName:"",
    profileEmail:"",
    profileContact:"",
    profileBirth:"",
    profileAddress:"",
    emergencyName:"",
    emergencyPhone:"",
    emergencyRelationship:"",
    acknowledgements:[]
  };
  let productionApplicants = { owner:"", status:"idle", rows:[], error:"" };
  let productionApplicantsSequence = 0;
  let productionApplicantsRequest = null;

  function applyAccountProfile() {
    if (productionMode) return;
    const profile = window.MTDemoAccounts.profileFor(state.role, state.profilesByAccount);
    state.profileName = profile.name;
    state.profileEmail = profile.email;
    state.profileContact = profile.contact;
    state.profileBirth = profile.birth;
    state.profileAddress = profile.address;
    state.emergencyName = profile.emergencyName;
    state.emergencyRelationship = profile.emergencyRelationship;
    state.emergencyPhone = profile.emergencyPhone;
  }
  function saveAccountProfile() {
    if (productionMode) return;
    state.profilesByAccount = window.MTDemoAccounts.saveProfile(state.role, state.profilesByAccount, {
      name:state.profileName,
      email:state.profileEmail,
      contact:state.profileContact,
      birth:state.profileBirth,
      address:state.profileAddress,
      emergencyName:state.emergencyName,
      emergencyRelationship:state.emergencyRelationship,
      emergencyPhone:state.emergencyPhone
    });
  }
  function applyAccountAcknowledgements() {
    if (productionMode) return;
    const accountId = window.MTDemoAccounts.accountId(state.role);
    state.acknowledgements = accountId && Array.isArray(state.acknowledgementsByAccount[accountId])
      ? state.acknowledgementsByAccount[accountId].slice()
      : [];
  }
  function contractorRecords() {
    const accountId = window.MTDemoAccounts.accountId("contractor");
    let records = state.contractorRecordsByAccount[accountId];
    if (!records || typeof records !== "object") {
      const defaultName = window.MTDemoAccounts.accounts.contractor.name;
      records = window.MTContractorHelpers.seedAccountRecords(
        accountId,
        [defaultName, state.profileName],
        state.data
      );
      state.contractorRecordsByAccount[accountId] = records;
    }
    if (!Array.isArray(records.attendance)) records.attendance = [];
    if (!Array.isArray(records.documents)) records.documents = [];
    if (!Array.isArray(records.requests)) records.requests = [];
    return records;
  }
  function hrInternRecords() {
    const accountId = window.MTDemoAccounts.accountId("hr_intern");
    let records = state.hrInternRecordsByAccount[accountId];
    if (!records || typeof records !== "object") {
      records = window.MTHRInternHelpers.seedAccountRecords(accountId);
      state.hrInternRecordsByAccount[accountId] = records;
    }
    if (!Array.isArray(records.requirements)) records.requirements = [];
    if (!Array.isArray(records.documents)) records.documents = [];
    if (!Array.isArray(records.attendance)) records.attendance = [];
    if (!Array.isArray(records.finance)) records.finance = [];
    for (const key of ["requirements","documents","attendance","finance"]) {
      records[key] = records[key].filter((row) => row.accountId === accountId);
    }
    if (records.personalOjtInfo && records.personalOjtInfo.accountId !== accountId) {
      records.personalOjtInfo = null;
    }
    return records;
  }

  if (!productionMode) {
    try {
      const saved = localStorage.getItem("mthryve_frontend_demo");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.role && roleNames[parsed.role]) state.role = parsed.role;
        if (parsed.data) state.data = parsed.data;
        if (!Array.isArray(state.data.oic_personnel_assignments)) {
          state.data.oic_personnel_assignments = clone(window.MOCK_DATA.oic_personnel_assignments || []);
        }
        if (!Array.isArray(state.data.requirements)) state.data.requirements = clone(window.MOCK_DATA.requirements);
        if (parsed.profilesByAccount && typeof parsed.profilesByAccount === "object") {
          state.profilesByAccount = parsed.profilesByAccount;
        } else {
          state.profilesByAccount = window.MTDemoAccounts.migrateLegacyProfile(state.role, {}, {
            name:parsed.profileName,
            email:parsed.profileEmail,
            contact:parsed.profileContact,
            birth:parsed.profileBirth,
            address:parsed.profileAddress,
            emergencyName:parsed.emergencyName,
            emergencyPhone:parsed.emergencyPhone,
            emergencyRelationship:parsed.emergencyRelationship
          });
        }
        if (parsed.acknowledgementsByAccount && typeof parsed.acknowledgementsByAccount === "object") {
          state.acknowledgementsByAccount = parsed.acknowledgementsByAccount;
        } else if (Array.isArray(parsed.acknowledgements)) {
          const accountId = window.MTDemoAccounts.accountId(state.role);
          if (accountId) state.acknowledgementsByAccount[accountId] = parsed.acknowledgements;
        }
        if (parsed.contractorRecordsByAccount && typeof parsed.contractorRecordsByAccount === "object") {
          state.contractorRecordsByAccount = parsed.contractorRecordsByAccount;
        }
        if (parsed.hrInternRecordsByAccount && typeof parsed.hrInternRecordsByAccount === "object") {
          state.hrInternRecordsByAccount = parsed.hrInternRecordsByAccount;
        }
      }
    } catch (_) {}
  }
  /*
    Saved demo data is intentionally not used in production mode.
  */
  state.data.requests = window.MTInternHelpers.migrateSeededRequestOwnership(
    state.data.requests,
    window.MOCK_DATA.requests
  );
  state.data.ojt = window.MTInternHelpers.migrateSeededOjtOwnership(
    state.data.ojt,
    window.MOCK_DATA.ojt
  );
  state.data.attendance = window.MTInternHelpers.migrateSeededAttendanceOwnership(
    state.data.attendance,
    window.MOCK_DATA.attendance
  );
  applyAccountProfile();
  applyAccountAcknowledgements();

  function saveDemo() {
    if (productionMode) return;
    saveAccountProfile();
    const accountId = window.MTDemoAccounts.accountId(state.role);
    if (accountId) state.acknowledgementsByAccount[accountId] = state.acknowledgements.slice();
    if (state.role === "contractor") contractorRecords();
    if (state.role === "hr_intern") hrInternRecords();
    localStorage.setItem("mthryve_frontend_demo", JSON.stringify({
      role: state.role,
      data: state.data,
      profilesByAccount: state.profilesByAccount,
      acknowledgementsByAccount: state.acknowledgementsByAccount,
      acknowledgements: state.acknowledgements,
      contractorRecordsByAccount: state.contractorRecordsByAccount,
      hrInternRecordsByAccount: state.hrInternRecordsByAccount
    }));
  }
  function productionApplicantManager() {
    const user = window.MTAuth && typeof window.MTAuth.getUser === "function" ? window.MTAuth.getUser() : null;
    return productionMode && user && user.status === "active" &&
      ["management","hr_admin"].includes(user.role) ? user : null;
  }
  function resetProductionApplicants() {
    productionApplicantsSequence++;
    productionApplicantsRequest = null;
    productionApplicants = { owner:"", status:"idle", rows:[], error:"" };
    state.data.applicants = [];
  }
  function loadProductionApplicants(force) {
    const user = productionApplicantManager();
    if (!user) return Promise.resolve(false);
    const owner = user.id + "|" + user.role;
    if (!force && productionApplicants.owner === owner && productionApplicants.status === "ready") {
      state.data.applicants = productionApplicants.rows;
      return Promise.resolve(true);
    }
    if (!force && productionApplicants.owner === owner && productionApplicants.status === "loading") {
      return productionApplicantsRequest || Promise.resolve(false);
    }
    const request = ++productionApplicantsSequence;
    productionApplicants = { owner:owner, status:"loading", rows:[], error:"" };
    productionApplicantsRequest = Promise.resolve().then(() => {
      if (!window.MTProductionApplicants || typeof window.MTProductionApplicants.load !== "function") {
        throw new Error("The persistent applicant service is unavailable.");
      }
      return window.MTProductionApplicants.load();
    }).then((rows) => {
      const current = productionApplicantManager();
      if (request !== productionApplicantsSequence || !current || current.id !== user.id || current.role !== user.role) return false;
      if (!Array.isArray(rows)) throw new Error("Applicant records returned an invalid response.");
      productionApplicants = { owner:owner, status:"ready", rows, error:"" };
      state.data.applicants = rows;
      if (state.page === "manpower") render();
      return true;
    }).catch((error) => {
      const current = productionApplicantManager();
      if (request !== productionApplicantsSequence || !current || current.id !== user.id || current.role !== user.role) return false;
      productionApplicants = {
        owner:owner, status:"error", rows:[],
        error:error && error.message ? error.message : "Applicant records could not be loaded."
      };
      if (state.page === "manpower") render();
      return false;
    });
    return productionApplicantsRequest;
  }
  function toast(message) {
    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = message;
    $("toast-root").appendChild(node);
    setTimeout(() => {
      node.style.opacity = "0";
      node.style.transition = "opacity .2s";
      setTimeout(() => node.remove(), 220);
    }, 3000);
  }
  function modal(title, body, size) {
    $("modal-root").innerHTML =
      '<div class="modal-backdrop" role="dialog" aria-modal="true"><section class="modal' + (size ? " " + size : "") + '">' +
      '<header class="modal-head"><div><h2>' + esc(title) + '</h2></div><button class="icon-button" data-close-modal aria-label="Close">×</button></header>' +
      '<div class="modal-body">' + body + '</div></section></div>';
    document.querySelectorAll("[data-close-modal]").forEach((button) => button.onclick = closeModal);
  }
  function closeModal() { $("modal-root").innerHTML = ""; }

  function nav() {
    const role = state.role;
    const common = [
      ["dashboard","Dashboard","⌂"],
      ["profile","Profile","◎"],
      ["requests","Request Hub","↗"],
      ["history","History","◷"],
      ["calendar","Event Calendar","□"],
      ["announcements","Announcements","◈"]
    ];
    const management = [
      ["hr","HR & Admin","♙"],
      ["account-management","Account Management","♙"],
      ["ojt","OJT Information","⌁"],
      ["manpower","Current Manpower & ATS","▦"],
      ["documents","Contracts & Certificates","▣"],
      ["reports","Reports","▥"],
      ["time","Time Tracking & Footprints","◷"],
      ["finance","Finance & Payslips","₱"]
    ];
    const contractor = [
      ["time","Time Tracking","◷"],
      ["documents","My Documents","▣"],
      ["finance","Finance & Payslips","₱"]
    ];
    const intern = [
      ["ojt","My OJT Progress","⌁"],
      ["time","Time Tracking / Rendered Hours","◷"],
      ["documents","My Requirements & Documents","▣"],
      ["finance","Finance & Payslips","₱"]
    ];
    let items = common;
    if (role === "management" || role === "hr_admin" || role === "hr_intern") items = common.concat(management);
    if (role === "hr_admin") items = [
      ["dashboard","Dashboard","⌂"],["profile","My Profile","◎"],["hr","Personnel Management","♙"],
      ["manpower","Personnel & ATS","▦"],["ojt","OJT Management","⌁"],
      ["time","Attendance & Rendered Hours","◷"],["documents","Contracts & Certificates","▣"],
      ["requests","Request Hub","↗"],["history","History","◷"],["reports","Reports","▥"],
      ["finance","Finance Records","₱"],["announcements","Announcements & Notifications","◈"],
      ["calendar","Event Calendar","□"]
    ];
    if (role === "oic") items = common.concat([
      ["assignedpersonnel","Assigned Personnel","♙"],
      ["ojt","OJT Information","⌁"],
      ["time","Time Tracking","◷"],
      ["announcements","Announcements","◈"]
    ]);
    if (role === "contractor") items = [
      ["dashboard","Dashboard","⌂"],["profile","My Profile","◎"],["time","Time Tracking","◷"],
      ["attendance","My Attendance / Rendered Hours","◷"],["documents","My Documents","▣"],
      ["requests","My Requests & History","↗"],["history","Request History","◷"],["announcements","Announcements & Notifications","◈"]
    ];
    if (role === "hr_intern") items = [
      ["dashboard","Dashboard","⌂"],["profile","My Profile","◎"],["hr","HR & Admin","♙"],
      ["ojt-info","OJT Info","⌁"],["ojt-applications","OJT Applications","⌁"],
      ["ojt-masterlist","OJT Masterlist","▦"],["onboarding","Onboarding","▣"],
      ["manpower","Manpower and ATS","▦"],["reports","Reports","▥"],
      ["documents","My Requirements & Documents","▣"],["requests","Requests","↗"],
      ["history","Request History","◷"],["announcements","Announcements & Notifications","◈"],
      ["time","Time Tracking / Rendered Hours","◷"],["finance","Finance","₱"],
      ["calendar","Event Calendar","□"]
    ];
    if (role === "intern") items = [
      ["dashboard","Dashboard","⌂"],["profile","My Profile","◎"],["ojt","My OJT Progress","⌁"],["time","Time Tracking / Rendered Hours","◷"],
      ["documents","My Requirements & Documents","▣"],["requests","My Requests & History","↗"],["history","History","◷"],["announcements","Announcements","◈"]
    ];
    items = items.filter((item, index) => items.findIndex((candidate) => candidate[0] === item[0]) === index);
    $("role-nav").innerHTML = '<div class="nav-heading">Workspace</div>' + items.map((item) =>
      '<button class="nav-button ' + (state.page === item[0] ? "active" : "") + '" data-page="' + item[0] + '">' +
      '<span class="nav-icon">' + item[2] + '</span><span>' + item[1] + '</span></button>'
    ).join("");
    document.querySelectorAll("[data-page]").forEach((button) => button.onclick = () => {
      state.page = button.dataset.page;
      $("sidebar").classList.remove("open");
      render();
    });
  }

  function header(title, subtitle, action) {
    return '<div class="page-header"><div><h1>' + esc(title) + '</h1><p>' + esc(subtitle) + '</p></div>' + (action || "") + '</div>';
  }
  function badge(text) {
    const value = String(text).toLowerCase();
    const cls = /active|approved|published|completed|issued|reviewed|success|hired|timed out/.test(value) ? "green" :
      /reject|cancel|inactive|void|failed|denied/.test(value) ? "red" :
      /submit|pending|under|draft|start|interview/.test(value) ? "amber" : "blue";
    return '<span class="badge ' + cls + '">' + esc(text) + '</span>';
  }
  function table(headers, rows) {
    return '<div class="table-wrap"><table><thead><tr>' + headers.map((header) => "<th>" + esc(header) + "</th>").join("") + '</tr></thead><tbody>' +
      (rows.length ? rows.join("") : '<tr><td colspan="' + headers.length + '" class="muted" style="text-align:center;padding:30px">No records match the current view.</td></tr>') +
      "</tbody></table></div>";
  }

  function getOicAssignedPersonnel() {
    return window.MTOICDemoHelpers.assignedPersonnel(state.data, window.MTDemoAccounts.accountId("oic"));
  }
  function oicAssignedRecords(rows, nameField, idField) {
    return window.MTOICDemoHelpers.assignedRecords(rows, getOicAssignedPersonnel(), nameField, idField);
  }
  function oicRequests() {
    const assigned = getOicAssignedPersonnel();
    const oicId = window.MTDemoAccounts.accountId("oic");
    const ownAndAssigned = window.MTOICDemoHelpers.assignedRequests(
      state.data.requests, assigned, oicId, state.profileName
    );
    const contractor = assigned.find((profile) => profile.role === "Independent Contractor");
    const contractorId = window.MTDemoAccounts.accountId("contractor");
    const contractorRecordsForOic = contractor && state.contractorRecordsByAccount[contractorId];
    const contractorRequests = contractorRecordsForOic && Array.isArray(contractorRecordsForOic.requests)
      ? window.MTOICDemoHelpers.assignedRequests(contractorRecordsForOic.requests, assigned, oicId, state.profileName)
      : [];
    const seen = new Set();
    return ownAndAssigned.concat(contractorRequests).filter((row) => {
      if (!row.id || seen.has(row.id)) return false;
      seen.add(row.id);
      return true;
    });
  }
  function internRequests() {
    return window.MTInternHelpers.ownedRequests(
      state.data.requests,
      window.MTDemoAccounts.accountId("intern")
    );
  }
  function internOjtRecord() {
    return window.MTInternHelpers.ownedOjtRecords(
      state.data.ojt,
      window.MTDemoAccounts.accountId("intern")
    )[0] || null;
  }
  function reconcileInternOjtProgress() {
    return window.MTInternHelpers.reconcileOjtRenderedHours(
      state.data.ojt,
      state.data.attendance,
      window.MTDemoAccounts.accountId("intern")
    );
  }

  function dashboard() {
    if (state.role === "management") {
      const personnel = state.data.employees;
      const activePersonnel = personnel.filter((row) => row.status === "Active").length;
      const pendingRequests = state.data.requests.filter((row) => window.MTHRAdminDemoHelpers.canReviewRequest(row.status)).length;
      const openRequisitions = state.data.requisitions.filter((row) =>
        window.MTHRAdminDemoHelpers.approvalStatus(row) === "Approved" &&
        window.MTHRAdminDemoHelpers.lifecycleStatus(row) === "Open").length;
      const activeApplicants = state.data.applicants.filter((row) => !window.MTHRAdminDemoHelpers.isTerminalApplicant(row.stage)).length;
      const pendingOjt = state.data.ojt.filter((row) => row.status === "For Start").length;
      const activeOjt = state.data.ojt.filter((row) => row.status === "Active").length;
      const attendanceHours = state.data.attendance.reduce((total,row) => total + (calculateDemoAttendanceHours(row) || 0), 0);
      const pendingDocuments = state.data.contracts.filter((row) => ["Draft","Pending Signature"].includes(row.status)).length +
        state.data.certificates.filter((row) => row.status === "Pending").length;
      const publishedFinance = state.data.finance.filter((row) => row.status === "Published");
      const financeTotal = publishedFinance.reduce((total,row) => {
        const amount = Number(String(row.amount || "").replace(/[^0-9.-]/g,""));
        return total + (Number.isFinite(amount) ? amount : 0);
      }, 0);
      const recentActivity = state.data.footprints.slice(0,3);
      const upcoming = state.data.events.slice().sort((a,b) => String(a.date).localeCompare(String(b.date))).slice(0,3);
      return header("Management Dashboard", "System-wide workforce and operations overview") +
        '<div class="stats"><div class="card stat"><strong>' + personnel.length + '</strong><span>Total personnel</span></div>' +
        '<div class="card stat"><strong>' + activePersonnel + '</strong><span>Active personnel</span></div>' +
        '<div class="card stat"><strong>' + pendingRequests + '</strong><span>Requests needing review</span></div>' +
        '<div class="card stat"><strong>' + openRequisitions + '</strong><span>Approved open requisitions</span></div>' +
        '<div class="card stat"><strong>' + activeApplicants + '</strong><span>Active applicants</span></div>' +
        '<div class="card stat"><strong>' + activeOjt + '</strong><span>Active OJT records</span></div>' +
        '<div class="card stat"><strong>' + pendingOjt + '</strong><span>OJT awaiting start</span></div>' +
        '<div class="card stat"><strong>' + state.data.attendance.length + '</strong><span>Attendance records</span></div>' +
        '<div class="card stat"><strong>' + attendanceHours.toFixed(2) + '</strong><span>Rendered hours</span></div>' +
        '<div class="card stat"><strong>' + pendingDocuments + '</strong><span>Pending contracts / certificates</span></div>' +
        '<div class="card stat"><strong>' + publishedFinance.length + '</strong><span>Published finance records</span></div>' +
        '<div class="card stat"><strong>Php ' + financeTotal.toLocaleString("en-PH",{minimumFractionDigits:2,maximumFractionDigits:2}) +
        '</strong><span>Published finance total</span></div></div>' +
        '<div class="grid-2"><div class="card card-pad"><h3>Recent activity</h3>' +
        (recentActivity.length ? recentActivity.map((row) => '<p class="muted"><strong>' + esc(row.action) + '</strong><br><small>' +
          esc(row.user) + ' · ' + esc(row.time) + '</small></p>').join("") : '<p class="muted">No activity is recorded.</p>') +
        '<button class="secondary" data-go-page="time">Review activity and attendance</button></div>' +
        '<div class="card card-pad"><h3>Upcoming events</h3>' +
        (upcoming.length ? upcoming.map((row) => '<p><strong>' + esc(row.title) + '</strong><br><small class="muted">' +
          esc(row.date) + ' · ' + esc(row.time) + '</small></p>').join("") : '<p class="muted">No events are scheduled.</p>') +
        '<button class="secondary" data-go-page="calendar">Manage calendar</button></div></div>' +
        '<div class="grid-3"><button class="card card-pad" data-go-page="hr">Manage personnel</button>' +
        '<button class="card card-pad" data-go-page="manpower">Open manpower and ATS</button>' +
        '<button class="card card-pad" data-go-page="requests">Review requests (' + pendingRequests + ')</button></div>';
    }
    if (state.role === "hr_admin") {
      const activePersonnel = state.data.employees.filter((row) => row.status === "Active").length;
      const pendingRequests = state.data.requests.filter((row) => window.MTHRAdminDemoHelpers.canReviewRequest(row.status)).length;
      const openRequisitions = state.data.requisitions.filter((row) =>
        window.MTHRAdminDemoHelpers.approvalStatus(row) === "Approved" &&
        window.MTHRAdminDemoHelpers.lifecycleStatus(row) === "Open").length;
      const activeApplicants = state.data.applicants.filter((row) => !window.MTHRAdminDemoHelpers.isTerminalApplicant(row.stage)).length;
      const pendingOjt = state.data.ojt.filter((row) => row.status === "For Start").length;
      const pendingDocuments = state.data.contracts.filter((row) => ["Draft","Pending Signature"].includes(row.status)).length +
        state.data.certificates.filter((row) => row.status === "Pending").length;
      const upcoming = state.data.events.slice().sort((a,b) => String(a.date).localeCompare(String(b.date))).slice(0,3);
      return header("HR Admin Dashboard", "Workforce and HR operations overview") +
        '<div class="stats"><div class="card stat"><strong>' + activePersonnel + '</strong><span>Active personnel</span></div>' +
        '<div class="card stat"><strong>' + pendingRequests + '</strong><span>Requests needing review</span></div>' +
        '<div class="card stat"><strong>' + openRequisitions + '</strong><span>Approved open requisitions</span></div>' +
        '<div class="card stat"><strong>' + activeApplicants + '</strong><span>Active applicants</span></div>' +
        '<div class="card stat"><strong>' + pendingOjt + '</strong><span>OJT applicants for start</span></div>' +
        '<div class="card stat"><strong>' + pendingDocuments + '</strong><span>Pending contracts / certificates</span></div></div>' +
        '<div class="grid-2"><div class="card card-pad"><h3>Attendance overview</h3><p>' + state.data.attendance.length +
        ' OJT attendance records are present in the demo data. Manpower attendance is shown separately where records exist.</p>' +
        '<button class="secondary" data-go-page="time">Review attendance</button></div>' +
        '<div class="card card-pad"><h3>Upcoming events</h3>' +
        (upcoming.length ? upcoming.map((row) => '<p><strong>' + esc(row.title) + '</strong><br><small class="muted">' + esc(row.date) + ' · ' + esc(row.time) + '</small></p>').join("") : '<p class="muted">No events are scheduled.</p>') +
        '<button class="secondary" data-go-page="calendar">Open calendar</button></div></div>' +
        '<div class="grid-3"><button class="card card-pad" data-go-page="requests">Review requests <strong>' + pendingRequests + '</strong></button>' +
        '<button class="card card-pad" data-go-page="manpower">Manage recruitment <strong>' + activeApplicants + '</strong></button>' +
        '<button class="card card-pad" data-go-page="ojt">Open OJT management <strong>' + pendingOjt + '</strong></button></div>';
    }
    if (state.role === "contractor") {
      const records = contractorRecords();
      const rendered = window.MTContractorHelpers.renderedHours(records.attendance);
      const pending = records.requests.filter((row) => ["Submitted","Under Review"].includes(row.status)).length;
      const documents = records.documents.filter((row) => row.status !== "Verified" && row.status !== "Issued").length;
      return header("Good day", "Your Independent Contractor workspace") +
        '<div class="grid-3"><div class="card stat"><strong>' + records.attendance.length + '</strong><span>Attendance records</span></div>' +
        '<div class="card stat"><strong>' + rendered.toFixed(2) + '</strong><span>Rendered hours</span></div>' +
        '<div class="card stat"><strong>' + pending + '</strong><span>Open requests</span></div></div>' +
        '<div class="grid-2"><div class="card card-pad"><h3>My Documents</h3><p>' + records.documents.length + ' personal document records · ' + documents + ' awaiting completion</p>' +
        '<button class="secondary" data-go-page="documents">View documents</button></div><div class="card card-pad"><h3>Recent request history</h3>' +
        (records.requests.length ? '<p><strong>' + esc(records.requests[0].subject) + '</strong><br>' + badge(records.requests[0].status) + '</p>' : '<p class="muted">No requests yet.</p>') +
        '<button class="secondary" data-go-page="requests">View my requests</button></div></div>';
    }
    if (state.role === "hr_intern") {
      const records = hrInternRecords();
      const pendingOjt = state.data.ojt.filter((row) => row.status === "For Start").length;
      const openRequisitions = state.data.requisitions.filter((row) => row.status === "Open").length;
      const rendered = window.MTHRInternHelpers.renderedHours(records.attendance);
      return header("HR Intern Dashboard", "Your authorized HR workspace") +
        '<div class="grid-3"><div class="card stat"><strong>' + pendingOjt + '</strong><span>OJT applications awaiting start</span></div>' +
        '<div class="card stat"><strong>' + openRequisitions + '</strong><span>Open requisitions</span></div>' +
        '<div class="card stat"><strong>' + rendered.toFixed(2) + '</strong><span>Your rendered hours</span></div></div>' +
        '<div class="grid-2"><div class="card card-pad"><h3>OJT operations</h3><p>' + state.data.ojt.length + ' OJT records are available in the operational workspace.</p>' +
        '<button class="secondary" data-go-page="ojt-applications">Open OJT Applications</button></div>' +
        '<div class="card card-pad"><h3>My Requirements & Documents</h3><p>' + records.requirements.length + ' assigned requirements · ' + records.documents.length + ' uploaded documents</p>' +
        '<button class="secondary" data-go-page="documents">View my documents</button></div></div>';
    }
    if (state.role === "oic") {
      const assigned = getOicAssignedPersonnel();
      const attendance = oicAssignedRecords(state.data.attendance, "name");
      const ojtRecords = oicAssignedRecords(state.data.ojt, "name");
      const requests = oicRequests();
      const activity = oicAssignedRecords(state.data.footprints, "user").slice(0,3);
      const rendered = attendance.reduce((total, row) => {
        const hours = calculateDemoAttendanceHours(row);
        return total + (hours || 0);
      }, 0);
      return header("OIC Dashboard", "Overview of personnel assigned to you") +
        '<div class="grid-3"><div class="card stat"><strong>' + assigned.length + '</strong><span>Assigned personnel</span></div>' +
        '<div class="card stat"><strong>' + attendance.length + '</strong><span>Attendance records</span></div>' +
        '<div class="card stat"><strong>' + rendered.toFixed(2) + '</strong><span>Rendered hours</span></div>' +
        '<div class="card stat"><strong>' + ojtRecords.length + '</strong><span>Assigned OJT records</span></div>' +
        '<div class="card stat"><strong>' + requests.filter((row) => ["Submitted","Under Review"].includes(row.status)).length +
        '</strong><span>Assigned / own open requests</span></div></div>' +
        '<div class="grid-2"><div class="card card-pad"><h3>Assigned Personnel</h3>' +
        (assigned.length ? assigned.map((row) => '<p><strong>' + esc(row.name) + '</strong><br><small class="muted">' + esc(row.position) + '</small></p>').join("") :
          '<p class="muted">No active personnel are currently assigned to you.</p>') +
        '<button class="secondary" data-go-page="assignedpersonnel">View assigned personnel</button></div>' +
        '<div class="card card-pad"><h3>Recent assigned-personnel activity</h3>' +
        (activity.length ? activity.map((row) => '<p class="muted"><strong>' + esc(row.user) + ' · ' + esc(row.action) +
          '</strong><br><small>' + esc(row.time) + '</small></p>').join("") : '<p class="muted">No recent activity for assigned personnel.</p>') +
        '<button class="secondary" data-go-page="time">Review attendance</button></div></div>';
    }
    const content = state.role === "intern"
      ? (() => {
          const progress = window.MTInternHelpers.ojtProgress(internOjtRecord());
          return '<div class="grid-3"><div class="card stat"><strong>' + progress.rendered.toFixed(2) + '</strong><span>Rendered hours</span></div><div class="card stat"><strong>' + progress.required.toFixed(2) + '</strong><span>Required hours</span></div><div class="card stat"><strong>' + progress.remaining.toFixed(2) + '</strong><span>Remaining hours</span></div><div class="card stat"><strong>' + progress.percent + '%</strong><span>Progress</span></div></div>';
        })()
      : '<div class="stats"><div class="card stat"><strong>' + state.data.employees.length + '</strong><span>Personnel</span></div><div class="card stat"><strong>' + state.data.requests.filter((row) => row.status !== "Approved" && row.status !== "Rejected").length + '</strong><span>Pending requests</span></div><div class="card stat"><strong>' + state.data.applicants.length + '</strong><span>Applicants</span></div></div>';
    return header("Good day", "Overview for " + roleNames[state.role]) +
      content +
      '<div class="grid-2">' +
      '<div class="card card-pad"><h3>Recent activity</h3>' + state.data.footprints.slice(0,3).map((row) => '<p class="muted"><strong>' + esc(row.action) + '</strong><br><small>' + esc(row.time) + '</small></p>').join("") + '</div>' +
      '<div class="card card-pad"><h3>Upcoming events</h3>' + state.data.events.map((row) => '<p><strong>' + esc(row.title) + '</strong><br><small class="muted">' + esc(row.date) + ' · ' + esc(row.time) + '</small></p>').join("") + '</div>' +
      '</div>';
  }

  function profile() {
    if (productionMode) {
      const user = window.MTAuth && window.MTAuth.getUser();
      if (!user || user.status !== "active") {
        return header("My Profile", "Personal information") +
          '<div class="card card-pad" role="alert">An active authenticated account is required to view your profile.</div>';
      }
      return header("My Profile", "Your saved personal and account information") +
        '<div class="card profile-header"><div class="avatar" data-profile-avatar>' +
        esc((String(user.fullName || "").match(/[A-Z]/g) || ["M"]).slice(0,2).join("")) +
        '</div><div class="profile-info"><h2 data-profile-full-name>' + esc(user.fullName || "Name unavailable") + '</h2><p>' +
        esc(roleNames[user.role] || user.role) + '</p><div>' + badge(user.status) + '</div></div></div>' +
        '<div class="card card-pad"><div class="field-grid">' +
        '<label class="field">Full Name<span data-profile-full-name>' + esc(user.fullName || "Name unavailable") + '</span></label>' +
        '<label class="field">Email Address<span>' + esc(user.email || "—") + '</span></label>' +
        '<label class="field">Assigned Role<span>' + esc(roleNames[user.role] || user.role) + '</span></label>' +
        '<label class="field">Department<span>' + esc(user.department || "—") + '</span></label>' +
        '<label class="field">Position<span>' + esc(user.position || "—") + '</span></label>' +
        '<label class="field">Account Status<span>' + badge(user.status) + '</span></label></div>' +
        '<p id="production-profile-name-feedback" class="muted" role="status" aria-live="polite"></p></div>' +
        '<div class="card card-pad"><h2>Personal Details</h2><div id="personal-profile-details">' +
        '<p class="muted" role="status">Loading personal details...</p></div></div>' +
        '<div class="card card-pad"><h2>Change Password</h2><form id="production-password-form" class="grid-2">' +
        '<label class="field">New password<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>' +
        '<label class="field">Confirm new password<input name="confirm_password" type="password" minlength="8" autocomplete="new-password" required></label>' +
        '<div class="sm:col-span-2"><p id="production-password-feedback" role="status" aria-live="polite"></p>' +
        '<button type="submit" class="primary create-action">Update Password</button></div></form></div>';
    }
    if (state.role === "contractor" || state.role === "oic") {
      const contractorProfile = header("My Profile", "Your personal information") +
        '<div class="soft-card profile-header"><div class="avatar">' +
        esc((state.profileName.match(/[A-Z]/g) || ["C"]).slice(0,2).join("")) +
        '</div><div class="profile-info"><h2>' + esc(state.profileName) + '</h2><p>' + esc(roleNames[state.role]) + '</p><div>' + badge("Active") + '</div></div>' +
        '<div style="margin-left:auto"><button class="primary" id="profile-edit">Edit Profile</button></div></div>' +
        '<div class="card card-pad"><div class="field-grid">' +
        '<label class="field">Full Name<span>' + esc(state.profileName) + '</span></label>' +
        '<label class="field">Email Address<span>' + esc(state.profileEmail) + '</span></label>' +
        '<label class="field">Contact Number<span>' + esc(state.profileContact) + '</span></label>' +
        '<label class="field">Birth Date<span>' + esc(state.profileBirth) + '</span></label>' +
        '<label class="field" style="grid-column:1/-1">Home Address<span>' + esc(state.profileAddress) + '</span></label>' +
        '<label class="field">Emergency Contact Name<span>' + esc(state.emergencyName) + '</span></label>' +
        '<label class="field">Emergency Relationship<span>' + esc(state.emergencyRelationship) + '</span></label>' +
        '<label class="field">Emergency Contact Number<span>' + esc(state.emergencyPhone) + '</span></label>' +
        '</div></div>';
      setTimeout(() => {
        if ($("profile-edit")) $("profile-edit").onclick = editProfile;
      });
      return contractorProfile;
    }
    const tabs = ["intern","hr_intern"].includes(state.role)
      ? [["overview","Overview"]]
      : [["overview","Overview"],["requirements","Requirements"],["records","Contracts & Records"],["performance","Performance"]];
    const active = ["intern","hr_intern"].includes(state.role) ? "overview" : state.profileTab;
    const profileHeader = '<div class="soft-card profile-header"><div class="avatar">' +
      esc((state.profileName.match(/[A-Z]/g) || ["M"]).slice(0,2).join("")) +
      '</div><div class="profile-info"><h2>' + esc(state.profileName) + '</h2><p>' + esc(roleNames[state.role]) +
      ' · ' + esc(state.role === "intern" ? "Marketing" : state.role === "hr_intern" ? "HR & Admin" : "Central Operations") +
      '</p><div>' + badge("Active") + ' ' + badge(state.role === "intern" ? "Intern" : state.role === "hr_intern" ? "HR Intern" : "Employee") + '</div></div>' +
      '<div style="margin-left:auto"><button class="primary" id="profile-edit">Edit Profile</button></div></div>';
    const tabBar = '<div class="tabs">' + tabs.map((tab) =>
      '<button class="tab ' + (active === tab[0] ? "active" : "") + '" data-profile-tab="' + tab[0] + '">' + tab[1] + '</button>'
    ).join("") + '</div>';
    let body = "";
    if (active === "overview") {
      body = '<div class="card card-pad"><div class="field-grid">' +
        '<label class="field">Full Name<span>' + esc(state.profileName) + '</span></label>' +
        '<label class="field">Email Address<span>' + esc(state.profileEmail) + '</span></label>' +
        '<label class="field">Contact Number<span>' + esc(state.profileContact) + '</span></label>' +
        '<label class="field">Birth Date<span>' + esc(state.profileBirth) + '</span></label>' +
        '<label class="field" style="grid-column:1/-1">Address<span>' + esc(state.profileAddress) + '</span></label>' +
        '<label class="field">Emergency Contact Name<span>' + esc(state.emergencyName) + '</span></label>' +
        '<label class="field">Relationship<span>' + esc(state.emergencyRelationship) + '</span></label>' +
        '<label class="field">Emergency Contact Number<span>' + esc(state.emergencyPhone) + '</span></label>' +
        '<label class="field">Department<span>' + esc(state.role === "intern" ? "Marketing" : state.role === "hr_intern" ? "HR & Admin" : "Central Operations") + '</span></label>' +
        '<label class="field">Account Status<span>' + badge("Active") + '</span></label>' +
        '</div></div>';
    } else if (active === "requirements") {
      body = state.role === "hr_admin"
        ? '<div class="card card-pad"><p class="muted">No profile-linked requirement records are available in this demo.</p></div>'
        : '<div class="card card-pad"><div class="field-grid">' +
        '<label class="field">Government ID<span>' + badge("Verified") + '</span></label>' +
        '<label class="field">Certificate<span>' + badge("Submitted") + '</span></label>' +
        '<label class="field">NBI Clearance<span>' + badge("Pending") + '</span></label>' +
        '<label class="field">Emergency Contact<span>Maria Reyes · 0917 000 0000</span></label>' +
        '</div></div>';
    } else if (active === "records") {
      const profileContracts = state.role === "hr_admin"
        ? state.data.contracts.filter((row) => row.person === state.profileName)
        : state.data.contracts;
      body = '<div class="card card-pad">' + table(["Record","Type","Status"], profileContracts.map((row) =>
        "<tr><td>" + esc(row.id) + "</td><td>" + esc(row.type) + "</td><td>" + badge(row.status) + "</td></tr>"
      )) + '</div>';
    } else {
      body = '<div class="grid-2"><div class="card card-pad"><h3>Merits</h3><p class="muted">No merits recorded.</p></div><div class="card card-pad"><h3>Demerits</h3><p class="muted">No demerits recorded.</p></div></div>';
    }
    const result = header("Profile", "Personal information and account records") + profileHeader + tabBar + body;
    setTimeout(() => {
      document.querySelectorAll("[data-profile-tab]").forEach((button) => button.onclick = () => {
        state.profileTab = button.dataset.profileTab;
        render();
      });
      if ($("profile-edit")) $("profile-edit").onclick = editProfile;
    });
    return result;
  }

  function editProfile() {
    modal("Edit Profile",
      '<form id="profile-form"><div class="field-grid">' +
      '<label class="field">Full Name<input name="name" value="' + esc(state.profileName) + '" required></label>' +
      '<label class="field">Email Address<input name="email" type="email" value="' + esc(state.profileEmail) + '" required></label>' +
      '<label class="field">Contact Number<input name="contact" value="' + esc(state.profileContact) + '" required></label>' +
      '<label class="field">Birth Date<input name="birth" type="date" value="' + esc(state.profileBirth) + '" required></label>' +
      '<label class="field" style="grid-column:1/-1">Address<textarea name="address" required>' + esc(state.profileAddress) + '</textarea></label>' +
      '<label class="field">Emergency Contact Name<input name="emergencyName" value="' + esc(state.emergencyName) + '" required></label>' +
      '<label class="field">Relationship<input name="emergencyRelationship" value="' + esc(state.emergencyRelationship) + '" required></label>' +
      '<label class="field">Emergency Contact Number<input name="emergencyPhone" value="' + esc(state.emergencyPhone) + '" required></label>' +
      '</div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("profile-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const values = {
        name: String(form.get("name") || ""),
        email: String(form.get("email") || ""),
        contact: String(form.get("contact") || ""),
        birth: String(form.get("birth") || ""),
        address: String(form.get("address") || ""),
        emergencyName: String(form.get("emergencyName") || ""),
        emergencyRelationship: String(form.get("emergencyRelationship") || ""),
        emergencyPhone: String(form.get("emergencyPhone") || "")
      };
      const error = window.MTInternHelpers.validateProfile(values);
      if (error) {
        toast(error);
        return;
      }
      const oldProfileName = state.profileName;
      state.profileName = values.name.trim();
      state.profileEmail = values.email.trim();
      state.profileContact = values.contact.trim();
      state.profileBirth = values.birth;
      state.profileAddress = values.address.trim();
      state.emergencyName = values.emergencyName.trim();
      state.emergencyRelationship = values.emergencyRelationship.trim();
      state.emergencyPhone = values.emergencyPhone.trim();
      if (state.role === "intern" && oldProfileName !== state.profileName) {
        state.data.attendance.forEach((row) => {
          if (row.name === oldProfileName) row.name = state.profileName;
        });
        state.data.ojt.forEach((row) => {
          if (row.name === oldProfileName) row.name = state.profileName;
        });
        internRequests().forEach((row) => {
          if (row.requestedBy === oldProfileName) row.requestedBy = state.profileName;
        });
      }
      saveDemo();
      closeModal();
      toast("Profile updated in demonstration storage.");
      render();
    };
  }

  function requestHub() {
    const filter = state.requestFilter;
    const ownRequests = state.role === "contractor"
      ? contractorRecords().requests
      : state.role === "intern"
      ? internRequests()
      : state.role === "oic"
      ? oicRequests()
      : state.data.requests;
    const filtered = filter === "All" ? ownRequests : ownRequests.filter((row) => row.status === filter);
    const action = state.role === "management" || state.role === "hr_admin" || state.role === "hr_intern"
      ? '<button class="secondary" id="request-history-jump">View History</button>' : '<button class="primary" id="new-request">New Request</button>';
    const tabs = ["All","Submitted","Under Review","Approved","Rejected","Cancelled"];
    setTimeout(() => {
      document.querySelectorAll("[data-request-filter]").forEach((button) => button.onclick = () => {
        state.requestFilter = button.dataset.requestFilter;
        render();
      });
      if ($("new-request")) $("new-request").onclick = newRequest;
      if ($("request-history-jump")) $("request-history-jump").onclick = () => { state.page = "history"; render(); };
      document.querySelectorAll("[data-request-details]").forEach((button) => button.onclick = () => requestDetails(button.dataset.requestDetails));
    });
    return header("Request Hub", "Review and track account requests", action) +
      '<div class="tabs">' + tabs.map((tab) => '<button class="tab ' + (filter === tab ? "active" : "") + '" data-request-filter="' + tab + '">' + tab + '</button>').join("") + '</div>' +
      '<div class="card card-pad">' +
      table(["Request","Submitted by","Category","Status","Action"], filtered.map((row) =>
        '<tr><td class="nowrap">' + esc(row.id) + '</td><td>' + esc(row.requestedBy) + '<small class="muted"><br>' + esc(row.role) + '</small></td><td>' + esc(row.subject) + '</td><td>' + badge(row.status) + '</td><td><button class="action-link" data-request-details="' + esc(row.id) + '">View details</button></td></tr>'
      )) + '</div>';
  }

  function newRequest() {
    modal("New Request",
      '<form id="request-form"><div class="grid-2"><label class="field">Category<select name="subject"><option>Leave of Absence</option><option>Schedule Change</option><option>Overtime</option><option>Asset Request</option></select></label><label class="field">Date<input name="date" type="date" value="2027-01-10"></label><label class="field" style="grid-column:1/-1">Details<textarea name="details" required></textarea></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Submit Request</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("request-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const request = {
        id:state.role === "contractor" ? "REQ-IC-" + Date.now() : "REQ-" + (1100 + state.data.requests.length),
        subject:form.get("subject"),
        requestedBy:state.profileName,
        role:roleNames[state.role],
        status:"Submitted",
        date:form.get("date"),
        details:form.get("details"),
        history:["Submitted"]
      };
      if (state.role === "intern") request.accountId = window.MTDemoAccounts.accountId("intern");
      if (state.role === "oic") request.requesterId = window.MTDemoAccounts.accountId("oic");
      if (state.role === "contractor") {
        request.accountId = window.MTDemoAccounts.accountId("contractor");
        contractorRecords().requests.unshift(request);
      } else {
        state.data.requests.unshift(request);
      }
      saveDemo(); closeModal(); toast("Request submitted in this demo."); render();
    };
  }
  function requestDetails(id) {
    const row = state.role === "contractor"
      ? contractorRecords().requests.find((item) => item.id === id)
      : state.role === "oic"
      ? oicRequests().find((item) => item.id === id)
      : state.role === "intern"
      ? internRequests().find((item) => item.id === id)
      : state.data.requests.find((item) => item.id === id);
    if (!row) return;
    const canReview = ["management","hr_admin","hr_intern"].includes(state.role) &&
      window.MTHRAdminDemoHelpers.canReviewRequest(row.status);
    const canCancel = ["intern","contractor"].includes(state.role) &&
      (state.role === "contractor" ? window.MTContractorHelpers.canCancelRequest(row.status) : window.MTInternHelpers.canCancelRequest(row.status));
    modal("Request " + row.id,
      '<dl class="field-grid"><label class="field">Requested by<span>' + esc(row.requestedBy) + '</span></label><label class="field">Category<span>' + esc(row.subject) + '</span></label><label class="field">Status<span>' + badge(row.status) + '</span></label><label class="field">Submitted<span>' + esc(row.date) + '</span></label></dl>' +
      '<div class="card card-pad" style="margin-top:12px"><strong>Details</strong><p class="muted">' + esc(row.details) + '</p></div>' +
      '<div class="card card-pad" style="margin-top:12px"><strong>History</strong>' + row.history.map((item) => '<p class="muted">' + esc(item) + '</p>').join("") + '</div>' +
      (canReview ? '<div class="modal-actions">' +
        (row.status === "Submitted" ? '<button class="secondary" id="start-request-review">Move to Under Review</button>' : "") +
        '<button class="danger-button" id="reject-request">Reject</button><button class="primary" id="approve-request">Approve</button></div>' :
        canCancel ? '<div class="modal-actions"><button class="danger-button" id="cancel-request">Cancel Request</button></div>' : ""));
    if ($("start-request-review")) $("start-request-review").onclick = () => reviewRequest(row,"Under Review");
    if ($("approve-request")) $("approve-request").onclick = () => reviewRequest(row,"Approved");
    if ($("reject-request")) $("reject-request").onclick = () => reviewRequest(row,"Rejected");
    if ($("cancel-request")) $("cancel-request").onclick = () => {
      if (!window.confirm("Cancel this request?")) return;
      row.status = "Cancelled";
      row.history.push("Cancelled by " + state.profileName);
      saveDemo();
      closeModal();
      toast("Request cancelled.");
      render();
    };
  }
  function reviewRequest(row,status) {
    const allowedTransition = row.status === "Submitted" && ["Under Review","Approved","Rejected"].includes(status) ||
      row.status === "Under Review" && ["Approved","Rejected"].includes(status);
    if (!["management","hr_admin","hr_intern"].includes(state.role) || !allowedTransition) {
      toast("This request can no longer be reviewed.");
      return;
    }
    row.status = status;
    row.history.push(status + " by " + roleNames[state.role]);
    saveDemo(); closeModal(); toast("Request " + status.toLowerCase() + " in this demo."); render();
  }

  function history() {
    const rows = state.role === "contractor"
      ? contractorRecords().requests
      : state.role === "intern"
      ? internRequests()
      : state.role === "oic"
      ? oicRequests()
      : state.data.requests;
    return header(state.role === "contractor" ? "My Request History" : "History", "Request history and outcomes") +
      '<div class="card card-pad">' + table(["Request","Category","Submitted","Outcome"], rows.map((row) =>
        '<tr><td>' + esc(row.id) + '</td><td>' + esc(row.subject) + '</td><td>' + esc(row.date) + '</td><td>' + badge(row.status) + '</td></tr>'
      )) + '</div>';
  }

  function calendar() {
    if (state.role === "hr_admin" || state.role === "management") return hrAdminCalendar();
    setTimeout(() => {
      if ($("add-event")) $("add-event").onclick = addEvent;
    });
    const action = state.role === "oic" ? "" : '<button class="primary" id="add-event">Add Event</button>';
    return header("Event Calendar", "Company schedule", action) +
      '<div class="toolbar"><input type="search" placeholder="Search events"><select><option>All months</option><option>December 2026</option><option>January 2027</option></select></div>' +
      '<div class="grid-3">' + state.data.events.map((row) =>
        '<div class="card card-pad"><div class="flex" style="display:flex;justify-content:space-between"><strong>' + esc(row.title) + '</strong>' + badge(row.type) + '</div><p class="muted">' + esc(row.date) + ' · ' + esc(row.time) + '<br>' + esc(row.location) + '</p></div>'
      ).join("") + '</div>';
  }
  function hrAdminCalendar() {
    const months = Array.from(new Set(state.data.events.map((row) => String(row.date || "").slice(0,7)).filter(Boolean))).sort();
    const query = state.hrAdminCalendarSearch.trim().toLowerCase();
    const events = state.data.events.filter((row) =>
      (state.hrAdminCalendarMonth === "All months" || String(row.date || "").slice(0,7) === state.hrAdminCalendarMonth) &&
      (!query || [row.title,row.type,row.date,row.time,row.location].join(" ").toLowerCase().includes(query))
    );
    setTimeout(() => {
      bindHrAdminSearch("hr-admin-calendar-search", "hrAdminCalendarSearch");
      const month = $("hr-admin-calendar-month");
      if (month) month.onchange = () => { state.hrAdminCalendarMonth = month.value; render(); };
      if ($("add-event")) $("add-event").onclick = addEvent;
      document.querySelectorAll("[data-hr-event-edit]").forEach((button) => {
        button.onclick = () => editHrAdminEvent(button.dataset.hrEventEdit);
      });
    });
    return header("Event Calendar", "Manage company calendar entries", '<button class="primary" id="add-event">Add Event</button>') +
      '<div class="toolbar"><input id="hr-admin-calendar-search" type="search" placeholder="Search events" value="' + esc(state.hrAdminCalendarSearch) + '">' +
      '<select id="hr-admin-calendar-month"><option>All months</option>' + months.map((month) =>
        '<option value="' + esc(month) + '"' + (state.hrAdminCalendarMonth === month ? " selected" : "") + '>' + esc(month) + '</option>'
      ).join("") + '</select></div>' +
      '<div class="grid-3">' + events.map((row) =>
        '<div class="card card-pad"><div class="flex" style="display:flex;justify-content:space-between"><strong>' + esc(row.title) + '</strong>' + badge(row.type) +
        '</div><p class="muted">' + esc(row.date) + ' · ' + esc(row.time) + '<br>' + esc(row.location || "—") + '</p>' +
        '<button class="secondary" data-hr-event-edit="' + esc(row.id) + '">Edit Event</button></div>'
      ).join("") + (events.length ? "" : '<div class="card card-pad muted">No events match these filters.</div>') + '</div>';
  }
  function addEvent() {
    if (state.role === "oic") {
      toast("OIC accounts cannot create or manage company events.");
      return;
    }
    modal("Create Event",
      '<form id="event-form"><div class="grid-2"><label class="field">Title<input name="title" required></label><label class="field">Type<select name="type"><option>Meeting</option><option>Orientation</option><option>Review</option></select></label><label class="field">Date<input name="date" type="date" required value="2027-01-12"></label><label class="field">Time<input name="time" type="time" required value="09:00"></label><label class="field" style="grid-column:1/-1">Location<input name="location"></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Create Event</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("event-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const title = String(form.get("title") || "").trim();
      const date = String(form.get("date") || "");
      const time = String(form.get("time") || "");
      if (!title || !date || !/^\d{2}:\d{2}$/.test(time)) {
        toast("Enter a title, date, and valid event time.");
        return;
      }
      state.data.events.push({ id:"EVT-" + Date.now(), title, type:form.get("type"), date, time, end:date, location:String(form.get("location") || "").trim() });
      saveDemo(); closeModal(); toast("Event created successfully."); render();
    };
  }
  function editHrAdminEvent(id) {
    const row = state.data.events.find((item) => item.id === id);
    if (!row) return;
    modal("Edit Event",
      '<form id="hr-admin-event-form"><div class="grid-2"><label class="field">Title<input name="title" value="' + esc(row.title) + '" required></label>' +
      '<label class="field">Type<select name="type">' + ["Meeting","Orientation","Review"].map((item) =>
        '<option' + (row.type === item ? " selected" : "") + '>' + item + '</option>'
      ).join("") + '</select></label><label class="field">Date<input name="date" type="date" value="' + esc(row.date || "") + '" required></label>' +
      '<label class="field">Time<input name="time" type="time" value="' + esc(row.time || "") + '" required></label>' +
      '<label class="field" style="grid-column:1/-1">Location<input name="location" value="' + esc(row.location || "") + '"></label></div>' +
      '<div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("hr-admin-event-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const title = String(form.get("title") || "").trim();
      const date = String(form.get("date") || "");
      const time = String(form.get("time") || "");
      if (!title || !date || !/^\d{2}:\d{2}$/.test(time)) {
        toast("Enter a title, date, and valid event time.");
        return;
      }
      Object.assign(row, { title, date, time, end:date, type:String(form.get("type") || ""), location:String(form.get("location") || "").trim() });
      saveDemo(); closeModal(); toast("Event updated in this demo."); render();
    };
  }

  function announcements() {
    if (state.role === "hr_admin" || state.role === "management") return hrAdminAnnouncements();
    const visibleAnnouncements = state.role === "intern"
      ? window.MTInternHelpers.visibleAnnouncements(state.data.announcements)
      : state.role === "oic"
      ? state.data.announcements.filter((row) =>
          row.status === "Published" && ["All Personnel","Employees","Interns","Independent Contractors","OIC"].includes(row.audience))
      : state.role === "contractor"
      ? state.data.announcements.filter((row) =>
          row.status === "Published" && ["All Personnel", "Independent Contractors"].includes(row.audience))
      : state.data.announcements;
    setTimeout(() => {
      if ($("create-announcement")) $("create-announcement").onclick = createAnnouncement;
      document.querySelectorAll("[data-intern-announcement-view]").forEach((button) => {
        button.onclick = () => viewInternAnnouncement(button.dataset.internAnnouncementView);
      });
      document.querySelectorAll("[data-ack]").forEach((button) => button.onclick = () => {
        const id = button.dataset.ack;
        if (!state.acknowledgements.includes(id)) state.acknowledgements.push(id);
        saveDemo();
        button.textContent = "Acknowledged";
        button.className = "badge green";
        button.disabled = true;
        toast("Announcement acknowledged.");
      });
    });
    return header(state.role === "contractor" ? "Announcements & Notifications" : "Announcement Hub",
      state.role === "contractor" ? "Updates for your contractor account" : "Company announcements",
      ["management","hr_admin"].includes(state.role) ? '<button class="primary" id="create-announcement">Create Announcement</button>' : "") +
      '<div class="stats"><div class="card stat"><strong>' + visibleAnnouncements.length + '</strong><span>Visible</span></div><div class="card stat"><strong>' + visibleAnnouncements.filter((row) => row.status === "Published").length + '</strong><span>Published</span></div><div class="card stat"><strong>' + visibleAnnouncements.filter((row) => state.acknowledgements.includes(row.id)).length + '</strong><span>Acknowledged</span></div></div>' +
      (state.role === "contractor" ? "" : '<div class="toolbar"><input type="search" placeholder="Search announcements"><select><option>All audiences</option><option>All Personnel</option><option>Interns</option></select><button class="icon-button" title="Refresh">↻</button></div>') +
      '<div class="grid-2">' + visibleAnnouncements.map((row) =>
        '<div class="card card-pad"><div style="display:flex;justify-content:space-between;gap:8px"><div><strong>' + esc(row.title) + '</strong><p class="muted" style="margin:4px 0">' + esc(row.audience) + ' · ' + esc(row.date) + '</p></div><div>' + badge(row.status) + '</div></div>' +
        '<p>' + esc(row.body) + '</p><div style="display:flex;justify-content:flex-end;align-items:center;gap:8px">' + (state.role === "intern"
          ? (state.acknowledgements.includes(row.id) ? '<span class="badge green">Acknowledged</span>' : '<span class="badge">Not Acknowledged</span>') +
            '<button class="secondary" data-intern-announcement-view="' + esc(row.id) + '">View</button>'
          : (row.status === "Published"
            ? (state.acknowledgements.includes(row.id) ? '<button class="badge green" disabled>Acknowledged</button>' : '<button class="primary" data-ack="' + esc(row.id) + '">Acknowledge</button>')
            : "")) + '</div></div>'
      ).join("") + '</div>';
  }
  function viewInternAnnouncement(id) {
    const row = window.MTInternHelpers.findVisibleAnnouncement(state.data.announcements, id);
    if (!row) {
      toast("This announcement is not available.");
      return;
    }
    const acknowledged = state.acknowledgements.includes(row.id);
    modal("Announcement Details",
      '<div class="field-grid"><label class="field">Title<span>' + esc(row.title) + '</span></label>' +
      '<label class="field">Audience<span>' + esc(row.audience) + '</span></label>' +
      '<label class="field">Publication Date<span>' + esc(row.date) + '</span></label>' +
      '<label class="field">Status<span>' + badge(row.status) + '</span></label>' +
      '<label class="field" style="grid-column:1/-1">Content<span>' + esc(row.body) + '</span></label></div>' +
      '<div class="modal-actions"><button type="button" class="secondary" data-close-modal>Close</button>' +
      (acknowledged
        ? '<span class="badge green">Acknowledged</span>'
        : '<button type="button" class="primary" data-intern-announcement-ack="' + esc(row.id) + '">Acknowledge</button>') +
      '</div>');
    const acknowledgeButton = document.querySelector("[data-intern-announcement-ack]");
    if (acknowledgeButton) acknowledgeButton.onclick = () => {
      const currentRow = window.MTInternHelpers.findVisibleAnnouncement(state.data.announcements, id);
      if (!currentRow) {
        closeModal();
        toast("This announcement is not available.");
        return;
      }
      if (!window.MTInternHelpers.canAcknowledgeAnnouncement(state.data.announcements, id, state.acknowledgements)) {
        viewInternAnnouncement(id);
        return;
      }
      state.acknowledgements.push(id);
      saveDemo();
      render();
      viewInternAnnouncement(id);
      toast("Announcement acknowledged.");
    };
  }
  function hrAdminAnnouncements() {
    const query = state.hrAdminAnnouncementSearch.trim().toLowerCase();
    const audience = state.hrAdminAnnouncementAudience;
    const status = state.hrAdminAnnouncementStatus;
    const rows = state.data.announcements.filter((row) =>
      (audience === "All audiences" || row.audience === audience) &&
      (status === "All statuses" || row.status === status) &&
      (!query || [row.title,row.body,row.audience,row.status].join(" ").toLowerCase().includes(query)));
    const audiences = ["All audiences"].concat(Array.from(new Set(state.data.announcements.map((row) => row.audience))));
    const statuses = ["All statuses"].concat(Array.from(new Set(state.data.announcements.map((row) => row.status))));
    setTimeout(() => {
      bindHrAdminSearch("hr-admin-announcement-search", "hrAdminAnnouncementSearch");
      const audienceFilter = $("hr-admin-announcement-audience");
      if (audienceFilter) audienceFilter.onchange = () => { state.hrAdminAnnouncementAudience = audienceFilter.value; render(); };
      const statusFilter = $("hr-admin-announcement-status");
      if (statusFilter) statusFilter.onchange = () => { state.hrAdminAnnouncementStatus = statusFilter.value; render(); };
      if ($("create-announcement")) $("create-announcement").onclick = createAnnouncement;
      document.querySelectorAll("[data-hr-announcement-edit]").forEach((button) => {
        button.onclick = () => editHrAdminAnnouncement(button.dataset.hrAnnouncementEdit);
      });
      document.querySelectorAll("[data-ack]").forEach((button) => button.onclick = () => {
        if (!state.acknowledgements.includes(button.dataset.ack)) state.acknowledgements.push(button.dataset.ack);
        saveDemo();
        render();
        toast("Announcement acknowledged.");
      });
    });
    return header("Announcements & Notifications", "Manage announcements and review acknowledgement status",
      '<button class="primary" id="create-announcement">Create Announcement</button>') +
      '<div class="toolbar"><input id="hr-admin-announcement-search" type="search" placeholder="Search announcements" value="' + esc(state.hrAdminAnnouncementSearch) + '">' +
      '<select id="hr-admin-announcement-audience">' + audiences.map((item) =>
        '<option' + (item === audience ? " selected" : "") + '>' + esc(item) + '</option>'
      ).join("") + '</select><select id="hr-admin-announcement-status">' + statuses.map((item) =>
        '<option' + (item === status ? " selected" : "") + '>' + esc(item) + '</option>'
      ).join("") + '</select></div>' +
      '<div class="stats"><div class="card stat"><strong>' + rows.length + '</strong><span>Visible records</span></div>' +
      '<div class="card stat"><strong>' + rows.filter((row) => row.status === "Published").length + '</strong><span>Published</span></div></div>' +
      '<div class="grid-2">' + rows.map((row) =>
        '<div class="card card-pad"><div style="display:flex;justify-content:space-between;gap:8px"><div><strong>' + esc(row.title) +
        '</strong><p class="muted" style="margin:4px 0">' + esc(row.audience) + ' · ' + esc(row.date) + '</p></div>' + badge(row.status) +
        '</div><p>' + esc(row.body) + '</p><div style="display:flex;justify-content:space-between;gap:8px"><button class="secondary" data-hr-announcement-edit="' +
        esc(row.id) + '">Edit</button>' + (row.status === "Published" ?
          (state.acknowledgements.includes(row.id) ? '<span class="badge green">Acknowledged</span>' :
            '<button class="primary" data-ack="' + esc(row.id) + '">Acknowledge</button>') : "") + '</div></div>'
      ).join("") + (rows.length ? "" : '<div class="card card-pad muted">No announcements match these filters.</div>') + '</div>';
  }
  function createAnnouncement() {
    if (state.role === "oic") {
      toast("OIC accounts cannot create or manage announcements.");
      return;
    }
    modal("Create Announcement",
      '<form id="announcement-form"><div class="grid-2"><label class="field">Title<input name="title" required></label><label class="field">Audience<select name="audience"><option>All Personnel</option><option>Employees</option><option>Interns</option><option>Independent Contractors</option></select></label><label class="field">Status<select name="status"><option>Published</option><option>Draft</option></select></label><label class="field" style="grid-column:1/-1">Body<textarea name="body" required></textarea></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Create Announcement</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("announcement-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const title = String(form.get("title") || "").trim();
      const body = String(form.get("body") || "").trim();
      if (!title || !body) {
        toast("Enter an announcement title and message.");
        return;
      }
      state.data.announcements.unshift({ id:"ANN-" + Date.now(), title, body, audience:form.get("audience"), status:form.get("status"), date:new Date().toISOString().slice(0,10) });
      saveDemo(); closeModal(); toast(form.get("status") === "Draft" ? "Announcement saved as a draft." : "Announcement published in this demo."); render();
    };
  }
  function editHrAdminAnnouncement(id) {
    const row = state.data.announcements.find((item) => item.id === id);
    if (!row) return;
    const audiences = ["All Personnel","Employees","Interns","Independent Contractors"];
    modal("Edit Announcement",
      '<form id="hr-admin-announcement-form"><div class="grid-2"><label class="field">Title<input name="title" value="' + esc(row.title) + '" required></label>' +
      '<label class="field">Audience<select name="audience">' + audiences.map((item) =>
        '<option' + (row.audience === item ? " selected" : "") + '>' + item + '</option>'
      ).join("") + '</select></label><label class="field">Status<select name="status">' + ["Draft","Published"].map((item) =>
        '<option' + (row.status === item ? " selected" : "") + '>' + item + '</option>'
      ).join("") + '</select></label><label class="field" style="grid-column:1/-1">Body<textarea name="body" required>' + esc(row.body) +
      '</textarea></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button>' +
      '<button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("hr-admin-announcement-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const title = String(form.get("title") || "").trim();
      const body = String(form.get("body") || "").trim();
      const nextAudience = String(form.get("audience") || "");
      const nextStatus = String(form.get("status") || "");
      if (!title || !body || !audiences.includes(nextAudience) || !["Draft","Published"].includes(nextStatus)) {
        toast("Enter valid announcement details.");
        return;
      }
      Object.assign(row, { title, body, audience:nextAudience, status:nextStatus });
      saveDemo(); closeModal(); toast("Announcement updated in this demo."); render();
    };
  }

  function internDocuments() {
    setTimeout(() => {
      document.querySelectorAll("[data-requirement-upload]").forEach((input) => {
        input.onchange = () => {
          const row = state.data.requirements.find((item) => item.id === input.dataset.requirementUpload);
          if (!row || !input.files || !input.files[0]) return;
          row.status = "Submitted";
          row.fileName = input.files[0].name;
          saveDemo();
          toast(row.title + " submitted.");
          render();
        };
      });
      document.querySelectorAll("[data-requirement-view]").forEach((button) => {
        button.onclick = () => {
          const row = state.data.requirements.find((item) => item.id === button.dataset.requirementView);
          toast(row && row.fileName ? row.fileName + " is saved in this demo record." : "No uploaded file.");
        };
      });
    });
    return header("My Requirements & Documents", "Your own onboarding and OJT requirements") +
      '<div class="card card-pad">' + table(["Requirement","Status","Uploaded File","Action"], state.data.requirements.map((row) =>
        '<tr><td>' + esc(row.title) + '</td><td>' + badge(row.status) + '</td><td>' + esc(row.fileName || "No file") + '</td><td>' +
        '<button class="secondary" data-requirement-view="' + esc(row.id) + '">View</button> ' +
        '<label class="secondary" style="display:inline-block;padding:9px 12px">Upload<input type="file" data-requirement-upload="' + esc(row.id) + '" style="display:none"></label></td></tr>'
      )) + '</div>';
  }

  function hrInternDocuments() {
    const records = hrInternRecords();
    setTimeout(() => {
      if ($("hr-intern-upload-document")) $("hr-intern-upload-document").onclick = uploadHrInternDocument;
      document.querySelectorAll("[data-hr-intern-requirement-upload]").forEach((input) => {
        input.onchange = () => {
          const row = records.requirements.find((item) => item.id === input.dataset.hrInternRequirementUpload);
          if (!row || !input.files || !input.files[0]) return;
          row.status = "Submitted";
          row.fileName = input.files[0].name;
          saveDemo();
          toast(row.title + " submitted.");
          render();
        };
      });
      document.querySelectorAll("[data-hr-intern-document-view]").forEach((button) => {
        button.onclick = () => {
          const row = records.documents.find((item) => item.id === button.dataset.hrInternDocumentView);
          toast(row && row.fileName ? row.fileName + " is saved in this demo record." : "No file has been uploaded.");
        };
      });
    });
    const requirements = table(["Requirement","Status","Uploaded File","Action"], records.requirements.map((row) =>
      '<tr><td>' + esc(row.title) + '</td><td>' + badge(row.status) + '</td><td>' + esc(row.fileName || "No file") + '</td><td>' +
      '<label class="secondary" style="display:inline-block;padding:9px 12px">Upload<input type="file" data-hr-intern-requirement-upload="' + esc(row.id) + '" style="display:none"></label></td></tr>'
    ));
    const documents = table(["Document","Status","Uploaded File","Action"], records.documents.map((row) =>
      '<tr><td>' + esc(row.title) + '</td><td>' + badge(row.status) + '</td><td>' + esc(row.fileName) + '</td><td>' +
      '<button class="secondary" data-hr-intern-document-view="' + esc(row.id) + '">View</button></td></tr>'
    ));
    return header("My Requirements & Documents", "Your assigned requirements and personal uploads",
      '<button class="primary" id="hr-intern-upload-document">Upload Document</button>') +
      '<h3>Assigned Requirements</h3><div class="card card-pad">' + requirements + '</div>' +
      '<h3 style="margin-top:18px">My Documents</h3><div class="card card-pad">' + documents + '</div>';
  }
  function uploadHrInternDocument() {
    modal("Upload Personal Document",
      '<form id="hr-intern-document-form"><div class="grid-2"><label class="field">Document name<input name="title" required></label>' +
      '<label class="field">File<input name="file" type="file" required></label></div>' +
      '<div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Upload</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("hr-intern-document-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const file = form.get("file");
      if (!file || !file.name) {
        toast("Choose a file to upload.");
        return;
      }
      const accountId = window.MTDemoAccounts.accountId("hr_intern");
      hrInternRecords().documents.unshift({
        id:"HRINT-DOC-" + Date.now(),
        accountId,
        title:String(form.get("title") || "").trim(),
        fileName:file.name,
        status:"Submitted"
      });
      saveDemo();
      closeModal();
      toast("Document uploaded in this demo.");
      render();
    };
  }

  function contractorDocuments() {
    const records = contractorRecords();
    setTimeout(() => {
      document.querySelectorAll("[data-contractor-upload]").forEach((input) => {
        input.onchange = () => {
          const row = records.documents.find((item) => item.id === input.dataset.contractorUpload);
          if (!row || !input.files || !input.files[0]) return;
          row.fileName = input.files[0].name;
          row.status = "Submitted";
          saveDemo();
          toast(row.title + " uploaded in this demo.");
          render();
        };
      });
      document.querySelectorAll("[data-contractor-view]").forEach((button) => {
        button.onclick = () => {
          const row = records.documents.find((item) => item.id === button.dataset.contractorView);
          toast(row && row.fileName ? row.fileName + " is saved in this demo record." : "No file has been uploaded.");
        };
      });
    });
    return header("My Documents", "Your contractor agreement and personal document records") +
      '<p class="muted">Demo uploads save the filename and status in this browser; file contents are not uploaded.</p>' +
      '<div class="card card-pad">' + table(["Document","Status","Uploaded File","Action"], records.documents.map((row) =>
        '<tr><td>' + esc(row.title) + '</td><td>' + badge(row.status) + '</td><td>' + esc(row.fileName || "No file") + '</td><td>' +
        '<button class="secondary" data-contractor-view="' + esc(row.id) + '">View</button> ' +
        '<label class="secondary" style="display:inline-block;padding:9px 12px">Upload<input type="file" data-contractor-upload="' + esc(row.id) + '" style="display:none"></label></td></tr>'
      )) + '</div>';
  }

  function documents() {
    if (state.role === "hr_intern") return hrInternDocuments();
    if (state.role === "hr_admin") return hrAdminDocuments();
    if (state.role === "management") return hrAdminDocuments();
    if (state.role === "contractor") return contractorDocuments();
    if (state.role === "intern") return internDocuments();
    const tabs = ["Contracts","Certificates","Generate Documents","Templates"];
    setTimeout(() => {
      document.querySelectorAll("[data-doc-tab]").forEach((button) => button.onclick = () => { state.docTab = button.dataset.docTab; render(); });
      document.querySelectorAll("[data-create-contract]").forEach((button) => button.onclick = createContract);
      document.querySelectorAll("[data-create-certificate]").forEach((button) => button.onclick = createCertificate);
    });
    let body = "";
    if (state.docTab === "Contracts") {
      body = '<div class="toolbar"><input type="search" placeholder="Search contracts"><select><option>All statuses</option><option>Active</option><option>Pending Signature</option></select><button class="primary" data-create-contract>Create Contract</button></div>' +
        table(["Contract","Person","Type","Status","Dates","Action"], state.data.contracts.map((row) =>
          '<tr><td>' + esc(row.id) + '</td><td>' + esc(row.person) + '</td><td>' + esc(row.type) + '</td><td>' + badge(row.status) + '</td><td>' + esc(row.start) + ' – ' + esc(row.end) + '</td><td><button class="action-link" data-contract-view="' + esc(row.id) + '">View</button></td></tr>'
        ));
    } else if (state.docTab === "Certificates") {
      body = '<div class="toolbar"><input type="search" placeholder="Search certificates"><select><option>All types</option><option>COC</option><option>COE</option></select><button class="primary" data-create-certificate>Generate Certificate</button></div>' +
        table(["Certificate","Person","Type","Status","Action"], state.data.certificates.map((row) =>
          '<tr><td>' + esc(row.id) + '</td><td>' + esc(row.person) + '</td><td>' + esc(row.type) + '</td><td>' + badge(row.status) + '</td><td><button class="action-link" data-certificate-view="' + esc(row.id) + '">View</button></td></tr>'
        ));
    } else if (state.docTab === "Generate Documents") {
      body = '<div class="grid-3">' +
        '<div class="card card-pad"><strong>Generate Contract</strong><p class="muted">Create an employment or internship contract.</p><button class="secondary" data-create-contract>Open Generator</button></div>' +
        '<div class="card card-pad"><strong>Certificate</strong><p class="muted">Generate COC or COE documentation.</p><button class="secondary" data-create-certificate>Open Generator</button></div>' +
        '<div class="card card-pad"><strong>Infraction / NTE</strong><p class="muted">Create a notice or warning document.</p><button class="secondary" id="nte-demo">Open Generator</button></div>' +
        '</div>';
    } else {
      body = '<div class="card card-pad">' + table(["Template","Format","Action"], [
        '<tr><td>COC Internship Template</td><td>DOCX</td><td><button class="secondary" data-template="COC Internship Template">Download</button></td></tr>',
        '<tr><td>Requisition Form</td><td>DOCX</td><td><button class="secondary" data-template="Requisition Form">Download</button></td></tr>',
        '<tr><td>Accountability Form</td><td>DOCX</td><td><button class="secondary" data-template="Accountability Form">Download</button></td></tr>',
        '<tr><td>Contract Template</td><td>DOCX</td><td><button class="secondary" data-template="Contract Template">Download</button></td></tr>'
      ]) + '</div>';
    }
    setTimeout(() => {
      document.querySelectorAll("[data-template]").forEach((button) => button.onclick = () => toast(button.dataset.template + " download simulated."));
      if ($("nte-demo")) $("nte-demo").onclick = () => toast("NTE demo generator opened.");
    });
    return header("Contracts & Certificates", "Unified document management") +
      '<div class="tabs">' + tabs.map((tab) => '<button class="tab ' + (state.docTab === tab ? "active" : "") + '" data-doc-tab="' + tab + '">' + tab + '</button>').join("") + '</div>' +
      '<div class="card card-pad">' + body + '</div>';
  }
  function hrAdminDocuments() {
    const tabs = ["Contracts","Certificates","Generate Documents","Templates"];
    if (!tabs.includes(state.docTab)) state.docTab = "Contracts";
    const query = state.hrAdminDocumentSearch.trim().toLowerCase();
    const status = state.hrAdminDocumentStatus;
    setTimeout(() => {
      document.querySelectorAll("[data-doc-tab]").forEach((button) => {
        button.onclick = () => {
          state.docTab = button.dataset.docTab;
          state.hrAdminDocumentSearch = "";
          state.hrAdminDocumentStatus = "All statuses";
          render();
        };
      });
      bindHrAdminSearch("hr-admin-document-search", "hrAdminDocumentSearch");
      const filter = $("hr-admin-document-status");
      if (filter) filter.onchange = () => { state.hrAdminDocumentStatus = filter.value; render(); };
      document.querySelectorAll("[data-hr-contract-view]").forEach((button) => {
        button.onclick = () => viewHrAdminContract(button.dataset.hrContractView);
      });
      document.querySelectorAll("[data-hr-certificate-view]").forEach((button) => {
        button.onclick = () => viewHrAdminCertificate(button.dataset.hrCertificateView);
      });
      if ($("hr-admin-create-contract")) $("hr-admin-create-contract").onclick = createContract;
      if ($("hr-admin-create-certificate")) $("hr-admin-create-certificate").onclick = createCertificate;
      document.querySelectorAll("[data-template]").forEach((button) => button.onclick = () => toast(button.dataset.template + " download simulated."));
      if ($("nte-demo")) $("nte-demo").onclick = () => toast("NTE demo generator opened.");
    });
    const searchToolbar = (statuses) => '<div class="toolbar"><input id="hr-admin-document-search" type="search" placeholder="Search records" value="' +
      esc(state.hrAdminDocumentSearch) + '"><select id="hr-admin-document-status">' +
      ["All statuses"].concat(Array.from(new Set(statuses))).map((item) =>
        '<option' + (item === status ? " selected" : "") + '>' + esc(item) + '</option>'
      ).join("") + '</select></div>';
    let body;
    if (state.docTab === "Contracts") {
      const rows = state.data.contracts.filter((row) =>
        (status === "All statuses" || row.status === status) &&
        (!query || [row.id,row.person,row.type,row.status].join(" ").toLowerCase().includes(query)));
      body = searchToolbar(state.data.contracts.map((row) => row.status)) +
        '<div class="toolbar"><button class="primary" id="hr-admin-create-contract">Create Contract</button></div>' +
        table(["Contract","Person","Type","Status","Dates","Action"], rows.map((row) =>
          '<tr><td>' + esc(row.id) + '</td><td>' + esc(row.person) + '</td><td>' + esc(row.type) + '</td><td>' + badge(row.status) +
          '</td><td>' + esc(row.start) + ' – ' + esc(row.end) + '</td><td><button class="action-link" data-hr-contract-view="' + esc(row.id) + '">View / Manage</button></td></tr>'
        ));
    } else if (state.docTab === "Certificates") {
      const rows = state.data.certificates.filter((row) =>
        (status === "All statuses" || row.status === status) &&
        (!query || [row.id,row.person,row.type,row.number,row.status].join(" ").toLowerCase().includes(query)));
      body = searchToolbar(state.data.certificates.map((row) => row.status)) +
        '<div class="toolbar"><button class="primary" id="hr-admin-create-certificate">Generate Certificate</button></div>' +
        table(["Certificate","Person","Type","Number","Status","Action"], rows.map((row) =>
          '<tr><td>' + esc(row.id) + '</td><td>' + esc(row.person) + '</td><td>' + esc(row.type) + '</td><td>' + esc(row.number || "—") +
          '</td><td>' + badge(row.status) + '</td><td><button class="action-link" data-hr-certificate-view="' + esc(row.id) + '">View / Manage</button></td></tr>'
        ));
    } else if (state.docTab === "Generate Documents") {
      body = '<div class="grid-3"><div class="card card-pad"><strong>Generate Contract</strong><p class="muted">Create a local contract record.</p><button class="secondary" id="hr-admin-create-contract">Open Generator</button></div>' +
        '<div class="card card-pad"><strong>Certificate</strong><p class="muted">Create a COC or COE record.</p><button class="secondary" id="hr-admin-create-certificate">Open Generator</button></div>' +
        '<div class="card card-pad"><strong>Infraction / NTE</strong><p class="muted">Open the existing demonstration generator.</p><button class="secondary" id="nte-demo">Open Generator</button></div></div>';
    } else {
      body = '<div class="card card-pad">' + table(["Template","Format","Action"], [
        '<tr><td>COC Internship Template</td><td>DOCX</td><td><button class="secondary" data-template="COC Internship Template">Download</button></td></tr>',
        '<tr><td>Requisition Form</td><td>DOCX</td><td><button class="secondary" data-template="Requisition Form">Download</button></td></tr>',
        '<tr><td>Accountability Form</td><td>DOCX</td><td><button class="secondary" data-template="Accountability Form">Download</button></td></tr>',
        '<tr><td>Contract Template</td><td>DOCX</td><td><button class="secondary" data-template="Contract Template">Download</button></td></tr>'
      ]) + '</div>';
    }
    return header("Contracts & Certificates", "Manage personnel contracts and COC / COE records") +
      '<div class="tabs">' + tabs.map((tab) => '<button class="tab ' + (state.docTab === tab ? "active" : "") +
        '" data-doc-tab="' + esc(tab) + '">' + esc(tab) + '</button>').join("") + '</div>' +
      '<div class="card card-pad">' + body + '</div>';
  }
  function viewHrAdminContract(id) {
    const row = state.data.contracts.find((item) => item.id === id);
    if (!row) return;
    modal("Contract Details",
      '<div class="field-grid"><label class="field">Contract<span>' + esc(row.id) + '</span></label>' +
      '<label class="field">Person<span>' + esc(row.person) + '</span></label><label class="field">Type<span>' + esc(row.type) + '</span></label>' +
      '<label class="field">Status<span>' + badge(row.status) + '</span></label><label class="field">Start<span>' + esc(row.start) + '</span></label>' +
      '<label class="field">End<span>' + esc(row.end) + '</span></label></div>' +
      '<div class="modal-actions"><button class="secondary" data-close-modal>Close</button><button class="primary" id="hr-admin-contract-edit">Edit Contract</button></div>');
    $("hr-admin-contract-edit").onclick = () => editHrAdminContract(id);
  }
  function editHrAdminContract(id) {
    const row = state.data.contracts.find((item) => item.id === id);
    if (!row) return;
    const statuses = ["Draft","Pending Signature","Active","Expired","Terminated"];
    modal("Edit Contract",
      '<form id="hr-admin-contract-form"><div class="grid-2"><label class="field">Person<span>' + esc(row.person) + '</span></label>' +
      '<label class="field">Contract Type<select name="type">' + ["Employment","Internship","Independent Contractor"].map((item) =>
        '<option' + (row.type === item ? " selected" : "") + '>' + item + '</option>'
      ).join("") + '</select></label><label class="field">Status<select name="status">' + statuses.map((item) =>
        '<option' + (row.status === item ? " selected" : "") + '>' + item + '</option>'
      ).join("") + '</select></label><label class="field">Start Date<input name="start" type="date" value="' + esc(row.start || "") + '" required></label>' +
      '<label class="field">End Date<input name="end" type="date" value="' + esc(row.end || "") + '" required></label></div>' +
      '<div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("hr-admin-contract-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const start = String(form.get("start") || "");
      const end = String(form.get("end") || "");
      if (!start || !end || start > end) {
        toast("Enter valid contract dates with the end date on or after the start date.");
        return;
      }
      row.type = String(form.get("type") || "");
      row.status = String(form.get("status") || "");
      row.start = start;
      row.end = end;
      saveDemo(); closeModal(); toast("Contract updated in this demo."); render();
    };
  }
  function viewHrAdminCertificate(id) {
    const row = state.data.certificates.find((item) => item.id === id);
    if (!row) return;
    modal("Certificate Details",
      '<div class="field-grid"><label class="field">Certificate<span>' + esc(row.id) + '</span></label>' +
      '<label class="field">Person<span>' + esc(row.person) + '</span></label><label class="field">Type<span>' + esc(row.type) + '</span></label>' +
      '<label class="field">Number<span>' + esc(row.number || "—") + '</span></label><label class="field">Status<span>' + badge(row.status) + '</span></label></div>' +
      '<div class="modal-actions"><button class="secondary" data-close-modal>Close</button><button class="primary" id="hr-admin-certificate-edit">Edit Certificate</button></div>');
    $("hr-admin-certificate-edit").onclick = () => editHrAdminCertificate(id);
  }
  function editHrAdminCertificate(id) {
    const row = state.data.certificates.find((item) => item.id === id);
    if (!row) return;
    modal("Edit Certificate",
      '<form id="hr-admin-certificate-form"><div class="grid-2"><label class="field">Person<span>' + esc(row.person) + '</span></label>' +
      '<label class="field">Type<span>' + esc(row.type) + '</span></label><label class="field">Status<select name="status">' +
      window.MTHRAdminDemoHelpers.certificateStatuses.map((item) => '<option' + (row.status === item ? " selected" : "") + '>' + item + '</option>').join("") +
      '</select></label><label class="field">Certificate Number<input name="number" value="' + esc(row.number || "") + '"' +
      (row.status === "Issued" ? " required" : "") + '></label></div>' +
      '<div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    const formElement = $("hr-admin-certificate-form");
    const statusInput = formElement.elements.status;
    const numberInput = formElement.elements.number;
    const updateNumberRequirement = () => { numberInput.required = statusInput.value === "Issued"; };
    statusInput.onchange = updateNumberRequirement;
    $("hr-admin-certificate-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const nextStatus = String(form.get("status") || "");
      const number = String(form.get("number") || "").trim();
      const error = window.MTHRAdminDemoHelpers.certificateUpdateError(row.status, nextStatus, number);
      if (error) {
        toast(error);
        return;
      }
      row.status = nextStatus;
      row.number = number;
      saveDemo(); closeModal(); toast("Certificate updated in this demo."); render();
    };
  }
  function createContract() {
    modal("Create Contract",
      '<form id="contract-form"><div class="grid-2"><label class="field">Personnel<select name="person">' + state.data.employees.map((row) => '<option>' + esc(row.name) + '</option>').join("") + '</select></label><label class="field">Contract Type<select name="type"><option>Employment</option><option>Internship</option><option>Independent Contractor</option></select></label><label class="field">Start Date<input name="start" type="date" value="2027-01-01"></label><label class="field">End Date<input name="end" type="date" value="2027-12-31"></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Create Contract</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("contract-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const person = String(form.get("person") || "");
      const start = String(form.get("start") || "");
      const end = String(form.get("end") || "");
      if (!state.data.employees.some((row) => row.name === person) || !start || !end || start > end) {
        toast("Choose a personnel record and valid contract dates.");
        return;
      }
      state.data.contracts.unshift({
        id:"CON-" + Date.now(), person, type:String(form.get("type") || ""),
        status:"Draft", start, end
      });
      saveDemo(); closeModal(); toast("Contract created in this demo."); render();
    };
  }
  function createCertificate() {
    modal("Generate Certificate",
      '<form id="certificate-form"><div class="grid-2"><label class="field">Personnel<select name="person">' + state.data.employees.map((row) => '<option>' + esc(row.name) + '</option>').join("") + '</select></label><label class="field">Certificate Type<select name="type"><option>COC</option><option>COE</option></select></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Generate</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("certificate-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const person = String(form.get("person") || "");
      const type = String(form.get("type") || "");
      if (!state.data.employees.some((row) => row.name === person) || !["COC","COE"].includes(type)) {
        toast("Choose a personnel record and a valid certificate type.");
        return;
      }
      state.data.certificates.unshift({
        id:type + "-" + Date.now(), person, type, status:"Pending", number:""
      });
      saveDemo(); closeModal(); toast("Certificate generated in this demo."); render();
    };
  }

  function oicAssignedPersonnelPage() {
    const assigned = getOicAssignedPersonnel();
    const query = state.oicPersonnelSearch.trim().toLowerCase();
    const matches = (person, value) =>
      !value || [person.name,person.role,person.department,person.position,person.email].join(" ").toLowerCase().includes(value);
    const visibleCount = assigned.filter((person) => matches(person, query)).length;
    const rows = assigned.map((person) => {
      const searchText = [person.name,person.role,person.department,person.position,person.email].join(" ").toLowerCase();
      return '<tr data-oic-personnel-row data-oic-search="' + esc(searchText) + '"' +
        (matches(person, query) ? "" : " hidden") +
        '><td>' + esc(person.name) + '</td><td>' + esc(person.role) + '</td><td>' + esc(person.position) +
        '</td><td>' + esc(person.department) + '</td><td>' + badge(person.status) +
        '</td><td><button class="secondary" data-oic-personnel-detail="' + esc(person.id) + '">View Details</button></td></tr>';
    });
    setTimeout(() => {
      const search = $("oic-personnel-search");
      if (search) search.oninput = () => {
        state.oicPersonnelSearch = search.value;
        const value = search.value.trim().toLowerCase();
        let visible = 0;
        document.querySelectorAll("[data-oic-personnel-row]").forEach((row) => {
          row.hidden = !row.dataset.oicSearch.includes(value);
          if (!row.hidden) visible += 1;
        });
        const empty = $("oic-personnel-no-results");
        if (empty) empty.hidden = visible > 0;
      };
      document.querySelectorAll("[data-oic-personnel-detail]").forEach((button) => {
        button.onclick = () => viewOicPersonnel(button.dataset.oicPersonnelDetail);
      });
    });
    return header("Assigned Personnel", "Active interns and independent contractors assigned to you") +
      '<div class="card card-pad"><div class="toolbar"><input id="oic-personnel-search" type="search" placeholder="Search assigned personnel" value="' +
      esc(state.oicPersonnelSearch) + '"></div>' +
      '<div class="table-wrap"><table id="oic-personnel-table"><thead><tr>' +
      ["Name","Role","Position","Department","Status","Action"].map((item) => '<th>' + item + '</th>').join("") +
      '</tr></thead><tbody>' + rows.join("") +
      '<tr id="oic-personnel-no-results"' + (visibleCount ? " hidden" : "") +
      '><td colspan="6" class="muted" style="text-align:center;padding:30px">No assigned personnel match this search.</td></tr>' +
      '</tbody></table></div></div>';
  }
  function viewOicPersonnel(id) {
    const person = getOicAssignedPersonnel().find((row) => row.id === id);
    if (!person) {
      toast("This personnel record is not assigned to your OIC account.");
      return;
    }
    modal("Assigned Personnel Details",
      '<div class="field-grid"><label class="field">Full Name<span>' + esc(person.name) + '</span></label>' +
      '<label class="field">Role<span>' + esc(person.role) + '</span></label>' +
      '<label class="field">Position<span>' + esc(person.position) + '</span></label>' +
      '<label class="field">Department<span>' + esc(person.department) + '</span></label>' +
      '<label class="field">Email<span>' + esc(person.email) + '</span></label>' +
      '<label class="field">Status<span>' + badge(person.status) + '</span></label></div>');
  }
  function oicOjt() {
    const people = getOicAssignedPersonnel();
    const records = oicAssignedRecords(state.data.ojt, "name");
    const query = state.oicOjtSearch.trim().toLowerCase();
    const rows = records.filter((row) =>
      (state.oicOjtStatus === "All statuses" || row.status === state.oicOjtStatus) &&
      (!query || [row.id,row.internId,row.name,row.school,row.course,row.status].join(" ").toLowerCase().includes(query)));
    const statuses = ["All statuses"].concat(Array.from(new Set(records.map((row) => row.status))));
    setTimeout(() => {
      const search = $("oic-ojt-search");
      if (search) search.oninput = () => { state.oicOjtSearch = search.value; render(); };
      const status = $("oic-ojt-status");
      if (status) status.onchange = () => { state.oicOjtStatus = status.value; render(); };
      document.querySelectorAll("[data-oic-ojt-detail]").forEach((button) => {
        button.onclick = () => viewOicOjt(button.dataset.oicOjtDetail);
      });
    });
    return header("OJT Information", "Progress for assigned interns only") +
      '<div class="card card-pad"><div class="toolbar"><input id="oic-ojt-search" type="search" placeholder="Search assigned OJT records" value="' +
      esc(state.oicOjtSearch) + '"><select id="oic-ojt-status">' + statuses.map((status) =>
        '<option' + (status === state.oicOjtStatus ? " selected" : "") + '>' + esc(status) + '</option>'
      ).join("") + '</select></div>' +
      table(["Intern","School","Course","Rendered / Required","Progress","Status","Action"], rows.map((row) => {
        const required = Number(row.required);
        const rendered = Number(row.rendered);
        const progress = Number.isFinite(required) && required > 0 && Number.isFinite(rendered)
          ? Math.min(Math.round(rendered / required * 100), 100)
          : 0;
        return '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.school) + '</td><td>' + esc(row.course) +
          '</td><td>' + esc(row.rendered) + ' / ' + esc(row.required) + '</td><td>' + progress + '%</td><td>' + badge(row.status) +
          '</td><td><button class="secondary" data-oic-ojt-detail="' + esc(row.id) + '">View Details</button></td></tr>';
      })) + '</div>';
  }
  function viewOicOjt(id) {
    const row = oicAssignedRecords(state.data.ojt, "name").find((item) => item.id === id);
    if (!row) {
      toast("This OJT record is not linked to personnel assigned to your OIC account.");
      return;
    }
    const required = Number(row.required);
    const rendered = Number(row.rendered);
    const progress = Number.isFinite(required) && required > 0 && Number.isFinite(rendered)
      ? Math.min(Math.round(rendered / required * 100), 100)
      : 0;
    modal("Assigned OJT Progress",
      '<div class="field-grid"><label class="field">Intern<span>' + esc(row.name) + '</span></label>' +
      '<label class="field">Intern ID<span>' + esc(row.internId) + '</span></label>' +
      '<label class="field">School<span>' + esc(row.school) + '</span></label>' +
      '<label class="field">Course<span>' + esc(row.course) + '</span></label>' +
      '<label class="field">Rendered Hours<span>' + esc(row.rendered) + '</span></label>' +
      '<label class="field">Required Hours<span>' + esc(row.required) + '</span></label>' +
      '<label class="field">Progress<span>' + progress + '%</span></label>' +
      '<label class="field">Status<span>' + badge(row.status) + '</span></label></div>');
  }
  function ojt() {
    if (state.role === "hr_admin") return hrAdminOjt();
    if (state.role === "management") return hrAdminOjt();
    if (state.role === "intern") {
      const row = internOjtRecord();
      const progress = window.MTInternHelpers.ojtProgress(row);
      return header("My OJT Progress", "Your own OJT record and rendered hours") +
        '<div class="grid-3"><div class="card stat"><strong>' + esc(row ? row.internId : "—") + '</strong><span>Intern ID</span></div><div class="card stat"><strong>' + progress.rendered.toFixed(2) + '</strong><span>Rendered hours</span></div><div class="card stat"><strong>' + progress.required.toFixed(2) + '</strong><span>Required hours</span></div><div class="card stat"><strong>' + progress.remaining.toFixed(2) + '</strong><span>Remaining hours</span></div></div>' +
        '<div class="card card-pad"><div class="field-grid"><label class="field">School<span>' + esc(row ? row.school : "—") + '</span></label><label class="field">Course<span>' + esc(row ? row.course : "—") + '</span></label><label class="field">Status<span>' + badge(row ? row.status : "For Start") + '</span></label><label class="field">Progress<span>' + progress.percent + '%</span></label></div></div>';
    }
    if (state.role === "oic") return oicOjt();
    setTimeout(() => {
      document.querySelectorAll("[data-ojt-edit]").forEach((button) => button.onclick = () => ojtDetails(button.dataset.ojtEdit));
    });
    const rows = state.data.ojt.map((row) =>
      '<tr><td>' + esc(row.internId) + '</td><td>' + esc(row.name) + '</td><td>' + esc(row.course) + '</td><td>' + esc(row.rendered) + '/' + esc(row.required) + '</td><td>' + badge(row.status) + '</td><td><button class="action-link" data-ojt-edit="' + esc(row.id) + '">Edit</button></td></tr>'
    );
    return header("OJT Information", "Intern applications and Masterlist") +
      '<div class="tabs"><button class="tab active">OJT Masterlist</button><button class="tab">Applications</button><button class="tab">Requirements</button></div>' +
      '<div class="card card-pad"><div class="toolbar"><input type="search" placeholder="Search intern"><select><option>All statuses</option><option>Active</option><option>For Start</option><option>Completed</option></select></div>' +
      table(["Intern ID","Name","Course","Rendered / Required","Status","Action"], rows) + '</div>';
  }
  function hrInternOjtInfo() {
    const info = hrInternRecords().personalOjtInfo;
    if (!info) {
      return header("OJT Info", "Personal OJT application information for this account") +
        '<div class="card card-pad"><h3>No personal OJT application is linked</h3>' +
        '<p class="muted">This HR Intern demo account has no personal OJT application record. Operational applications are available separately.</p>' +
        '<button class="secondary" data-go-page="ojt-applications">Open OJT Applications</button></div>';
    }
    return header("OJT Info", "Personal OJT application information for this account") +
      '<div class="card card-pad"><div class="field-grid">' +
      '<label class="field">Application Reference<span>' + esc(info.applicationReference || "—") + '</span></label>' +
      '<label class="field">Status<span>' + badge(info.status || "—") + '</span></label>' +
      '<label class="field">School<span>' + esc(info.school || "—") + '</span></label>' +
      '<label class="field">Course<span>' + esc(info.course || "—") + '</span></label>' +
      '<label class="field">Application Date<span>' + esc(info.applicationDate || "—") + '</span></label>' +
      '</div></div>';
  }
  function hrInternOjtApplications() {
    setTimeout(() => {
      document.querySelectorAll("[data-hr-ojt-application-view]").forEach((button) => {
        button.onclick = () => ojtDetails(button.dataset.hrOjtApplicationView);
      });
    });
    return header("OJT Applications", "Review and update existing OJT application records") +
      '<div class="card card-pad">' + table(["Application","Applicant","School","Course","Status","Action"], state.data.ojt.map((row) =>
        '<tr><td>' + esc(row.id) + '</td><td>' + esc(row.name) + '</td><td>' + esc(row.school) + '</td><td>' + esc(row.course) + '</td><td>' + badge(row.status) +
        '</td><td><button class="secondary" data-hr-ojt-application-view="' + esc(row.id) + '">View / Update</button></td></tr>'
      )) + '</div>';
  }
  function hrInternOjtMasterlist() {
    setTimeout(() => {
      document.querySelectorAll("[data-hr-ojt-master-edit]").forEach((button) => {
        button.onclick = () => ojtDetails(button.dataset.hrOjtMasterEdit);
      });
    });
    return header("OJT Masterlist", "Operational OJT records and rendered-hour status") +
      '<div class="card card-pad">' + table(["OJT ID","Intern","School","Course","Rendered / Required","Status","Action"], state.data.ojt.map((row) =>
        '<tr><td>' + esc(row.internId) + '</td><td>' + esc(row.name) + '</td><td>' + esc(row.school) + '</td><td>' + esc(row.course) + '</td>' +
        '<td>' + esc(row.rendered) + ' / ' + esc(row.required) + '</td><td>' + badge(row.status) +
        '</td><td><button class="secondary" data-hr-ojt-master-edit="' + esc(row.id) + '">Update</button></td></tr>'
      )) + '</div>';
  }
  function hrInternOnboarding() {
    setTimeout(() => {
      document.querySelectorAll("[data-hr-onboarding-update]").forEach((button) => {
        button.onclick = () => ojtDetails(button.dataset.hrOnboardingUpdate);
      });
    });
    const stage = (status) => status === "For Start" ? "Not Started" : status === "Completed" ? "Completed" : "In Progress";
    return header("Onboarding", "OJT onboarding status based on the operational masterlist") +
      '<div class="card card-pad">' + table(["Intern","OJT ID","Onboarding Status","OJT Status","Action"], state.data.ojt.map((row) =>
        '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.internId) + '</td><td>' + badge(stage(row.status)) + '</td><td>' + badge(row.status) +
        '</td><td><button class="secondary" data-hr-onboarding-update="' + esc(row.id) + '">Update OJT Status</button></td></tr>'
      )) + '</div>';
  }
  function ojtDetails(id) {
    const row = state.data.ojt.find((item) => item.id === id);
    if (!row) return;
    if (state.role === "oic") {
      viewOicOjt(id);
      return;
    }
    modal("Intern Details",
      '<div class="grid-2"><div class="field-grid"><label class="field">Full Name<span>' + esc(row.name) + '</span></label><label class="field">Intern ID<span>' + esc(row.internId) + '</span></label><label class="field">School<span>' + esc(row.school) + '</span></label><label class="field">Course<span>' + esc(row.course) + '</span></label></div><div class="card card-pad"><strong>Requirements</strong><p>' + badge("Pending") + '</p><p>' + badge("Submitted") + '</p><p>' + badge("Verified") + '</p></div></div>' +
      '<form id="ojt-form" style="margin-top:12px"><div class="grid-2"><label class="field">Status<select name="status"><option ' + (row.status === "For Start" ? "selected" : "") + '>For Start</option><option ' + (row.status === "Active" ? "selected" : "") + '>Active</option><option ' + (row.status === "Completed" ? "selected" : "") + '>Completed</option></select></label><label class="field">Rendered Hours<input name="rendered" type="number" min="0" value="' + esc(row.rendered) + '"></label><label class="field" style="grid-column:1/-1">Others<textarea name="others" style="resize:none"></textarea></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("ojt-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const renderedValue = String(form.get("rendered") || "").trim();
      const rendered = Number(renderedValue);
      if (!renderedValue || !Number.isFinite(rendered) || rendered < 0 ||
          !Number.isFinite(Number(row.required)) || Number(row.required) < 0) {
        toast("Rendered hours must be a non-negative number.");
        return;
      }
      const status = String(form.get("status") || "");
      if (!["For Start","Active","Completed"].includes(status)) {
        toast("Choose a valid OJT status.");
        return;
      }
      row.status = form.get("status");
      row.rendered = rendered;
      saveDemo();
      closeModal();
      toast("OJT record updated in this demo.");
      render();
    };
  }
  function hrAdminOjt() {
    const tabs = ["Applications","Masterlist","Onboarding"];
    if (!tabs.includes(state.hrAdminOjtTab)) state.hrAdminOjtTab = "Applications";
    const query = state.hrAdminOjtSearch.trim().toLowerCase();
    const status = state.hrAdminOjtStatus;
    const rows = state.data.ojt.filter((row) =>
      (status === "All statuses" || row.status === status) &&
      (!query || [row.id,row.internId,row.name,row.school,row.course,row.status].join(" ").toLowerCase().includes(query)));
    setTimeout(() => {
      bindHrAdminSearch("hr-admin-ojt-search", "hrAdminOjtSearch");
      const filter = $("hr-admin-ojt-status");
      if (filter) filter.onchange = () => { state.hrAdminOjtStatus = filter.value; render(); };
      document.querySelectorAll("[data-hr-admin-ojt-tab]").forEach((button) => {
        button.onclick = () => { state.hrAdminOjtTab = button.dataset.hrAdminOjtTab; render(); };
      });
      document.querySelectorAll("[data-hr-admin-ojt-edit]").forEach((button) => {
        button.onclick = () => ojtDetails(button.dataset.hrAdminOjtEdit);
      });
    });
    const statusOptions = ["All statuses"].concat(Array.from(new Set(state.data.ojt.map((row) => row.status))));
    const columns = state.hrAdminOjtTab === "Applications"
      ? ["Application","Applicant","School","Course","Status","Action"]
      : state.hrAdminOjtTab === "Masterlist"
      ? ["OJT ID","Intern","Rendered / Required","Progress","Status","Action"]
      : ["Intern","OJT ID","Onboarding Status","OJT Status","Action"];
    const renderedRows = rows.map((row) => {
      const action = '<button class="primary" data-hr-admin-ojt-edit="' + esc(row.id) + '">' +
        (state.hrAdminOjtTab === "Applications" ? "Review" : state.hrAdminOjtTab === "Masterlist" ? "Update" : "Update Status") + '</button>';
      if (state.hrAdminOjtTab === "Applications") {
        return '<tr><td>' + esc(row.id) + '</td><td>' + esc(row.name) + '</td><td>' + esc(row.school) + '</td><td>' + esc(row.course) + '</td><td>' + badge(row.status) + '</td><td>' + action + '</td></tr>';
      }
      if (state.hrAdminOjtTab === "Masterlist") {
        const required = Number(row.required);
        const progress = required > 0 ? Math.min(Math.round(Number(row.rendered) / required * 100), 100) : 0;
        return '<tr><td>' + esc(row.internId) + '</td><td>' + esc(row.name) + '</td><td>' + esc(row.rendered) + ' / ' + esc(row.required) + ' hrs</td><td>' + progress + '%</td><td>' + badge(row.status) + '</td><td>' + action + '</td></tr>';
      }
      const onboarding = row.status === "For Start" ? "Not Started" : row.status === "Completed" ? "Completed" : "In Progress";
      return '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.internId) + '</td><td>' + badge(onboarding) + '</td><td>' + badge(row.status) + '</td><td>' + action + '</td></tr>';
    });
    return header("OJT Management", "Applications, masterlist progress, and onboarding") +
      '<div class="tabs">' + tabs.map((tab) => '<button class="tab ' + (state.hrAdminOjtTab === tab ? "active" : "") +
        '" data-hr-admin-ojt-tab="' + esc(tab) + '">' + esc(tab) + '</button>').join("") + '</div>' +
      '<div class="card card-pad"><div class="toolbar"><input id="hr-admin-ojt-search" type="search" placeholder="Search intern or application" value="' + esc(state.hrAdminOjtSearch) + '">' +
      '<select id="hr-admin-ojt-status">' + statusOptions.map((item) => '<option' + (item === status ? " selected" : "") + '>' + esc(item) + '</option>').join("") + '</select></div>' +
      table(columns, renderedRows) + '</div>';
  }

  function hrAdmin() {
    if (state.role === "hr_intern") return hrInternAdmin();
    if (state.role === "hr_admin" || state.role === "management") return hrAdminPersonnel();
    setTimeout(() => {
      document.querySelectorAll("[data-edit-person]").forEach((button) => button.onclick = () => editPerson(button.dataset.editPerson));
    });
    return header("HR & Admin", "Account and personnel Masterlist") +
      '<div class="tabs"><button class="tab active">Masterlist</button><button class="tab">Recruitment</button><button class="tab">Requirements</button></div>' +
      '<div class="card card-pad"><div class="toolbar"><input type="search" placeholder="Search personnel"></div>' +
      table(["Name","Role","Department","Status","Action"], state.data.employees.map((row) =>
        '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.role) + '</td><td>' + esc(row.department) + '</td><td>' + badge(row.status) + '</td><td><button class="primary" data-edit-person="' + esc(row.id) + '">Edit</button></td></tr>'
      )) + '</div>';
  }
  function bindHrAdminSearch(id, stateKey) {
    const input = $(id);
    if (!input) return;
    input.oninput = () => {
      const value = input.value;
      const cursor = input.selectionStart;
      state[stateKey] = value;
      render();
      const replacement = $(id);
      if (replacement) {
        replacement.focus();
        if (typeof replacement.setSelectionRange === "function" && cursor !== null) {
          replacement.setSelectionRange(cursor, cursor);
        }
      }
    };
  }
  function renamePersonnelReferences(oldName, newName) {
    if (!oldName || oldName === newName) return;
    for (const row of state.data.assignments) if (row.person === oldName) row.person = newName;
    for (const row of state.data.contracts) if (row.person === oldName) row.person = newName;
    for (const row of state.data.certificates) if (row.person === oldName) row.person = newName;
    for (const row of state.data.finance) if (row.employee === oldName) row.employee = newName;
    for (const row of state.data.attendance) if (row.name === oldName) row.name = newName;
    for (const row of state.data.ojt) if (row.name === oldName) row.name = newName;
    for (const row of state.data.requests) if (row.requestedBy === oldName) row.requestedBy = newName;
    for (const row of state.data.footprints) if (row.user === oldName) row.user = newName;
  }
  function hrAdminPersonnel() {
    if (productionMode) {
      setTimeout(() => {
        const mount = $("production-personnel-management");
        if (mount && window.MTPersonnelManagement) window.MTPersonnelManagement.render(mount);
        else if (mount) mount.innerHTML = '<p class="danger-text" role="alert">Personnel Management is unavailable because its data service did not load.</p>';
      });
      return header("Personnel Management", "View authorized personnel records and update permitted personal assignments") +
        '<div id="production-personnel-management" class="card card-pad"><p class="muted" role="status">Loading personnel...</p></div>';
    }
    const query = state.hrAdminPersonnelSearch.trim().toLowerCase();
    const status = state.hrAdminPersonnelStatus;
    const people = state.data.employees.filter((row) =>
      (status === "All statuses" || row.status === status) &&
      (!query || [row.name,row.role,row.position,row.department,row.email,row.status].join(" ").toLowerCase().includes(query)));
    setTimeout(() => {
      bindHrAdminSearch("hr-personnel-search", "hrAdminPersonnelSearch");
      const filter = $("hr-personnel-status");
      if (filter) filter.onchange = () => { state.hrAdminPersonnelStatus = filter.value; render(); };
      document.querySelectorAll("[data-hr-personnel-view]").forEach((button) => {
        button.onclick = () => viewHrAdminPerson(button.dataset.hrPersonnelView);
      });
      document.querySelectorAll("[data-hr-personnel-edit]").forEach((button) => {
        button.onclick = () => editHrAdminPerson(button.dataset.hrPersonnelEdit);
      });
    });
    const statuses = ["All statuses"].concat(Array.from(new Set(state.data.employees.map((row) => row.status))));
    return header("Personnel Management", "View and manage personnel records") +
      '<div class="toolbar"><input id="hr-personnel-search" type="search" placeholder="Search name, role, position or department" value="' + esc(state.hrAdminPersonnelSearch) + '">' +
      '<select id="hr-personnel-status">' + statuses.map((item) => '<option' + (item === status ? " selected" : "") + '>' + esc(item) + '</option>').join("") + '</select></div>' +
      '<div class="card card-pad">' + table(["Name","Role","Position","Department","Status","Action"], people.map((row) =>
        '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.role) + '</td><td>' + esc(row.position) + '</td><td>' + esc(row.department) +
        '</td><td>' + badge(row.status) + '</td><td><button class="action-link" data-hr-personnel-view="' + esc(row.id) + '">View</button> ' +
        '<button class="primary" data-hr-personnel-edit="' + esc(row.id) + '">Edit</button></td></tr>'
      )) + '</div>';
  }
  function viewHrAdminPerson(id) {
    const row = state.data.employees.find((item) => item.id === id);
    if (!row) return;
    modal("Personnel Details",
      '<div class="field-grid"><label class="field">Full Name<span>' + esc(row.name) + '</span></label>' +
      '<label class="field">Email<span>' + esc(row.email || "—") + '</span></label>' +
      '<label class="field">Role<span>' + esc(row.role) + '</span></label>' +
      '<label class="field">Position<span>' + esc(row.position) + '</span></label>' +
      '<label class="field">Department<span>' + esc(row.department) + '</span></label>' +
      '<label class="field">Status<span>' + badge(row.status) + '</span></label></div>' +
      '<div class="modal-actions"><button class="primary" data-hr-personnel-edit="' + esc(row.id) + '">Edit Personnel</button></div>');
    const edit = document.querySelector("#modal-root [data-hr-personnel-edit]");
    if (edit) edit.onclick = () => editHrAdminPerson(id);
  }
  function editHrAdminPerson(id) {
    const row = state.data.employees.find((item) => item.id === id);
    if (!row) return;
    const nextStatuses = [row.status].concat(window.MTHRAdminDemoHelpers.personnelStatuses(row.status));
    modal("Edit Personnel",
      '<form id="hr-admin-person-form"><div class="grid-2">' +
      '<label class="field">Full Name<input name="name" value="' + esc(row.name) + '" required></label>' +
      '<label class="field">Email<input name="email" type="email" value="' + esc(row.email || "") + '"></label>' +
      '<label class="field">Position<input name="position" value="' + esc(row.position) + '" required></label>' +
      '<label class="field">Department<input name="department" value="' + esc(row.department) + '" required></label>' +
      '<label class="field">Status<select name="status">' + nextStatuses.map((status) =>
        '<option' + (status === row.status ? " selected" : "") + '>' + esc(status) + '</option>'
      ).join("") + '</select></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button>' +
      '<button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("hr-admin-person-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const name = String(form.get("name") || "").trim();
      const email = String(form.get("email") || "").trim();
      const position = String(form.get("position") || "").trim();
      const department = String(form.get("department") || "").trim();
      const nextStatus = String(form.get("status") || "");
      if (!name || !position || !department || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        toast("Enter a name, position, department, and valid email address.");
        return;
      }
      if (!window.MTHRAdminDemoHelpers.canTransitionPersonnelStatus(row.status, nextStatus)) {
        toast("Personnel status transition is not allowed.");
        return;
      }
      const oldName = row.name;
      row.name = name;
      row.email = email;
      row.position = position;
      row.department = department;
      row.status = nextStatus;
      renamePersonnelReferences(oldName, name);
      saveDemo();
      closeModal();
      toast("Personnel record updated in this demo.");
      render();
    };
  }
  function hrInternAdmin() {
    if (productionMode) {
      setTimeout(() => {
        const mount = $("production-hr-intern-personnel");
        if (mount && window.MTPersonnelManagement) window.MTPersonnelManagement.render(mount);
        else if (mount) mount.innerHTML = '<p class="danger-text" role="alert">Personnel records are unavailable because the data service did not load.</p>';
      });
      return header("HR & Admin", "Limited, read-only personnel access") +
        '<p class="muted">Personnel information is view-only in the HR Intern workspace.</p>' +
        '<div id="production-hr-intern-personnel" class="card card-pad"><p class="muted" role="status">Loading authorized personnel...</p></div>';
    }
    setTimeout(() => {
      document.querySelectorAll("[data-hr-account-view]").forEach((button) => {
        button.onclick = () => viewHrInternAccount(button.dataset.hrAccountView);
      });
    });
    return header("HR & Admin", "Limited, read-only account access") +
      '<p class="muted">Account and personnel information is view-only in the HR Intern workspace.</p>' +
      '<div class="card card-pad">' + table(["Name","Role","Department","Status","Action"], state.data.employees.map((row) =>
        '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.role) + '</td><td>' + esc(row.department) + '</td><td>' + badge(row.status) +
        '</td><td><button class="secondary" data-hr-account-view="' + esc(row.id) + '">View</button></td></tr>'
      )) + '</div>';
  }
  function viewHrInternAccount(id) {
    const row = state.data.employees.find((item) => item.id === id);
    if (!row) return;
    modal("Account Details",
      '<div class="field-grid"><label class="field">Full Name<span>' + esc(row.name) + '</span></label>' +
      '<label class="field">Email Address<span>' + esc(row.email) + '</span></label>' +
      '<label class="field">Position<span>' + esc(row.position) + '</span></label>' +
      '<label class="field">Department<span>' + esc(row.department) + '</span></label>' +
      '<label class="field">Status<span>' + badge(row.status) + '</span></label></div>');
  }
  function editPerson(id) {
    const row = state.data.employees.find((item) => item.id === id);
    modal("Edit Personnel",
      '<form id="person-form"><div class="grid-2"><label class="field">Full Name<input name="name" value="' + esc(row.name) + '"></label><label class="field">Position<input name="position" value="' + esc(row.position) + '"></label><label class="field">Department<input name="department" value="' + esc(row.department) + '"></label><label class="field">Status<select name="status"><option>Active</option><option>Inactive</option><option>Completed</option></select></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("person-form").onsubmit = (event) => { event.preventDefault(); const form = new FormData(event.currentTarget); row.name = form.get("name"); row.position = form.get("position"); row.department = form.get("department"); row.status = form.get("status"); saveDemo(); closeModal(); toast("Personnel updated in this demo."); render(); };
  }

  function manpower() {
    if (state.role === "hr_intern") return hrInternManpower();
    if (state.role === "hr_admin") return hrAdminManpower();
    if (state.role === "management") return hrAdminManpower();
    setTimeout(() => {
      document.querySelectorAll("[data-manpower-tab]").forEach((button) => button.onclick = () => { state.manpowerTab = button.dataset.manpowerTab; render(); });
      document.querySelectorAll("[data-edit-manpower]").forEach((button) => button.onclick = () => editManpower(button.dataset.editManpower));
    });
    const current = state.manpowerTab === "Current";
    const rows = current ? state.data.employees.filter((row) => row.status === "Active").map((row) =>
      '<tr><td>' + esc(row.name) + '<small class="muted"><br>' + badge(row.role) + '</small></td><td><strong>' + esc(row.position) + '</strong><br><small class="muted">' + esc(row.department) + '</small></td><td>2026-01-01 / —</td><td>—</td><td><button class="primary" data-edit-manpower="' + esc(row.id) + '">Edit</button></td></tr>'
    ) : state.data.employees.filter((row) => row.status !== "Active").map((row) =>
      '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.position) + '</td><td>2025-01-01 / 2026-12-31</td><td>End of term</td><td>—</td></tr>'
    );
    return header("Current Manpower & ATS", "Personnel, requisitions, recruitment, and assignments") +
      '<div class="tabs"><button class="tab ' + (current ? "active" : "") + '" data-manpower-tab="Current">Current (' + state.data.employees.filter((row) => row.status === "Active").length + ')</button><button class="tab ' + (!current ? "active" : "") + '" data-manpower-tab="History">History (' + state.data.employees.filter((row) => row.status !== "Active").length + ')</button></div>' +
      '<div class="toolbar"><input type="search" placeholder="Search personnel"><select><option>All positions</option><option>Intern</option><option>Employee</option></select></div>' +
      '<div class="card card-pad">' + table(current ? ["Person","Position / Department","Duration","Reason","Action"] : ["Person","Position","Duration","Reason","Action"], rows) + '</div>' +
      '<h3 style="margin-top:18px">Requisitions</h3><div class="card card-pad">' +
      table(["Requisition","Position","Department","Count","Status","Action"], state.data.requisitions.map((row) =>
        '<tr><td>REQS-' + esc(row.id.split("-")[1]) + '</td><td>' + esc(row.position) + '</td><td>' + esc(row.department) + '</td><td>' + esc(row.headcount) + '</td><td>' + badge(row.status) + '</td><td><button class="primary" data-requisition-edit="' + esc(row.id) + '">Edit</button></td></tr>'
      )) + '</div>' +
      '<h3>ATS Applicants</h3><div class="card card-pad">' + table(["Applicant","Position","Department","Stage","Action"], state.data.applicants.map((row) =>
        '<tr><td><button class="action-link">' + esc(row.name) + '</button></td><td>' + esc(row.position) + '</td><td>' + esc(row.department) + '</td><td>' + badge(row.stage) + '</td><td><button class="primary" data-applicant-edit="' + esc(row.id) + '">Edit</button></td></tr>'
      )) + '</div>';
  }
  function hrAdminManpower() {
    const tabs = ["Personnel","Requisitions","ATS","Assignments"];
    if (!tabs.includes(state.hrAdminManpowerTab)) state.hrAdminManpowerTab = "Personnel";
    if (productionMode && state.hrAdminManpowerTab === "ATS") {
      const user = productionApplicantManager();
      const tabMarkup = '<div class="tabs">' + tabs.map((tab) => '<button class="tab ' + (state.hrAdminManpowerTab === tab ? "active" : "") +
        '" data-hr-admin-manpower-tab="' + esc(tab) + '">' + esc(tab) + '</button>').join("") + '</div>';
      const action = '<button class="primary create-action" id="hr-admin-add-applicant">Add Applicant</button>';
      if (!user) {
        return header("Personnel & ATS", "Personnel, requisition capacity, applicant stages, and assignments", action) +
          tabMarkup + '<div class="card card-pad"><p class="danger-text" role="alert">An active Management or HR Admin account is required.</p></div>';
      }
      if (productionApplicants.owner !== user.id + "|" + user.role || productionApplicants.status === "idle") {
        setTimeout(() => loadProductionApplicants(true));
        productionApplicants = { owner:user.id + "|" + user.role, status:"loading", rows:[], error:"" };
      }
      if (productionApplicants.status !== "ready") {
        const loading = productionApplicants.status === "loading";
        const message = loading ? "Loading applicant records..." :
          "Applicant records could not be loaded: " + (productionApplicants.error || "Please retry.");
        setTimeout(() => {
          document.querySelectorAll("[data-hr-admin-manpower-tab]").forEach((button) => {
            button.onclick = () => { state.hrAdminManpowerTab = button.dataset.hrAdminManpowerTab; render(); };
          });
          const add = $("hr-admin-add-applicant");
          if (add) add.onclick = () => createHrAdminApplicant();
          const retry = $("hr-admin-applicants-retry");
          if (retry) retry.onclick = () => loadProductionApplicants(true);
        });
        return header("Personnel & ATS", "Personnel, requisition capacity, applicant stages, and assignments", action) +
          tabMarkup + '<div class="card card-pad"><p role="' + (loading ? "status" : "alert") + '">' + esc(message) + '</p>' +
          (loading ? "" : '<button type="button" class="secondary mt-3" id="hr-admin-applicants-retry">Retry</button>') + '</div>';
      }
      state.data.applicants = productionApplicants.rows;
    }
    if (productionMode && state.hrAdminManpowerTab === "Personnel") {
      setTimeout(() => {
        document.querySelectorAll("[data-hr-admin-manpower-tab]").forEach((button) => {
          button.onclick = () => { state.hrAdminManpowerTab = button.dataset.hrAdminManpowerTab; render(); };
        });
        const mount = $("production-manpower-personnel");
        if (mount && window.MTPersonnelManagement) window.MTPersonnelManagement.render(mount);
        else if (mount) mount.innerHTML = '<p class="danger-text" role="alert">Personnel records are unavailable because the data service did not load.</p>';
      });
      return header("Personnel & ATS", "Personnel, requisition capacity, applicant stages, and assignments") +
        '<div class="tabs">' + tabs.map((tab) => '<button class="tab ' + (state.hrAdminManpowerTab === tab ? "active" : "") +
          '" data-hr-admin-manpower-tab="' + esc(tab) + '">' + esc(tab) + '</button>').join("") + '</div>' +
        '<div id="production-manpower-personnel" class="card card-pad"><p class="muted" role="status">Loading personnel...</p></div>';
    }
    const query = state.hrAdminManpowerSearch.trim().toLowerCase();
    let columns = [];
    let rows = [];
    if (state.hrAdminManpowerTab === "Personnel") {
      columns = ["Person","Role","Position / Department","Status","Action"];
      rows = state.data.employees.filter((row) =>
        !query || [row.name,row.role,row.position,row.department,row.status].join(" ").toLowerCase().includes(query)
      ).map((row) => '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.role) + '</td><td>' + esc(row.position) + '<br><small class="muted">' +
        esc(row.department) + '</small></td><td>' + badge(row.status) + '</td><td><button class="primary" data-hr-personnel-edit="' + esc(row.id) + '">Edit</button></td></tr>');
    } else if (state.hrAdminManpowerTab === "Requisitions") {
      columns = ["Requisition","Position / Department","Headcount","Remaining","Approval","Recruitment Status","Action"];
      rows = state.data.requisitions.filter((row) =>
        !query || [row.id,row.position,row.department].join(" ").toLowerCase().includes(query)
      ).map((row) => {
        const remaining = window.MTHRAdminDemoHelpers.remainingVacancies(row, state.data.applicants);
        return '<tr><td>' + esc(row.id) + '</td><td>' + esc(row.position) + '<br><small class="muted">' + esc(row.department) +
          '</small></td><td>' + esc(row.headcount) + '</td><td>' + remaining + '</td><td>' + badge(window.MTHRAdminDemoHelpers.approvalStatus(row)) +
          '</td><td>' + badge(window.MTHRAdminDemoHelpers.lifecycleStatus(row)) + '</td><td><button class="primary" data-hr-requisition-edit="' + esc(row.id) + '">Manage</button></td></tr>';
      });
    } else if (state.hrAdminManpowerTab === "ATS") {
      columns = ["Applicant","Position / Department","Stage","Requisition","Action"];
      rows = state.data.applicants.filter((row) =>
        !query || [row.id,row.name,row.position,row.department,row.stage].join(" ").toLowerCase().includes(query)
      ).map((row) => {
        const requisition = state.data.requisitions.find((item) => item.id === row.requisitionId);
        const canConvert = row.stage === "Hired" && !row.personnelId;
        return '<tr><td>' + esc(row.name) + '<br><small class="muted">' + esc(row.id) + '</small></td><td>' + esc(row.position) +
          '<br><small class="muted">' + esc(row.department) + '</small></td><td>' + badge(row.stage) + '</td><td>' +
          esc(requisition ? requisition.id + " · " + requisition.position : "Unassigned") + '</td><td><button class="secondary" data-hr-applicant-view="' + esc(row.id) + '">' +
          (window.MTHRAdminDemoHelpers.isTerminalApplicant(row.stage) ? "View" : "Manage") + '</button>' +
          (canConvert ? ' <button class="primary" data-hr-applicant-convert="' + esc(row.id) + '">Convert to Personnel</button>' : "") + '</td></tr>';
      });
    } else {
      columns = ["Applicant","Requisition","Stage","Position","Department"];
      rows = state.data.applicants.filter((row) => row.requisitionId && (!query ||
        [row.id,row.name,row.position,row.department,row.requisitionId].join(" ").toLowerCase().includes(query)
      )).map((row) => {
        const requisition = state.data.requisitions.find((item) => item.id === row.requisitionId);
        return '<tr><td>' + esc(row.name) + '</td><td>' + esc(requisition ? requisition.id : row.requisitionId) + '</td><td>' +
          badge(row.stage) + '</td><td>' + esc(row.position) + '</td><td>' + esc(row.department) + '</td></tr>';
      });
    }
    setTimeout(() => {
      bindHrAdminSearch("hr-admin-manpower-search", "hrAdminManpowerSearch");
      document.querySelectorAll("[data-hr-admin-manpower-tab]").forEach((button) => {
        button.onclick = () => {
          state.hrAdminManpowerTab = button.dataset.hrAdminManpowerTab;
          state.hrAdminManpowerSearch = "";
          render();
        };
      });
      document.querySelectorAll("[data-hr-personnel-edit]").forEach((button) => {
        button.onclick = () => editHrAdminPerson(button.dataset.hrPersonnelEdit);
      });
      document.querySelectorAll("[data-hr-requisition-edit]").forEach((button) => {
        button.onclick = () => manageHrAdminRequisition(button.dataset.hrRequisitionEdit);
      });
      document.querySelectorAll("[data-hr-applicant-view]").forEach((button) => {
        button.onclick = () => manageHrAdminApplicant(button.dataset.hrApplicantView);
      });
      document.querySelectorAll("[data-hr-applicant-convert]").forEach((button) => {
        button.onclick = () => convertHiredApplicant(button.dataset.hrApplicantConvert);
      });
      if ($("hr-admin-add-requisition")) $("hr-admin-add-requisition").onclick = () => createHrAdminRequisition();
      if ($("hr-admin-add-applicant")) $("hr-admin-add-applicant").onclick = () => createHrAdminApplicant();
    });
    const action = state.hrAdminManpowerTab === "Requisitions"
      ? '<button class="primary" id="hr-admin-add-requisition">Add Requisition</button>'
      : state.hrAdminManpowerTab === "ATS" ? '<button class="primary create-action" id="hr-admin-add-applicant">Add Applicant</button>' : "";
    return header("Personnel & ATS", "Personnel, requisition capacity, applicant stages, and assignments", action) +
      '<div class="tabs">' + tabs.map((tab) => '<button class="tab ' + (state.hrAdminManpowerTab === tab ? "active" : "") +
        '" data-hr-admin-manpower-tab="' + esc(tab) + '">' + esc(tab) + '</button>').join("") + '</div>' +
      '<div class="card card-pad"><div class="toolbar"><input id="hr-admin-manpower-search" type="search" placeholder="Search current view" value="' +
      esc(state.hrAdminManpowerSearch) + '"></div>' + table(columns, rows) + '</div>';
  }
  function createHrAdminRequisition() {
    modal("Add Requisition",
      '<form id="hr-admin-requisition-form"><div class="grid-2">' +
      '<label class="field">Position<input name="position" required></label><label class="field">Department<input name="department" required></label>' +
      '<label class="field">Headcount<input name="headcount" type="number" min="1" step="1" value="1" required></label>' +
      '<label class="field">Date<input name="date" type="date" required></label></div>' +
      '<p class="muted">New requisitions begin pending approval. Applicant assignment is disabled until approved.</p>' +
      '<div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Create Requisition</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("hr-admin-requisition-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const position = String(form.get("position") || "").trim();
      const department = String(form.get("department") || "").trim();
      const headcount = Number(form.get("headcount"));
      const date = String(form.get("date") || "");
      if (!position || !department || !Number.isInteger(headcount) || headcount < 1 || !date) {
        toast("Enter a position, department, valid headcount, and date.");
        return;
      }
      state.data.requisitions.unshift({
        id:"REQS-" + Date.now(), position, department, headcount, date,
        status:"Open", approvalStatus:"Pending"
      });
      state.hrAdminManpowerSearch = "";
      saveDemo(); closeModal(); toast("Requisition created pending approval."); render();
    };
  }
  function manageHrAdminRequisition(id) {
    const row = state.data.requisitions.find((item) => item.id === id);
    if (!row) return;
    const approval = window.MTHRAdminDemoHelpers.approvalStatus(row);
    const lifecycle = window.MTHRAdminDemoHelpers.lifecycleStatus(row);
    const currentAssigned = window.MTHRAdminDemoHelpers.assignedApplicantCount(row, state.data.applicants);
    const approvalChoices = approval === "Pending" ? ["Pending","Approved","Rejected"] : [approval];
    const lifecycleChoices = lifecycle === "Open" ? ["Open","Filled","Cancelled"] : [lifecycle];
    modal("Manage Requisition",
      '<form id="hr-admin-requisition-form"><div class="grid-2">' +
      '<label class="field">Position<input name="position" value="' + esc(row.position) + '" required></label>' +
      '<label class="field">Department<input name="department" value="' + esc(row.department) + '" required></label>' +
      '<label class="field">Headcount<input name="headcount" type="number" min="' + currentAssigned + '" step="1" value="' + esc(row.headcount) + '" required></label>' +
      '<label class="field">Approval<select name="approvalStatus">' + approvalChoices.map((value) => '<option' + (value === approval ? " selected" : "") + '>' + value + '</option>').join("") + '</select></label>' +
      '<label class="field">Recruitment Status<select name="status">' + lifecycleChoices.map((value) => '<option' + (value === lifecycle ? " selected" : "") + '>' + value + '</option>').join("") + '</select></label>' +
      '<label class="field">Date<input name="date" type="date" value="' + esc(row.date || "") + '" required></label></div>' +
      '<p class="muted">' + currentAssigned + ' active assigned applicant(s); only approved open requisitions accept applicants.</p>' +
      '<div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("hr-admin-requisition-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const position = String(form.get("position") || "").trim();
      const department = String(form.get("department") || "").trim();
      const headcount = Number(form.get("headcount"));
      const date = String(form.get("date") || "");
      const nextApproval = String(form.get("approvalStatus") || "");
      const nextLifecycle = String(form.get("status") || "");
      if (!position || !department || !Number.isInteger(headcount) || headcount < currentAssigned || !date) {
        toast("Enter valid requisition fields and do not reduce headcount below assigned applicants.");
        return;
      }
      if (approval !== "Pending" && nextApproval !== approval) {
        toast("Requisition approval is already final.");
        return;
      }
      if (lifecycle !== "Open" && nextLifecycle !== lifecycle) {
        toast("A filled or cancelled requisition cannot be reopened.");
        return;
      }
      if (!["Pending","Approved","Rejected"].includes(nextApproval) ||
          !["Open","Filled","Cancelled"].includes(nextLifecycle)) {
        toast("Choose a valid requisition status.");
        return;
      }
      if (nextLifecycle === "Filled" && headcount > currentAssigned) {
        toast("A requisition can be marked filled only when its headcount is assigned.");
        return;
      }
      Object.assign(row, { position, department, headcount, date, approvalStatus:nextApproval, status:nextLifecycle });
      saveDemo(); closeModal(); toast("Requisition updated in this demo."); render();
    };
  }
  function createHrAdminApplicant() {
    modal("Add Applicant",
      '<form id="hr-admin-applicant-form"><div class="grid-2">' +
      '<label class="field">Full Name<input name="name" required></label><label class="field">Email<input name="email" type="email"></label>' +
      '<label class="field">Phone<input name="phone"></label><label class="field">Position<input name="position" required></label>' +
      '<label class="field">Department<input name="department" required></label></div>' +
      '<p id="hr-admin-applicant-error" class="danger-text" role="alert" style="display:none"></p>' +
      '<button type="button" class="secondary mt-3" id="hr-admin-applicant-retry" style="display:none">Retry list confirmation</button>' +
      '<div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary create-action">Create Applicant</button></div></form>');
    const formElement = $("hr-admin-applicant-form");
    const submit = formElement.querySelector('button[type="submit"]');
    const errorMessage = $("hr-admin-applicant-error");
    const retry = $("hr-admin-applicant-retry");
    const closeButtons = document.querySelectorAll("#modal-root [data-close-modal]");
    let submitting = false;
    let savedApplicantId = "";
    const showError = (message) => {
      errorMessage.textContent = message;
      errorMessage.style.display = "";
    };
    const setSubmitting = (value) => {
      submitting = value;
      submit.disabled = value || !!savedApplicantId;
      closeButtons.forEach((button) => { button.disabled = value || !!savedApplicantId; });
      retry.disabled = value;
      if (!savedApplicantId) submit.textContent = value ? "Saving..." : "Create Applicant";
    };
    const finishIfConfirmed = async () => {
      const loaded = await loadProductionApplicants(true);
      if (!loaded || !productionApplicants.rows.some((row) => String(row.id) === savedApplicantId)) return false;
      if (window.MTManpowerATS && typeof window.MTManpowerATS.refreshAts === "function") {
        const refreshed = await window.MTManpowerATS.refreshAts();
        if (!refreshed || !window.MTManpowerATS.hasApplicant(savedApplicantId)) return false;
      }
      state.hrAdminManpowerSearch = "";
      closeModal();
      toast("Applicant added to the ATS.");
      render();
      return true;
    };
    formElement.onsubmit = async (event) => {
      event.preventDefault();
      if (submitting || savedApplicantId) return;
      const form = new FormData(formElement);
      const name = String(form.get("name") || "").trim();
      const email = String(form.get("email") || "").trim();
      const position = String(form.get("position") || "").trim();
      const department = String(form.get("department") || "").trim();
      if (!name || !position || !department || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        showError("Enter a full name, position, department, and valid email address.");
        return;
      }
      if (productionMode) {
        const user = productionApplicantManager();
        if (!user || !window.MTProductionApplicants || typeof window.MTProductionApplicants.create !== "function") {
          showError("Your session is no longer authorized. Sign in again with an active Management or HR Admin account.");
          return;
        }
        setSubmitting(true);
        errorMessage.textContent = "";
        errorMessage.style.display = "none";
        retry.style.display = "none";
        try {
          const created = await window.MTProductionApplicants.create({
            name, email, phone:String(form.get("phone") || "").trim(), position, department
          });
          if (!created || !created.id) throw new Error("The applicant could not be confirmed as saved.");
          savedApplicantId = String(created.id);
          submit.textContent = "Confirming...";
          if (!await finishIfConfirmed()) {
            setSubmitting(false);
            submit.textContent = "Saved - awaiting confirmation";
            showError("The applicant was saved, but the list could not confirm it. Retry list confirmation before closing; do not submit again.");
            retry.style.display = "";
          }
        } catch (error) {
          setSubmitting(false);
          if (savedApplicantId) {
            submit.textContent = "Saved - awaiting confirmation";
            retry.style.display = "";
            showError("The applicant was saved, but the ATS list could not be refreshed. Retry list confirmation.");
          } else if (error && error.code === "PERMISSION_DENIED") {
            showError("Your account is not permitted to create applicants. Contact Management if you need access.");
          } else if (error && (error.code === "AUTH_REQUIRED" || error.code === "AUTH_EXPIRED")) {
            showError("Your session expired before the applicant could be saved. Sign in again, then retry.");
          } else if (error && error.code === "DUPLICATE_APPLICANT") {
            showError(error.message);
          } else {
            showError(error && error.message && /Enter an applicant/i.test(error.message)
              ? error.message
              : "Could not save the applicant. Check the required information and your connection, then try again.");
          }
        }
        return;
      }
      state.data.applicants.unshift({
        id:"APP-" + Date.now(), name, email, phone:String(form.get("phone") || "").trim(),
        position, department, stage:"New Applicant", requisitionId:"",
        history:["New Applicant · created by HR Admin"]
      });
      state.hrAdminManpowerSearch = "";
      saveDemo(); closeModal(); toast("Applicant added to the ATS."); render();
    };
    retry.onclick = async () => {
      if (!savedApplicantId || submitting) return;
      setSubmitting(true);
      showError("Checking the saved applicant...");
      try {
        if (!await finishIfConfirmed()) {
          showError("The saved applicant is still not visible in the ATS list. Retry again or contact an administrator; do not create a duplicate.");
        }
      } catch (error) {
        showError("The applicant was saved, but the ATS list could not be refreshed. Retry list confirmation.");
      } finally {
        if ($("hr-admin-applicant-form")) setSubmitting(false);
      }
    };
  }
  function manageHrAdminApplicant(id) {
    const row = state.data.applicants.find((item) => item.id === id);
    if (!row) return;
    const terminal = window.MTHRAdminDemoHelpers.isTerminalApplicant(row.stage);
    const eligibleRequisitions = state.data.requisitions.filter((item) =>
      item.id === row.requisitionId || window.MTHRAdminDemoHelpers.canAssignApplicant(item, row, state.data.applicants));
    const requisitionOptions = '<option value="">Unassigned</option>' + eligibleRequisitions.map((item) =>
      '<option value="' + esc(item.id) + '"' + (row.requisitionId === item.id ? " selected" : "") + '>' +
      esc(item.id + " · " + item.position + " (" + window.MTHRAdminDemoHelpers.remainingVacancies(item, state.data.applicants) + " remaining)") + '</option>'
    ).join("");
    modal(terminal ? "Applicant Details" : "Manage Applicant",
      '<div class="field-grid"><label class="field">Name<span>' + esc(row.name) + '</span></label>' +
      '<label class="field">Email<span>' + esc(row.email || "—") + '</span></label><label class="field">Phone<span>' + esc(row.phone || "—") + '</span></label></div>' +
      '<form id="hr-admin-applicant-form" style="margin-top:12px"><div class="grid-2">' +
      '<label class="field">Stage<select name="stage"' + (terminal ? " disabled" : "") + '>' +
      window.MTHRAdminDemoHelpers.applicantStages.map((stage) => '<option' + (stage === row.stage ? " selected" : "") + '>' + esc(stage) + '</option>').join("") +
      '</select></label><label class="field">Requisition<select name="requisitionId"' + (terminal ? " disabled" : "") + '>' + requisitionOptions + '</select></label></div>' +
      (row.personnelId ? '<p class="muted">Linked personnel record: ' + esc(row.personnelId) + '</p>' : "") +
      '<div class="modal-actions"><button type="button" class="secondary" data-close-modal>Close</button>' +
      (terminal ? "" : '<button type="submit" class="primary">Save Changes</button>') + '</div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    if (terminal) return;
    $("hr-admin-applicant-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const nextStage = String(form.get("stage") || "");
      const nextRequisitionId = String(form.get("requisitionId") || "");
      if (!window.MTHRAdminDemoHelpers.canTransitionApplicant(row.stage, nextStage)) {
        toast("Applicant stage transition is not allowed.");
        return;
      }
      if (nextRequisitionId && nextRequisitionId !== row.requisitionId) {
        const nextReq = state.data.requisitions.find((item) => item.id === nextRequisitionId);
        if (!window.MTHRAdminDemoHelpers.canAssignApplicant(nextReq, row, state.data.applicants)) {
          toast("Only approved open requisitions with remaining headcount can receive applicants.");
          return;
        }
      }
      if (nextStage === "Hired") {
        const assigned = state.data.requisitions.find((item) => item.id === (nextRequisitionId || row.requisitionId));
        if (!assigned || window.MTHRAdminDemoHelpers.approvalStatus(assigned) !== "Approved" ||
            window.MTHRAdminDemoHelpers.lifecycleStatus(assigned) !== "Open") {
          toast("A hired applicant must be assigned to an approved open requisition.");
          return;
        }
      }
      if (nextStage !== row.stage) {
        if (!Array.isArray(row.history)) row.history = [];
        row.history.push(row.stage + " → " + nextStage);
      }
      if (nextRequisitionId !== row.requisitionId) {
        if (!Array.isArray(row.history)) row.history = [];
        row.history.push("Requisition assignment changed to " + (nextRequisitionId || "Unassigned"));
      }
      row.stage = nextStage;
      row.requisitionId = nextRequisitionId;
      saveDemo(); closeModal(); toast("Applicant record updated."); render();
    };
  }
  function convertHiredApplicant(id) {
    const applicant = state.data.applicants.find((row) => row.id === id);
    if (!applicant || applicant.stage !== "Hired") return;
    if (applicant.personnelId) {
      toast("This applicant is already linked to personnel.");
      return;
    }
    const existing = state.data.employees.find((row) => row.name.toLowerCase() === applicant.name.toLowerCase());
    if (existing) {
      applicant.personnelId = existing.id;
      toast("Applicant linked to the existing personnel record.");
    } else {
      const person = {
        id:"EMP-" + Date.now(), name:applicant.name, role:"Employee",
        department:applicant.department, position:applicant.position,
        status:"Pending", email:applicant.email || ""
      };
      state.data.employees.unshift(person);
      applicant.personnelId = person.id;
      toast("Hired applicant converted to pending personnel.");
    }
    saveDemo();
    render();
  }
  function hrInternManpower() {
    const tabs = ["Personnel","Requisitions","ATS","Assignments"];
    const active = tabs.includes(state.hrInternManpowerTab) ? state.hrInternManpowerTab : "Personnel";
    setTimeout(() => {
      document.querySelectorAll("[data-hr-manpower-tab]").forEach((button) => {
        button.onclick = () => {
          state.hrInternManpowerTab = button.dataset.hrManpowerTab;
          render();
        };
      });
      document.querySelectorAll("[data-hr-manpower-view]").forEach((button) => {
        button.onclick = () => viewHrInternManpowerRecord(button.dataset.hrManpowerView, button.dataset.id);
      });
    });
    let rows;
    let columns;
    if (active === "Personnel") {
      columns = ["Person","Position","Department","Status","Action"];
      rows = state.data.employees.map((row) =>
        '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.position) + '</td><td>' + esc(row.department) + '</td><td>' + badge(row.status) +
        '</td><td><button class="secondary" data-hr-manpower-view="personnel" data-id="' + esc(row.id) + '">View</button></td></tr>'
      );
    } else if (active === "Requisitions") {
      columns = ["Requisition","Position","Department","Headcount","Status","Action"];
      rows = state.data.requisitions.map((row) =>
        '<tr><td>' + esc(row.id) + '</td><td>' + esc(row.position) + '</td><td>' + esc(row.department) + '</td><td>' + esc(row.headcount) + '</td><td>' + badge(row.status) +
        '</td><td><button class="secondary" data-hr-manpower-view="requisition" data-id="' + esc(row.id) + '">View</button></td></tr>'
      );
    } else if (active === "ATS") {
      columns = ["Applicant","Position","Department","Stage","Action"];
      rows = state.data.applicants.map((row) =>
        '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.position) + '</td><td>' + esc(row.department) + '</td><td>' + badge(row.stage) +
        '</td><td><button class="secondary" data-hr-manpower-view="applicant" data-id="' + esc(row.id) + '">View</button></td></tr>'
      );
    } else {
      columns = ["Person","Position","Department","Start","End","Reason"];
      rows = state.data.assignments.map((row) =>
        '<tr><td>' + esc(row.person) + '</td><td>' + esc(row.position) + '</td><td>' + esc(row.department) + '</td><td>' + esc(row.start) +
        '</td><td>' + esc(row.end || "Current") + '</td><td>' + esc(row.reason || "—") + '</td></tr>'
      );
    }
    return header("Manpower and ATS", "Authorized read-only personnel, requisition, recruitment, and assignment views") +
      '<div class="tabs">' + tabs.map((tab) =>
        '<button class="tab ' + (active === tab ? "active" : "") + '" data-hr-manpower-tab="' + esc(tab) + '">' + esc(tab) + '</button>'
      ).join("") + '</div><div class="card card-pad">' + table(columns, rows) + '</div>';
  }
  function viewHrInternManpowerRecord(type, id) {
    const sources = {
      personnel:state.data.employees,
      requisition:state.data.requisitions,
      applicant:state.data.applicants
    };
    const row = (sources[type] || []).find((item) => item.id === id);
    if (!row) return;
    const fields = type === "personnel"
      ? [["Name",row.name],["Position",row.position],["Department",row.department],["Email",row.email],["Status",row.status]]
      : type === "requisition"
      ? [["Position",row.position],["Department",row.department],["Headcount",row.headcount],["Status",row.status],["Date",row.date]]
      : [["Name",row.name],["Position",row.position],["Department",row.department],["Stage",row.stage]];
    modal(type === "personnel" ? "Personnel Details" : type === "requisition" ? "Requisition Details" : "ATS Applicant Details",
      '<div class="field-grid">' + fields.map(([label,value]) =>
        '<label class="field">' + esc(label) + '<span>' + esc(value || "—") + '</span></label>'
      ).join("") + '</div>');
  }
  function editManpower(id) {
    const row = state.data.employees.find((item) => item.id === id);
    modal("Edit Personnel",
      '<div class="profile-header"><div class="avatar">' + esc(row.name.charAt(0)) + '</div><div><h2 style="margin:0">' + esc(row.name) + '</h2><p>' + badge(row.status) + ' ' + badge(row.role) + '</p></div></div>' +
      '<form id="manpower-form"><div class="grid-2"><label class="field">Position<input name="position" value="' + esc(row.position) + '"></label><label class="field">Department<input name="department" value="' + esc(row.department) + '"></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("manpower-form").onsubmit = (event) => { event.preventDefault(); const form = new FormData(event.currentTarget); row.position=form.get("position"); row.department=form.get("department"); saveDemo(); closeModal(); toast("Personnel details updated."); render(); };
  }

  function reports() {
    if (state.role === "hr_admin") return hrAdminReports();
    if (state.role === "management") return hrAdminReports();
    const categories = ["Manpower","COC","COE","Attendance","OJT","Recruitment"];
    setTimeout(() => {
      document.querySelectorAll("[data-report-tab]").forEach((button) => button.onclick = () => { state.reportTab = button.dataset.reportTab; render(); });
      if ($("export-report")) $("export-report").onclick = () => toast("CSV export generated in this demo.");
      if ($("generate-report")) $("generate-report").onclick = () => toast("Report generated from local demo records.");
      const type = document.querySelector("[data-report-type]");
      if (type) type.onchange = () => { state.reportTab = type.value; render(); };
    });
    let rows = "";
    if (state.reportTab === "Attendance") {
      rows = table(["Intern","Date","Timed In","Timed Out","Rendered Hours","Status"], state.data.attendance.map((row) =>
        '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.date) + '</td><td>' + badge("Timed In") + '<br><small>' + esc(row.in) + '</small></td><td>' + (row.out ? badge("Timed Out") : badge("Timed In")) + '<br><small>' + esc(row.out || "—") + '</small></td><td class="text-right">' + esc(row.hours || "—") + (row.hours ? " hrs" : "") + '</td><td>' + badge(row.out ? "Completed" : "Active") + '</td></tr>'
      ));
    } else if (state.reportTab === "OJT") {
      rows = table(["Intern","Status","Required","Rendered","Progress"], state.data.ojt.map((row) =>
        '<tr><td>' + esc(row.name) + '</td><td>' + badge(row.status) + '</td><td>' + esc(row.required) + ' hrs</td><td>' + esc(row.rendered) + ' hrs</td><td>' + Math.round(row.rendered / row.required * 100) + '%</td></tr>'
      ));
    } else if (state.reportTab === "Recruitment") {
      rows = table(["Application","Applicant","Position","Department","Stage"], state.data.applicants.map((row) =>
        '<tr><td>' + esc(row.id) + '</td><td>' + esc(row.name) + '</td><td>' + esc(row.position) + '</td><td>' + esc(row.department) + '</td><td>' + badge(row.stage) + '</td></tr>'
      ));
    } else if (state.reportTab === "COC" || state.reportTab === "COE") {
      rows = table(["Certificate","Person","Status"], state.data.certificates.filter((row) => row.type === state.reportTab).map((row) =>
        '<tr><td>' + esc(row.id) + '</td><td>' + esc(row.person) + '</td><td>' + badge(row.status) + '</td></tr>'
      ));
    } else {
      rows = table(["Requisition","Position","Department","Headcount","Status"], state.data.requisitions.map((row) =>
        '<tr><td>REQS-' + esc(row.id.split("-")[1]) + '</td><td>' + esc(row.position) + '</td><td>' + esc(row.department) + '</td><td>' + esc(row.headcount) + '</td><td>' + badge(row.status) + '</td></tr>'
      ));
    }
    return header("Reports", "Live demonstration report views",
      '<div style="display:flex;gap:8px"><button class="primary" id="generate-report">Generate Report</button><button class="secondary" id="export-report">Export CSV</button></div>') +
      '<label class="field" style="max-width:260px;margin-bottom:12px">Report type<select data-report-type>' + categories.map((item) => '<option ' + (item === state.reportTab ? "selected" : "") + '>' + item + '</option>').join("") + '</select></label>' +
      '<div class="toolbar"><input type="search" placeholder="Search report"><select><option>All statuses</option></select><input type="date" title="From"><input type="date" title="To"><button class="icon-button" title="Refresh">↻</button></div>' +
      '<div class="card card-pad">' + rows + '</div>';
  }
  function hrAdminReports() {
    const categories = [
      "Manpower","Certificates / COC-COE Reports","Manpower Attendance Reports",
      "OJT Attendance Reports","OJT","Recruitment"
    ];
    if (!categories.includes(state.reportTab)) state.reportTab = categories[0];
    let columns;
    let records;
    const attendanceRows = state.data.attendance.filter((row) => {
      const person = state.data.employees.find((employee) => employee.name === row.name);
      const isOjt = state.data.ojt.some((intern) => intern.name === row.name) ||
        (person && person.role === "Intern");
      return state.reportTab === "OJT Attendance Reports" ? isOjt :
        state.reportTab === "Manpower Attendance Reports" ? !!person && person.role !== "Intern" : false;
    });
    if (state.reportTab === "Manpower") {
      columns = ["Requisition","Position","Department","Headcount","Approval","Status"];
      records = state.data.requisitions.map((row) => ({
        values:[row.id,row.position,row.department,row.headcount,window.MTHRAdminDemoHelpers.approvalStatus(row),window.MTHRAdminDemoHelpers.lifecycleStatus(row)],
        search:[row.id,row.position,row.department].join(" "),
        status:window.MTHRAdminDemoHelpers.lifecycleStatus(row),
        date:row.date
      }));
    } else if (state.reportTab === "Certificates / COC-COE Reports") {
      columns = ["Certificate","Person","Type","Number","Status"];
      records = state.data.certificates.map((row) => ({
        values:[row.id,row.person,row.type,row.number || "—",row.status],
        search:[row.id,row.person,row.type,row.number,row.status].join(" "),
        status:row.status,
        date:row.date || ""
      }));
    } else if (state.reportTab === "Manpower Attendance Reports" || state.reportTab === "OJT Attendance Reports") {
      columns = ["Name","Date","Time In","Time Out","SOD","EOD","Rendered Hours","Status"];
      records = attendanceRows.map((row) => {
        const hours = calculateDemoAttendanceHours(row);
        return {
        values:[row.name,row.date,row.in,row.out || "—",row.sod || "—",row.eod || "—",hours === null ? "—" : hours.toFixed(2) + " hrs",row.out ? "Completed" : "Active"],
        search:[row.name,row.date,row.in,row.out,row.sod,row.eod].join(" "),
        status:row.out ? "Completed" : "Active",
        date:row.date
        };
      });
    } else if (state.reportTab === "OJT") {
      columns = ["Intern","Status","Required Hours","Rendered Hours","Progress"];
      records = state.data.ojt.map((row) => ({
        values:[row.name,row.status,row.required,row.rendered,(Number(row.required) > 0 ? Math.min(Math.round(Number(row.rendered) / Number(row.required) * 100),100) : 0) + "%"],
        search:[row.id,row.internId,row.name,row.school,row.course].join(" "),
        status:row.status,
        date:row.date || ""
      }));
    } else {
      columns = ["Application","Applicant","Position","Department","Stage"];
      records = state.data.applicants.map((row) => ({
        values:[row.id,row.name,row.position,row.department,row.stage],
        search:[row.id,row.name,row.position,row.department,row.stage].join(" "),
        status:row.stage,
        date:row.dateApplied || ""
      }));
    }
    const query = state.hrAdminReportSearch.trim().toLowerCase();
    const filteredRecords = records.filter((row) => {
      if (query && !row.search.toLowerCase().includes(query)) return false;
      if (state.hrAdminReportStatus !== "All statuses" && row.status !== state.hrAdminReportStatus) return false;
      if (state.hrAdminReportFrom && (!row.date || row.date < state.hrAdminReportFrom)) return false;
      if (state.hrAdminReportTo && (!row.date || row.date > state.hrAdminReportTo)) return false;
      return true;
    });
    const statuses = ["All statuses"].concat(Array.from(new Set(records.map((row) => row.status))));
    const exportRows = [columns].concat(filteredRecords.map((row) => row.values));
    const csv = exportRows.map((row) => row.map((value) => {
      let text = String(value == null ? "" : value);
      if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    }).join(",")).join("\r\n");
    setTimeout(() => {
      bindHrAdminSearch("hr-admin-report-search", "hrAdminReportSearch");
      const status = $("hr-admin-report-status");
      if (status) status.onchange = () => { state.hrAdminReportStatus = status.value; render(); };
      const from = $("hr-admin-report-from");
      if (from) from.onchange = () => { state.hrAdminReportFrom = from.value; render(); };
      const to = $("hr-admin-report-to");
      if (to) to.onchange = () => { state.hrAdminReportTo = to.value; render(); };
      const type = $("hr-admin-report-type");
      if (type) type.onchange = () => { state.reportTab = type.value; state.hrAdminReportStatus = "All statuses"; render(); };
      if ($("hr-admin-report-export")) $("hr-admin-report-export").onclick = () => {
        const blob = new Blob([csv], { type:"text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "hr-admin-" + state.reportTab.toLowerCase().replace(/[^a-z0-9]+/g,"-") + ".csv";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 0);
        toast(filteredRecords.length + " filtered report record(s) exported.");
      };
      if ($("hr-admin-report-generate")) $("hr-admin-report-generate").onclick = () =>
        toast(filteredRecords.length + " record(s) included in the current report.");
    });
    return header(state.role === "management" ? "Reports" : "HR Reports", "Filtered reports from available demonstration records",
      '<div style="display:flex;gap:8px"><button class="primary" id="hr-admin-report-generate">Generate Report</button>' +
      '<button class="secondary" id="hr-admin-report-export">Export CSV</button></div>') +
      '<label class="field" style="max-width:320px;margin-bottom:12px">Report type<select id="hr-admin-report-type">' +
      categories.map((item) => '<option' + (item === state.reportTab ? " selected" : "") + '>' + esc(item) + '</option>').join("") + '</select></label>' +
      '<div class="toolbar"><input id="hr-admin-report-search" type="search" placeholder="Search report" value="' + esc(state.hrAdminReportSearch) + '">' +
      '<select id="hr-admin-report-status">' + statuses.map((item) =>
        '<option' + (item === state.hrAdminReportStatus ? " selected" : "") + '>' + esc(item) + '</option>'
      ).join("") + '</select><input id="hr-admin-report-from" type="date" value="' + esc(state.hrAdminReportFrom) + '" title="From">' +
      '<input id="hr-admin-report-to" type="date" value="' + esc(state.hrAdminReportTo) + '" title="To"></div>' +
      '<p class="muted">' + filteredRecords.length + ' of ' + records.length + ' records shown. Date filters exclude records without a source date.</p>' +
      '<div class="card card-pad">' + table(columns, filteredRecords.map((row) =>
        '<tr>' + row.values.map((value,index) => '<td>' + (index === row.values.length - 1 && /Status|Stage/.test(columns[index]) ? badge(value) : esc(value)) + '</td>').join("") + '</tr>'
      )) + '</div>';
  }

  function formatDemoTime(date) {
    const pad = (value) => String(value).padStart(2, "0");
    const hour = date.getHours();
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + " " +
      pad(hour % 12 || 12) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds()) + " " + (hour >= 12 ? "PM" : "AM");
  }
  function calculateDemoAttendanceHours(row) {
    const calculated = row && row.out ? window.MTInternHelpers.calculateRenderedHours(row.in, row.out) : null;
    if (calculated !== null) return calculated;
    const saved = Number(row && row.hours);
    return Number.isFinite(saved) && saved > 0 ? saved : null;
  }

  function hrInternTimeTracking() {
    const records = hrInternRecords();
    const accountId = window.MTDemoAccounts.accountId("hr_intern");
    const now = new Date();
    const dateKey = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
    const ownRows = records.attendance.filter((row) => row.accountId === accountId);
    const openRow = ownRows.find((row) => !row.out);
    const completedToday = ownRows.some((row) => row.date === dateKey && row.out);
    const rendered = window.MTHRInternHelpers.renderedHours(ownRows);
    setTimeout(() => {
      if ($("hr-intern-time-in")) $("hr-intern-time-in").onclick = () => {
        const alreadyRecorded = records.attendance.some((row) =>
          row.accountId === accountId && row.date === dateKey);
        if (alreadyRecorded) return;
        const timeIn = new Date();
        records.attendance.unshift({
          id:"ATT-HRI-" + Date.now(),
          accountId,
          name:state.profileName,
          date:dateKey,
          in:formatDemoTime(timeIn),
          out:"",
          hours:""
        });
        saveDemo();
        toast("Time In recorded.");
        render();
      };
      if ($("hr-intern-time-out")) $("hr-intern-time-out").onclick = () => {
        const row = records.attendance.find((item) => item.accountId === accountId && !item.out);
        if (!row) return;
        let outTime = formatDemoTime(new Date());
        let hours = window.MTInternHelpers.calculateRenderedHours(row.in, outTime);
        if (hours === null) {
          const later = new Date();
          later.setSeconds(later.getSeconds() + 1);
          outTime = formatDemoTime(later);
          hours = window.MTInternHelpers.calculateRenderedHours(row.in, outTime);
        }
        if (hours === null) {
          toast("Time Out could not be calculated.");
          return;
        }
        row.out = outTime;
        row.hours = hours.toFixed(2);
        saveDemo();
        toast("Time Out recorded and rendered hours updated.");
        render();
      };
    });
    return header("Time Tracking / Rendered Hours", "Your attendance and rendered hours") +
      '<div class="grid-3"><div class="card stat"><strong>' + ownRows.length + '</strong><span>Attendance records</span></div>' +
      '<div class="card stat"><strong>' + (openRow ? "Timed In" : "Timed Out") + '</strong><span>Current status</span></div>' +
      '<div class="card stat"><strong>' + rendered.toFixed(2) + '</strong><span>Total rendered hours</span></div></div>' +
      '<div class="card card-pad" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;align-items:center">' +
      '<div><strong>Attendance controls</strong><p class="muted">' + (openRow ? "Timed in at " + esc(openRow.in) : "You are currently timed out.") + '</p></div>' +
      (openRow
        ? '<button class="primary" id="hr-intern-time-out">Time Out</button>'
        : '<button class="primary" id="hr-intern-time-in" ' + (completedToday ? "disabled" : "") + '>Time In</button>') +
      '</div>' + (completedToday && !openRow ? '<p class="muted" style="margin-bottom:0">Today\'s attendance is complete.</p>' : "") + '</div>' +
      '<div class="card card-pad">' + table(["Date","Timed In","Timed Out","Rendered Hours"], ownRows.map((row) =>
        '<tr><td>' + esc(row.date) + '</td><td>' + esc(row.in) + '</td><td>' + esc(row.out || "—") + '</td><td>' + esc(row.hours || "—") + '</td></tr>'
      )) + '</div>';
  }

  function contractorTimeTracking() {
    const records = contractorRecords();
    const accountId = window.MTDemoAccounts.accountId("contractor");
    const openRow = records.attendance.find((row) => row.accountId === accountId && !row.out);
    setTimeout(() => {
      if ($("contractor-time-in")) $("contractor-time-in").onclick = () => {
        if (records.attendance.some((row) => row.accountId === accountId && !row.out)) return;
        const now = new Date();
        records.attendance.unshift({
          id:"ATT-IC-" + Date.now(),
          accountId,
          name:state.profileName,
          date:now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0"),
          in:formatDemoTime(now),
          out:"",
          hours:""
        });
        saveDemo();
        toast("Time In recorded.");
        render();
      };
      if ($("contractor-time-out")) $("contractor-time-out").onclick = () => {
        const row = records.attendance.find((item) => item.accountId === accountId && !item.out);
        if (!row) return;
        let outTime = formatDemoTime(new Date());
        let hours = window.MTInternHelpers.calculateRenderedHours(row.in, outTime);
        if (hours === null) {
          const later = new Date();
          later.setSeconds(later.getSeconds() + 1);
          outTime = formatDemoTime(later);
          hours = window.MTInternHelpers.calculateRenderedHours(row.in, outTime);
        }
        if (hours === null) {
          toast("Time Out could not be calculated.");
          return;
        }
        row.out = outTime;
        row.hours = hours.toFixed(2);
        saveDemo();
        toast("Time Out recorded and rendered hours updated.");
        render();
      };
    });
    const rendered = window.MTContractorHelpers.renderedHours(records.attendance);
    return header("Time Tracking", "Record your own attendance") +
      '<div class="grid-3"><div class="card stat"><strong>' + records.attendance.length + '</strong><span>Attendance records</span></div>' +
      '<div class="card stat"><strong>' + (openRow ? "Timed In" : "Timed Out") + '</strong><span>Current status</span></div>' +
      '<div class="card stat"><strong>' + rendered.toFixed(2) + '</strong><span>Rendered hours</span></div></div>' +
      '<div class="card card-pad"><div style="display:flex;justify-content:space-between;align-items:center"><div><strong>Current attendance</strong><p class="muted">' +
      (openRow ? "Time In recorded at " + esc(openRow.in) : "You are currently timed out.") +
      '</p></div><button class="primary" id="contractor-' + (openRow ? "time-out" : "time-in") + '">' + (openRow ? "Time Out" : "Time In") + '</button></div></div>' +
      '<div class="card card-pad" style="margin-top:12px"><button class="secondary" data-go-page="attendance">View My Attendance / Rendered Hours</button></div>';
  }

  function contractorAttendance() {
    const records = contractorRecords();
    const accountId = window.MTDemoAccounts.accountId("contractor");
    const ownRows = records.attendance.filter((row) => row.accountId === accountId);
    const rendered = window.MTContractorHelpers.renderedHours(ownRows);
    return header("My Attendance / Rendered Hours", "Your recorded attendance and calculated hours") +
      '<div class="grid-3"><div class="card stat"><strong>' + ownRows.length + '</strong><span>Attendance records</span></div>' +
      '<div class="card stat"><strong>' + ownRows.filter((row) => !row.out).length + '</strong><span>Open entries</span></div>' +
      '<div class="card stat"><strong>' + rendered.toFixed(2) + '</strong><span>Total rendered hours</span></div></div>' +
      '<div class="card card-pad">' + table(["Date","Timed In","Timed Out","Rendered Hours"], ownRows.map((row) =>
        '<tr><td>' + esc(row.date) + '</td><td>' + esc(row.in) + '</td><td>' + esc(row.out || "—") + '</td><td>' + esc(row.hours || "—") + '</td></tr>'
      )) + '</div>';
  }

  function internTimeTracking() {
    const name = state.profileName;
    const accountId = window.MTDemoAccounts.accountId("intern");
    const today = new Date();
    const dateKey = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
    const ownRows = window.MTInternHelpers.ownedAttendanceRecords(state.data.attendance, accountId);
    const openRow = ownRows.find((row) => !row.out);
    const completedToday = ownRows.some((row) => row.date === dateKey && row.out);
    setTimeout(() => {
      if ($("intern-time-in")) $("intern-time-in").onclick = () => {
        const currentRows = window.MTInternHelpers.ownedAttendanceRecords(state.data.attendance, accountId);
        if (openRow || completedToday || currentRows.some((row) => !row.out) ||
            currentRows.some((row) => row.date === dateKey && row.out)) return;
        const sod = String($("intern-sod").value || "").trim();
        if (!sod) {
          toast("SOD report is required before Time In.");
          $("intern-sod").focus();
          return;
        }
        const now = new Date();
        const ojt = internOjtRecord();
        state.data.attendance.unshift({
          id:"ATT-" + Date.now() + "-" + state.data.attendance.length,
          accountId,
          ojtId:ojt ? ojt.id : "",
          name,
          date: dateKey,
          in: formatDemoTime(now),
          out: "",
          hours: "",
          sod,
          eod:""
        });
        state.data.footprints.unshift({
          id:"ACT-" + Date.now(),
          user:name,
          module:"Time Tracking",
          action:"Timed in",
          record:"Attendance",
          result:"Success",
          time:formatDemoTime(now),
          description:"SOD submitted during Time In."
        });
        saveDemo();
        toast("Time In recorded and SOD saved.");
        render();
      };
      if ($("intern-time-out")) $("intern-time-out").onclick = () => {
        if (!openRow || openRow.out) return;
        const eod = String($("intern-eod").value || "").trim();
        if (!eod) {
          toast("EOD report is required before Time Out.");
          $("intern-eod").focus();
          return;
        }
        const now = new Date();
        openRow.out = formatDemoTime(now);
        openRow.eod = eod;
        openRow.hours = window.MTInternHelpers.calculateNetRenderedHours(openRow.in, openRow.out);
        if (openRow.hours === null) {
          openRow.out = "";
          openRow.eod = "";
          toast("Time Out could not be calculated.");
          return;
        }
        openRow.hours = openRow.hours.toFixed(2);
        reconcileInternOjtProgress();
        state.data.footprints.unshift({
          id:"ACT-" + Date.now(),
          user:name,
          module:"Time Tracking",
          action:"Timed out",
          record:"Attendance",
          result:"Success",
          time:openRow.out,
          description:"EOD submitted and rendered hours updated."
        });
        saveDemo();
        toast("Time Out recorded and rendered hours updated.");
        render();
      };
    });
    const progress = window.MTInternHelpers.ojtProgress(internOjtRecord());
    return header("Time Tracking / Rendered Hours", "Your attendance and daily reports") +
      '<div class="grid-3"><div class="card stat"><strong>' + ownRows.length + '</strong><span>Attendance records</span></div><div class="card stat"><strong>' + (openRow ? "Timed In" : "Timed Out") + '</strong><span>Current status</span></div><div class="card stat"><strong>' + progress.rendered.toFixed(2) + '</strong><span>Rendered hours</span></div></div>' +
      '<div class="card card-pad" style="margin-bottom:12px"><div class="grid-2">' +
      (!openRow
        ? '<label class="field">SOD report<textarea id="intern-sod" placeholder="Describe your start-of-day plan" ' + (completedToday ? 'disabled' : 'required') + '></textarea></label><div style="display:flex;align-items:flex-end"><button class="primary" id="intern-time-in" ' + (completedToday ? "disabled" : "") + '>Time In</button></div>'
        : '<label class="field">EOD report<textarea id="intern-eod" placeholder="Summarize completed work" required></textarea></label><div style="display:flex;align-items:flex-end"><button class="primary" id="intern-time-out">Time Out</button></div>') +
      '</div>' + (completedToday && !openRow ? '<p class="muted" style="margin-bottom:0">Today\'s completed attendance already has Time In and Time Out.</p>' : "") + '</div>' +
      '<div class="card card-pad">' + table(["Date","Timed In","Timed Out","Rendered","SOD","EOD"], ownRows.map((row) =>
        '<tr><td>' + esc(row.date) + '</td><td>' + esc(row.in) + '</td><td>' + esc(row.out || "—") + '</td><td>' + esc(row.hours || "—") + '</td><td>' + esc(row.sod || "—") + '</td><td>' + esc(row.eod || "—") + '</td></tr>'
      )) + '</div>';
  }

  function timeTracking() {
    if (state.role === "hr_admin") return hrAdminTimeTracking();
    if (state.role === "management") return hrAdminTimeTracking();
    if (state.role === "hr_intern") return hrInternTimeTracking();
    if (state.role === "contractor") return contractorTimeTracking();
    if (state.role === "intern") return internTimeTracking();
    if (state.role === "oic") {
      const attendance = oicAssignedRecords(state.data.attendance, "name");
      const query = state.oicTimeSearch.trim().toLowerCase();
      const status = state.oicTimeStatus;
      const rows = attendance.filter((row) =>
        (status === "All statuses" || (status === "Completed" ? !!row.out : !row.out)) &&
        (!query || [row.name,row.date,row.in,row.out,row.sod,row.eod].join(" ").toLowerCase().includes(query)));
      const hoursFor = (row) => calculateDemoAttendanceHours(row) || 0;
      const totalHours = rows.reduce((total,row) => total + hoursFor(row), 0);
      setTimeout(() => {
        const search = $("oic-time-search");
        if (search) search.oninput = () => { state.oicTimeSearch = search.value; render(); };
        const filter = $("oic-time-status");
        if (filter) filter.onchange = () => { state.oicTimeStatus = filter.value; render(); };
      });
      return header("Time Tracking", "Attendance and rendered hours for assigned personnel") +
        '<div class="grid-3"><div class="card stat"><strong>' + rows.length + '</strong><span>Visible attendance records</span></div>' +
        '<div class="card stat"><strong>' + rows.filter((row) => !row.out).length + '</strong><span>Open sessions</span></div>' +
        '<div class="card stat"><strong>' + totalHours.toFixed(2) + '</strong><span>Rendered hours</span></div></div>' +
        '<div class="card card-pad"><div class="toolbar"><input id="oic-time-search" type="search" placeholder="Search assigned attendance" value="' +
        esc(state.oicTimeSearch) + '"><select id="oic-time-status">' +
        ["All statuses","Active","Completed"].map((item) => '<option' + (item === status ? " selected" : "") + '>' + item + '</option>').join("") +
        '</select></div>' +
        table(["Name","Date","Time In","Time Out","SOD","EOD","Rendered Hours","Status"], rows.map((row) =>
          '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.date) + '</td><td>' + esc(row.in) + '</td><td>' + esc(row.out || "—") +
          '</td><td>' + esc(row.sod || "—") + '</td><td>' + esc(row.eod || "—") + '</td><td>' +
          (hoursFor(row) ? hoursFor(row).toFixed(2) + " hrs" : "—") + '</td><td>' + badge(row.out ? "Completed" : "Active") + '</td></tr>'
        )) + '</div>';
    }
    setTimeout(() => {
      if ($("time-toggle")) $("time-toggle").onclick = () => {
        const button = $("time-toggle");
        button.textContent = button.textContent.includes("In") ? "Time Out" : "Time In";
        toast(button.textContent === "Time Out" ? "Time In recorded in this demo." : "Time Out recorded in this demo.");
      };
    });
    return header("Time Tracking & Footprints", "Attendance, rendered hours, and activity") +
      '<div class="tabs"><button class="tab active">Time Tracking</button><button class="tab">Rendered Hours</button><button class="tab">Footprints</button></div>' +
      '<div class="card card-pad"><div style="display:flex;justify-content:space-between;align-items:center"><div><strong>Current shift</strong><p class="muted">Today · 8:00 AM</p></div><button class="primary" id="time-toggle">Time In</button></div></div>' +
      '<div class="card card-pad" style="margin-top:12px"><div class="toolbar"><input type="search" placeholder="Search name"><select><option>All statuses</option><option>Active</option><option>Completed</option></select></div>' +
      table(["Name","Status","Timed In","Timed Out","Rendered"], state.data.attendance.map((row) =>
        '<tr><td>' + esc(row.name) + '</td><td>' + badge(row.out ? "Completed" : "Active") + '</td><td>' + esc(row.in) + '</td><td>' + esc(row.out || "—") + '</td><td class="text-right">' + esc(row.hours || "—") + (row.hours ? " hrs" : "") + '</td></tr>'
      )) + '</div>';
  }
  function hrAdminTimeTracking() {
    const editable = state.role === "management";
    const ojtNames = new Set(state.data.ojt.map((row) => row.name));
    const manpowerRows = state.data.attendance.filter((row) => {
      const person = state.data.employees.find((employee) => employee.name === row.name);
      return !!person && person.role !== "Intern";
    });
    const ojtRows = state.data.attendance.filter((row) => {
      const person = state.data.employees.find((employee) => employee.name === row.name);
      return ojtNames.has(row.name) || !!person && person.role === "Intern";
    });
    const isOjt = state.hrAdminAttendanceTab === "OJT";
    const source = isOjt ? ojtRows : manpowerRows;
    const query = state.hrAdminAttendanceSearch.trim().toLowerCase();
    const rows = source.filter((row) =>
      !query || [row.name,row.date,row.in,row.out,row.sod,row.eod].join(" ").toLowerCase().includes(query));
    const hoursFor = (row) => calculateDemoAttendanceHours(row) || 0;
    const totalHours = rows.reduce((total,row) => total + hoursFor(row), 0);
    setTimeout(() => {
      bindHrAdminSearch("hr-admin-attendance-search", "hrAdminAttendanceSearch");
      document.querySelectorAll("[data-hr-admin-attendance-tab]").forEach((button) => {
        button.onclick = () => { state.hrAdminAttendanceTab = button.dataset.hrAdminAttendanceTab; render(); };
      });
      if (editable) document.querySelectorAll("[data-management-attendance-edit]").forEach((button) => {
        button.onclick = () => editManagementAttendance(Number(button.dataset.managementAttendanceEdit));
      });
    });
    return header("Attendance & Rendered Hours", "Review recorded manpower and OJT attendance separately") +
      '<div class="tabs"><button class="tab ' + (!isOjt ? "active" : "") + '" data-hr-admin-attendance-tab="Manpower">Manpower Attendance (' +
      manpowerRows.length + ')</button><button class="tab ' + (isOjt ? "active" : "") +
      '" data-hr-admin-attendance-tab="OJT">OJT Attendance (' + ojtRows.length + ')</button></div>' +
      '<div class="grid-3"><div class="card stat"><strong>' + rows.length + '</strong><span>Visible records</span></div>' +
      '<div class="card stat"><strong>' + rows.filter((row) => !row.out).length + '</strong><span>Open sessions</span></div>' +
      '<div class="card stat"><strong>' + totalHours.toFixed(2) + '</strong><span>Rendered hours</span></div></div>' +
      '<div class="card card-pad"><div class="toolbar"><input id="hr-admin-attendance-search" type="search" placeholder="Search name or date" value="' +
      esc(state.hrAdminAttendanceSearch) + '"></div>' +
      table(["Name","Date","Time In","Time Out","SOD","EOD","Rendered Hours","Status"].concat(editable ? ["Action"] : []), rows.map((row) =>
        '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.date) + '</td><td>' + esc(row.in) + '</td><td>' + esc(row.out || "—") +
        '</td><td>' + esc(row.sod || "—") + '</td><td>' + esc(row.eod || "—") + '</td><td>' + hoursFor(row).toFixed(2) +
        ' hrs</td><td>' + badge(row.out ? "Completed" : "Active") + '</td>' +
        (editable ? '<td><button class="secondary" data-management-attendance-edit="' + state.data.attendance.indexOf(row) + '">Manage</button></td>' : "") +
        '</tr>'
      )) + '</div>';
  }
  function editManagementAttendance(index) {
    if (state.role !== "management") {
      toast("Attendance management is restricted to Management.");
      return;
    }
    const row = state.data.attendance[index];
    if (!row) {
      toast("Attendance record was not found.");
      return;
    }
    const clockInput = (value) => {
      const match = /^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})(?::\d{2})?\s+(AM|PM)$/i.exec(String(value || ""));
      if (!match) return "";
      let hour = Number(match[2]) % 12;
      if (match[4].toUpperCase() === "PM") hour += 12;
      return String(hour).padStart(2,"0") + ":" + match[3];
    };
    modal("Manage Attendance",
      '<form id="management-attendance-form"><div class="grid-2"><label class="field">Personnel<span>' + esc(row.name) +
      '</span></label><label class="field">Date<input name="date" type="date" value="' + esc(row.date || "") + '" required></label>' +
      '<label class="field">Time In<input name="timeIn" type="time" value="' + clockInput(row.in) + '" required></label>' +
      '<label class="field">Time Out<input name="timeOut" type="time" value="' + clockInput(row.out) + '"></label>' +
      '<label class="field">SOD<input name="sod" value="' + esc(row.sod || "") + '"></label>' +
      '<label class="field">EOD<input name="eod" value="' + esc(row.eod || "") + '"></label></div>' +
      '<div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button>' +
      '<button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("#modal-root [data-close-modal]").onclick = closeModal;
    $("management-attendance-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const date = String(form.get("date") || "");
      const timeIn = String(form.get("timeIn") || "");
      const timeOut = String(form.get("timeOut") || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !timeIn ||
          Number.isNaN(new Date(date + "T" + timeIn + ":00Z").getTime()) ||
          new Date(date + "T00:00:00Z").toISOString().slice(0,10) !== date) {
        toast("Enter a valid attendance date and Time In.");
        return;
      }
      const formatTime = (clock) => {
        const parts = clock.split(":");
        const hour = Number(parts[0]);
        const minute = parts[1];
        const meridiem = hour >= 12 ? "PM" : "AM";
        const displayHour = hour % 12 || 12;
        return date + " " + String(displayHour).padStart(2,"0") + ":" + minute + ":00 " + meridiem;
      };
      const nextIn = formatTime(timeIn);
      const nextOut = timeOut ? formatTime(timeOut) : "";
      const hours = nextOut ? calculateDemoAttendanceHours({ in:nextIn, out:nextOut }) : null;
      if (nextOut && hours === null) {
        toast("Time Out must be later than Time In on the same date.");
        return;
      }
      Object.assign(row, {
        date,
        in:nextIn,
        out:nextOut,
        hours:hours === null ? "" : hours.toFixed(2),
        sod:String(form.get("sod") || "").trim(),
        eod:String(form.get("eod") || "").trim()
      });
      saveDemo(); closeModal(); render(); toast("Attendance record updated in this demo.");
    };
  }

  function footprints() {
    setTimeout(() => {
      const search = $("footprint-search");
      if (search) search.oninput = () => { state.footprintSearch = search.value; render(); };
    });
    const query = state.footprintSearch.toLowerCase();
    const rows = state.data.footprints.filter((row) => !query || (row.user + " " + row.module + " " + row.action + " " + row.description).toLowerCase().includes(query));
    return header("Footprints", "Readable local activity history") +
      '<div class="toolbar"><input id="footprint-search" type="search" placeholder="Search user or activity" value="' + esc(state.footprintSearch) + '"><select><option>All modules</option><option>Requests</option><option>Documents</option><option>Time Tracking</option></select><button class="icon-button" title="Refresh">↻</button></div>' +
      '<div class="card card-pad">' + table(["Timestamp","User","Module","Action","Record","Result","Description"], rows.map((row) =>
        '<tr><td class="nowrap">' + esc(row.time) + '</td><td>' + esc(row.user) + '</td><td>' + esc(row.module) + '</td><td>' + esc(row.action) + '</td><td>' + esc(row.record) + '</td><td>' + badge(row.result) + '</td><td>' + esc(row.description) + '</td></tr>'
      )) + '</div>';
  }

  function finance() {
    if (state.role === "hr_intern") return hrInternFinance();
    if (state.role === "hr_admin") return hrAdminFinance();
    if (state.role === "management") return managementFinance();
    setTimeout(() => {
      if ($("create-finance")) $("create-finance").onclick = createFinance;
    });
    return header("Finance & Payslips", "Demonstration financial records",
      ["management","hr_admin"].includes(state.role) ? '<button class="primary" id="create-finance">Create Record</button>' : "") +
      '<div class="stats"><div class="card stat"><strong>' + state.data.finance.length + '</strong><span>Records</span></div><div class="card stat"><strong>' + state.data.finance.filter((row) => row.status === "Published").length + '</strong><span>Published</span></div><div class="card stat"><strong>69,000</strong><span>Demo total</span></div></div>' +
      '<div class="card card-pad">' + table(["Employee","Period","Description","Amount","Status","Action"], state.data.finance.map((row) =>
        '<tr><td>' + esc(row.employee) + '</td><td>' + esc(row.period) + '</td><td>' + esc(row.description) + '</td><td>' + esc(row.amount) + '</td><td>' + badge(row.status) + '</td><td><button class="secondary" data-finance-view="' + esc(row.id) + '">View / Print</button></td></tr>'
      )) + '</div>';
  }
  function hrAdminFinance() {
    const totalPublished = state.data.finance.filter((row) => row.status === "Published").reduce((total,row) => {
      const amount = Number(String(row.amount || "").replace(/[^0-9.-]/g,""));
      return total + (Number.isFinite(amount) ? amount : 0);
    }, 0);
    setTimeout(() => {
      document.querySelectorAll("[data-hr-finance-view]").forEach((button) => {
        button.onclick = () => {
          const row = state.data.finance.find((item) => item.id === button.dataset.hrFinanceView);
          if (!row) return;
          modal("Finance Record",
            '<div class="field-grid"><label class="field">Employee<span>' + esc(row.employee) + '</span></label>' +
            '<label class="field">Period<span>' + esc(row.period) + '</span></label>' +
            '<label class="field">Description<span>' + esc(row.description) + '</span></label>' +
            '<label class="field">Amount<span>' + esc(row.amount) + '</span></label>' +
            '<label class="field">Status<span>' + badge(row.status) + '</span></label></div>');
        };
      });
    });
    return header("Finance Records", "Authorized finance visibility; publishing and administration remain restricted") +
      '<div class="stats"><div class="card stat"><strong>' + state.data.finance.length + '</strong><span>Records</span></div>' +
      '<div class="card stat"><strong>' + state.data.finance.filter((row) => row.status === "Published").length + '</strong><span>Published</span></div>' +
      '<div class="card stat"><strong>Php ' + totalPublished.toLocaleString("en-PH",{minimumFractionDigits:2,maximumFractionDigits:2}) +
      '</strong><span>Published total</span></div></div>' +
      '<div class="card card-pad">' + table(["Employee","Period","Description","Amount","Status","Action"], state.data.finance.map((row) =>
        '<tr><td>' + esc(row.employee) + '</td><td>' + esc(row.period) + '</td><td>' + esc(row.description) + '</td><td>' + esc(row.amount) +
        '</td><td>' + badge(row.status) + '</td><td><button class="secondary" data-hr-finance-view="' + esc(row.id) + '">View</button></td></tr>'
      )) + '</div>';
  }
  function managementFinance() {
    const query = state.managementFinanceSearch.trim().toLowerCase();
    const status = state.managementFinanceStatus;
    const rows = state.data.finance.filter((row) =>
      (status === "All statuses" || row.status === status) &&
      (!query || [row.employee,row.period,row.description,row.amount,row.status].join(" ").toLowerCase().includes(query)));
    const published = state.data.finance.filter((row) => row.status === "Published");
    const totalPublished = published.reduce((total,row) => {
      const amount = Number(String(row.amount || "").replace(/[^0-9.-]/g,""));
      return total + (Number.isFinite(amount) ? amount : 0);
    }, 0);
    const statuses = ["All statuses"].concat(Array.from(new Set(state.data.finance.map((row) => row.status))));
    setTimeout(() => {
      bindHrAdminSearch("management-finance-search", "managementFinanceSearch");
      const filter = $("management-finance-status");
      if (filter) filter.onchange = () => { state.managementFinanceStatus = filter.value; render(); };
      document.querySelectorAll("[data-management-finance-edit]").forEach((button) => {
        button.onclick = () => editManagementFinance(button.dataset.managementFinanceEdit);
      });
      document.querySelectorAll("[data-management-finance-publish]").forEach((button) => {
        button.onclick = () => {
          const row = state.data.finance.find((item) => item.id === button.dataset.managementFinancePublish);
          if (!row || row.status !== "Draft") return;
          row.status = "Published";
          saveDemo(); render(); toast("Finance record published in this demo.");
        };
      });
      if ($("create-finance")) $("create-finance").onclick = createFinance;
    });
    return header("Finance Records", "Manage local demo finance records and publication status",
      '<button class="primary" id="create-finance">Create Record</button>') +
      '<div class="stats"><div class="card stat"><strong>' + state.data.finance.length + '</strong><span>Records</span></div>' +
      '<div class="card stat"><strong>' + published.length + '</strong><span>Published</span></div>' +
      '<div class="card stat"><strong>Php ' + totalPublished.toLocaleString("en-PH",{minimumFractionDigits:2,maximumFractionDigits:2}) +
      '</strong><span>Published total</span></div></div>' +
      '<div class="card card-pad"><div class="toolbar"><input id="management-finance-search" type="search" placeholder="Search finance records" value="' +
      esc(state.managementFinanceSearch) + '"><select id="management-finance-status">' + statuses.map((item) =>
        '<option' + (item === status ? " selected" : "") + '>' + esc(item) + '</option>'
      ).join("") + '</select></div>' +
      table(["Employee","Period","Description","Amount","Status","Actions"], rows.map((row) =>
        '<tr><td>' + esc(row.employee) + '</td><td>' + esc(row.period) + '</td><td>' + esc(row.description) + '</td><td>' +
        esc(row.amount) + '</td><td>' + badge(row.status) + '</td><td><button class="secondary" data-management-finance-edit="' +
        esc(row.id) + '">Edit / View</button>' + (row.status === "Draft" ?
          ' <button class="primary" data-management-finance-publish="' + esc(row.id) + '">Publish</button>' : "") + '</td></tr>'
      )) + '</div>';
  }
  function editManagementFinance(id) {
    const row = state.data.finance.find((item) => item.id === id);
    if (!row) return;
    const amount = Number(String(row.amount || "").replace(/[^0-9.-]/g,""));
    const currency = String(row.amount || "").trim().startsWith("$") ? "USD" : "Php";
    modal("Edit Finance Record",
      '<form id="management-finance-form"><div class="grid-2"><label class="field">Employee<select name="employee">' +
      state.data.employees.map((person) => '<option' + (row.employee === person.name ? " selected" : "") + '>' + esc(person.name) + '</option>').join("") +
      '</select></label><label class="field">Period<input name="period" value="' + esc(row.period) + '" required></label>' +
      '<label class="field" style="grid-column:1/-1">Description<textarea name="description" required>' + esc(row.description) +
      '</textarea></label><label class="field">Currency<select name="currency"><option' + (currency === "Php" ? " selected" : "") +
      '>Php</option><option' + (currency === "USD" ? " selected" : "") + '>USD</option></select></label>' +
      '<label class="field">Amount<input name="amount" type="number" min="0" step="0.01" value="' + (Number.isFinite(amount) ? amount : 0) +
      '" required></label><label class="field">Status<select name="status">' + ["Draft","Published"].map((item) =>
        '<option' + (row.status === item ? " selected" : "") + '>' + item + '</option>'
      ).join("") + '</select></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button>' +
      '<button type="submit" class="primary">Save Changes</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("management-finance-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const period = String(form.get("period") || "").trim();
      const description = String(form.get("description") || "").trim();
      const value = Number(form.get("amount"));
      if (!period || !description || !Number.isFinite(value) || value < 0) {
        toast("Enter a period, description, and valid non-negative amount.");
        return;
      }
      const prefix = form.get("currency") === "USD" ? "$" : "Php ";
      Object.assign(row, {
        employee:String(form.get("employee") || ""),
        period,
        description,
        amount:prefix + value.toLocaleString("en-PH",{minimumFractionDigits:2,maximumFractionDigits:2}),
        status:String(form.get("status") || "Draft")
      });
      saveDemo(); closeModal(); render(); toast("Finance record updated in this demo.");
    };
  }
  function hrInternFinance() {
    const accountId = window.MTDemoAccounts.accountId("hr_intern");
    const rows = hrInternRecords().finance.filter((row) =>
      row.accountId === accountId && row.status === "Published");
    setTimeout(() => {
      document.querySelectorAll("[data-hr-finance-view]").forEach((button) => {
        button.onclick = () => {
          const row = rows.find((item) => item.id === button.dataset.hrFinanceView);
          if (!row) return;
          modal("Published Finance Record",
            '<div class="field-grid"><label class="field">Period<span>' + esc(row.period) + '</span></label>' +
            '<label class="field">Description<span>' + esc(row.description) + '</span></label>' +
            '<label class="field">Amount<span>' + esc(row.amount) + '</span></label>' +
            '<label class="field">Status<span>' + badge(row.status) + '</span></label></div>');
        };
      });
    });
    return header("Finance", "Your published finance information only") +
      '<div class="card card-pad">' + table(["Period","Description","Amount","Status","Action"], rows.map((row) =>
        '<tr><td>' + esc(row.period) + '</td><td>' + esc(row.description) + '</td><td>' + esc(row.amount) + '</td><td>' + badge(row.status) +
        '</td><td><button class="secondary" data-hr-finance-view="' + esc(row.id) + '">View</button></td></tr>'
      )) + '</div>';
  }
  function createFinance() {
    if (state.role !== "management") {
      toast("Finance record creation is restricted to Management.");
      return;
    }
    modal("Create Finance Record",
      '<form id="finance-form"><div class="grid-2"><label class="field">Employee<select name="employee">' + state.data.employees.map((row) => '<option>' + esc(row.name) + '</option>').join("") + '</select></label><label class="field">Period<input name="period" value="January 2027"></label><label class="field" style="grid-column:1/-1">Description<textarea name="description" required style="resize:none">Monthly salary</textarea></label><label class="field">Currency<select name="currency"><option>Php</option><option>USD</option></select></label><label class="field">Amount<input name="amount" type="number" min="0" step="0.01" value="1500"></label></div><div class="modal-actions"><button type="button" class="secondary" data-close-modal>Cancel</button><button type="submit" class="primary">Save</button></div></form>');
    document.querySelector("[data-close-modal]").onclick = closeModal;
    $("finance-form").onsubmit = (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const employee = String(form.get("employee") || "");
      const period = String(form.get("period") || "").trim();
      const description = String(form.get("description") || "").trim();
      const value = Number(form.get("amount"));
      if (!state.data.employees.some((person) => person.name === employee) || !period || !description ||
          !Number.isFinite(value) || value < 0) {
        toast("Choose an employee and enter a period, description, and valid non-negative amount.");
        return;
      }
      const currency = form.get("currency") === "Php" ? "Php " : "$";
      const amount = value.toLocaleString("en-PH",{minimumFractionDigits:2,maximumFractionDigits:2});
      state.data.finance.unshift({
        id:"FIN-" + (100 + state.data.finance.length),
        employee,
        period,
        description,
        amount:currency + amount,
        status:"Draft"
      });
      saveDemo(); closeModal(); toast("Finance record created in this demo."); render();
    };
  }

  function render() {
    if (state.page === "account-management" && state.role !== "management") {
      state.page = "dashboard";
    }
    if (state.role === "oic" && !window.MTOICDemoHelpers.isPageAllowed(state.page)) {
      state.page = "dashboard";
    }
    if (state.role === "hr_admin" && !window.MTHRAdminDemoHelpers.allowedPages().includes(state.page)) {
      state.page = "dashboard";
    }
    if (state.role === "intern" && !window.MTInternHelpers.isPageAllowed("intern", state.page)) {
      state.page = "dashboard";
    }
    if (state.role === "contractor" && !window.MTContractorHelpers.allowedPages().includes(state.page)) {
      state.page = "dashboard";
    }
    if (state.role === "hr_intern" && !window.MTHRInternHelpers.allowedPages().includes(state.page)) {
      state.page = "dashboard";
    }
    if (!productionMode && state.role === "intern" && reconcileInternOjtProgress()) saveDemo();
    $("active-role-label").textContent = roleNames[state.role];
    $("role-switcher").value = state.role;
    nav();
    const renderers = {
      dashboard, profile, requests:requestHub, history, calendar, announcements,
      hr:hrAdmin, ojt, manpower, documents, reports, time:timeTracking,
      attendance:contractorAttendance, footprints, finance,
      assignedpersonnel:oicAssignedPersonnelPage,
      "ojt-info":hrInternOjtInfo,
      "ojt-applications":hrInternOjtApplications,
      "ojt-masterlist":hrInternOjtMasterlist,
      onboarding:hrInternOnboarding
    };
    const renderer = renderers[state.page] || dashboard;
    const productionManpowerPage = productionMode && state.page === "manpower" &&
      ["management","hr_admin","hr_intern"].includes(state.role);
    const productionOjtPage = productionMode && (
      (["management","hr_admin","hr_intern"].includes(state.role) && state.page === "ojt") ||
      (state.role === "hr_intern" && ["ojt-info","ojt-applications","ojt-masterlist","onboarding"].includes(state.page))
    );
    const productionOicAssignedPage = productionMode && state.page === "assignedpersonnel" && state.role === "oic";
    const productionOicOjtPage = productionMode && state.page === "ojt" && state.role === "oic";
    const productionTimePage = productionMode &&
      (state.page === "time" || state.page === "attendance" ||
        (state.page === "ojt" && state.role === "intern"));
    if (productionMode && window.MTTimeFootprints && typeof window.MTTimeFootprints.unmount === "function" && !productionTimePage) {
      window.MTTimeFootprints.unmount();
    }
    if (productionMode && window.MTOICOjtInformation && typeof window.MTOICOjtInformation.unmount === "function" && !productionOicOjtPage) {
      window.MTOICOjtInformation.unmount();
    }
    if (productionMode && window.MTOjtInformation && typeof window.MTOjtInformation.unmount === "function" && !productionOjtPage) {
      window.MTOjtInformation.unmount();
    }
    if (productionMode && window.MTManpowerATS && typeof window.MTManpowerATS.unmount === "function" && !productionManpowerPage) {
      window.MTManpowerATS.unmount();
    }
    if (productionMode && window.MTOICAssignedPersonnel && typeof window.MTOICAssignedPersonnel.unmount === "function" && !productionOicAssignedPage) {
      window.MTOICAssignedPersonnel.unmount();
    }
    if (productionOicAssignedPage) {
      $("page-root").innerHTML = '<div id="production-oic-assigned-personnel"></div>';
      const assignedHost = $("production-oic-assigned-personnel");
      if (window.MTOICAssignedPersonnel && typeof window.MTOICAssignedPersonnel.mount === "function" &&
          window.MTOICAssignedPersonnel.mount(assignedHost)) {
        return;
      }
      assignedHost.innerHTML = '<div class="card card-pad"><p class="danger-text" role="alert">Assigned Personnel is unavailable. Refresh the application or contact an administrator.</p></div>';
      return;
    }
    if (productionOicOjtPage) {
      $("page-root").innerHTML = '<div id="production-oic-ojt-information"></div>';
      const ojtHost = $("production-oic-ojt-information");
      if (window.MTOICOjtInformation && typeof window.MTOICOjtInformation.mount === "function" &&
          window.MTOICOjtInformation.mount(ojtHost)) {
        return;
      }
      if (productionManpowerPage) {
        $("page-root").innerHTML = '<div id="production-manpower-ats"></div>';
        const manpowerHost = $("production-manpower-ats");
        if (window.MTManpowerATS && typeof window.MTManpowerATS.mount === "function" &&
            window.MTManpowerATS.mount(manpowerHost)) {
          return;
        }
        manpowerHost.innerHTML = '<div class="card card-pad"><p class="danger-text" role="alert">Production manpower data is unavailable. Refresh the application or contact an administrator.</p></div>';
        return;
      }
      if (productionOjtPage) {
        $("page-root").innerHTML = '<div id="production-ojt-information"></div>';
        const ojtHost = $("production-ojt-information");
        const section = state.page === "ojt-masterlist" ? "masterlist" :
          state.page === "onboarding" ? "onboarding" : "applications";
        if (window.MTOjtInformation && typeof window.MTOjtInformation.mount === "function" &&
            window.MTOjtInformation.mount(ojtHost, section)) {
          return;
        }
        ojtHost.innerHTML = '<div class="card card-pad"><p class="danger-text" role="alert">Production OJT records are unavailable. Refresh the application or contact an administrator.</p></div>';
        return;
      }
      ojtHost.innerHTML = '<div class="card card-pad"><p class="danger-text" role="alert">OIC OJT Information is unavailable. Refresh the application or contact an administrator.</p></div>';
      return;
    }
    if (productionTimePage) {
      $("page-root").innerHTML = '<div id="production-time-footprints"></div>';
      const timeHost = $("production-time-footprints");
      if (window.MTTimeFootprints && typeof window.MTTimeFootprints.mount === "function" &&
          window.MTTimeFootprints.mount(timeHost, state.page === "ojt" ? "hours" : "time")) {
        return;
      }
      timeHost.innerHTML = '<div class="card card-pad"><p class="danger-text" role="alert">Production attendance is unavailable. Refresh the application or contact an administrator.</p></div>';
      return;
    }
    if (state.page === "account-management") {
      $("page-root").innerHTML = '<div id="tab-hr-content" class="account-management-page"></div>';
      const accountHost = $("tab-hr-content");
      if (window.MTHR && typeof window.MTHR.renderAccountManagement === "function") {
        window.MTHR.renderAccountManagement(accountHost);
      } else {
        accountHost.innerHTML = '<p class="danger-text" role="alert">Account Management is unavailable. Please refresh and try again.</p>';
      }
      return;
    }
    $("page-root").innerHTML = renderer();
    if (productionMode && state.page === "profile") {
      const user = window.MTAuth && window.MTAuth.getUser();
      const details = $("personal-profile-details");
      if (user && details && window.MTProfileRecords) {
        window.MTProfileRecords.renderDetails(details, user.id);
      } else if (details) {
        details.innerHTML = '<p class="danger-text" role="alert">Personal details are unavailable because the profile service did not load.</p>';
      }
      if (user && !String(user.fullName || user.full_name || "").trim()) {
        const nameFeedback = $("production-profile-name-feedback");
        const reportNameError = () => {
          if (state.page !== "profile" || !window.MTAuth || !window.MTAuth.getUser() ||
              window.MTAuth.getUser().id !== user.id) return;
          if (nameFeedback) {
            nameFeedback.className = "danger-text";
            nameFeedback.textContent = "The linked personnel name could not be loaded.";
          }
        };
        if (!window.MTDataService || typeof window.MTDataService.select !== "function") {
          reportNameError();
        } else {
          window.MTDataService.select("personnel", {
            columns: "profile_id,details",
            filters: [{ column: "profile_id", value: user.id }]
          }).then((result) => {
            const activeUser = window.MTAuth && window.MTAuth.getUser();
            if (state.page !== "profile" || !activeUser || activeUser.id !== user.id) return;
            if (!result || !Array.isArray(result.data)) throw new Error("Unexpected personnel name response.");
            const names = new Set(result.data.map((row) =>
              row && row.details && typeof row.details.full_name === "string" ? row.details.full_name.trim() : ""
            ).filter(Boolean));
            if (names.size !== 1) {
              if (nameFeedback) nameFeedback.textContent = "No unambiguous linked personnel name is available.";
              return;
            }
            const fullName = Array.from(names)[0];
            user.fullName = fullName;
            user.full_name = fullName;
            document.querySelectorAll("[data-profile-full-name]").forEach((field) => field.textContent = fullName);
            const avatar = document.querySelector("[data-profile-avatar]");
            if (avatar) avatar.textContent = (fullName.match(/[A-Z]/g) || ["M"]).slice(0,2).join("");
          }).catch(reportNameError);
        }
      }
      const passwordForm = $("production-password-form");
      if (passwordForm) passwordForm.onsubmit = async (event) => {
        event.preventDefault();
        const password = passwordForm.elements.password.value;
        const confirmation = passwordForm.elements.confirm_password.value;
        const feedback = $("production-password-feedback");
        const submit = passwordForm.querySelector('button[type="submit"]');
        if (password.length < 8 || password !== confirmation) {
          feedback.className = "danger-text";
          feedback.textContent = password.length < 8
            ? "Password must contain at least 8 characters."
            : "The passwords do not match.";
          return;
        }
        submit.disabled = true;
        feedback.className = "muted";
        feedback.textContent = "Updating password...";
        try {
          const result = await window.MTAuth.changePassword(password);
          if (!result || !result.ok) throw new Error(result && result.error || "Password could not be changed.");
          passwordForm.reset();
          feedback.className = "success-text";
          feedback.textContent = "Password changed successfully.";
        } catch (error) {
          feedback.className = "danger-text";
          feedback.textContent = error && error.message || "Password could not be changed. Please try again.";
        } finally {
          submit.disabled = false;
        }
      };
    }
    document.querySelectorAll("[data-go-page]").forEach((button) => button.onclick = () => {
      state.page = button.dataset.goPage;
      render();
    });
  }

  $("role-switcher").onchange = (event) => {
    if (productionMode) {
      event.preventDefault();
      event.target.value = state.role;
      return;
    }
    saveAccountProfile();
    state.role = event.target.value;
    state.page = "dashboard";
    applyAccountProfile();
    applyAccountAcknowledgements();
    saveDemo();
    render();
    toast("Switched to " + roleNames[state.role] + " demonstration account.");
  };
  $("mobile-menu").onclick = () => $("sidebar").classList.toggle("open");
  if (!productionMode) {
    render();
  } else {
    const switcher = $("role-switcher");
    if (switcher) switcher.style.display = "none";
    $("role-switcher").closest(".role-switcher").style.display = "none";
    const banner = document.querySelector(".demo-banner");
    if (banner) banner.style.display = "none";
    document.querySelector(".eyebrow").textContent = "Authenticated workspace";
    $("sidebar").style.display = "none";
    $("page-root").innerHTML = "";
  }

  window.MTFrontendActivate = function(profile) {
    if (!productionMode) return false;
    const normalized = profile.role === "independent_contractor" || profile.role === "contractor"
      ? "contractor"
      : profile.role;
    if (!roleNames[normalized] || profile.status !== "active") return false;
    if (productionApplicants.owner && productionApplicants.owner !== profile.id + "|" + normalized) resetProductionApplicants();
    state.role = normalized;
    state.page = "dashboard";
    state.profileName = profile.fullName || profile.full_name || profile.email || "";
    state.profileEmail = profile.email || "";
    state.profileContact = profile.contact || "";
    window.MTFrontendCreateApplicant = ["management","hr_admin"].includes(normalized)
      ? function() {
        if (!productionApplicantManager()) return;
        state.hrAdminManpowerTab = "ATS";
        createHrAdminApplicant();
      }
      : null;
    $("sidebar").style.display = "";
    $("active-role-label").textContent = roleNames[state.role];
    document.querySelector(".eyebrow").textContent = "Authenticated workspace";
    render();
    return true;
  };

  window.MTFrontendDeactivate = function() {
    if (!productionMode) return;
    resetProductionApplicants();
    window.MTFrontendCreateApplicant = null;
    if (window.MTManpowerATS && typeof window.MTManpowerATS.unmount === "function") window.MTManpowerATS.unmount();
    if (window.MTOjtInformation && typeof window.MTOjtInformation.unmount === "function") window.MTOjtInformation.unmount();
    state.role = "management";
    state.page = "dashboard";
    state.profileName = "";
    state.profileEmail = "";
    $("sidebar").style.display = "none";
    $("page-root").innerHTML = "";
  };
})();
