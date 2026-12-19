
/* =========================================================
   TASK MANAGEMENT APPLICATION
   COMMON RESPONSIVE LAYOUT

   FEATURES:
   1. User Details
   2. Logout
   3. Dynamic Role-Based Sidebar
   4. Centralized Page Permissions
   5. Centralized Button / Action Permissions
   6. Dynamic Element Permission Handling
========================================================= */


/* =========================================================
   CENTRALIZED PERMISSION CONTROLLER
========================================================= */

(function () {

    const allowedActions = [
        "can_view",
        "can_add",
        "can_edit",
        "can_delete",
        "can_approve",
        "can_upload",
        "can_download"
    ];

    const permissionStore = new Map();

    let permissionsLoaded = false;

    let resolvePermissionReady;

    const permissionReady = new Promise(function (resolve) {
        resolvePermissionReady = resolve;
    });


    // -----------------------------------------------------
    // CHECK PERMISSION
    // -----------------------------------------------------

    function hasPermission(pageCode, action) {

        action = action || "can_view";

        if (!permissionsLoaded) {
            return false;
        }

        if (!pageCode || !allowedActions.includes(action)) {
            return false;
        }

        const page = permissionStore.get(pageCode);

        if (!page) {
            return false;
        }

        // Every action requires page-view permission.
        if (Number(page.can_view) !== 1) {
            return false;
        }

        return Number(page[action]) === 1;
    }


    // -----------------------------------------------------
    // LOAD PERMISSIONS
    // -----------------------------------------------------

    function setPermissions(pages) {

        permissionStore.clear();

        if (Array.isArray(pages)) {

            pages.forEach(function (page) {

                if (!page || !page.page_code) {
                    return;
                }

                const normalizedPage = {};

                allowedActions.forEach(function (action) {

                    normalizedPage[action] =
                        Number(page[action]) === 1 ? 1 : 0;

                });

                permissionStore.set(
                    page.page_code,
                    normalizedPage
                );

            });

        }

        permissionsLoaded = true;

        // Apply permissions to all existing page elements.
        applyPermissions(document);

        // Remove loading protection only after permissions
        // have been applied.
        if (document.body) {
            document.body.classList.remove("permission-pending");
        }

        // Resolve the permission-ready promise.
        resolvePermissionReady(true);

    }


    // -----------------------------------------------------
    // APPLY PERMISSIONS TO HTML ELEMENTS
    // -----------------------------------------------------

    function applyPermissions(root) {

        if (!permissionsLoaded || !root) {
            return;
        }

        const selector = "[data-permission-page]";

        let elements = [];

        if (
            root.nodeType === Node.ELEMENT_NODE &&
            root.matches(selector)
        ) {
            elements.push(root);
        }

        if (root.querySelectorAll) {

            elements = elements.concat(
                Array.from(root.querySelectorAll(selector))
            );

        }

        elements.forEach(function (element) {

            const pageCode =
                element.dataset.permissionPage;

            const action =
                element.dataset.permissionAction || "can_view";

            const permitted = hasPermission(
                pageCode,
                action
            );

            element.classList.toggle(
                "permission-hidden",
                !permitted
            );

            element.setAttribute(
                "aria-hidden",
                permitted ? "false" : "true"
            );

            if (element.matches("button, input, select, textarea")) {

                if (!permitted) {

                    element.setAttribute(
                        "data-permission-disabled",
                        "true"
                    );

                } else {

                    element.removeAttribute(
                        "data-permission-disabled"
                    );

                }

            }

        });

    }


    // -----------------------------------------------------
    // PUBLIC PERMISSION API
    // -----------------------------------------------------

    window.AppPermissions = {

        ready: permissionReady,

        has: hasPermission,

        apply: applyPermissions,

        setPermissions: setPermissions,

        isLoaded: function () {
            return permissionsLoaded;
        }

    };

})();


/* =========================================================
   COMMON RESPONSIVE LAYOUT
========================================================= */

