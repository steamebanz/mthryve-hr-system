window.MOCK_DATA = {
  employees: [
    {id:"EMP-001",name:"Ana Reyes",role:"Employee",department:"Live Operations",position:"Live Anchor",status:"Active",email:"ana.reyes@example.demo"},
    {id:"EMP-002",name:"Jun Santos",role:"Employee",department:"Live Operations",position:"Live Anchor",status:"Active",email:"jun.santos@example.demo"},
    {id:"EMP-003",name:"Mia Lim",role:"Employee",department:"Marketing",position:"Graphic Artist",status:"Active",email:"mia.lim@example.demo"},
    {id:"EMP-004",name:"Carla Go",role:"Employee",department:"Business Development",position:"Client Success Manager",status:"Inactive",email:"carla.go@example.demo"},
    {id:"INT-001",name:"Samantha Nicole",role:"Intern",department:"Marketing",position:"Marketing Intern",status:"Active",email:"samantha.nicole@example.demo"},
    {id:"INT-002",name:"John Mark Arceo",role:"Intern",department:"Live Operations",position:"Operations Intern",status:"Active",email:"john.arceo@example.demo"},
    {id:"INT-003",name:"Bea Clarisse",role:"Intern",department:"HR & Admin",position:"HR Intern",status:"Completed",email:"bea.clarisse@example.demo"},
    {id:"IC-001",name:"Von Mark Sara",role:"Independent Contractor",department:"Production",position:"Production Repacker",status:"Active",email:"von.sara@example.demo"}
  ],
  requests: [
    {id:"REQ-1001",accountId:"demo-intern-1",subject:"Leave of Absence",requestedBy:"Samantha Nicole",role:"General Intern",status:"Submitted",date:"2026-12-28",details:"Leave request from January 6–8.",history:["Submitted by Samantha Nicole"]},
    {id:"REQ-1002",accountId:"demo-intern-2",subject:"Schedule Change",requestedBy:"John Mark Arceo",role:"General Intern",status:"Under Review",date:"2026-12-27",details:"Change Tuesday shift to 10:00 AM.",history:["Submitted","Moved to Under Review"]},
    {id:"REQ-1003",subject:"Overtime",requestedBy:"Ana Reyes",role:"HR Personnel",status:"Approved",date:"2026-12-26",details:"Overtime for campaign launch.",history:["Submitted","Approved by Management"]},
    {id:"REQ-1004",subject:"Resignation",requestedBy:"Carla Go",role:"Independent Contractor",status:"Rejected",date:"2026-12-24",details:"Notice of resignation.",history:["Submitted","Rejected after review"]},
    {id:"REQ-1005",subject:"Asset Request",requestedBy:"Mia Lim",role:"HR Personnel",status:"Cancelled",date:"2026-12-22",details:"Request for replacement monitor.",history:["Submitted","Cancelled by requester"]}
  ],
  contracts: [
    {id:"CON-1001",person:"Von Mark Sara",type:"Independent Contractor",status:"Active",start:"2026-01-12",end:"2026-12-31"},
    {id:"CON-1002",person:"Ana Reyes",type:"Employment",status:"Active",start:"2025-06-01",end:"2027-05-31"},
    {id:"CON-1003",person:"Samantha Nicole",type:"Internship",status:"Pending Signature",start:"2026-08-10",end:"2026-12-20"}
  ],
  certificates: [
    {id:"COC-1001",person:"Bea Clarisse",type:"COC",status:"Issued",number:"COC-2026-001"},
    {id:"COE-1001",person:"Von Mark Sara",type:"COE",status:"Issued",number:"COE-2026-001"},
    {id:"COC-1002",person:"Samantha Nicole",type:"COC",status:"Pending",number:""}
  ],
  applicants: [
    {id:"APP-001",name:"Angela Vance",position:"Live Streamer",stage:"Interview",department:"Live Operations"},
    {id:"APP-002",name:"Marcus Brody",position:"Video Editor",stage:"Shortlisted",department:"Creatives"},
    {id:"APP-003",name:"Liza Soberano",position:"HR Assistant",stage:"Screened",department:"HR & Admin"},
    {id:"APP-004",name:"David Lim",position:"Ecommerce Manager",stage:"Offered",department:"E-Commerce"},
    {id:"APP-005",name:"Patricia Sy",position:"Graphic Designer",stage:"Hired",department:"Creatives"}
  ],
  ojt: [
    {id:"OJT-001",internId:"IT-001",name:"Bea Clarisse",school:"Lyceum of the Philippines University",course:"BS Multimedia Arts",status:"Completed",required:486,rendered:486},
    {id:"OJT-002",internId:"LO-001",name:"John Mark Arceo",school:"University of Santo Tomas",course:"BS Business Administration",status:"Active",required:480,rendered:312},
    {id:"OJT-003",internId:"MK-001",accountId:"demo-intern-1",name:"Samantha Nicole",school:"Far Eastern University",course:"BS Marketing Management",status:"For Start",required:500,rendered:0},
    {id:"OJT-004",internId:"HA-001",name:"Adyline Enriquez",school:"Polytechnic University",course:"BS Psychology",status:"Active",required:300,rendered:174}
  ],
  requisitions: [
    {id:"REQS-001",position:"Graphic Designer",department:"Creatives",headcount:2,status:"Open",date:"2026-12-20"},
    {id:"REQS-002",position:"E-commerce Specialist",department:"E-Commerce",headcount:1,status:"Filled",date:"2026-12-14"},
    {id:"REQS-003",position:"Live Anchor",department:"Live Operations",headcount:3,status:"Open",date:"2026-12-10"}
  ],
  assignments: [
    {person:"Ana Reyes",department:"Live Operations",position:"Live Anchor",start:"2026-01-01",end:"2026-12-31",reason:"",assignedBy:"HR Admin"},
    {person:"John Mark Arceo",department:"Live Operations",position:"Operations Intern",start:"2026-08-10",end:"2026-12-20",reason:"",assignedBy:"Management"},
    {person:"Mia Lim",department:"Marketing",position:"Graphic Artist",start:"2025-03-01",end:"2026-02-28",reason:"Department transfer",assignedBy:"HR Admin"}
  ],
  oic_personnel_assignments: [
    {oic_profile_id:"demo-oic-1",personnel_profile_id:"INT-001",active:true},
    {oic_profile_id:"demo-oic-1",personnel_profile_id:"IC-001",active:true},
    {oic_profile_id:"demo-oic-2",personnel_profile_id:"INT-002",active:true}
  ],
  attendance: [
    {id:"ATT-001",accountId:"demo-intern-1",ojtId:"OJT-003",name:"Samantha Nicole",date:"2026-12-29",in:"2026-12-29 07:43 AM",out:"2026-12-29 04:47 PM",hours:"8.07"},
    {name:"John Mark Arceo",date:"2026-12-29",in:"2026-12-29 08:12 AM",out:"",hours:""},
    {name:"Bea Clarisse",date:"2026-12-28",in:"2026-12-28 08:02 AM",out:"2026-12-28 05:01 PM",hours:"8.98"}
  ],
  requirements: [
    {id:"REQ-DOC-001",title:"Government-issued ID",status:"Verified",fileName:""},
    {id:"REQ-DOC-002",title:"NBI Clearance",status:"Submitted",fileName:"nbi-clearance.pdf"},
    {id:"REQ-DOC-003",title:"Medical Certificate",status:"Pending",fileName:""},
    {id:"REQ-DOC-004",title:"OJT Memorandum of Agreement",status:"Pending",fileName:""}
  ],
  announcements: [
    {id:"ANN-001",title:"Year-end Town Hall",body:"The company town hall is scheduled for December 30 at 2:00 PM.",audience:"All Personnel",status:"Published",date:"2026-12-28"},
    {id:"ANN-002",title:"Payroll Cut-off",body:"Submit overtime and leave corrections before Friday noon.",audience:"Employees",status:"Published",date:"2026-12-27"},
    {id:"ANN-003",title:"OJT Orientation",body:"Newly accepted interns will attend orientation next week.",audience:"Interns",status:"Draft",date:"2026-12-26"}
  ],
  events: [
    {id:"EVT-001",title:"Team Planning",date:"2026-12-30",time:"09:00",end:"2026-12-30",location:"Conference Room",type:"Meeting"},
    {id:"EVT-002",title:"Payroll Review",date:"2026-12-31",time:"14:00",end:"2026-12-31",location:"Finance Office",type:"Review"},
    {id:"EVT-003",title:"Intern Orientation",date:"2027-01-05",time:"10:00",end:"2027-01-05",location:"Training Room",type:"Orientation"}
  ],
  finance: [
    {id:"FIN-001",employee:"Ana Reyes",period:"December 2026",description:"Monthly salary",amount:"Php 32,500.00",status:"Published"},
    {id:"FIN-002",employee:"Mia Lim",period:"December 2026",description:"Monthly salary",amount:"Php 28,000.00",status:"Published"},
    {id:"FIN-003",employee:"Samantha Nicole",period:"December 2026",description:"OJT allowance",amount:"Php 8,500.00",status:"Draft"}
  ],
  footprints: [
    {id:"ACT-001",user:"Ana Reyes",module:"Time Tracking",action:"Clocked out",record:"ATT-2041",result:"Success",time:"2026-12-29 05:02 PM",description:"Shift attendance recorded."},
    {id:"ACT-002",user:"HR Admin",module:"Requests",action:"Approved request",record:"REQ-1003",result:"Success",time:"2026-12-29 03:18 PM",description:"Overtime request approved."},
    {id:"ACT-003",user:"Mia Lim",module:"Documents",action:"Downloaded COC template",record:"COC Template",result:"Success",time:"2026-12-29 11:44 AM",description:"Template downloaded."}
  ]
};

