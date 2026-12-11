const USE_MOCK_API = false; // Switch back to true only when the backend API is unavailable.

document.addEventListener("DOMContentLoaded", () => {
    const isLoginPage = document.getElementById("loginForm") !== null;
    const isRegisterPage = document.getElementById("registerForm") !== null;

    function showError(errorArea, message) {
        errorArea.textContent = message;
        errorArea.hidden = false;
    }

    function clearError(errorArea) {
        errorArea.textContent = "";
        errorArea.hidden = true;
    }

    function isValidEmail(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    }

    function saveAuth(token, user) {
        localStorage.setItem("st_token", token);
        localStorage.setItem("st_user", JSON.stringify(user));
    }

    function getRequiredFields(form) {
        return Array.from(form.querySelectorAll("[required]"));
    }

    function validateRequiredFields(form) {
        for (const field of getRequiredFields(form)) {
            if (!field.value.trim()) {
                return "يرجى تعبئة جميع الحقول المطلوبة.";
            }
        }
        return "";
    }

    async function sendAuthRequest(url, payload) {
        let response;
        try {
            response = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            });
        } catch (error) {
            throw new Error("حدث خطأ في الشبكة. يرجى المحاولة مرة أخرى.");
        }

        let data;
        try {
            data = await response.json();
        } catch (error) {
            data = {};
        }

        if (!response.ok) {
            throw new Error(data.error || "حدث خطأ أثناء تنفيذ الطلب.");
        }

        return data;
    }

    const loginForm = document.getElementById("loginForm");
    if (isLoginPage) {
        loginForm.addEventListener("submit", async (event) => {
            event.preventDefault();

            const errorArea = document.getElementById("loginError");
            const submitButton = loginForm.querySelector('button[type="submit"]');
            const email = loginForm.elements.email.value.trim();
            const password = loginForm.elements.password.value;

            clearError(errorArea);

            const requiredError = validateRequiredFields(loginForm);
            if (requiredError) {
                showError(errorArea, requiredError);
                return;
            }
            if (!isValidEmail(email)) {
                showError(errorArea, "يرجى إدخال بريد إلكتروني صالح.");
                return;
            }
            if (password.length < 8) {
                showError(errorArea, "يجب أن تكون كلمة المرور 8 أحرف على الأقل.");
                return;
            }

            submitButton.disabled = true;

            if (USE_MOCK_API) {
                const user = {
                    id: "mock-user-" + Date.now(),
                    full_name: email.split("@")[0],
                    email: email,
                    role: "student"
                };
                const token = "mock-token-" + Date.now();
                saveAuth(token, user);
                window.location.href = "index.html";
                return;
            }

            try {
                const data = await sendAuthRequest("/api/auth/login", { email, password });
                saveAuth(data.token, data.user);
                window.location.href = "index.html";
            } catch (error) {
                showError(errorArea, error.message || "حدث خطأ في الشبكة. يرجى المحاولة مرة أخرى.");
                submitButton.disabled = false;
            }
        });
    }

    const registerForm = document.getElementById("registerForm");
    if (isRegisterPage) {
        registerForm.addEventListener("submit", async (event) => {
            event.preventDefault();

            const errorArea = document.getElementById("registerError");
            const submitButton = registerForm.querySelector('button[type="submit"]');
            const fullName = registerForm.elements.full_name.value.trim();
            const email = registerForm.elements.email.value.trim();
            const password = registerForm.elements.password.value;
            const confirmPassword = registerForm.elements.confirm_password.value;
            const roleInput = registerForm.querySelector('input[name="role"]:checked');

            clearError(errorArea);

            const requiredError = validateRequiredFields(registerForm);
            if (requiredError) {
                showError(errorArea, requiredError);
                return;
            }
            if (!isValidEmail(email)) {
                showError(errorArea, "يرجى إدخال بريد إلكتروني صالح.");
                return;
            }
            if (password.length < 8) {
                showError(errorArea, "يجب أن تكون كلمة المرور 8 أحرف على الأقل.");
                return;
            }
            if (confirmPassword !== password) {
                showError(errorArea, "كلمتا المرور غير متطابقتين.");
                return;
            }
            if (!roleInput) {
                showError(errorArea, "يرجى اختيار نوع الحساب.");
                return;
            }

            submitButton.disabled = true;
            const role = roleInput.value;

            if (USE_MOCK_API) {
                const user = {
                    id: "mock-user-" + Date.now(),
                    full_name: fullName,
                    email: email,
                    role: role
                };
                const token = "mock-token-" + Date.now();
                saveAuth(token, user);
                window.location.href = "index.html";
                return;
            }

            try {
                const data = await sendAuthRequest("/api/auth/register", {
                    full_name: fullName,
                    email: email,
                    password: password,
                    role: role
                });
                saveAuth(data.token, data.user);
                window.location.href = "index.html";
            } catch (error) {
                showError(errorArea, error.message || "حدث خطأ في الشبكة. يرجى المحاولة مرة أخرى.");
                submitButton.disabled = false;
            }
        });
    }
});
