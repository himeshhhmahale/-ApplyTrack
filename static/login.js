const loginForm = document.getElementById("loginForm");
const loginButton = document.getElementById("loginButton");
const authMessage = document.getElementById("authMessage");

let isLoggingIn = false;


// Show feedback message

function showMessage(message, type) {
    authMessage.textContent = message;
    authMessage.className = `auth-message ${type}`;
    authMessage.hidden = false;
}


// Password visibility

document.querySelectorAll(".toggle-password").forEach(button => {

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


// Login form submission

loginForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    if (isLoggingIn) return;

    authMessage.hidden = true;

    const email = document.getElementById("email").value.trim();

    const password = document.getElementById("password").value;


    if (!email || !password) {

        showMessage(
            "Please enter your email and password.",
            "error"
        );

        return;

    }


    isLoggingIn = true;

    loginButton.disabled = true;

    loginButton.textContent = "Logging in...";


    try {

        const response = await fetch("/login", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                email,
                password
            })

        });


        const data = await response.json();


        if (!response.ok) {

            showMessage(
                typeof data.detail === "string"
                    ? data.detail
                    : "Please check your email and password.",
                "error"
            );

            return;

        }


        showMessage(
            "Login successful! Redirecting...",
            "success"
        );

        window.location.replace("/");


    } catch (error) {

        showMessage(
            "Unable to connect. Please try again.",
            "error"
        );

    } finally {

        isLoggingIn = false;

        loginButton.disabled = false;

        loginButton.textContent = "Log In";

    }

});


// Enable login button

loginButton.disabled = false;