window.MTInternHelpers = {
  allowedPages: function (role) {
    if (role !== "intern") return null;
    return ["dashboard", "profile", "ojt", "time", "documents", "requests", "history", "announcements"];
  },
  isPageAllowed: function (role, page) {
    var pages = window.MTInternHelpers.allowedPages(role);
    return !pages || pages.indexOf(page) !== -1;
  },
  ownedOjtRecords: function (rows, accountId) {
    if (!Array.isArray(rows) || !accountId) return [];
    return rows.filter(function (row) { return row.accountId === accountId; });
  },
  ownedAttendanceRecords: function (rows, accountId) {
    if (!Array.isArray(rows) || !accountId) return [];
    return rows.filter(function (row) { return row.accountId === accountId; });
  },
  migrateSeededOjtOwnership: function (rows, seededRows) {
    if (!Array.isArray(rows) || !Array.isArray(seededRows)) return [];
    var ownersById = new Map(seededRows.filter(function (row) {
      return row && row.id && row.accountId;
    }).map(function (row) {
      return [row.id, row.accountId];
    }));
    return rows.map(function (row) {
      var owner = row && ownersById.get(row.id);
      return row && !row.accountId && owner
        ? Object.assign({}, row, { accountId: owner })
        : row;
    });
  },
  migrateSeededAttendanceOwnership: function (rows, seededRows) {
    if (!Array.isArray(rows) || !Array.isArray(seededRows)) return [];
    var attendanceKey = function (row) {
      if (!row || !row.date || !row.in || !row.out || row.hours == null || String(row.hours).trim() === "") return "";
      var hours = Number(row.hours);
      return Number.isFinite(hours) ? [row.date,row.in,row.out,hours].join("|") : "";
    };
    var seededById = new Map();
    var seededByKey = new Map();
    (seededRows || []).forEach(function (row) {
      if (!row || !row.accountId) return;
      if (row.id) seededById.set(row.id, row);
      var key = attendanceKey(row);
      if (!key) return;
      if (seededByKey.has(key)) seededByKey.set(key, null);
      else seededByKey.set(key, row);
    });
    return rows.map(function (row) {
      if (!row) return row;
      var seeded = row.id ? seededById.get(row.id) : seededByKey.get(attendanceKey(row));
      if (!seeded || (row.accountId && row.accountId !== seeded.accountId)) return row;
      return Object.assign({}, row, {
        id: row.id || seeded.id,
        accountId: row.accountId || seeded.accountId,
        ojtId: row.ojtId || seeded.ojtId
      });
    });
  },
  calculateNetRenderedHours: function (timeIn, timeOut) {
    var gross = window.MTInternHelpers.calculateRenderedHours(timeIn, timeOut);
    if (gross === null) return null;
    var net = Math.round((gross - 1) * 100) / 100;
    return net >= 0 ? net : null;
  },
  attendanceNetHours: function (row) {
    if (!row || !row.out) return null;
    if (row.hours != null && String(row.hours).trim() !== "") {
      var savedHours = Number(row.hours);
      return Number.isFinite(savedHours) && savedHours >= 0
        ? Math.round(savedHours * 100) / 100
        : null;
    }
    return window.MTInternHelpers.calculateNetRenderedHours(row.in, row.out);
  },
  reconcileOjtRenderedHours: function (ojtRows, attendanceRows, accountId) {
    if (!accountId || !Array.isArray(ojtRows) || !Array.isArray(attendanceRows)) return false;
    var changed = false;
    var ownedAttendance = window.MTInternHelpers.ownedAttendanceRecords(attendanceRows, accountId);
    window.MTInternHelpers.ownedOjtRecords(ojtRows, accountId).forEach(function (ojt) {
      if (!Array.isArray(ojt.reconciledAttendanceIds)) {
        ojt.reconciledAttendanceIds = [];
        changed = true;
      }
      ownedAttendance.forEach(function (attendance) {
        if (!attendance.id || attendance.ojtId !== ojt.id || !attendance.out ||
            ojt.reconciledAttendanceIds.indexOf(attendance.id) !== -1) return;
        var hours = window.MTInternHelpers.attendanceNetHours(attendance);
        if (hours === null) return;
        var rendered = Number(ojt.rendered);
        if (!Number.isFinite(rendered) || rendered < 0) {
          throw new Error("OJT rendered hours must be a non-negative number.");
        }
        ojt.rendered = Math.round((rendered + hours) * 100) / 100;
        ojt.reconciledAttendanceIds.push(attendance.id);
        changed = true;
      });
    });
    return changed;
  },
  ojtProgress: function (row) {
    var rendered = Number(row && row.rendered);
    var required = Number(row && row.required);
    rendered = Number.isFinite(rendered) && rendered >= 0 ? Math.round(rendered * 100) / 100 : 0;
    required = Number.isFinite(required) && required > 0 ? Math.round(required * 100) / 100 : 0;
    return {
      rendered: rendered,
      required: required,
      remaining: Math.round(Math.max(required - rendered, 0) * 100) / 100,
      percent: required ? Math.min(Math.round(rendered / required * 100), 100) : 0
    };
  },
  isVisibleAnnouncement: function (row) {
    return !!row && row.status === "Published" && ["All Personnel", "Interns"].indexOf(row.audience) !== -1;
  },
  visibleAnnouncements: function (rows) {
    return Array.isArray(rows) ? rows.filter(function (row) {
      return window.MTInternHelpers.isVisibleAnnouncement(row);
    }) : [];
  },
  findVisibleAnnouncement: function (rows, id) {
    return window.MTInternHelpers.visibleAnnouncements(rows).find(function (row) { return row.id === id; }) || null;
  },
  canAcknowledgeAnnouncement: function (rows, id, acknowledgements) {
    return !!window.MTInternHelpers.findVisibleAnnouncement(rows, id) &&
      !(Array.isArray(acknowledgements) && acknowledgements.indexOf(id) !== -1);
  },
  ownedRequests: function (rows, accountId) {
    if (!Array.isArray(rows) || !accountId) return [];
    return rows.filter(function (row) { return row.accountId === accountId; });
  },
  migrateSeededRequestOwnership: function (rows, seededRows) {
    if (!Array.isArray(rows) || !Array.isArray(seededRows)) return [];
    var ownersByRequestId = new Map(seededRows.filter(function (row) {
      return row && row.id && row.accountId;
    }).map(function (row) {
      return [row.id, row.accountId];
    }));
    return rows.map(function (row) {
      var owner = row && ownersByRequestId.get(row.id);
      return row && !row.accountId && owner
        ? Object.assign({}, row, { accountId: owner })
        : row;
    });
  },
  validateProfile: function (values) {
    if (!values.name || !values.name.trim()) return "Full Name is required.";
    if (!values.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) return "Enter a valid email address.";
    if (!values.contact || !values.contact.trim()) return "Contact Number is required.";
    if (!values.birth || !values.birth.trim()) return "Birth Date is required.";
    if (!values.address || !values.address.trim()) return "Address is required.";
    if (!values.emergencyName || !values.emergencyName.trim()) return "Emergency Contact Name is required.";
    if (!values.emergencyPhone || !values.emergencyPhone.trim()) return "Emergency Contact Number is required.";
    return "";
  },
  canCancelRequest: function (status) {
    return ["Submitted", "Under Review"].indexOf(status) !== -1;
  },
  calculateRenderedHours: function (timeIn, timeOut) {
    var parse = function (value) {
      var match = /^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s+(AM|PM)$/i.exec(String(value || "").trim());
      if (!match) return null;
      var hour = Number(match[2]) % 12;
      if (/PM/i.test(match[5])) hour += 12;
      var seconds = match[4] ? Number(match[4]) : 0;
      var date = new Date(match[1] + "T" + String(hour).padStart(2, "0") + ":" + match[3] + ":" + String(seconds).padStart(2, "0"));
      return Number.isNaN(date.getTime()) ? null : date;
    };
    var start = parse(timeIn);
    var end = parse(timeOut);
    if (!start || !end || end <= start) return null;
    return Math.round(((end - start) / 3600000) * 100) / 100;
  }
};

