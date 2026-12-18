
const API_BASE_URL = "http://127.0.0.1:5000";

// LOGIN ELEMENTS
const loginForm = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const togglePassword = document.getElementById("togglePassword");
const loginMessage = document.getElementById("loginMessage");
const forgotPassword = document.getElementById("forgotPassword");
const rememberCheckbox = document.getElementById("remember");

// RESTORE REMEMBERED EMAIL
const rememberedEmail = localStorage.getItem("dementiacare_remembered_email");

if (rememberedEmail && emailInput && rememberCheckbox) {
    emailInput.value = rememberedEmail;
    rememberCheckbox.checked = true;
}

// SHOW / HIDE PASSWORD
if (togglePassword) {
    togglePassword.addEventListener("click", function () {
        const isHidden = passwordInput.type === "password";

        passwordInput.type = isHidden ? "text" : "password";
        togglePassword.textContent = isHidden ? "Hide" : "Show";
    });
}

// DISPLAY MESSAGE
function showMessage(message, type) {
    loginMessage.textContent = message;
    loginMessage.style.color =
        type === "error" ? "#d9534f" : "#087f8c";
}

// EMAIL VALIDATION
function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// LOGIN API
loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
        showMessage("Please enter your email and password.", "error");
        return;
    }

    if (!validateEmail(email)) {
        showMessage("Please enter a valid email address.", "error");
        emailInput.focus();
        return;
    }

    const submitButton = event.submitter;

    if (submitButton) submitButton.disabled = true;

    showMessage("Signing in...");

    try {
        const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: email,
                password: password
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || result.message || "Login failed."
            );
        }

// REMEMBER EMAIL ADDRESS
if (rememberCheckbox && rememberCheckbox.checked) {
    localStorage.setItem("dementiacare_remembered_email", email);
} else {
    localStorage.removeItem("dementiacare_remembered_email");
}

        // SAVE LOGIN SESSION
        const storage = rememberCheckbox && rememberCheckbox.checked
            ? localStorage
            : sessionStorage;

        storage.setItem("dementiacare_id_token", result.id_token);
        storage.setItem(
            "dementiacare_caregiver",
            JSON.stringify(result.caregiver)
        );

        showMessage("Login successful! Opening dashboard...");

        setTimeout(() => {
            window.location.href = "dashboard.html";
        }, 1000);

    } catch (error) {
        showMessage(
            error.message || "Unable to connect to the server.",
            "error"
        );
    } finally {
        if (submitButton) submitButton.disabled = false;
    }
});

// FORGOT PASSWORD

// FORGOT PASSWORD
if (forgotPassword) {
    forgotPassword.addEventListener("click", async function (event) {
        event.preventDefault();

        const email = emailInput.value.trim();

        if (!email) {
            showMessage("Please enter your registered email address first.", "error");
            emailInput.focus();
            return;
        }

        try {
            forgotPassword.textContent = "Sending...";

            const response = await fetch(
                "http://127.0.0.1:5000/api/auth/forgot-password",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ email: email })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || "Unable to send password reset email.");
            }

            showMessage(
                "If an account exists with this email, a password reset link will be sent.",
                "success"
            );

        } catch (error) {
            showMessage(error.message, "error");
        } finally {
            forgotPassword.textContent = "Forgot password?";
        }
    });
}

// CLEAR MESSAGE WHEN TYPING
emailInput.addEventListener("input", function () {
    loginMessage.textContent = "";
});

passwordInput.addEventListener("input", function () {
    loginMessage.textContent = "";
});
