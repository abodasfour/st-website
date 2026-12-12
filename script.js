(function () {
    const user = window.SPTP_SESSION ? window.SPTP_SESSION.getUser() : null;
    if (!user) {
        return;
    }

    const incomingList = document.getElementById("incomingRequestsList");
    const incomingStatusFilter = document.getElementById("requestStatusFilter");
    const incomingLoading = document.getElementById("incomingRequestsLoading");
    const incomingError = document.getElementById("incomingRequestsError");
    const myList = document.getElementById("myRequestsList");
    const myStatusFilter = document.getElementById("myRequestStatusFilter");
    const myLoading = document.getElementById("myRequestsLoading");
    const myError = document.getElementById("myRequestsError");
    const navigationLinks = document.querySelectorAll(".nav-link");
    let incomingRequests = [];
    let myRequests = [];

    function formatDateTime(value) {
        if (!value) return "";
        const date = new Date(value);
        return Number.isNaN(date.getTime())
            ? value
            : date.toLocaleString("ar-EG", {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
                hour12: true
            });
    }

    function statusLabel(status) {
        if (status === "accepted") return "مقبول";
        if (status === "rejected") return "مرفوض";
        return "قيد الانتظار";
    }

    function createStatusBadge(status) {
        const badge = document.createElement("span");
        badge.className = "request-status";
        if (status === "pending") {
            badge.classList.add("request-status--pending");
        } else if (status === "accepted") {
            badge.classList.add("request-status--accepted");
        } else {
            badge.classList.add("request-status--rejected");
        }
        badge.textContent = statusLabel(status);
        return badge;
    }

    function setState(container, loading, errorArea, message) {
        container.replaceChildren();
        loading.hidden = true;
        errorArea.hidden = true;
        if (message) {
            const empty = document.createElement("p");
            empty.className = "requests-empty";
            empty.textContent = message;
            container.appendChild(empty);
        }
    }

    function createIncomingCard(request) {
        const card = document.createElement("article");
        card.className = "request-card";

        const title = document.createElement("h3");
        title.textContent = request.student_name || "طالب";
        card.appendChild(title);

        [
            ["المقرر:", request.course_name],
            ["البداية:", formatDateTime(request.proposed_start)],
            ["النهاية:", formatDateTime(request.proposed_end)]
        ].forEach(([label, value]) => {
            const detail = document.createElement("p");
            const strong = document.createElement("strong");
            strong.textContent = label + " ";
            detail.append(strong, document.createTextNode(value));
            card.appendChild(detail);
        });

        if (request.description) {
            const detail = document.createElement("p");
            const strong = document.createElement("strong");
            strong.textContent = "ملاحظات: ";
            detail.append(strong, document.createTextNode(request.description));
            card.appendChild(detail);
        }

        card.appendChild(createStatusBadge(request.status));

        if (request.status === "pending") {
            const actions = document.createElement("div");
            actions.className = "request-actions";
            const acceptButton = document.createElement("button");
            acceptButton.type = "button";
            acceptButton.className = "request-action request-action--accept";
            acceptButton.textContent = "قبول";
            acceptButton.addEventListener("click", () => updateRequestStatus(request.id, "accepted", card));

            const rejectButton = document.createElement("button");
            rejectButton.type = "button";
            rejectButton.className = "request-action request-action--reject";
            rejectButton.textContent = "رفض";
            rejectButton.addEventListener("click", () => updateRequestStatus(request.id, "rejected", card));
            actions.append(acceptButton, rejectButton);
            card.appendChild(actions);
        }

        return card;
    }

    async function loadIncomingRequests() {
        if (!incomingList) return;
        incomingLoading.hidden = false;
        incomingError.hidden = true;
        incomingList.replaceChildren();

        try {
            incomingRequests = await window.apiFetch("/api/requests/incoming");
            renderIncomingRequests();
        } catch (error) {
            incomingError.textContent = error.message;
            incomingError.hidden = false;
        } finally {
            incomingLoading.hidden = true;
        }
    }

    function renderIncomingRequests() {
        incomingList.replaceChildren();
        const filterValue = incomingStatusFilter ? incomingStatusFilter.value : "الكل";
        const statusMap = {
            "قيد الانتظار": "pending",
            "مقبول": "accepted",
            "مرفوض": "rejected"
        };
        const selectedStatus = statusMap[filterValue];
        const visible = selectedStatus
            ? incomingRequests.filter(request => request.status === selectedStatus)
            : incomingRequests;

        if (visible.length === 0) {
            setState(incomingList, incomingLoading, incomingError, "لا توجد طلبات واردة حالياً.");
            return;
        }
        visible.forEach(request => incomingList.appendChild(createIncomingCard(request)));
    }

    async function updateRequestStatus(requestId, status, card) {
        const oldError = card.querySelector(".request-action-error");
        if (oldError) oldError.remove();

        try {
            await window.apiFetch("/api/requests/" + requestId + "/status", {
                method: "PATCH",
                body: { status }
            });
            await loadIncomingRequests();
        } catch (error) {
            const errorMessage = document.createElement("p");
            errorMessage.className = "api-error request-action-error";
            errorMessage.textContent = error.message;
            errorMessage.hidden = false;
            card.appendChild(errorMessage);
        }
    }

    function createMyRequestCard(request) {
        const card = document.createElement("article");
        card.className = "request-card";

        const title = document.createElement("h3");
        title.textContent = request.tutor_name || "مدرس";
        card.appendChild(title);

        [
            ["المقرر:", request.course_name],
            ["البداية:", formatDateTime(request.proposed_start)],
            ["النهاية:", formatDateTime(request.proposed_end)]
        ].forEach(([label, value]) => {
            const detail = document.createElement("p");
            const strong = document.createElement("strong");
            strong.textContent = label + " ";
            detail.append(strong, document.createTextNode(value));
            card.appendChild(detail);
        });

        if (request.description) {
            const detail = document.createElement("p");
            const strong = document.createElement("strong");
            strong.textContent = "ملاحظات: ";
            detail.append(strong, document.createTextNode(request.description));
            card.appendChild(detail);
        }

        card.appendChild(createStatusBadge(request.status));
        return card;
    }

    async function loadMyRequests() {
        if (!myList) return;
        myLoading.hidden = false;
        myError.hidden = true;
        myList.replaceChildren();

        try {
            myRequests = await window.apiFetch("/api/requests/mine");
            renderMyRequests();
        } catch (error) {
            myError.textContent = error.message;
            myError.hidden = false;
        } finally {
            myLoading.hidden = true;
        }
    }

    function renderMyRequests() {
        myList.replaceChildren();
        const filterValue = myStatusFilter ? myStatusFilter.value : "الكل";
        const statusMap = {
            "قيد الانتظار": "pending",
            "مقبول": "accepted",
            "مرفوض": "rejected"
        };
        const selectedStatus = statusMap[filterValue];
        const visible = selectedStatus
            ? myRequests.filter(request => request.status === selectedStatus)
            : myRequests;

        if (visible.length === 0) {
            setState(myList, myLoading, myError, "لا توجد طلبات حتى الآن.");
            return;
        }
        visible.forEach(request => myList.appendChild(createMyRequestCard(request)));
    }

    function showCurrentPage() {
        const defaultPage = user.role === "tutor" ? "incomingRequests" : "tutorsPage";
        const currentPage = window.location.hash === "#incomingRequests"
            ? "incomingRequests"
            : window.location.hash === "#myRequests"
                ? "myRequests"
                : window.location.hash === "#tutorProfile"
                    ? "tutorProfile"
                    : defaultPage;

        document.querySelectorAll(".page-view").forEach(page => {
            page.classList.toggle("hidden", page.id !== currentPage);
        });
        navigationLinks.forEach(link => {
            if (link.dataset.page === currentPage) {
                link.setAttribute("aria-current", "page");
            } else {
                link.removeAttribute("aria-current");
            }
        });

        if (currentPage === "incomingRequests") loadIncomingRequests();
        if (currentPage === "myRequests") loadMyRequests();
    }

    if (incomingStatusFilter) incomingStatusFilter.addEventListener("change", renderIncomingRequests);
    if (myStatusFilter) myStatusFilter.addEventListener("change", renderMyRequests);
    window.addEventListener("hashchange", showCurrentPage);
    window.addEventListener("requests-refresh", () => {
        if (window.location.hash === "#myRequests") loadMyRequests();
    });

    showCurrentPage();
})();
