
document.addEventListener("DOMContentLoaded", function () {
    // =====================================
    // LOAD AUTHENTICATED CAREGIVER SESSION
    // =====================================

    const token =
        sessionStorage.getItem("dementiacare_id_token") ||
        localStorage.getItem("dementiacare_id_token");

    const caregiverData = JSON.parse(
        sessionStorage.getItem("dementiacare_caregiver") ||
        localStorage.getItem("dementiacare_caregiver") ||
        "null"
    );

    let currentPatientId = null;
    let patients = [];

    if (!token) {
        window.location.href = "login.html";
        return;
    }

    // =====================================
    // 1. CURRENT DATE
    // =====================================

    const currentDate = document.getElementById("currentDate");

    if (currentDate) {
        currentDate.textContent = new Date().toLocaleDateString("en-US", {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric"
        });
    }

    // =====================================
    // 2. MOBILE SIDEBAR
    // =====================================

    const menuToggle = document.getElementById("menuToggle");
    const sidebar = document.getElementById("sidebar");

    if (menuToggle && sidebar) {
        menuToggle.addEventListener("click", function () {
            sidebar.classList.toggle("active");
        });

        document.addEventListener("click", function (event) {
            if (
                sidebar.classList.contains("active") &&
                !sidebar.contains(event.target) &&
                !menuToggle.contains(event.target)
            ) {
                sidebar.classList.remove("active");
            }
        });

        sidebar.querySelectorAll(".nav-link").forEach(function (link) {
            link.addEventListener("click", function () {
                sidebar.classList.remove("active");
            });
        });
    }

    // =====================================
    // 3. THEME SELECTOR
    // =====================================

    const themeSelect = document.getElementById("themeSelect");

    function applyTheme(theme) {
        const prefersDark = window.matchMedia &&
            window.matchMedia("(prefers-color-scheme: dark)").matches;

        const darkMode = theme === "dark" ||
            (theme === "system" && prefersDark);

        document.body.classList.toggle("dark", darkMode);
    }

    if (themeSelect) {
        const savedTheme =
            localStorage.getItem("dementiaCareTheme") || "light";

        themeSelect.value = savedTheme;
        applyTheme(savedTheme);

        themeSelect.addEventListener("change", function () {
            const selectedTheme = themeSelect.value;

            localStorage.setItem("dementiaCareTheme", selectedTheme);
            applyTheme(selectedTheme);
        });

        if (window.matchMedia) {
            const systemTheme = window.matchMedia(
                "(prefers-color-scheme: dark)"
            );

            systemTheme.addEventListener("change", function () {
                const selectedTheme =
                    localStorage.getItem("dementiaCareTheme") || "light";

                if (selectedTheme === "system") {
                    applyTheme("system");
                }
            });
        }
    }

    // =====================================
    // 4. DAILY ACTIVITIES
    // =====================================

    const activityList = document.getElementById("activityList");
    const addActivityBtn = document.getElementById("addActivity");

    const activityCount = document.getElementById("activityCount");
    const activityProgress = document.getElementById("activityProgress");

    function updateActivityProgress(activities = []) {
        const total = activities.length;

        const completed = activities.filter(
            activity => activity.status === "Completed"
        ).length;

        if (activityCount) {
            activityCount.textContent = `${completed}/${total}`;
        }

        if (activityProgress) {
            const percentage = total > 0
                ? (completed / total) * 100
                : 0;

            activityProgress.style.width = percentage + "%";
        }
    }

    // Load activities from Firestore through Flask
    async function loadActivities() {
        if (!activityList) return;
        try {
            const response = await fetch(
                `http://127.0.0.1:5000/api/patients/${currentPatientId}/daily-activities`,
                {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${token}`,
                        "Content-Type": "application/json"
                    }
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.error || "Unable to load activities."
                );
            }

            activityList.innerHTML = "";

            if (result.activities.length === 0) {
                activityList.innerHTML =
                    '<p class="empty-message">No activities added yet.</p>';
            } else {

result.activities.forEach(function (activity) {
    const item = document.createElement("div");
    item.className = "activity-item";

    const icon = document.createElement("div");
    icon.className = "activity-icon blue";
    icon.textContent = "★";

    const info = document.createElement("div");
    info.className = "activity-info";

    const title = document.createElement("strong");
    title.textContent = activity.activity_name;

    const time = document.createElement("span");
    time.textContent =
        `${activity.activity_date} · ${activity.activity_time}`;

    info.appendChild(title);
    info.appendChild(time);

    if (activity.description) {
        const description = document.createElement("small");
        description.textContent = activity.description;
        info.appendChild(description);
    }

    const completeButton = document.createElement("button");
    completeButton.className = "complete-btn";
    completeButton.type = "button";
    completeButton.dataset.id = activity.activity_id;

    if (activity.status === "Completed") {
        completeButton.classList.add("done");
        completeButton.textContent = "Completed";
    } else {
        completeButton.textContent = "Complete";
    }

    const actions = document.createElement("div");
    actions.className = "activity-actions";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "text-btn";
    editButton.textContent = "Edit";
    editButton.dataset.action = "edit";
    editButton.dataset.id = activity.activity_id;

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "text-btn";
    deleteButton.textContent = "Delete";
    deleteButton.dataset.action = "delete";
    deleteButton.dataset.id = activity.activity_id;

    actions.append(editButton, deleteButton);

    item.append(icon, info, completeButton, actions);
    activityList.appendChild(item);
});

            }

            updateActivityProgress(result.activities);

        } catch (error) {
            console.error("Activities Error:", error);

            activityList.innerHTML =
                '<p class="empty-message">Unable to load activities.</p>';
        }
    }

    // Add activity to Firestore
    if (addActivityBtn) {
        addActivityBtn.addEventListener("click", async function () {
            const activityName = prompt("Enter activity name:");

            if (!activityName || !activityName.trim()) return;

            const description = prompt("Enter activity description:");

            if (!description || !description.trim()) {
                alert("Please enter an activity description.");
                return;
            }

            const activityDate = prompt(
                "Enter activity date (YYYY-MM-DD):"
            );

            if (!activityDate || !activityDate.trim()) return;

            const activityTime = prompt(
                "Enter activity time (e.g. 10:30 AM):"
            );

            if (!activityTime || !activityTime.trim()) return;

            // Read the patient ID from the dropdown at click time.
            // This avoids sending null if the selected patient changed or
            // currentPatientId was not synchronized yet.
            const selectedPatientId = patientSelector && patientSelector.value
                ? patientSelector.value.trim()
                : (currentPatientId || "").trim();

            if (!selectedPatientId) {
                alert("Please wait for the patient list to load, then select a patient.");
                return;
            }

            currentPatientId = selectedPatientId;

            try {
                const response = await fetch(
                    "http://127.0.0.1:5000/api/daily-activities",
                    {
                        method: "POST",
                        headers: {
                            "Authorization": `Bearer ${token}`,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            patient_id: selectedPatientId,
                            activity_name: activityName.trim(),
                            description: description.trim(),
                            activity_date: activityDate.trim(),
                            activity_time: activityTime.trim(),
                            status: "Pending"
                        })
                    }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.message || result.error || "Unable to save activity."
                    );
                }

                alert("Activity added successfully!");

                await loadActivities();
                await loadDashboardData();

            } catch (error) {
                console.error("Add Activity Error:", error);
                alert(error.message);
            }
        });
    }


// =====================================
// COMPLETE, EDIT AND DELETE ACTIVITIES
// =====================================

    if (activityList) {
        activityList.addEventListener("click", async function (event) {

            const button = event.target.closest("button");
            if (!button) return;

            const activityId = button.dataset.id;
            if (!activityId) return;

            const action = button.dataset.action;

            try {

               // EDIT ACTIVITY
               if (action === "edit") {

                    const getResponse = await fetch(
                       `http://127.0.0.1:5000/api/patients/${currentPatientId}/daily-activities`,
                       {
                            headers: {
                               "Authorization": `Bearer ${token}`
                            }
                       }
                    );

                    const getResult = await getResponse.json();

                    if (!getResponse.ok) {
                        throw new Error(getResult.message || "Unable to fetch activities.");
                    }

                    const activity = (getResult.activities || []).find(
                        item => item.activity_id === activityId
                    );

                    if (!activity) {
                        throw new Error("Activity not found.");
                    }

                    const name = prompt("Activity name:", activity.activity_name);
                    if (name === null || !name.trim()) return;

                    const description = prompt(
                       "Description:", activity.description || ""
                    );
                    if (description === null || !description.trim()) return;

                    const date = prompt(
                        "Date (YYYY-MM-DD):", activity.activity_date
                    );
                    if (date === null || !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
                       alert("Enter date in YYYY-MM-DD format.");
                       return;
                    }

                    const time = prompt(
                       "Time (e.g. 10:30 AM):", activity.activity_time
                    );
                    if (time === null || !time.trim()) return;

                    const response = await fetch(
                        `http://127.0.0.1:5000/api/daily-activities/${activityId}`,
                        {
                            method: "PUT",
                            headers: {
                                "Authorization": `Bearer ${token}`,
                                "Content-Type": "application/json"
                            },
                            body: JSON.stringify({
                                activity_name: name.trim(),
                                description: description.trim(),
                                activity_date: date.trim(),
                                activity_time: time.trim()
                            })
                        }
                    );

                     const result = await response.json();

                     if (!response.ok) {
                        throw new Error(result.message || "Unable to update activity.");
                    }
  
                    alert("Activity updated successfully!");
                    await loadActivities();
                    await loadDashboardData();
                    return;
                }

                // DELETE ACTIVITY
                if (action === "delete") {

                    if (!confirm("Are you sure you want to delete this activity?")) {
                        return;
                    }

                    const response = await fetch(
                        `http://127.0.0.1:5000/api/daily-activities/${activityId}`,
                        {
                            method: "DELETE",
                            headers: {
                                "Authorization": `Bearer ${token}`
                           }
                        }
                    );

                    const result = await response.json();

                    if (!response.ok) {
                        throw new Error(result.message || "Unable to delete activity.");
                    }

                    alert("Activity deleted successfully!");
                    await loadActivities();
                    await loadDashboardData();
                    return;
                 }

                // MARK AS COMPLETED
                if (button.classList.contains("complete-btn") &&
                    !button.classList.contains("done")) {

                    const response = await fetch(
                        `http://127.0.0.1:5000/api/daily-activities/${activityId}`,
                        {
                            method: "PUT",
                            headers: {
                               "Authorization": `Bearer ${token}`,
                               "Content-Type": "application/json"
                            },
                            body: JSON.stringify({
                                status: "Completed"
                            })
                        }
                    );

                    const result = await response.json();

                    if (!response.ok) {
                        throw new Error(result.message || "Unable to complete activity.");
                    }

                    await loadActivities();
                    await loadDashboardData();
                }

            } catch (error) {
                console.error("Activity action error:", error);
                alert(error.message);
           }
        });
}


    // =====================================
    // 5. MEDICATION REMINDERS
    // =====================================

    const medicationList = document.getElementById("medicationList");

    const medicationCount = document.getElementById("medicationCount");
    const medicationProgress = document.getElementById(
        "medicationProgress"
    );

    // Update medication progress
    function updateMedicationProgress(medicines = []) {
        const total = medicines.length;

        const completed = medicines.filter(
            medicine => medicine.status === "Taken"
        ).length;

        if (medicationCount) {
            medicationCount.textContent = `${completed}/${total}`;
        }

        if (medicationProgress) {
            const percentage = total > 0
                ? (completed / total) * 100
                : 0;

            medicationProgress.style.width = percentage + "%";
        }
    }

    // Load medicines from Firestore through Flask
    async function loadMedicines() {
        if (!medicationList) return;

        try {
            const response = await fetch(
                `http://127.0.0.1:5000/api/patients/${currentPatientId}/medicines`,
                {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${token}`,
                        "Content-Type": "application/json"
                    }
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "Unable to load medicines."
                );
            }

            console.log("Medicines API Response:", result);
            console.table(
    result.medicines.map(medicine => ({
        name: medicine.medicine_name,
        status: medicine.status
    }))
);

            medicationList.innerHTML = "";

            if (result.medicines.length === 0) {
                medicationList.innerHTML =
                    '<p class="empty-message">No medicines added yet.</p>';
            } else {
                result.medicines.forEach(function (medicine) {
                    const item = document.createElement("div");
                    item.className = "medication-item";

                    const icon = document.createElement("div");
                    icon.className = "med-icon";
                    icon.textContent = "💊";

                    const info = document.createElement("div");
                    info.className = "med-info";

                    const name = document.createElement("strong");
                    name.textContent = medicine.medicine_name;

                    const details = document.createElement("span");
                    details.textContent =
                        `${medicine.dosage} · ${medicine.frequency} · ${medicine.reminder_time}`;

                    const status = document.createElement("small");
                    status.textContent = `Status: ${medicine.status}`;

                    info.appendChild(name);
                    info.appendChild(details);
                    info.appendChild(status);

                    item.appendChild(icon);
                    item.appendChild(info);

                    const actions = document.createElement("div");
                    actions.className = "medicine-actions";

                    const editButton = document.createElement("button");
                    editButton.type = "button";
                    editButton.className = "text-btn";
                    editButton.textContent = "Edit";
                    editButton.dataset.medicineAction = "edit";
                    editButton.dataset.id = medicine.medicine_id;

                    const deleteButton = document.createElement("button");
                    deleteButton.type = "button";
                    deleteButton.className = "text-btn";
                    deleteButton.textContent = "Delete";
                    deleteButton.dataset.medicineAction = "delete";
                    deleteButton.dataset.id = medicine.medicine_id;

                    actions.append(editButton, deleteButton);
                    item.appendChild(actions);

                    if (medicine.status !== "Taken") {
                        const button = document.createElement("button");

                        button.className = "taken-btn";
                        button.type = "button";
                        button.textContent = "Mark Taken";
                        button.dataset.id = medicine.medicine_id;

                        item.appendChild(button);
                    } else {
                        const takenLabel = document.createElement("span");
                        takenLabel.className = "taken-btn done";
                        takenLabel.textContent = "Taken ✓";

                        item.appendChild(takenLabel);
                    }

                    medicationList.appendChild(item);
                });
            }

            updateMedicationProgress(result.medicines);

        } catch (error) {
            console.error("Medicines Error:", error);

            medicationList.innerHTML =
                '<p class="empty-message">Unable to load medicines.</p>';
        }
    }

    // Mark medicine as Taken in Firestore
    if (medicationList) {
        medicationList.addEventListener("click", async function (event) {
            const button = event.target.closest(".taken-btn");

            if (!button || !button.dataset.id) return;

            const medicineId = button.dataset.id;

            try {
                const response = await fetch(
                    `http://127.0.0.1:5000/api/medicine-reminders/${medicineId}/status`,
                    {
                        method: "PUT",
                        headers: {
                            "Authorization": `Bearer ${token}`,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            status: "Taken"
                        })
                    }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.message || "Unable to update medicine status."
                    );
                }

                alert("Medicine marked as Taken!");

                await loadMedicines();
                await loadDashboardData();

            } catch (error) {
                console.error("Medicine Update Error:", error);
                alert(error.message);
            }
        });
    }


    // Add, edit and delete medicines
    const addMedicineBtn = document.getElementById("addMedicine");
    const medicineForm = document.getElementById("medicineForm");
    const medicineFormTitle = document.getElementById("medicineFormTitle");
    const cancelMedicineBtn = document.getElementById("cancelMedicine");
    const medicineFormMessage = document.getElementById("medicineFormMessage");
    let editingMedicineId = null;

    const medicineFields = {
        name: document.getElementById("medicineName"),
        dosage: document.getElementById("medicineDosage"),
        frequency: document.getElementById("medicineFrequency"),
        date: document.getElementById("medicineDate"),
        time: document.getElementById("medicineTime"),
        instructions: document.getElementById("medicineInstructions")
    };

    function openMedicineForm(medicine = null) {
        if (!medicineForm) return;
        editingMedicineId = medicine ? medicine.medicine_id : null;
        medicineFormTitle.textContent = medicine ? "Edit Medicine" : "Add Medicine";
        medicineFields.name.value = medicine?.medicine_name || "";
        medicineFields.dosage.value = medicine?.dosage || "";
        medicineFields.frequency.value = medicine?.frequency || "";
        medicineFields.date.value = medicine?.reminder_date || new Date().toLocaleDateString("en-CA");
        medicineFields.time.value = medicine?.reminder_time
            ? toTimeInputValue(medicine.reminder_time) : "09:00";
        medicineFields.instructions.value = medicine?.instructions || "";
        medicineFormMessage.textContent = "";
        medicineForm.hidden = false;
        medicineForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
        medicineFields.name.focus();
    }

    function closeMedicineForm() {
        if (!medicineForm) return;
        medicineForm.reset();
        medicineForm.hidden = true;
        editingMedicineId = null;
        medicineFormMessage.textContent = "";
    }

    function toTimeInputValue(timeText) {
        const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(timeText.trim());
        if (!match) return "09:00";
        let hours = Number(match[1]) % 12;
        if (match[3].toUpperCase() === "PM") hours += 12;
        return `${String(hours).padStart(2, "0")}:${match[2]}`;
    }

    function toApiTime(timeValue) {
        const [hourText, minute] = timeValue.split(":");
        let hour = Number(hourText);
        const suffix = hour >= 12 ? "PM" : "AM";
        hour = hour % 12 || 12;
        return `${String(hour).padStart(2, "0")}:${minute} ${suffix}`;
    }

    if (addMedicineBtn) {
        addMedicineBtn.addEventListener("click", () => openMedicineForm());
    }
    if (cancelMedicineBtn) {
        cancelMedicineBtn.addEventListener("click", closeMedicineForm);
    }

    if (medicineForm) {
        medicineForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            const payload = {
                medicine_name: medicineFields.name.value.trim(),
                dosage: medicineFields.dosage.value.trim(),
                frequency: medicineFields.frequency.value.trim(),
                reminder_date: medicineFields.date.value,
                reminder_time: toApiTime(medicineFields.time.value),
                instructions: medicineFields.instructions.value.trim()
            };

            if (Object.values(payload).some((value, index) => index < 5 && !value)) {
                medicineFormMessage.textContent = "Please complete all required fields.";
                return;
            }

            const isEditing = Boolean(editingMedicineId);
            const url = isEditing
                ? `http://127.0.0.1:5000/api/medicines/${editingMedicineId}`
                : "http://127.0.0.1:5000/api/medicines";

            if (!isEditing) payload.patient_id = currentPatientId;

            try {
                const response = await fetch(url, {
                    method: isEditing ? "PUT" : "POST",
                    headers: {
                        "Authorization": `Bearer ${token}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                });
                const result = await response.json();
                if (!response.ok) throw new Error(result.message || "Unable to save medicine.");

                alert(isEditing ? "Medicine updated successfully!" : "Medicine added successfully!");
                closeMedicineForm();
                await loadMedicines();
                await loadDashboardData();
            } catch (error) {
                console.error("Save medicine error:", error);
                medicineFormMessage.textContent = error.message;
            }
        });
    }

    if (medicationList) {
        medicationList.addEventListener("click", async function (event) {
            const button = event.target.closest("button[data-medicine-action]");
            if (!button) return;

            const medicineId = button.dataset.id;
            const action = button.dataset.medicineAction;

            if (action === "edit") {
                try {
                    const response = await fetch(
                        `http://127.0.0.1:5000/api/patients/${currentPatientId}/medicines`,
                        { headers: { "Authorization": `Bearer ${token}` } }
                    );
                    const result = await response.json();
                    if (!response.ok) throw new Error(result.message || "Unable to load medicine.");
                    const medicine = (result.medicines || []).find(item => item.medicine_id === medicineId);
                    if (!medicine) throw new Error("Medicine not found.");
                    openMedicineForm(medicine);
                } catch (error) {
                    alert(error.message);
                }
            }

            if (action === "delete") {
                if (!confirm("Delete this medicine? This cannot be undone.")) return;
                try {
                    const response = await fetch(
                        `http://127.0.0.1:5000/api/medicines/${medicineId}`,
                        {
                            method: "DELETE",
                            headers: { "Authorization": `Bearer ${token}` }
                        }
                    );
                    const result = await response.json();
                    if (!response.ok) throw new Error(result.message || "Unable to delete medicine.");
                    await loadMedicines();
                    await loadDashboardData();
                } catch (error) {
                    alert(error.message);
                }
            }
        });
    }

    // Initial medication loading


