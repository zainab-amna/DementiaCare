const API = "http://127.0.0.1:5000/api";

// Keep your existing Firebase configuration.
const firebaseConfig = {
  apiKey: "AIzaSyBWvSVVvso_RcL_aOx6jURSWqACvbt8AIU",
  authDomain: "dementiacare-5cf27.firebaseapp.com",
  projectId: "dementiacare-5cf27",
  appId: "1:727061679983:web:2d7579b939156c88aea29a"
};

let currentUser = null;
let currentRole = null;
let idToken = null;
let currentPage = "dashboard";

const $ = id => document.getElementById(id);

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[char]));

async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };

  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers,
    credentials: "include"
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }

  return data;
}

// ---------------- AUTHENTICATION ----------------

function showApp(user, role) {
  currentUser = user;
  currentRole = role;

  $("loginView").classList.add("hidden");
  $("appView").classList.remove("hidden");

  $("roleLabel").textContent =
    role === "admin" ? "Administrator" : "Caregiver";

  $("userEmail").textContent = user.email || "";

  // Add Caregiver Management only to the Admin sidebar.
  const existingCaregiverNav = document.querySelector('[data-page="caregivers"]');
  if (role === "admin" && !existingCaregiverNav) {
    const nav = $("nav");
    if (nav) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "nav-item";
      button.dataset.page = "caregivers";
      button.innerHTML = '<span aria-hidden="true">♙</span><span>Caregiver Management</span>';
      nav.appendChild(button);
    }
  } else if (role !== "admin" && existingCaregiverNav) {
    existingCaregiverNav.remove();
  }

  $("dateLabel").textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric"
  });

  navigate("dashboard");
}

async function login(email, password) {
  if (!window.firebase) {
    throw new Error("Firebase SDK is not loaded in index.html.");
  }

  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }

  const credential = await firebase.auth()
    .signInWithEmailAndPassword(email, password);

  idToken = await credential.user.getIdToken(true);

  await api("/auth/session", {
    method: "POST",
    body: JSON.stringify({ idToken })
  });

  const me = await api("/auth/me");
  showApp(credential.user, me.role);
}

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  $("loginError").textContent = "";

  try {
    await login($("email").value.trim(), $("password").value);
  } catch (error) {
    $("loginError").textContent = error.message;
  }
});

$("logout").addEventListener("click", async () => {
  try {
    await api("/auth/logout", { method: "POST" });
  } catch (_) {}

  if (window.firebase && firebase.apps.length) {
    await firebase.auth().signOut();
  }

  idToken = null;
  currentUser = null;
  currentRole = null;

  $("appView").classList.add("hidden");
  $("loginView").classList.remove("hidden");
});

// ---------------- NAVIGATION ----------------

$("nav").addEventListener("click", event => {
  const button = event.target.closest("[data-page]");
  if (button) navigate(button.dataset.page);
});

function navigate(page) {
  currentPage = page;

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  const titles = {
    dashboard: "Overview",
    patient: "Patient profile",
    medicines: "Medicines",
    activities: "Daily activities",
    appointments: "Appointments",
    care_updates: "Care updates",
    notifications: "Notifications",
    progress: "Progress",
    medical_reports: "Medical reports",
    caregivers: "Caregiver Management",
    ai: "Care assistant"
  };

  $("pageTitle").textContent = titles[page] || page;
  renderPage();
}

async function renderPage() {
  const content = $("content");
  content.innerHTML =
    '<div class="card empty">Loading your care workspace…</div>';

  try {
    if (currentPage === "dashboard") {
      return await renderDashboard(content);
    }

    if (currentPage === "patient") {
      return await renderPatient(content);
    }

    if (currentPage === "ai") {
      return renderAI(content);
    }

    if (currentPage === "caregivers") {
      if (currentRole !== "admin") {
        content.innerHTML = '<div class="notice">Only administrators can manage caregivers.</div>';
        return;
      }
      return await renderCaregiverManagement(content);
    }

    return await renderResource(content, currentPage);
  } catch (error) {
    content.innerHTML =
      `<div class="notice">${esc(error.message)}</div>`;
  }
}

