
document.addEventListener("DOMContentLoaded", function () {

    const loginForm =
        document.getElementById("loginForm");

    const usernameInput =
        document.getElementById("username");

    const passwordInput =
        document.getElementById("password");

    const rememberMe =
        document.getElementById("rememberMe");

    const loginButton =
        document.getElementById("loginButton");

    const loginButtonText =
        document.getElementById("loginButtonText");

    const loginMessage =
        document.getElementById("loginMessage");

    const togglePassword =
        document.getElementById("togglePassword");


    // ==================================
    // LOAD REMEMBERED USERNAME
    // ==================================

    const savedUsername =
        localStorage.getItem("remembered_username");

    if (savedUsername) {

        usernameInput.value = savedUsername;
        rememberMe.checked = true;

    }


    // ==================================
    // SHOW / HIDE PASSWORD
    // ==================================

    togglePassword.addEventListener("click", function () {

        const passwordVisible =
            passwordInput.type === "password";

        passwordInput.type =
            passwordVisible ? "text" : "password";

        togglePassword.textContent =
            passwordVisible ? "Hide" : "Show";

        togglePassword.setAttribute(
            "aria-label",
            passwordVisible ? "Hide password" : "Show password"
        );

    });


    // ==================================
    // LOGIN FORM SUBMISSION
    // ==================================

    loginForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        clearMessage();

        const username =
            usernameInput.value.trim();

        const password =
            passwordInput.value;


        // Frontend validation
        if (!username) {

            showMessage(
                "Please enter your username.",
                "error"
            );

            usernameInput.focus();
            return;

        }


        if (!password) {

            showMessage(
                "Please enter your password.",
                "error"
            );

            passwordInput.focus();
            return;

        }


        // Remember username only
        if (rememberMe.checked) {

            localStorage.setItem(
                "remembered_username",
                username
            );

        } else {

            localStorage.removeItem(
                "remembered_username"
            );

        }


        // Disable login button
        loginButton.disabled = true;

        loginButtonText.textContent =
            "Authenticating...";


        try {

            const response = await fetch(
                "/api/auth/login",
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    credentials: "same-origin",

                    body: JSON.stringify({
                        username: username,
                        password: password
                    })
                }
            );


            const result = await response.json();


            if (!response.ok || !result.success) {

                throw new Error(
                    result.message ||
                    "Invalid username or password."
                );

            }


            showMessage(
                "Login successful. Redirecting...",
                "success"
            );


            // Redirect will be decided by backend.
            // It should point to the permission-based
            // application home page, not directly
            // to the dashboard.

            window.location.href =
                result.redirect_url || "/home";


        } catch (error) {

            showMessage(
                error.message,
                "error"
            );

        } finally {

            loginButton.disabled = false;

            loginButtonText.textContent =
                "Sign In";

        }

    });


    // ==================================
    // DISPLAY MESSAGE
    // ==================================

    function showMessage(message, type) {

        loginMessage.textContent = message;

        loginMessage.className =
            "login-message " + type;

    }


    // ==================================
    // CLEAR MESSAGE
    // ==================================

    function clearMessage() {

        loginMessage.textContent = "";

        loginMessage.className =
            "login-message";

    }


    // ==================================
    // FORGOT PASSWORD
    // ==================================

    document
        .getElementById("forgotPassword")
        .addEventListener("click", function (event) {

            event.preventDefault();

            showMessage(
                "Please contact your administrator for password assistance.",
                "error"
            );

        });

});