// =====================================
// 6. APPOINTMENTS - FIRESTORE INTEGRATION
// =====================================

const addAppointmentBtn = document.getElementById("addAppointment");
const appointmentsSection = document.getElementById("appointments");
const appointmentCount = document.getElementById("appointmentCount");

let appointmentList = document.getElementById("appointmentList");

if (appointmentsSection && !appointmentList) {
    appointmentList = document.createElement("div");
    appointmentList.id = "appointmentList";

    const header = appointmentsSection.querySelector(".card-header");

    if (header) {
        header.insertAdjacentElement("afterend", appointmentList);
    } else {
        appointmentsSection.appendChild(appointmentList);
    }
}

// Remove the old hardcoded sample appointments
if (appointmentsSection) {
    appointmentsSection.querySelectorAll(".appointment-item").forEach(item => {
        item.remove();
    });
}

// Load appointments from backend
async function loadAppointments() {
    try {
        const response = await fetch(
            `http://127.0.0.1:5000/api/patients/${currentPatientId}/appointments`,
            {
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Unable to load appointments");
        }

        renderAppointments(result.appointments || []);

    } catch (error) {
        console.error("Appointment loading error:", error);
        appointmentList.innerHTML =
            "<p class='empty-message'>Unable to load appointments.</p>";
    }
}

// Display appointments
function renderAppointments(appointments) {
    appointmentList.innerHTML = "";

    if (appointmentCount) {
        appointmentCount.textContent = appointments.filter(
            appointment => appointment.status === "Scheduled"
        ).length;
    }

    if (appointments.length === 0) {
        appointmentList.innerHTML =
            "<p class='empty-message'>No appointments scheduled.</p>";
        return;
    }

    appointments.forEach(appointment => {
        const item = document.createElement("div");
        item.className = "appointment-item";

        const dateBox = document.createElement("div");
        dateBox.className = "appointment-date";

        const dateParts = (appointment.appointment_date || "").split("-");
        dateBox.innerHTML = `
            <strong>${dateParts[2] || "--"}</strong>
            <span>${dateParts[1]
                ? new Date(
                    Number(dateParts[0]),
                    Number(dateParts[1]) - 1
                ).toLocaleString("en", { month: "short" })
                : ""}</span>
        `;

        const info = document.createElement("div");
        info.className = "appointment-info";

        const doctor = document.createElement("h4");
        doctor.textContent = appointment.doctor_name || "Doctor";

        const details = document.createElement("p");
        details.textContent =
            `${appointment.appointment_time || ""} | ${appointment.hospital_name || "Hospital not specified"}`;

        const status = document.createElement("small");
        status.textContent =
            `Status: ${appointment.status || "Scheduled"}`;

        const actions = document.createElement("div");
        actions.className = "appointment-actions";

        const editButton = document.createElement("button");
        editButton.className = "text-btn";
        editButton.textContent = "Edit";
        editButton.dataset.action = "edit";
        editButton.dataset.id = appointment.appointment_id;

        const deleteButton = document.createElement("button");
        deleteButton.className = "text-btn";
        deleteButton.textContent = "Delete";
        deleteButton.dataset.action = "delete";
        deleteButton.dataset.id = appointment.appointment_id;

        info.append(doctor, details, status);
        actions.append(editButton, deleteButton);
        item.append(dateBox, info, actions);

        appointmentList.appendChild(item);
    });
}

// Add appointment
if (addAppointmentBtn) {
    addAppointmentBtn.addEventListener("click", async function () {
        const doctorName = prompt("Enter doctor name:");
        if (!doctorName) return;

        const appointmentDate = prompt("Enter appointment date (YYYY-MM-DD):");
        if (!appointmentDate) return;

        if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
            alert("Please enter the date in YYYY-MM-DD format.");
            return;
        }

        const appointmentTime = prompt("Enter appointment time:");
        if (!appointmentTime) return;

        const hospitalName = prompt("Enter hospital name:") || "";
        const reason = prompt("Enter appointment reason:") || "";

        try {
            const response = await fetch(
                "http://127.0.0.1:5000/api/appointments",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        patient_id: currentPatientId,
                        doctor_name: doctorName,
                        appointment_date: appointmentDate,
                        appointment_time: appointmentTime,
                        hospital_name: hospitalName,
                        reason: reason
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || "Could not add appointment");
            }

            alert("Appointment added successfully!");
            await loadAppointments();
            loadDashboardData();

        } catch (error) {
            console.error("Add appointment error:", error);
            alert(error.message);
        }
    });
}