window.MTDemoAccounts = {
  accounts: {
    management: { id: "demo-management-1", name: "Management Demo", email: "management@example.demo" },
    hr_admin: { id: "demo-hr-admin-1", name: "HR Admin Demo", email: "hr_admin@example.demo" },
    hr_intern: { id: "demo-hr-intern-1", name: "HR Intern Demo", email: "hr_intern@example.demo" },
    oic: { id: "demo-oic-1", name: "OIC Demo", email: "oic@example.demo" },
    contractor: { id: "demo-contractor-1", name: "Von Mark Sara", email: "contractor@example.demo" },
    intern: { id: "demo-intern-1", name: "Samantha Nicole", email: "intern@example.demo" }
  },
  accountId: function (role) {
    var account = this.accounts[role];
    return account ? account.id : null;
  },
  defaultProfile: function (role) {
    var account = this.accounts[role] || this.accounts.management;
    return {
      name: account.name,
      email: account.email,
      contact: "0917 123 4567",
      birth: "1998-04-12",
      address: "Quezon City, Metro Manila",
      emergencyName: "Maria Reyes",
      emergencyRelationship: "Parent",
      emergencyPhone: "0917 000 0000"
    };
  },
  profileFor: function (role, profiles) {
    var defaults = this.defaultProfile(role);
    var id = this.accountId(role);
    return Object.assign(defaults, id && profiles && profiles[id] || {});
  },
  saveProfile: function (role, profiles, profile) {
    var id = this.accountId(role);
    if (!id) return profiles || {};
    var next = Object.assign({}, profiles || {});
    next[id] = Object.assign({}, this.defaultProfile(role), profile || {});
    return next;
  },
  migrateLegacyProfile: function (role, profiles, legacyProfile) {
    if (!legacyProfile || typeof legacyProfile !== "object" || !this.accountId(role)) return profiles || {};
    var hasValues = Object.keys(legacyProfile).some(function (key) {
      return legacyProfile[key] !== undefined && legacyProfile[key] !== null && legacyProfile[key] !== "";
    });
    return hasValues ? this.saveProfile(role, profiles, legacyProfile) : profiles || {};
  }
};

