const registerForm = document.getElementById("registerForm");
const registerButton = document.getElementById("registerButton");
const authMessage = document.getElementById("authMessage");

let isRegistering = false;

// Show feedback

function showMessage(message, type) {
    authMessage.textContent = message;
    authMessage.className = `auth-message ${type}`;
    authMessage.hidden = false;
}

// Password visibility

document.querySelectorAll(".toggle-password")
    .forEach(button => {

        button.addEventListener("click", () => {

            const input = document.getElementById(
                button.dataset.target
            );

            const isHidden = input.type === "password";

            input.type = isHidden ? "text" : "password";

            button.textContent = isHidden ? "Hide" : "Show";

            button.setAttribute(
                "aria-label",
                isHidden ? "Hide password" : "Show password"
            );
        });
    });

// Registration

registerForm.addEventListener("submit", async event => {

    event.preventDefault();

    if (isRegistering) return;

    authMessage.hidden = true;

    const fullName = document
        .getElementById("fullName").value.trim();

    const email = document
        .getElementById("email").value.trim();

    const password = document
        .getElementById("password").value;

    const confirmPassword = document
        .getElementById("confirmPassword").value;

    if (fullName.length < 2) {
        showMessage(
            "Please enter a valid full name.",
            "error"
        );
        return;
    }

    if (password.length < 8) {
        showMessage(
            "Password must contain at least 8 characters.",
            "error"
        );
        return;
    }

    if (password !== confirmPassword) {
        showMessage("Passwords do not match.", "error");
        return;
    }

    isRegistering = true;
    registerButton.disabled = true;
    registerButton.textContent = "Creating Account...";

    try {

        const response = await fetch("/register", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                full_name: fullName,
                email: email,
                password: password,
                confirm_password: confirmPassword
            })
        });

        const data = await response.json();

        if (!response.ok) {

            let message = "Registration failed.";

            if (typeof data.detail === "string") {
                message = data.detail;
            } else if (Array.isArray(data.detail)) {
                message = data.detail
                    .map(item => item.msg)
                    .join(". ");
            }

            showMessage(message, "error");
            return;
        }

        showMessage(
            "Account created successfully!",
            "success"
        );

        registerForm.reset();

    } catch (error) {

        console.error("Registration request failed");

        showMessage(
            "Could not confirm registration. Please check your connection before retrying.",
            "error"
        );

    } finally {

        isRegistering = false;
        registerButton.disabled = false;
        registerButton.textContent = "Create Account";

    }

});