// Edit and delete appointments
if (appointmentList) {
    appointmentList.addEventListener("click", async function (event) {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const appointmentId = button.dataset.id;
        const action = button.dataset.action;

        if (action === "delete") {
            if (!confirm("Are you sure you want to delete this appointment?")) {
                return;
            }

            try {
                const response = await fetch(
                    `http://127.0.0.1:5000/api/appointments/${appointmentId}`,
                    {
                        method: "DELETE",
                        headers: {
                            "Authorization": `Bearer ${token}`
                        }
                    }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(result.error || "Could not delete appointment");
                }

                alert("Appointment deleted successfully!");
                await loadAppointments();
                loadDashboardData();

            } catch (error) {
                console.error("Delete appointment error:", error);
                alert(error.message);
            }
        }

        if (action === "edit") {
            const currentAppointments = await fetch(
                `http://127.0.0.1:5000/api/patients/${currentPatientId}/appointments`,
                {
                    headers: {
                        "Authorization": `Bearer ${token}`
                    }
                }
            ).then(response => response.json());

            const appointment = (currentAppointments.appointments || []).find(
                item => item.appointment_id === appointmentId
            );

            if (!appointment) {
                alert("Appointment not found.");
                return;
            }

            const doctorName = prompt("Doctor name:", appointment.doctor_name);
            if (doctorName === null || !doctorName.trim()) return;

            const appointmentDate = prompt(
                "Appointment date (YYYY-MM-DD):",
                appointment.appointment_date
            );
            if (appointmentDate === null) return;

            if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
                alert("Please enter the date in YYYY-MM-DD format.");
                return;
            }

            const appointmentTime = prompt(
                "Appointment time:",
                appointment.appointment_time
            );
            if (appointmentTime === null || !appointmentTime.trim()) return;

            const hospitalName = prompt(
                "Hospital name:",
                appointment.hospital_name || ""
            );
            if (hospitalName === null) return;

            const reason = prompt(
                "Reason:",
                appointment.reason || ""
            );
            if (reason === null) return;

            const status = prompt(
                "Status (Scheduled, Completed, Cancelled):",
                appointment.status || "Scheduled"
            );

            if (status === null) return;

            if (!["Scheduled", "Completed", "Cancelled"].includes(status)) {
                alert("Invalid status.");
                return;
            }

            try {
                const response = await fetch(
                    `http://127.0.0.1:5000/api/appointments/${appointmentId}`,
                    {
                        method: "PUT",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${token}`
                        },
                        body: JSON.stringify({
                            doctor_name: doctorName,
                            appointment_date: appointmentDate,
                            appointment_time: appointmentTime,
                            hospital_name: hospitalName,
                            reason: reason,
                            status: status
                        })
                    }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(result.error || "Could not update appointment");
                }

                alert("Appointment updated successfully!");
                await loadAppointments();
                loadDashboardData();

            } catch (error) {
                console.error("Edit appointment error:", error);
                alert(error.message);
            }
        }
    });
}


// =====================================
// 7. MEMORY JOURNAL - FIRESTORE INTEGRATION
// =====================================

const journalEntry = document.getElementById("journalEntry");
const saveJournalBtn = document.getElementById("saveJournal");

const journalStatus = document.getElementById("journalStatus");
const journalEntries = document.getElementById("journalEntries");

// Load memories from backend
async function loadJournalEntries() {
    if (!journalEntries) return;

    try {
        const response = await fetch(
            `http://127.0.0.1:5000/api/patients/${currentPatientId}/memories`,
            {
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Unable to load memories");
        }

        journalEntries.innerHTML = "";

        const memories = result.memories || [];

        if (memories.length === 0) {
            journalEntries.innerHTML =
                "<p class='empty-message'>No memories saved yet.</p>";
            return;
        }

        memories.forEach(function (memory) {
            displayJournalEntry(memory);
        });

    } catch (error) {
        console.error("Memory loading error:", error);
        journalEntries.innerHTML =
            "<p class='empty-message'>Unable to load memories.</p>";
    }
}

// Display a memory
function displayJournalEntry(memory) {
    if (!journalEntries) return;

    const entryBox = document.createElement("div");
    entryBox.className = "journal-entry";

    const date = document.createElement("small");
date.textContent = memory.memory_date || memory.created_at || "";

const title = document.createElement("h4");
title.textContent = memory.title || "Memory";

const text = document.createElement("p");
text.textContent = memory.description || "";

    const editButton = document.createElement("button");
    editButton.className = "text-btn";
    editButton.textContent = "Edit";
    editButton.dataset.action = "edit";
    editButton.dataset.id = memory.memory_id;

    const deleteButton = document.createElement("button");
    deleteButton.className = "text-btn";
    deleteButton.textContent = "Delete";
    deleteButton.dataset.action = "delete";
    deleteButton.dataset.id = memory.memory_id;

entryBox.append(date, title, text, editButton, deleteButton);
    journalEntries.prepend(entryBox);
}

// Save a new memory
if (saveJournalBtn && journalEntry) {
    saveJournalBtn.addEventListener("click", async function () {
        const text = journalEntry.value.trim();

        if (!text) {
            alert("Please write something before saving.");
            return;
        }

        try {
            const response = await fetch(
                "http://127.0.0.1:5000/api/memories",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
body: JSON.stringify({
    patient_id: currentPatientId,
    title: "Memory",
    description: text,
    memory_date: new Date().toISOString().split("T")[0]
})
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || "Unable to save memory");
            }

            journalEntry.value = "";

            if (journalStatus) {
                journalStatus.textContent = "Memory saved successfully ✓";
            }

            await loadJournalEntries();

        } catch (error) {
            console.error("Memory save error:", error);
            alert(error.message);
        }
    });
}

// Edit and delete memories
if (journalEntries) {
    journalEntries.addEventListener("click", async function (event) {
        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const memoryId = button.dataset.id;
        const action = button.dataset.action;

        if (action === "delete") {
            if (!confirm("Are you sure you want to delete this memory?")) {
                return;
            }

            try {
                const response = await fetch(
                    `http://127.0.0.1:5000/api/memories/${memoryId}`,
                    {
                        method: "DELETE",
                        headers: {
                            "Authorization": `Bearer ${token}`
                        }
                    }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(result.error || "Unable to delete memory");
                }

                if (journalStatus) {
                    journalStatus.textContent = "Memory deleted successfully ✓";
                }

                await loadJournalEntries();

            } catch (error) {
                console.error("Memory delete error:", error);
                alert(error.message);
            }
        }

        if (action === "edit") {
       const currentText = button.parentElement.querySelector("p").textContent;

            const updatedText = prompt("Edit your memory:", currentText);

            if (updatedText === null || !updatedText.trim()) {
                return;
            }

            try {
                const response = await fetch(
                    `http://127.0.0.1:5000/api/memories/${memoryId}`,
                    {
                        method: "PUT",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${token}`
                        },
body: JSON.stringify({
    description: updatedText.trim()
})
                    }
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(result.error || "Unable to update memory");
                }

                if (journalStatus) {
                    journalStatus.textContent = "Memory updated successfully ✓";
                }

                await loadJournalEntries();

            } catch (error) {
                console.error("Memory update error:", error);
                alert(error.message);
            }
        }
    });
}


    // =====================================
    // 8. WEEKLY PROGRESS CHART - FIRESTORE
    // =====================================

    const chartCanvas = document.getElementById("progressChart");

    async function loadWeeklyProgressChart() {
        if (!chartCanvas || typeof Chart === "undefined") return;

        try {
            const response = await fetch(
                `http://127.0.0.1:5000/api/patients/${currentPatientId}/daily-activities`,
                {
                    headers: {
                        "Authorization": `Bearer ${token}`
                    }
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "Unable to load weekly progress"
                );
            }

            const activities = result.activities || [];

            // Get the Monday of the current week
            const today = new Date();
            const monday = new Date(today);
            const day = monday.getDay();

            monday.setDate(
                monday.getDate() - (day === 0 ? 6 : day - 1)
            );
            monday.setHours(0, 0, 0, 0);

            // Generate dates from Monday to Sunday
            const weekDates = [];

            for (let i = 0; i < 7; i++) {
                const date = new Date(monday);
                date.setDate(monday.getDate() + i);

                const year = date.getFullYear();
                const month = String(date.getMonth() + 1).padStart(2, "0");
                const dayOfMonth = String(date.getDate()).padStart(2, "0");

                weekDates.push(
                    `${year}-${month}-${dayOfMonth}`
                );
            }

            // Count completed activities for each day
            const chartData = weekDates.map(date => {
                return activities.filter(activity =>
                    activity.activity_date === date &&
                    activity.status === "Completed"
                ).length;
            });

            // Destroy an existing chart before creating a new one
            const existingChart = Chart.getChart(chartCanvas);

            if (existingChart) {
                existingChart.destroy();
            }

            // Create chart using real backend data
            new Chart(chartCanvas, {
                type: "line",

                data: {
                    labels: [
                        "Mon", "Tue", "Wed", "Thu",
                        "Fri", "Sat", "Sun"
                    ],

                    datasets: [{
                        label: "Completed Activities",
                        data: chartData,
                        borderColor: "#20a69a",
                        backgroundColor: "rgba(32, 166, 154, 0.12)",
                        borderWidth: 3,
                        fill: true,
                        tension: 0.4,
                        pointRadius: 4,
                        pointBackgroundColor: "#20a69a"
                    }]
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false,

                    plugins: {
                        legend: {
                            display: false
                        }
                    },

                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                stepSize: 1
                            }
                        }
                    }
                }
            });

        } catch (error) {
            console.error("Weekly chart error:", error);
        }
    }

    
    // =====================================
    // 9. LOGOUT CONFIRMATION POPUP
    // =====================================

    const logoutBtn = document.getElementById("logoutBtn");
    const logoutModal = document.getElementById("logoutModal");

    const cancelLogout = document.getElementById("cancelLogout");
    const confirmLogout = document.getElementById("confirmLogout");

    function openLogoutModal(event) {
        event.preventDefault();

        if (!logoutModal) {
            const shouldLogout = confirm(
                "Are you sure you want to log out?"
            );

            if (shouldLogout) {
                sessionStorage.removeItem("dementiacare_id_token");
                sessionStorage.removeItem("dementiacare_caregiver");
                localStorage.removeItem("dementiacare_id_token");
                localStorage.removeItem("dementiacare_caregiver");

                window.location.href = "login.html";
            }

            return;
        }

        logoutModal.classList.add("show");
        logoutModal.setAttribute("aria-hidden", "false");

        if (cancelLogout) {
            cancelLogout.focus();
        }
    }

    function closeLogoutModal() {
        if (!logoutModal) return;

        logoutModal.classList.remove("show");
        logoutModal.setAttribute("aria-hidden", "true");

        if (logoutBtn) {
            logoutBtn.focus();
        }
    }

    if (logoutBtn) {
        logoutBtn.addEventListener("click", openLogoutModal);
    }

    if (cancelLogout) {
        cancelLogout.addEventListener("click", closeLogoutModal);
    }

    if (confirmLogout) {
        confirmLogout.addEventListener("click", function () {
            sessionStorage.removeItem("dementiacare_id_token");
            sessionStorage.removeItem("dementiacare_caregiver");
            localStorage.removeItem("dementiacare_id_token");
            localStorage.removeItem("dementiacare_caregiver");

            window.location.href = "login.html";
        });
    }

    if (logoutModal) {
        logoutModal.addEventListener("click", function (event) {
            if (event.target === logoutModal) {
                closeLogoutModal();
            }
        });
    }

    document.addEventListener("keydown", function (event) {
        if (
            event.key === "Escape" &&
            logoutModal &&
            logoutModal.classList.contains("show")
        ) {
            closeLogoutModal();
        }
    });

    // =====================================
    // 10. NOTIFICATION BUTTON
    // =====================================

    const notificationBtn = document.querySelector(".icon-button");

    if (notificationBtn) {
        notificationBtn.addEventListener("click", function () {
            alert("You are all caught up!");
        });
    }

    // =====================================
    // FETCH DASHBOARD DATA FROM FLASK
    // =====================================

    async function loadDashboardData() {
        try {
            const response = await fetch(
                `http://127.0.0.1:5000/api/dashboard/${currentPatientId}`,
                {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${token}`,
                        "Content-Type": "application/json"
                    }
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "Unable to load dashboard."
                );
            }

            console.log("Dashboard API Response:", result);

            const dashboard = result.dashboard;

            const completedActivities =
                dashboard.total_activities - dashboard.pending_activities;

            if (activityCount) {
                activityCount.textContent =
                    `${completedActivities}/${dashboard.total_activities}`;
            }

            if (activityProgress) {
                const percentage = dashboard.total_activities > 0
                    ? (completedActivities / dashboard.total_activities) * 100
                    : 0;

                activityProgress.style.width = percentage + "%";
            }

            // Display patient details
            const patientNameElement =
                document.querySelector(".patient-info h2");

            const patientDetailsElement =
                document.querySelector(".patient-info p");

            if (patientNameElement) {
                patientNameElement.textContent = result.patient.full_name || result.patient.name || "Patient";
            }

            if (patientDetailsElement) {
                patientDetailsElement.textContent =
                    `Patient ID: ${result.patient.patient_id} | Age: ${result.patient.age}`;
            }

            const patientAvatar = document.querySelector(".patient-avatar");
            if (patientAvatar) {
                const patientName = result.patient.full_name || result.patient.name || "Patient";
                patientAvatar.textContent = patientName
                    .split(" ")
                    .filter(Boolean)
                    .map(part => part.charAt(0))
                    .join("")
                    .substring(0, 2)
                    .toUpperCase();
            }

// Display caregiver name
if (caregiverData) {
    const caregiverName = caregiverData.full_name || "Caregiver";

    const topbarName = document.getElementById("caregiverTopbarName");
    const patientCaregiverName = document.getElementById("patientCaregiverName");
    const welcomeHeading = document.getElementById("welcomeHeading");
    const caregiverAvatar = document.getElementById("caregiverAvatar");

    if (topbarName) topbarName.textContent = caregiverName;

    if (patientCaregiverName) {
        patientCaregiverName.textContent = caregiverName;
    }

    if (welcomeHeading) {
        welcomeHeading.textContent = `Welcome, ${caregiverName}! 👋`;
    }

    if (caregiverAvatar) {
        caregiverAvatar.textContent = caregiverName
            .split(" ")
            .map(part => part.charAt(0))
            .join("")
            .substring(0, 2)
            .toUpperCase();
    }
}

            // Update welcome message
            const welcomeHeading =
                document.querySelector(".welcome-section h1");

            if (welcomeHeading && caregiverData) {
                welcomeHeading.textContent =
                    `Welcome, ${caregiverData.full_name}! 👋`;
            }

        } catch (error) {
            console.error("Dashboard Error:", error);
        }
    }

    // =====================================
    // LOAD CAREGIVER'S PATIENTS AND DASHBOARD
    // =====================================

    const patientSelector = document.getElementById("patientSelector");

    async function loadSelectedPatientData(patient) {
        currentPatientId = patient.patient_id;

        const patientNameElement = document.querySelector(".patient-info h2");
        const patientDetailsElement = document.querySelector(".patient-info p");
        const patientAvatar = document.querySelector(".patient-avatar");

        const patientName = patient.full_name || patient.name || "Patient";

        if (patientNameElement) patientNameElement.textContent = patientName;
        if (patientDetailsElement) {
            patientDetailsElement.textContent =
                `Patient ID: ${currentPatientId} | Age: ${patient.age ?? "Not specified"}`;
        }
        if (patientAvatar) {
            patientAvatar.textContent = patientName
                .split(" ")
                .filter(Boolean)
                .map(part => part.charAt(0))
                .join("")
                .substring(0, 2)
                .toUpperCase();
        }

        // Load each dashboard section independently. One section failing
        // must not make the patient selector show "Unable to load patients".
        const sectionResults = await Promise.allSettled([
            loadDashboardData(),
            loadActivities(),
            loadMedicines(),
            loadAppointments(),
            loadJournalEntries(),
            loadWeeklyProgressChart()
        ]);

        sectionResults.forEach((result, index) => {
            if (result.status === "rejected") {
                console.error(`Dashboard section ${index + 1} failed:`, result.reason);
            }
        });
    }

    async function initializePatientDashboard() {
        if (!patientSelector) {
            console.error("Patient selector was not found in dashboard.html.");
            return;
        }

        patientSelector.innerHTML = '<option value="">Loading patients...</option>';
        patientSelector.disabled = true;

        try {
            const response = await fetch("http://127.0.0.1:5000/api/patients", {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${token}`,
                    "Content-Type": "application/json"
                }
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || "Unable to fetch patients.");
            }

             patients = result.patients || [];

            patientSelector.innerHTML = "";

            if (patients.length === 0) {
                patientSelector.innerHTML = '<option value="">No patients registered</option>';
                document.querySelector(".patient-info h2").textContent = "No patient found";
                document.querySelector(".patient-info p").textContent =
                    "Register a patient to view the care dashboard.";
                return;
            }

            patients.forEach(patient => {
                if (!patient.patient_id) return;

                const option = document.createElement("option");
                option.value = patient.patient_id;
                option.textContent = patient.full_name || patient.name || "Unnamed patient";
                patientSelector.appendChild(option);
            });

            if (patientSelector.options.length === 0) {
                patientSelector.innerHTML = '<option value="">Patient ID missing</option>';
                throw new Error("The patient list did not include patient IDs.");
            }

            // Restore the last selection only if it belongs to this caregiver.
            const savedPatientId = localStorage.getItem("dementiacare_selected_patient");
            const savedPatient = patients.find(patient =>
                patient.patient_id === savedPatientId
            );

            const selectedPatient = savedPatient || patients.find(patient =>
                patient.patient_id === patientSelector.options[0].value
            );

            patientSelector.value = selectedPatient.patient_id;
            patientSelector.disabled = false;

        } catch (error) {
            console.error("Patient list request failed:", error);
            patientSelector.innerHTML = '<option value="">Unable to load patients</option>';
            patientSelector.disabled = true;
            alert(error.message || "Unable to load patients.");
            return;
        }

        // Patient list loaded successfully. Load its dashboard separately so
        // a dashboard-section error cannot overwrite the patient dropdown.
        const selectedPatient = patients.find(patient =>
            patient.patient_id === patientSelector.value
        );

        if (selectedPatient) {
            try {
                await loadSelectedPatientData(selectedPatient);
            } catch (error) {
                console.error("Selected patient dashboard failed:", error);
            }
        }
    }

    if (patientSelector) {
        patientSelector.addEventListener("change", async function () {
            const selectedPatient = Array.from(patientSelector.options)
                .map(option => ({
                    patient_id: option.value,
                    full_name: option.textContent
                }))
                .find(patient => patient.patient_id === patientSelector.value);

            if (!selectedPatient) return;

            localStorage.setItem("dementiacare_selected_patient", selectedPatient.patient_id);
            await loadSelectedPatientData(selectedPatient);
        });
    }

// =====================================
// ADD NEW PATIENT
// =====================================

const showAddPatientBtn = document.getElementById("showAddPatient");
const addPatientForm = document.getElementById("addPatientForm");
const cancelAddPatientBtn = document.getElementById("cancelAddPatient");
const addPatientMessage = document.getElementById("addPatientMessage");

if (showAddPatientBtn && addPatientForm) {
    showAddPatientBtn.addEventListener("click", function () {
        addPatientForm.hidden = !addPatientForm.hidden;
        addPatientMessage.textContent = "";
    });
}

if (cancelAddPatientBtn) {
    cancelAddPatientBtn.addEventListener("click", function () {
        addPatientForm.reset();
        addPatientForm.hidden = true;
        addPatientMessage.textContent = "";
    });
}

if (addPatientForm) {
    addPatientForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const patientData = {
            full_name: document.getElementById("newPatientName").value.trim(),
            age: Number(document.getElementById("newPatientAge").value),
            gender: document.getElementById("newPatientGender").value,
            phone_number: document.getElementById("newPatientPhone").value.trim(),
            address: document.getElementById("newPatientAddress").value.trim()
        };

        if (!patientData.full_name || !patientData.age || !patientData.gender) {
            addPatientMessage.textContent = "Please fill in all required fields.";
            return;
        }

        const saveButton = addPatientForm.querySelector('button[type="submit"]');
        saveButton.disabled = true;
        addPatientMessage.textContent = "Saving patient...";

        try {
            const response = await fetch("http://127.0.0.1:5000/api/patients", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(patientData)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || result.error || "Unable to add patient."
                );
            }

            if (!result.patient_id) {
                throw new Error("Patient was saved, but the server did not return a patient ID.");
            }

            addPatientMessage.textContent = "Patient added successfully!";

            addPatientForm.reset();
            addPatientForm.hidden = true;

            // Reload the caregiver's patient list.
            await initializePatientDashboard();

            // Automatically select the newly created patient.
            const newPatient = patients.find(
                patient => patient.patient_id === result.patient_id
            );

            if (newPatient && patientSelector) {
                patientSelector.value = newPatient.patient_id;

                localStorage.setItem(
                    "dementiacare_selected_patient",
                    newPatient.patient_id
                );

                await loadSelectedPatientData(newPatient);
            }

            alert("Patient added successfully!");

        } catch (error) {
            console.error("Add Patient Error:", error);
            addPatientMessage.textContent = error.message;
            alert(error.message);
        } finally {
            saveButton.disabled = false;
        }
    });
}

    initializePatientDashboard();

});