window.MTContractorHelpers = {
  allowedPages: function () {
    return ["dashboard", "profile", "time", "attendance", "documents", "requests", "history", "announcements"];
  },
  seedAccountRecords: function (accountId, accountNames, data) {
    var names = Array.isArray(accountNames) ? accountNames : [accountNames];
    var seededName = names[0];
    return {
      attendance: data.attendance.filter(function (row) {
        return row.name === seededName;
      }).map(function (row) {
        return Object.assign({}, row, { accountId: accountId });
      }),
      documents: data.contracts.filter(function (row) {
        return row.person === seededName && row.type === "Independent Contractor";
      }).map(function (row) {
        return {
          id: row.id,
          accountId: accountId,
          title: "Contract · " + row.type,
          status: row.status,
          fileName: "",
          category: "Contract"
        };
      }).concat(data.certificates.filter(function (row) {
        return row.person === seededName;
      }).map(function (row) {
        return {
          id: row.id,
          accountId: accountId,
          title: row.type + " Certificate",
          status: row.status,
          fileName: "",
          category: "Certificate"
        };
      })),
      requests: data.requests.filter(function (row) {
        return names.indexOf(row.requestedBy) !== -1 && row.role === "Independent Contractor";
      }).map(function (row) {
        return Object.assign({}, row, {
          accountId: accountId,
          history: Array.isArray(row.history) ? row.history.slice() : ["Submitted"]
        });
      })
    };
  },
  renderedHours: function (attendance) {
    return (attendance || []).reduce(function (total, row) {
      var hours = Number(row.hours);
      return total + (Number.isFinite(hours) && hours > 0 ? hours : 0);
    }, 0);
  },
  canCancelRequest: function (status) {
    return window.MTInternHelpers.canCancelRequest(status);
  }
};

