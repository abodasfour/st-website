(function () {
    async function apiFetch(path, options) {
        const settings = options ? { ...options } : {};
        settings.headers = new Headers(settings.headers || {});
        settings.headers.set("Accept", "application/json");

        const token = window.SPTP_SESSION
            ? window.SPTP_SESSION.getToken()
            : localStorage.getItem("st_token");
        if (token) {
            settings.headers.set("Authorization", "Bearer " + token);
        }

        if (settings.body && typeof settings.body === "object") {
            settings.headers.set("Content-Type", "application/json");
            settings.body = JSON.stringify(settings.body);
        }

        let response;
        try {
            response = await fetch(path, settings);
        } catch (error) {
            throw new Error("تعذر الاتصال بالخادم.");
        }

        let data = null;
        const text = await response.text();
        if (text) {
            try {
                data = JSON.parse(text);
            } catch (error) {
                data = null;
            }
        }

        if (!response.ok) {
            if (response.status === 401) {
                window.SPTP_SESSION.logout();
                return;
            }
            const error = new Error((data && data.error) || "تعذر تنفيذ الطلب.");
            error.status = response.status;
            throw error;
        }

        return data;
    }

    window.apiFetch = apiFetch;
})();
