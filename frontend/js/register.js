
const API_BASE_URL = "http://127.0.0.1:5000";

let currentStep = 1;

// DISPLAY STEP
function showStep(step) {
    document.querySelectorAll(".form-step").forEach(element => {
        element.classList.remove("active");
    });

    document.getElementById("step" + step).classList.add("active");

    for (let i = 1; i <= 2; i++) {
        const indicator = document.getElementById("indicator" + i);

        if (indicator) {
            indicator.classList.remove("active", "completed");

            if (i < step) indicator.classList.add("completed");
            if (i === step) indicator.classList.add("active");
        }
    }

    const line1 = document.getElementById("line1");
    if (line1) {
        line1.classList.toggle("completed", step >= 2);
    }

    currentStep = step;

    document.getElementById("registerMessage").textContent = "";
}

// VALIDATE CURRENT STEP
function validateStep(step) {
    const container = document.getElementById("step" + step);
    const fields = container.querySelectorAll("input[required]");

    for (const field of fields) {
        if (!field.checkValidity()) {
            field.reportValidity();
            return false;
        }
    }

    return true;
}

// NEXT STEP
function nextStep(step) {
    if (!validateStep(step)) return;

    showStep(step + 1);
}

// PREVIOUS STEP
function previousStep(step) {
    showStep(step - 1);
}

// PASSWORD VISIBILITY
function toggleField(id, button) {
    const input = document.getElementById(id);

    if (input.type === "password") {
        input.type = "text";
        button.textContent = "Hide";
    } else {
        input.type = "password";
        button.textContent = "Show";
    }
}

// PASSWORD STRENGTH
const passwordField = document.getElementById("password");

if (passwordField) {
    passwordField.addEventListener("input", function () {
        const value = passwordField.value;
        let score = 0;

        if (value.length >= 8) score++;
        if (/[A-Z]/.test(value)) score++;
        if (/[a-z]/.test(value)) score++;
        if (/[0-9]/.test(value)) score++;
        if (/[^A-Za-z0-9]/.test(value)) score++;

        const bar = document.getElementById("strengthBar");
        const text = document.getElementById("strengthText");

        if (bar) bar.style.width = (score * 20) + "%";

        const labels = [
            "Enter a password",
            "Very weak",
            "Weak",
            "Fair",
            "Good",
            "Strong"
        ];

        if (text) text.textContent = labels[score];
    });
}

// SHOW MESSAGE
function showMessage(message, error = false) {
    const element = document.getElementById("registerMessage");

    element.textContent = message;
    element.style.color = error ? "#d9534f" : "#087f8c";
}

// REGISTRATION API
document.getElementById("registerForm").addEventListener("submit", async function (event) {
    event.preventDefault();

    if (currentStep !== 2) return;

    if (!validateStep(2)) return;

    const fullName = document.getElementById("fullName").value.trim();
    const email = document.getElementById("email").value.trim();
    const phoneNumber = document.getElementById("phone").value.trim();
    const password = document.getElementById("password").value;
    const confirmPassword = document.getElementById("confirmPassword").value;
    const termsAccepted = document.getElementById("terms").checked;

    if (password.length < 8) {
        showMessage("Password must contain at least 8 characters.", true);
        return;
    }

    if (password !== confirmPassword) {
        showMessage("Passwords do not match.", true);
        return;
    }

    if (!termsAccepted) {
        showMessage("Please accept the terms and conditions.", true);
        return;
    }

    const submitButton = event.submitter;
    if (submitButton) submitButton.disabled = true;

    showMessage("Creating your account...");

    try {
        const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                full_name: fullName,
                email: email,
                phone_number: phoneNumber,
                password: password,
                confirm_password: confirmPassword,
                terms_accepted: true
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || result.message || "Registration failed.");
        }

        showMessage("Registration successful! Redirecting to login...");

        document.getElementById("registerForm").reset();

        setTimeout(() => {
            window.location.href = "login.html";
        }, 2000);

    } catch (error) {
        showMessage(error.message || "Unable to connect to the server.", true);
    } finally {
        if (submitButton) submitButton.disabled = false;
    }
});