window.MTHRInternDemoData = {
  "demo-hr-intern-1": {
    personalOjtInfo: null,
    requirements: [],
    documents: [],
    attendance: [],
    finance: []
  }
};

window.MTHRInternHelpers = {
  allowedPages: function () {
    return [
      "dashboard", "profile", "hr", "ojt-info", "ojt-applications", "ojt-masterlist",
      "onboarding", "manpower", "reports", "documents", "requests", "history",
      "announcements", "time", "finance", "calendar"
    ];
  },
  seedAccountRecords: function (accountId) {
    var seeded = window.MTHRInternDemoData[accountId];
    if (!seeded) {
      return { personalOjtInfo: null, requirements: [], documents: [], attendance: [], finance: [] };
    }
    var copyOwned = function (rows) {
      return rows.map(function (row) { return Object.assign({}, row, { accountId: accountId }); });
    };
    return {
      personalOjtInfo: seeded.personalOjtInfo
        ? Object.assign({}, seeded.personalOjtInfo, { accountId: accountId })
        : null,
      requirements: copyOwned(seeded.requirements),
      documents: copyOwned(seeded.documents),
      attendance: copyOwned(seeded.attendance),
      finance: copyOwned(seeded.finance).filter(function (row) {
        return row.status === "Published";
      })
    };
  },
  renderedHours: function (attendance) {
    return (attendance || []).reduce(function (total, row) {
      var hours = Number(row.hours);
      return total + (Number.isFinite(hours) && hours > 0 ? hours : 0);
    }, 0);
  }
};