// ---------------- DASHBOARD ----------------

async function renderDashboard(content) {
  const [patientResult, medicinesResult, activitiesResult, appointmentsResult, updatesResult] =
    await Promise.allSettled([
      api("/patient"),
      api("/medicines"),
      api("/activities"),
      api("/appointments"),
      api("/care_updates")
    ]);

  const patient = patientResult.status === "fulfilled" ? patientResult.value : null;
  const medicines = medicinesResult.status === "fulfilled" ? medicinesResult.value : [];
  const activities = activitiesResult.status === "fulfilled" ? activitiesResult.value : [];
  const appointments = appointmentsResult.status === "fulfilled" ? appointmentsResult.value : [];
  const updates = updatesResult.status === "fulfilled" ? updatesResult.value : [];

  content.innerHTML = `
    <div class="welcome">
      <h3>Good day${currentUser.displayName ? ", " + esc(currentUser.displayName) : ""}</h3>
      <p>Here is the latest overview of your care activities.</p>
    </div>
    <div class="grid">
      ${stat("Patient", patient?.full_name || "Not created", "Primary patient")}
      ${stat("Medicines", medicines.length, "Medication records")}
      ${stat("Activities", activities.length, "Scheduled activities")}
      ${stat("Appointments", appointments.length, "Care appointments")}
    </div>
    <div class="two-col">
      <div>
        <div class="section-head"><h3>Patient overview</h3></div>
        <div class="card">
          ${patient ? `
            <h3>${esc(patient.full_name || "Patient")}</h3>
            <p class="muted">Age: ${esc(patient.age ?? "—")} · Gender: ${esc(patient.gender || "—")}</p>
            <p class="muted">Emergency contact: ${esc(patient.emergency_contact || "Not added")}</p>
          ` : `<div class="empty">No patient profile has been created yet.</div>`}
        </div>
        <div class="section-head"><h3>Recent care updates</h3></div>
        <div class="card">
          ${updates.slice(0, 4).map(item => `
            <p><b>${esc(item.mood || "Care note")}</b> — ${esc(item.observations || item.note || "Update recorded")}</p>
          `).join("") || `<div class="empty">No care updates recorded.</div>`}
        </div>
      </div>
      <div>
        <div class="section-head"><h3>Today's care snapshot</h3></div>
        <div class="card">
          <p class="stat-label">ACTIVITY RECORDS</p>
          <div class="stat-value">${activities.filter(x => x.completed || x.status === "Completed").length}/${activities.length}</div>
          <p class="muted">Activities marked completed</p>
          <hr>
          <p class="stat-label">UPCOMING APPOINTMENTS</p>
          ${appointments.slice(0, 3).map(item => `
            <p>${esc(item.doctor_name || "Appointment")} · ${esc(item.date || "Date not set")}</p>
          `).join("") || `<p class="muted">No appointments listed.</p>`}
        </div>
      </div>
    </div>
  `;
}

function stat(label, value, note) {
  return `
    <div class="card">
      <div class="stat-label">${esc(label)}</div>
      <div class="stat-value">${esc(value)}</div>
      <div class="stat-note">${esc(note)}</div>
    </div>
  `;
}

// ---------------- PATIENT PROFILE ----------------

