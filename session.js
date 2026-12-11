(function () {
    const tokenKey = "st_token";
    const userKey = "st_user";

    function getToken() {
        const token = localStorage.getItem(tokenKey);
        return typeof token === "string" && token.trim() !== "" ? token : null;
    }

    function getUser() {
        const token = getToken();
        const rawUser = localStorage.getItem(userKey);
        if (!token || !rawUser) {
            return null;
        }

        try {
            const user = JSON.parse(rawUser);
            if (!user ||
                typeof user.id !== "string" && typeof user.id !== "number" ||
                typeof user.full_name !== "string" ||
                user.full_name.trim() === "" ||
                typeof user.email !== "string" ||
                !["student", "tutor"].includes(user.role)) {
                return null;
            }
            return user;
        } catch (error) {
            return null;
        }
    }

    function requireLogin() {
        const user = getUser();
        if (!user) {
            document.documentElement.classList.add("auth-check");
            window.location.replace("login.html");
            return null;
        }
        return user;
    }

    function requireRole(role) {
        const user = getUser();
        if (!user) {
            requireLogin();
            return false;
        }
        return user.role === role;
    }

    function logout() {
        localStorage.removeItem(tokenKey);
        localStorage.removeItem(userKey);
        window.location.replace("login.html");
    }

    function renderHeaderUserInfo() {
        const user = getUser();
        if (!user) {
            return;
        }

        const header = document.getElementById("sessionHeader");
        if (!header) {
            return;
        }

        header.replaceChildren();

        const userInfo = document.createElement("div");
        userInfo.className = "session-user-info";

        const name = document.createElement("strong");
        name.textContent = user.full_name;

        const role = document.createElement("span");
        role.className = "session-user-role";
        role.textContent = user.role === "tutor" ? "معلم" : "طالب";

        const logoutButton = document.createElement("button");
        logoutButton.type = "button";
        logoutButton.className = "session-logout";
        logoutButton.textContent = "تسجيل الخروج";
        logoutButton.addEventListener("click", logout);

        userInfo.append(name, role);
        header.append(userInfo, logoutButton);
    }

    function applyRoleInterface() {
        const user = getUser();
        if (!user) {
            return;
        }

        document.querySelectorAll("[data-role]").forEach(element => {
            if (element.dataset.role !== user.role) {
                element.remove();
            }
        });

        const title = document.querySelector("title");
        const mainHeading = document.getElementById("mainRoleHeading");
        if (title) {
            title.textContent = user.role === "tutor"
                ? "الطلبات الواردة - منصة التدريس النظير"
                : "ابحث عن مدرّس - منصة التدريس النظير";
        }
        if (mainHeading) {
            mainHeading.textContent = user.role === "tutor"
                ? "طلبات الجلسات الواردة"
                : "ابحث عن مدرّس";
        }

        renderHeaderUserInfo();

        if (document.body) {
            document.body.hidden = false;
        }
    }

    window.SPTP_SESSION = {
        getUser,
        getToken,
        requireLogin,
        requireRole,
        logout,
        renderHeaderUserInfo
    };

    document.addEventListener("DOMContentLoaded", () => {
        const isIndexPage = document.getElementById("tutorsPage") !== null ||
            document.getElementById("incomingRequests") !== null;

        if (isIndexPage) {
            applyRoleInterface();
        } else {
            const user = getUser();
            if (user) {
                window.location.replace("index.html");
            }
        }
    });
})();