window.MTHRAdminDemoHelpers = {
  certificateStatuses: ["Pending","Issued","Revoked"],
  certificateUpdateError: function (currentStatus, nextStatus, number) {
    if (this.certificateStatuses.indexOf(currentStatus) === -1 ||
        this.certificateStatuses.indexOf(nextStatus) === -1) {
      return "Choose a valid certificate status.";
    }
    if (nextStatus === "Issued" && !String(number || "").trim()) {
      return "Issued certificates require a certificate number.";
    }
    return "";
  },
  allowedPages: function () {
    return [
      "dashboard", "profile", "requests", "history", "calendar", "announcements",
      "hr", "ojt", "manpower", "documents", "reports", "time", "finance"
    ];
  },
  applicantStages: [
    "New Applicant", "Initial Screening", "Screened", "Shortlisted", "Interview",
    "Assessment", "For Approval", "Offered", "Hired", "Rejected", "Withdrawn"
  ],
  personnelStatuses: function (current) {
    var transitions = {
      pending: ["Active", "Offboarded"],
      active: ["Inactive", "Offboarded"],
      inactive: ["Active", "Offboarded"],
      completed: [],
      offboarded: []
    };
    return (transitions[String(current || "").toLowerCase()] || []).slice();
  },
  canTransitionPersonnelStatus: function (current, next) {
    return current === next || this.personnelStatuses(current).indexOf(next) !== -1;
  },
  isTerminalApplicant: function (stage) {
    return ["Hired", "Rejected", "Withdrawn"].indexOf(stage) !== -1;
  },
  canTransitionApplicant: function (current, next) {
    return this.applicantStages.indexOf(next) !== -1 && !this.isTerminalApplicant(current);
  },
  approvalStatus: function (requisition) {
    var status = requisition && (requisition.approvalStatus || requisition.approval_status);
    if (status === "approved" || status === "Approved") return "Approved";
    if (status === "rejected" || status === "Rejected") return "Rejected";
    return "Pending";
  },
  lifecycleStatus: function (requisition) {
    var status = requisition && (requisition.status || requisition.recruitmentStatus);
    if (status === "Filled" || status === "filled") return "Filled";
    if (status === "Cancelled" || status === "cancelled") return "Cancelled";
    return "Open";
  },
  assignedApplicantCount: function (requisition, applicants) {
    return (applicants || []).filter(function (applicant) {
      return applicant.requisitionId === requisition.id &&
        ["Rejected", "Withdrawn"].indexOf(applicant.stage) === -1;
    }).length;
  },
  remainingVacancies: function (requisition, applicants) {
    var headcount = Number(requisition && requisition.headcount);
    if (!Number.isInteger(headcount) || headcount < 0) return 0;
    return Math.max(0, headcount - this.assignedApplicantCount(requisition, applicants));
  },
  canAssignApplicant: function (requisition, applicant, applicants) {
    return !!requisition && !!applicant && !this.isTerminalApplicant(applicant.stage) &&
      this.approvalStatus(requisition) === "Approved" &&
      this.lifecycleStatus(requisition) === "Open" &&
      this.remainingVacancies(requisition, applicants) > 0;
  },
  canReviewRequest: function (status) {
    return ["Submitted", "Under Review"].indexOf(status) !== -1;
  }
};