async function renderPatient(content) {
  const patient = await api("/patient").catch(() => ({}));

  if (currentRole !== "admin") {
    content.innerHTML = `
      <div class="card">
        <h3>${esc(patient.full_name || "Patient profile")}</h3>
        <p class="muted">Age: ${esc(patient.age ?? "—")} ·
          Gender: ${esc(patient.gender || "—")}</p>
        <p>${esc(patient.medical_information || "No medical information added.")}</p>
        <p>Emergency contact: ${esc(patient.emergency_contact || "—")}</p>
      </div>
    `;
    return;
  }

  content.innerHTML = `
    <div class="card form-card">
      <h3>Primary patient details</h3>
      <p class="muted">The system supports one patient record only.</p>

      <form id="patientForm">
        ${field("full_name", "Full name", patient.full_name || "", "text", true)}
        ${field("age", "Age", patient.age || "", "number")}
        ${field("gender", "Gender", patient.gender || "")}
        ${field("emergency_contact", "Emergency contact",
          patient.emergency_contact || "")}

        <div class="field">
          <label>Medical information</label>
          <textarea name="medical_information">${esc(
            patient.medical_information || ""
          )}</textarea>
        </div>

        <button class="primary">Save changes</button>
        <p id="formMessage"></p>
      </form>
    </div>
  `;

  $("patientForm").addEventListener("submit", async event => {
    event.preventDefault();

    const data = Object.fromEntries(new FormData(event.target));
    data.age = data.age ? Number(data.age) : null;

    try {
      await api("/patient", {
        method: "PUT",
        body: JSON.stringify(data)
      });

      $("formMessage").textContent = "Patient profile updated.";
      $("formMessage").className = "success";
    } catch (error) {
      $("formMessage").textContent = error.message;
      $("formMessage").className = "error";
    }
  });
}

// ---------------- SHARED FORM HELPERS ----------------

function field(name, label, value = "", type = "text", required = false) {
  return `
    <div class="field">
      <label>${esc(label)}</label>
      <input
        name="${esc(name)}"
        type="${esc(type)}"
        value="${esc(value)}"
        ${required ? "required" : ""}
      >
    </div>
  `;
}

function textareaField(name, label, value = "") {
  return `
    <div class="field">
      <label>${esc(label)}</label>
      <textarea name="${esc(name)}">${esc(value)}</textarea>
    </div>
  `;
}

function selectField(name, label, selected, options) {
  return `
    <div class="field">
      <label>${esc(label)}</label>
      <select name="${esc(name)}">
        ${options.map(option => `
          <option value="${esc(option)}"
            ${selected === option ? "selected" : ""}>
            ${esc(option)}
          </option>
        `).join("")}
      </select>
    </div>
  `;
}

// ---------------- MODULE CONFIGURATION ----------------

const configs = {
  medicines: {
    title: "Medication management",
    fields: [
      ["medicine_name", "Medicine name", "text"],
      ["dosage", "Dosage", "text"],
      ["frequency", "Frequency", "text"],
      ["reminder_time", "Reminder time", "time"],
      ["start_date", "Start date", "date"],
      ["end_date", "End date", "date"]
    ],
    status: ["Pending", "Taken", "Missed", "Skipped"],
    statusLabel: "Medication status",
    primary: "medicine_name",
    secondary: "dosage"
  },

  activities: {
    title: "Daily activities",
    fields: [
      ["name", "Activity name", "text"],
      ["description", "Description", "textarea"],
      ["scheduled_time", "Scheduled time", "time"]
    ],
    status: ["Planned", "In Progress", "Completed", "Skipped"],
    statusLabel: "Activity status",
    primary: "name",
    secondary: "scheduled_time"
  },

  appointments: {
    title: "Appointments",
    fields: [
      ["doctor_name", "Doctor name", "text"],
      ["hospital_name", "Hospital name", "text"],
      ["date", "Date", "date"],
      ["time", "Time", "time"],
      ["purpose", "Purpose", "textarea"]
    ],
    status: ["Scheduled", "Completed", "Cancelled"],
    statusLabel: "Appointment status",
    primary: "doctor_name",
    secondary: "date"
  },

  care_updates: {
    title: "Care updates",
    fields: [
      ["mood", "Patient mood", "text"],
      ["sleep_quality", "Sleep quality", "text"],
      ["food_intake", "Food intake", "text"],
      ["behaviour", "Behaviour", "text"],
      ["observations", "General observations", "textarea"],
      ["important_incident", "Important incident", "textarea"]
    ],
    primary: "mood",
    secondary: "observations"
  },

  notifications: {
    title: "Notifications",
    fields: [
      ["title", "Notification title", "text"],
      ["message", "Message", "textarea"],
      ["type", "Notification type", "text"]
    ],
    status: ["Unread", "Read"],
    statusLabel: "Read status",
    primary: "title",
    secondary: "message"
  },

  progress: {
    title: "Progress tracking",
    fields: [
      ["record_date", "Date", "date"],
      ["category", "Progress category", "text"],
      ["value", "Value / score", "text"],
      ["notes", "Notes", "textarea"]
    ],
    primary: "category",
    secondary: "notes"
  },

  medical_reports: {
    title: "Medical reports",
    fields: [
      ["report_name", "Report name", "text"],
      ["report_date", "Report date", "date"],
      ["doctor_name", "Doctor name", "text"],
      ["notes", "Notes", "textarea"]
    ],
    primary: "report_name",
    secondary: "report_date",
    note: "This form stores report details only. File uploads require Firebase Storage setup."
  }
};