document.addEventListener("DOMContentLoaded", function () {

    const appShell = document.querySelector(".app-shell");

    const sidebar = document.getElementById("appSidebar");

    const sidebarToggle = document.getElementById("sidebarToggle");

    const sidebarOverlay = document.getElementById("sidebarOverlay");

    const dynamicSidebarMenu =
        document.getElementById("dynamicSidebarMenu");

    const userAvatar = document.getElementById("userAvatar");

    const headerUserName =
        document.getElementById("headerUserName");

    const headerUserRole =
        document.getElementById("headerUserRole");

    const logoutButton =
        document.getElementById("logoutButton");


    if (!appShell || !sidebar || !dynamicSidebarMenu) {

        // Do not leave the page permanently hidden if the
        // common layout elements are unavailable.
        window.AppPermissions.setPermissions([]);

        return;

    }


    // =====================================================
    // CATEGORY CONFIGURATION
    // =====================================================

    const categoryConfig = {

        "Administration": {
            label: "Master",
            icon: "▦"
        },

        "Task Management": {
            label: "Task",
            icon: "✓"
        },

        "BRD Management": {
            label: "BRD",
            icon: "▤"
        },

        "Common": {
            label: "Common",
            icon: "⌂"
        }

    };


    // =====================================================
    // COMMON HELPERS
    // =====================================================

    function isSafeInternalUrl(url) {

        return typeof url === "string" &&
            url.startsWith("/") &&
            !url.startsWith("//") &&
            !url.includes("\\");

    }


    function getCurrentPath() {

        return window.location.pathname.replace(/\/+$/, "") || "/";

    }


    function closeMobileSidebar() {

        appShell.classList.remove("mobile-sidebar-open");

    }


    // =====================================================
    // PERMISSION HIDDEN STYLE
    // =====================================================

    function installPermissionStyle() {

        if (document.getElementById("permissionControllerStyle")) {
            return;
        }

        const style = document.createElement("style");

        style.id = "permissionControllerStyle";

        style.textContent = `
            .permission-hidden {
                display: none !important;
            }
        `;

        document.head.appendChild(style);

    }

    installPermissionStyle();


    // =====================================================
    // DYNAMIC ELEMENT PERMISSION OBSERVER
    // =====================================================

    const permissionObserver = new MutationObserver(function (mutations) {

        mutations.forEach(function (mutation) {

            mutation.addedNodes.forEach(function (node) {

                if (node.nodeType === Node.ELEMENT_NODE) {

                    window.AppPermissions.apply(node);

                }

            });

        });

    });

    permissionObserver.observe(document.body, {

        childList: true,

        subtree: true

    });


    // =====================================================
    // LOAD LOGGED-IN USER DETAILS
    // =====================================================

    async function loadUserDetails() {

        if (!headerUserName || !headerUserRole || !userAvatar) {
            return;
        }

        try {

            const response = await fetch("/api/auth/me", {

                method: "GET",

                credentials: "same-origin",

                headers: {
                    "Accept": "application/json"
                },

                cache: "no-store"

            });


            if (response.status === 401) {

                window.location.replace("/login");

                return;

            }


            if (!response.ok) {

                throw new Error(
                    "Unable to retrieve user information."
                );

            }


            const data = await response.json();


            if (!data.success || !data.user) {

                throw new Error(
                    "Invalid user information response."
                );

            }


            const user = data.user;

            const displayName =
                user.full_name ||
                user.username ||
                "User";

            const displayRole =
                user.role_name ||
                user.user_role ||
                "User";


            headerUserName.textContent = displayName;

            headerUserRole.textContent = displayRole;


            // Generate avatar initials.

            const nameParts = displayName.trim().split(/\s+/);

            let initials = "U";

            if (nameParts.length >= 2) {

                initials =
                    nameParts[0].charAt(0) +
                    nameParts[nameParts.length - 1].charAt(0);

            } else if (nameParts.length === 1) {

                initials = nameParts[0].substring(0, 2);

            }

            userAvatar.textContent = initials.toUpperCase();


        } catch (error) {

            console.error(
                "User information loading error:",
                error
            );

            headerUserName.textContent = "User unavailable";

            headerUserRole.textContent = "";

            userAvatar.textContent = "U";

        }

    }


    // =====================================================
    // LOGOUT
    // =====================================================

    if (logoutButton) {

        logoutButton.addEventListener("click", async function () {

            if (logoutButton.disabled) {
                return;
            }

            const originalText = logoutButton.textContent;

            logoutButton.disabled = true;

            logoutButton.textContent = "Logging out...";


            try {

                const response = await fetch("/api/auth/logout", {

                    method: "POST",

                    credentials: "same-origin",

                    headers: {
                        "Accept": "application/json"
                    }

                });


                const data = await response.json();


                if (!response.ok || !data.success) {

                    throw new Error(
                        data.message || "Unable to logout."
                    );

                }


                window.location.replace(
                    data.redirect_url || "/login"
                );


            } catch (error) {

                console.error("Logout error:", error);

                alert("Unable to logout. Please try again.");

                logoutButton.disabled = false;

                logoutButton.textContent = originalText;

            }

        });

    }


    // =====================================================
    // RESPONSIVE SIDEBAR
    // =====================================================

    if (sidebarToggle) {

        sidebarToggle.addEventListener("click", function () {

            if (window.innerWidth <= 700) {

                appShell.classList.toggle(
                    "mobile-sidebar-open"
                );

            } else {

                appShell.classList.toggle(
                    "sidebar-collapsed"
                );

            }

        });

    }


    if (sidebarOverlay) {

        sidebarOverlay.addEventListener(
            "click",
            closeMobileSidebar
        );

    }


    sidebar.addEventListener("click", function (event) {

        const link = event.target.closest("a.sidebar-link");

        if (link && window.innerWidth <= 700) {

            closeMobileSidebar();

        }

    });


    window.addEventListener("resize", function () {

        if (window.innerWidth > 700) {

            closeMobileSidebar();

        }

    });


    // =====================================================
    // HOME ACTIVE STATE
    // =====================================================

    function setHomeActiveState() {

        const homeLink = sidebar.querySelector(".home-link");

        if (!homeLink) {
            return;
        }

        if (getCurrentPath() === "/home") {

            homeLink.classList.add("active");

        } else {

            homeLink.classList.remove("active");

        }

    }


    // =====================================================
    // CREATE SIDEBAR PAGE LINK
    // =====================================================

    function createPageLink(page) {

        if (!page || !isSafeInternalUrl(page.page_url)) {
            return null;
        }

        if (Number(page.can_view) !== 1) {
            return null;
        }


        const link = document.createElement("a");

        link.className = "sidebar-link";

        link.href = page.page_url;

        link.dataset.pageUrl = page.page_url;


        const icon = document.createElement("span");

        icon.className = "menu-icon";

        icon.textContent = "›";


        const label = document.createElement("span");

        label.className = "menu-label";

        label.textContent = page.page_name || "Untitled Page";


        link.appendChild(icon);

        link.appendChild(label);


        const currentPath = getCurrentPath();

        const pagePath =
            page.page_url.replace(/\/+$/, "") || "/";


        if (currentPath === pagePath) {

            link.classList.add("active");

        }


        return link;

    }


    // =====================================================
    // CREATE SIDEBAR CATEGORY
    // =====================================================

    function createCategory(categoryName, pages) {

        const config = categoryConfig[categoryName] || {

            label: categoryName,

            icon: "▣"

        };


        const category = document.createElement("div");

        category.className = "sidebar-category";


        const categoryButton = document.createElement("button");

        categoryButton.type = "button";

        categoryButton.className = "sidebar-category-button";


        const icon = document.createElement("span");

        icon.className = "category-icon";

        icon.textContent = config.icon;


        const label = document.createElement("span");

        label.className = "category-name";

        label.textContent = config.label;


        const arrow = document.createElement("span");

        arrow.className = "category-arrow";

        arrow.textContent = "▼";


        categoryButton.appendChild(icon);

        categoryButton.appendChild(label);

        categoryButton.appendChild(arrow);


        const submenu = document.createElement("div");

        submenu.className = "sidebar-submenu";


        let containsCurrentPage = false;


        pages.forEach(function (page) {

            const pageLink = createPageLink(page);

            if (!pageLink) {
                return;
            }

            if (pageLink.classList.contains("active")) {

                containsCurrentPage = true;

            }

            submenu.appendChild(pageLink);

        });


        if (!submenu.children.length) {
            return null;
        }


        if (containsCurrentPage) {

            submenu.classList.add("open");

            categoryButton.classList.add("expanded");

        }


        categoryButton.addEventListener("click", function () {

            const isOpen = submenu.classList.toggle("open");

            categoryButton.classList.toggle(
                "expanded",
                isOpen
            );

        });


        category.appendChild(categoryButton);

        category.appendChild(submenu);


        return category;

    }


    // =====================================================
    // LOAD ROLE-BASED SIDEBAR + PERMISSIONS
    // =====================================================

    async function loadSidebarMenu() {

        dynamicSidebarMenu.innerHTML = "";


        try {

            const response = await fetch(
                "/api/permissions/my-pages",
                {

                    method: "GET",

                    credentials: "same-origin",

                    headers: {
                        "Accept": "application/json"
                    },

                    cache: "no-store"

                }
            );


            if (response.status === 401) {

                window.location.replace("/login");

                return;

            }


            if (!response.ok) {

                throw new Error(
                    "Unable to load navigation."
                );

            }


            const data = await response.json();


            if (!data.success || !Array.isArray(data.pages)) {

                throw new Error(
                    "Invalid navigation response."
                );

            }


            // -------------------------------------------------
            // INITIALIZE CENTRALIZED PERMISSION CONTROLLER
            // -------------------------------------------------

            window.AppPermissions.setPermissions(data.pages);


            // -------------------------------------------------
            // FILTER ACCESSIBLE PAGES
            // -------------------------------------------------

            const accessiblePages = data.pages.filter(function (page) {

                return Number(page.can_view) === 1;

            });


            const groupedPages = {};


            accessiblePages.forEach(function (page) {

                const categoryName =
                    page.module_name || "Other";


                if (page.page_code === "DASHBOARD") {
                    return;
                }


                if (!groupedPages[categoryName]) {

                    groupedPages[categoryName] = [];

                }


                groupedPages[categoryName].push(page);

            });


            // -------------------------------------------------
            // CATEGORY ORDER
            // -------------------------------------------------

            const categoryOrder = [

                "Administration",

                "Task Management",

                "BRD Management",

                "Common"

            ];


            categoryOrder.forEach(function (categoryName) {

                const pages = groupedPages[categoryName];

                if (!pages || !pages.length) {
                    return;
                }


                const categoryElement = createCategory(
                    categoryName,
                    pages
                );


                if (categoryElement) {

                    dynamicSidebarMenu.appendChild(
                        categoryElement
                    );

                }

            });


            // -------------------------------------------------
            // OTHER MODULE CATEGORIES
            // -------------------------------------------------

            Object.keys(groupedPages).forEach(function (categoryName) {

                if (categoryOrder.includes(categoryName)) {
                    return;
                }

                const categoryElement = createCategory(
                    categoryName,
                    groupedPages[categoryName]
                );

                if (categoryElement) {
                    dynamicSidebarMenu.appendChild(categoryElement);
                }

            });


            // -------------------------------------------------
            // DASHBOARD STANDALONE LINK
            // -------------------------------------------------

            const dashboardPage = accessiblePages.find(
                function (page) {

                    return page.page_code === "DASHBOARD";

                }
            );


            if (dashboardPage) {

                const dashboardLink = createPageLink(
                    dashboardPage
                );


                if (dashboardLink) {

                    dashboardLink.classList.add(
                        "standalone-menu-link"
                    );


                    const dashboardIcon =
                        dashboardLink.querySelector(".menu-icon");


                    if (dashboardIcon) {

                        dashboardIcon.textContent = "▦";

                    }


                    dynamicSidebarMenu.appendChild(
                        dashboardLink
                    );

                }

            }


            // -------------------------------------------------
            // EMPTY MENU
            // -------------------------------------------------

            if (!dynamicSidebarMenu.children.length) {

                const emptyMessage =
                    document.createElement("div");

                emptyMessage.className = "sidebar-empty";

                emptyMessage.textContent =
                    "No accessible modules.";

                dynamicSidebarMenu.appendChild(
                    emptyMessage
                );

            }


            // Apply permissions to all existing page elements.
            window.AppPermissions.apply(document);

            setHomeActiveState();


        } catch (error) {

            console.error(
                "Sidebar / permission loading error:",
                error
            );


            // Fail closed: no action permissions on load failure.
            window.AppPermissions.setPermissions([]);


            dynamicSidebarMenu.innerHTML = "";


            const errorMessage =
                document.createElement("div");

            errorMessage.className = "sidebar-empty";

            errorMessage.textContent =
                "Unable to load navigation.";


            dynamicSidebarMenu.appendChild(
                errorMessage
            );

        }

    }


    // =====================================================
    // INITIALIZE COMMON LAYOUT
    // =====================================================

    setHomeActiveState();

    loadUserDetails();

    loadSidebarMenu();

});