window.MTOICDemoHelpers = {
  allowedPages: function () {
    return ["dashboard","profile","assignedpersonnel","ojt","time","requests","history","calendar","announcements"];
  },
  isPageAllowed: function (page) {
    return this.allowedPages().indexOf(page) !== -1;
  },
  assignedPersonnel: function (data, oicProfileId) {
    if (!data || !oicProfileId || !Array.isArray(data.oic_personnel_assignments) || !Array.isArray(data.employees)) return [];
    var profileIds = new Set(data.oic_personnel_assignments.filter(function (assignment) {
      return assignment.oic_profile_id === oicProfileId && assignment.active === true;
    }).map(function (assignment) {
      return assignment.personnel_profile_id;
    }).filter(Boolean));
    return data.employees.filter(function (profile) {
      return profileIds.has(profile.id) &&
        profile.status === "Active" &&
        ["Intern","Independent Contractor"].indexOf(profile.role) !== -1;
    });
  },
  assignedRecords: function (rows, personnel, nameField, idField) {
    if (!Array.isArray(rows) || !Array.isArray(personnel)) return [];
    var ids = new Set(personnel.map(function (profile) { return profile.id; }));
    var names = new Set(personnel.map(function (profile) { return profile.name; }));
    return rows.filter(function (row) {
      var id = idField && row[idField];
      return id ? ids.has(id) : !!nameField && names.has(row[nameField]);
    });
  },
  assignedRequests: function (rows, personnel, oicProfileId, oicName) {
    if (!Array.isArray(rows) || !Array.isArray(personnel)) return [];
    var roleLabel = function (profile) {
      return profile.role === "Intern" ? "General Intern" : "Independent Contractor";
    };
    return rows.filter(function (row) {
      if (row.role === "OIC" &&
          (row.requesterId === oicProfileId || row.requestedBy === oicName)) return true;
      var person = personnel.find(function (profile) {
        return row.personnel_profile_id
          ? profile.id === row.personnel_profile_id
          : profile.name === row.requestedBy && row.role === roleLabel(profile);
      });
      return !!person && (!row.role || row.role === roleLabel(person));
    });
  }
};