// ---------------- GENERIC CRUD MODULE ----------------

async function renderResource(content, collection) {
  const config = configs[collection];

  if (!config) {
    content.innerHTML =
      '<div class="card empty">This module is not available.</div>';
    return;
  }

  const items = await api(`/${collection}`);

  content.innerHTML = `
    <div class="section-head">
      <h3>${esc(config.title)}</h3>
      <span class="muted">${items.length} record(s)</span>
    </div>

    ${config.note ? `<div class="notice">${esc(config.note)}</div>` : ""}

    <div class="toolbar">
      <input id="recordSearch" placeholder="Search records…">
      <button type="button" class="secondary" id="refreshRecords">
        Refresh
      </button>
    </div>

    <div class="two-col">
      ${currentRole === "caregiver" ? `
        <div class="card">
          <h3 id="formTitle">Add record</h3>

          <form id="recordForm">
            ${buildRecordFields(config, collection)}
            <div class="form-actions">
              <button class="primary" id="saveRecord">Save record</button>
              <button type="button" class="secondary hidden" id="cancelEdit">
                Cancel edit
              </button>
            </div>
            <p id="formMessage"></p>
          </form>
        </div>
      ` : ""}

      <div class="card">
        <h3>Saved records</h3>
        <div id="recordsList"></div>
      </div>
    </div>
  `;

  let editingId = null;
  const form = currentRole === "caregiver" ? $("recordForm") : null;

  function resetForm() {
    editingId = null;
    form.reset();
    $("formTitle").textContent = "Add record";
    $("saveRecord").textContent = "Save record";
    $("cancelEdit").classList.add("hidden");
    $("formMessage").textContent = "";
  }

  function refreshList() {
    const query = $("recordSearch").value.toLowerCase();

    const filtered = items.filter(item =>
      JSON.stringify(item).toLowerCase().includes(query)
    );

    $("recordsList").innerHTML =
      renderRecordList(filtered, config, collection);

    bindRecordActions();
  }

  function bindRecordActions() {
    content.querySelectorAll("[data-edit]").forEach(button => {
      button.addEventListener("click", () => {
        if (currentRole !== "caregiver") return;
        const item = items.find(x => x.id === button.dataset.edit);
        if (!item) return;

        editingId = item.id;

        $("formTitle").textContent = "Edit record";
        $("saveRecord").textContent = "Update record";
        $("cancelEdit").classList.remove("hidden");

        config.fields.forEach(([name]) => {
          const input = form.elements[name];
          if (input) input.value = item[name] ?? "";
        });

        if (config.status && form.elements.status) {
          form.elements.status.value =
            item.status || config.status[0];
        }

        form.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    content.querySelectorAll("[data-delete]").forEach(button => {
      button.addEventListener("click", async () => {
        if (currentRole !== "caregiver") return;

        const confirmed = confirm(
          "Are you sure you want to permanently delete this record?"
        );

        if (!confirmed) return;

        try {
          await api(
            `/${collection}/${encodeURIComponent(button.dataset.delete)}`,
            { method: "DELETE" }
          );

          const index = items.findIndex(
            x => x.id === button.dataset.delete
          );

          if (index !== -1) items.splice(index, 1);

          refreshList();
        } catch (error) {
          alert(error.message);
        }
      });
    });

    content.querySelectorAll("[data-status-change]").forEach(button => {
      button.addEventListener("click", async () => {
        // Notification Read/Unread is Admin-only; other care statuses remain Caregiver-only.
        if (collection === "notifications") {
          if (currentRole !== "admin") return;
        } else if (currentRole !== "caregiver") {
          return;
        }
        const id = button.dataset.id;
        const select = content.querySelector(
          `[data-status-select="${id}"]`
        );

        if (!select) return;

        const item = items.find(x => x.id === id);
        if (!item) return;

        try {
          const result = await api(`/${collection}/${encodeURIComponent(id)}`, {
            method: "PUT",
            body: JSON.stringify({ status: select.value })
          });

          item.status = select.value;
          refreshList();

          if (collection === "medicines" && select.value === "Taken") {
            if (result.late_medicine_notification_created) {
              alert("Late-medicine notification created for Admin and Caregiver.");
            } else if (result.notification_note) {
              alert(`Medicine status updated. No late notification was created: ${result.notification_note}`);
            } else {
              alert("Medicine status updated. A notification may already exist for this dose, or no new alert was required.");
            }
          }
        } catch (error) {
          alert(error.message);
        }
      });
    });
  }

  if (currentRole === "caregiver") {
    $("cancelEdit").addEventListener("click", resetForm);
  }

  $("refreshRecords").addEventListener("click", () => {
    renderResource(content, collection);
  });

  $("recordSearch").addEventListener("input", refreshList);

  if (form) form.addEventListener("submit", async event => {
    event.preventDefault();

    const data = Object.fromEntries(new FormData(form));

    try {
      const path = editingId
        ? `/${collection}/${encodeURIComponent(editingId)}`
        : `/${collection}`;

      const result = await api(path, {
        method: editingId ? "PUT" : "POST",
        body: JSON.stringify(data)
      });

      await renderResource(content, collection);

      if (collection === "medicines" && data.status === "Taken" && editingId) {
        if (result.late_medicine_notification_created) {
          alert("Late-medicine notification created for Admin and Caregiver.");
        } else if (result.notification_note) {
          alert(`Medicine status updated. No late notification was created: ${result.notification_note}`);
        } else {
          alert("Medicine status updated. A notification may already exist for this dose, or no new alert was required.");
        }
      }
    } catch (error) {
      $("formMessage").textContent = error.message;
      $("formMessage").className = "error";
    }
  });

  refreshList();
}

function buildRecordFields(config, collection) {
  let html = "";

  config.fields.forEach(([name, label, type]) => {
    if (type === "textarea") {
      html += textareaField(name, label);
    } else {
      html += field(name, label, "", type || "text",
        name === config.primary);
    }
  });

  if (config.status && !(collection === "notifications" && currentRole !== "admin")) {
    html += selectField(
      "status",
      config.statusLabel,
      config.status[0],
      config.status
    );
  }

  return html;
}

function renderRecordList(items, config, collection) {
  if (!items.length) {
    return '<div class="empty">No records found. Add your first record.</div>';
  }

  return `
    <div class="record-list">
      ${items.map(item => {
        const title = item[config.primary] || "Record";
        const subtitle =
          item[config.secondary] || item.message || item.notes || "";
        const status = item.status || "";

        return `
          <article class="record-item">
            <div class="record-top">
              <div>
                <b>${esc(title)}</b>
                <p class="muted small-text">${esc(subtitle)}</p>
              </div>

              ${status ? `
                <span class="status-pill ${statusClass(status)}">
                  ${esc(status)}
                </span>
              ` : ""}
            </div>

            <div class="record-details">
              ${config.fields
                .filter(([name]) => name !== config.primary && item[name])
                .map(([name, label]) => `
                  <span><b>${esc(label)}:</b> ${esc(item[name])}</span>
                `).join("")}
            </div>

            ${config.status && (collection === "notifications" ? currentRole === "admin" : currentRole === "caregiver") ? `
              <div class="status-actions">
                <label>Change status</label>
                <select data-status-select="${esc(item.id)}">
                  ${config.status.map(option => `
                    <option value="${esc(option)}"
                      ${status === option ? "selected" : ""}>
                      ${esc(option)}
                    </option>
                  `).join("")}
                </select>
                <button type="button"
                  class="secondary small-button"
                  data-id="${esc(item.id)}"
                  data-status-change>
                  Update
                </button>
              </div>
            ` : ""}

            ${currentRole === "caregiver" ? `
              <div class="record-actions">
                <button type="button"
                  class="secondary small-button"
                  data-edit="${esc(item.id)}">
                  Edit
                </button>

                <button type="button"
                  class="danger-button small-button"
                  data-delete="${esc(item.id)}">
                  Delete
                </button>
              </div>
            ` : ""}

            ${/* admin intentionally has read-only access to care records */ ""} 
            ${currentRole === "admin" ? "" : ""}

            ${/* legacy action block removed */ ""}

          </article>
        `;
      }).join("")}
    </div>
  `;
}

function statusClass(status) {
  return String(status).toLowerCase().replace(/\s+/g, "-");
}

// ---------------- CAREGIVER MANAGEMENT (ADMIN ONLY) ----------------

async function renderCaregiverManagement(content) {
  if (currentRole !== "admin") {
    content.innerHTML = '<div class="notice">Only administrators can manage caregivers.</div>';
    return;
  }

  content.innerHTML = `
    <div class="welcome">
      <h3>Caregiver Management</h3>
      <p>Register caregivers and manage access to the primary patient.</p>
    </div>
    <div class="two-col">
      <section class="card form-card">
        <h3>Register a caregiver</h3>
        <form id="caregiverForm">
          ${field("name", "Full name", "", "text", true)}
          ${field("email", "Email address", "", "email", true)}
          ${field("password", "Temporary password (minimum 8 characters)", "", "password", true)}
          <button class="primary" type="submit">Create caregiver</button>
          <p id="caregiverMessage" aria-live="polite"></p>
        </form>
      </section>
      <section class="card">
        <div class="section-head" style="margin-top:0">
          <h3>Registered caregivers</h3>
          <button type="button" class="secondary small-button" id="refreshCaregivers">Refresh</button>
        </div>
        <div id="caregiverList"><div class="empty">Loading caregivers…</div></div>
      </section>
    </div>
  `;

  const list = $("caregiverList");
  const message = $("caregiverMessage");

  async function loadCaregivers() {
    list.innerHTML = '<div class="empty">Loading caregivers…</div>';
    try {
const response = await api("/caregivers");
const caregivers = Array.isArray(response)
  ? response
  : (response.caregivers || []);
      if (!Array.isArray(caregivers) || caregivers.length === 0) {
        list.innerHTML = '<div class="empty">No caregivers registered yet.</div>';
        return;
      }

      list.innerHTML = `<div class="record-list">${caregivers.map(c => `
        <article class="record-item">
          <div class="record-top">
            <div>
              <b>${esc(c.name || "Caregiver")}</b>
              <p class="muted small-text">${esc(c.email || "")}</p>
            </div>
            <span class="status-pill ${c.active === false ? "cancelled" : "completed"}">
              ${c.active === false ? "Inactive" : "Active"}
            </span>
          </div>
          <div class="record-details">
            <span><b>Patient assignment:</b> ${c.assigned_patient_id === "primary_patient" ? "Primary patient" : "Not assigned"}</span>
          </div>
          <div class="record-actions">
            <button type="button" class="secondary small-button"
              data-caregiver-assign="${esc(c.uid)}"
              data-assigned="${c.assigned_patient_id === "primary_patient" ? "yes" : "no"}">
              ${c.assigned_patient_id === "primary_patient" ? "Unassign patient" : "Assign primary patient"}
            </button>
            <button type="button" class="secondary small-button"
              data-caregiver-active="${esc(c.uid)}"
              data-active="${c.active === false ? "false" : "true"}">
              ${c.active === false ? "Activate" : "Deactivate"}
            </button>
          </div>
        </article>
      `).join("")}</div>`;

     
list.querySelectorAll("[data-caregiver-assign]").forEach(button => {
  button.addEventListener("click", async () => {
    const assigned = button.dataset.assigned === "yes";

    try {
      if (assigned) {
        await api("/patient/assign", {
          method: "DELETE"
        });
      } else {
        await api("/patient/assign", {
          method: "POST",
          body: JSON.stringify({
            caregiver_uid: button.dataset.caregiverAssign
          })
        });
      }

      await loadCaregivers();
    } catch (error) {
      alert(error.message);
    }
  });
});


      list.querySelectorAll("[data-caregiver-active]").forEach(button => {
        button.addEventListener("click", async () => {
          const active = button.dataset.active === "true";
          const action = active ? "deactivate" : "activate";
          if (!confirm(`Are you sure you want to ${action} this caregiver?`)) return;
          try {
            await api(`/caregivers/${encodeURIComponent(button.dataset.caregiverActive)}`, {
              method: "PATCH",
              body: JSON.stringify({ active: !active })
            });
            await loadCaregivers();
          } catch (error) {
            alert(error.message);
          }
        });
      });
    } catch (error) {
      list.innerHTML = `<div class="notice">Unable to load caregivers: ${esc(error.message)}</div>`;
    }
  }

  $("caregiverForm").addEventListener("submit", async event => {
    event.preventDefault();
    message.textContent = "";
    const formData = Object.fromEntries(new FormData(event.target));
    try {
      await api("/caregivers", {
        method: "POST",
        body: JSON.stringify(formData)
      });
      event.target.reset();
      message.textContent = "Caregiver account created successfully.";
      message.className = "success";
      await loadCaregivers();
    } catch (error) {
      message.textContent = error.message;
      message.className = "error";
    }
  });

  $("refreshCaregivers").addEventListener("click", loadCaregivers);
  await loadCaregivers();
}

// ---------------- AI ASSISTANT ----------------
// Keep this connected to your teammate's backend integration.

function renderAI(content) {
  content.innerHTML = `
    <div class="card">
      <h3>Dementia care assistant</h3>
      <p class="muted">
        General caregiving information and practical suggestions.
        This assistant does not diagnose or prescribe.
      </p>

      <div id="chatBox" class="chat-box">
        <div class="bubble">
          Hello. What would you like help with today?
        </div>
      </div>

      <form id="chatForm" class="inline-form">
        <input id="chatInput"
          placeholder="Ask a caregiving question…" required>
        <button class="primary">Send</button>
      </form>

      <p id="chatError" class="error"></p>
    </div>
  `;

  $("chatForm").addEventListener("submit", async event => {
    event.preventDefault();

    const message = $("chatInput").value.trim();
    if (!message) return;

    const box = $("chatBox");

    box.insertAdjacentHTML(
      "beforeend",
      `<div class="bubble user">${esc(message)}</div>`
    );

    $("chatInput").value = "";

    try {
      const result = await api("/ai/chat", {
        method: "POST",
        body: JSON.stringify({ message })
      });

      box.insertAdjacentHTML(
        "beforeend",
        `<div class="bubble">${esc(result.answer)}</div>`
      );
    } catch (error) {
      $("chatError").textContent = error.message;
    }

    box.scrollTop = box.scrollHeight;
  });
}
