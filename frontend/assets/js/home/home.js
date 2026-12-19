
document.addEventListener("DOMContentLoaded", function () {

    const moduleGrid = document.getElementById("moduleGrid");
    const loadingMessage = document.getElementById("loadingMessage");
    const errorMessage = document.getElementById("errorMessage");
    const emptyMessage = document.getElementById("emptyMessage");
    const moduleCount = document.getElementById("moduleCount");

    const headerUserName = document.getElementById("headerUserName");
    const headerUserRole = document.getElementById("headerUserRole");
    const welcomeHeading = document.getElementById("welcomeHeading");
    const userAvatar = document.getElementById("userAvatar");
    const logoutButton = document.getElementById("logoutButton");

    const iconMap = {
        "task": "TK",
        "brd": "BR",
        "user": "US",
        "role": "RP",
        "permission": "RP",
        "report": "RE",
        "dashboard": "DB",
        "notification": "NT"
    };

    const descriptionMap = {
        "task": "Manage tasks, assignments, status and daily progress.",
        "brd": "Manage business requirements, documents and reviews.",
        "user": "Manage application users and their account details.",
        "role": "Manage roles and application access permissions.",
        "report": "View application reports and performance information.",
        "dashboard": "View application summaries and key information."
    };

    function getModuleIcon(pageName, moduleName) {
        const value = `${pageName} ${moduleName}`.toLowerCase();

        for (const key in iconMap) {
            if (value.includes(key)) {
                return iconMap[key];
            }
        }

        return "AP";
    }

    function getDescription(pageName, moduleName) {
        const value = `${pageName} ${moduleName}`.toLowerCase();

        for (const key in descriptionMap) {
            if (value.includes(key)) {
                return descriptionMap[key];
            }
        }

        return `Access ${pageName} features and functions.`;
    }

    function showError(message) {
        if (loadingMessage) loadingMessage.hidden = true;
        if (emptyMessage) emptyMessage.hidden = true;

        if (errorMessage) {
            errorMessage.textContent = message;
            errorMessage.hidden = false;
        }
    }

    function createModuleCard(page) {

        const pageUrl = String(page.page_url || "").trim();

        // Allow only internal application paths.
        if (!pageUrl.startsWith("/") || pageUrl.startsWith("//")) {
            return null;
        }

        const card = document.createElement("a");
        card.className = "module-card";
        card.href = pageUrl;

        const icon = document.createElement("div");
        icon.className = "module-icon";
        icon.textContent = getModuleIcon(
            page.page_name,
            page.module_name
        );

        const title = document.createElement("h4");
        title.textContent = page.page_name || "Application Page";

        const description = document.createElement("p");
        description.textContent = getDescription(
            page.page_name || "",
            page.module_name || ""
        );

        const openText = document.createElement("div");
        openText.className = "module-open";
        openText.textContent = "Open Module →";

        card.appendChild(icon);
        card.appendChild(title);
        card.appendChild(description);
        card.appendChild(openText);

        return card;
    }

    async function loadUserDetails() {

        try {

            const response = await fetch("/api/auth/me", {
                method: "GET",
                credentials: "same-origin"
            });

            if (response.status === 401) {
                window.location.href = "/login";
                return;
            }

            if (!response.ok) {
                throw new Error("User API returned HTTP " + response.status);
            }

            const result = await response.json();

            if (!result.success || !result.user) {
                throw new Error("Invalid user information response.");
            }

            const user = result.user;

            const name = user.full_name || user.username || "User";
            const role = user.role_name || "User";

            if (headerUserName) {
                headerUserName.textContent = name;
            }

            if (headerUserRole) {
                headerUserRole.textContent = role;
            }

            if (welcomeHeading) {
                welcomeHeading.textContent = `Welcome, ${name}`;
            }

            if (userAvatar) {
                userAvatar.textContent =
                    name.trim().charAt(0).toUpperCase();
            }

        } catch (error) {

            console.error("User information error:", error);

            showError(
                "Unable to load your user information. Please refresh the page."
            );
        }
    }

    async function loadModules() {

        try {

            const response = await fetch("/api/permissions/my-pages", {
                method: "GET",
                credentials: "same-origin"
            });

            if (response.status === 401) {
                window.location.href = "/login";
                return;
            }

            if (!response.ok) {
                throw new Error(
                    "Permissions API returned HTTP " + response.status
                );
            }

            const result = await response.json();

            if (!result.success || !Array.isArray(result.pages)) {
                throw new Error(
                    result.message || "Invalid permission response."
                );
            }

            if (moduleGrid) {
                moduleGrid.replaceChildren();

                result.pages.forEach(function (page) {

                    // Only display pages with role-based view permission.
                    if (Number(page.can_view) !== 1) {
                        return;
                    }

                    const card = createModuleCard(page);

                    if (card) {
                        moduleGrid.appendChild(card);
                    }
                });
            }

            if (loadingMessage) {
                loadingMessage.hidden = true;
            }

            const displayedCount = moduleGrid
                ? moduleGrid.children.length
                : 0;

            if (moduleCount) {
                moduleCount.textContent =
                    displayedCount +
                    (displayedCount === 1 ? " Module" : " Modules");
            }

            if (displayedCount === 0 && emptyMessage) {
                emptyMessage.hidden = false;
            }

        } catch (error) {

            console.error("Module loading error:", error);

            showError(
                "Unable to load your authorized modules. Please try again."
            );
        }
    }

    if (logoutButton) {

        logoutButton.addEventListener("click", async function () {

            if (!confirm("Are you sure you want to logout?")) {
                return;
            }

            try {

                const response = await fetch("/api/auth/logout", {
                    method: "POST",
                    credentials: "same-origin"
                });

                const result = await response.json();

                if (response.ok && result.success) {
                    window.location.href =
                        result.redirect_url || "/login";
                } else {
                    alert("Unable to logout. Please try again.");
                }

            } catch (error) {

                console.error("Logout error:", error);
                alert("Logout failed. Please try again.");
            }
        });
    }

    loadUserDetails();
    loadModules();

});
