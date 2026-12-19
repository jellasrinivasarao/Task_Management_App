
document.addEventListener("DOMContentLoaded", function () {

    // =====================================================
    // DOM ELEMENTS
    // =====================================================

    const roleSelect = document.getElementById("permissionRoleSelect");
    const tableBody = document.getElementById("rolePermissionTableBody");
    const tableWrapper = document.getElementById("permissionsTableWrapper");
    const loadingMessage = document.getElementById("permissionsLoading");
    const errorMessage = document.getElementById("permissionsError");
    const emptyMessage = document.getElementById("permissionsEmpty");

    const saveButton = document.getElementById("saveRolePermissionsButton");
    const refreshButton = document.getElementById("refreshPermissionsButton");
    const selectAllButton = document.getElementById("selectAllPermissionsButton");
    const clearButton = document.getElementById("clearPermissionsButton");
    const resetButton = document.getElementById("cancelPermissionsButton");
    const saveStatus = document.getElementById("permissionSaveStatus");

    const permissionFields = [
        "can_view",
        "can_add",
        "can_edit",
        "can_delete",
        "can_approve",
        "can_upload",
        "can_download"
    ];

    const permissionLabels = {
        can_view: "View",
        can_add: "Add",
        can_edit: "Edit",
        can_delete: "Delete",
        can_approve: "Approve",
        can_upload: "Upload",
        can_download: "Download"
    };

    // =====================================================
    // APPLICATION STATE
    // =====================================================

    let roles = [];
    let pages = [];
    let currentPermissions = [];

    let loadingRolePermissions = false;
    let savingPermissions = false;
    let currentLoadId = 0;

    // =====================================================
    // COMMON API REQUEST
    // =====================================================

    async function apiRequest(url, options = {}) {

        const response = await fetch(url, {
            credentials: "same-origin",
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...(options.headers || {})
            }
        });

        let result;

        try {
            result = await response.json();
        } catch (error) {
            throw new Error("Invalid server response.");
        }

        if (response.status === 401) {
            window.location.href = "/login";
            throw new Error("Session expired. Please log in again.");
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || "Unable to process the request."
            );
        }

        return result;
    }

    // =====================================================
    // HTML ESCAPE
    // =====================================================

    function escapeHTML(value) {

        return String(value ?? "").replace(/[&<>"']/g, function (character) {

            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            };

            return entities[character];

        });
    }

    // =====================================================
    // MESSAGE HANDLING
    // =====================================================

    function showError(message) {
        errorMessage.textContent = message;
        errorMessage.hidden = false;
    }

    function clearError() {
        errorMessage.textContent = "";
        errorMessage.hidden = true;
    }

    function setLoading(message) {

        loadingMessage.textContent = message;
        loadingMessage.hidden = false;

        tableWrapper.hidden = true;
        emptyMessage.hidden = true;

    }

    // =====================================================
    // LOAD INITIAL DATA
    // =====================================================

    async function initializePermissions() {

        clearError();

        setLoading("Loading roles and application pages...");

        try {

            const [roleResult, pageResult] = await Promise.all([
                apiRequest("/api/permissions/roles"),
                apiRequest("/api/permissions/pages")
            ]);

            roles = roleResult.roles || [];
            pages = pageResult.pages || [];

            document.getElementById("permissionRoleCount").textContent =
                roles.length;

            document.getElementById("permissionPageCount").textContent =
                pages.length;

            document.getElementById("permissionMatrixCount").textContent =
                `${pages.length} pages`;

            populateRoleDropdown();

            if (!roles.length) {

                roleSelect.innerHTML =
                    '<option value="">No active roles available</option>';

                showError("No active roles found.");

            }

            if (!pages.length) {

                loadingMessage.hidden = true;
                emptyMessage.hidden = false;

                return;

            }

            loadingMessage.textContent =
                "Select a role to load permissions.";

            loadingMessage.hidden = false;

            tableWrapper.hidden = true;

        } catch (error) {

            setLoading("Unable to load permission configuration.");
            showError(error.message);

        }

    }

    // =====================================================
    // POPULATE ROLE DROPDOWN
    // =====================================================

    function populateRoleDropdown() {

        roleSelect.innerHTML =
            '<option value="">Select Role</option>';

        roles.forEach(function (role) {

            const option = document.createElement("option");

            option.value = role.role_id;
            option.textContent = role.role_name;

            roleSelect.appendChild(option);

        });

    }

    // =====================================================
    // LOAD SELECTED ROLE PERMISSIONS
    // =====================================================

    async function loadRolePermissions(roleId) {

        if (savingPermissions) return;

        const loadId = ++currentLoadId;

        if (!roleId) {

            currentPermissions = [];

            tableBody.innerHTML = "";
            tableWrapper.hidden = true;

            loadingMessage.textContent =
                "Select a role to load permissions.";

            loadingMessage.hidden = false;

            saveButton.disabled = true;

            document.getElementById("permissionSelectedRole").textContent = "-";

            document.getElementById("permissionAccessibleCount").textContent = "0";

            saveStatus.textContent =
                "Select a role to configure permissions.";

            clearError();

            return;

        }

        loadingRolePermissions = true;

        clearError();

        setLoading("Loading role permissions...");

        saveButton.disabled = true;

        const selectedRole = roles.find(function (role) {
            return String(role.role_id) === String(roleId);
        });

        document.getElementById("permissionSelectedRole").textContent =
            selectedRole ? selectedRole.role_name : "-";

        try {

            const result = await apiRequest(
                `/api/permissions/role/${encodeURIComponent(roleId)}`
            );

            if (loadId !== currentLoadId) return;

            const savedPermissions = result.permissions || [];

            const permissionMap = new Map();

            savedPermissions.forEach(function (permission) {

                permissionMap.set(
                    String(permission.page_id),
                    permission
                );

            });

            currentPermissions = pages.map(function (page) {

                const saved =
                    permissionMap.get(String(page.page_id)) || {};

                const permission = {
                    page_id: page.page_id,
                    page_code: page.page_code,
                    page_name: page.page_name,
                    module_name: page.module_name,
                    page_url: page.page_url
                };

                permissionFields.forEach(function (field) {

                    permission[field] = Number(saved[field] || 0);

                });

                return permission;

            });

            renderPermissionTable();

            updateSummary();

            saveStatus.textContent =
                "Existing role permissions loaded successfully.";

            saveButton.disabled = currentPermissions.length === 0;

        } catch (error) {

            if (loadId !== currentLoadId) return;

            showError(error.message);

            loadingMessage.textContent =
                "Unable to load role permissions.";

            loadingMessage.hidden = false;

            tableWrapper.hidden = true;

        } finally {

            if (loadId === currentLoadId) {
                loadingRolePermissions = false;
            }

        }

    }

    // =====================================================
    // CREATE TOGGLE SWITCH
    // =====================================================

    function createToggle(permission, field) {

        const isEnabled = Number(permission[field]) === 1;

        return `
            <td class="permission-toggle-cell">

                <button
                    type="button"
                    class="permission-toggle ${isEnabled ? "is-on" : "is-off"}"
                    role="switch"
                    aria-checked="${isEnabled}"
                    aria-label="${escapeHTML(permission.page_name)} - ${permissionLabels[field]}"
                    data-page-id="${escapeHTML(permission.page_id)}"
                    data-field="${field}"
                    ${savingPermissions ? "disabled" : ""}
                >

                    <span class="permission-toggle-thumb"></span>

                </button>

            </td>
        `;

    }

    // =====================================================
    // RENDER PERMISSION TABLE
    // =====================================================

    function renderPermissionTable() {

        tableBody.innerHTML = "";

        if (!currentPermissions.length) {

            tableWrapper.hidden = true;
            emptyMessage.hidden = false;

            return;

        }

        emptyMessage.hidden = true;
        loadingMessage.hidden = true;
        tableWrapper.hidden = false;

        currentPermissions.forEach(function (permission, index) {

            const row = document.createElement("tr");

            let toggleHTML = "";

            permissionFields.forEach(function (field) {

                toggleHTML += createToggle(permission, field);

            });

            row.innerHTML = `
                <td>${index + 1}</td>

                <td>${escapeHTML(permission.module_name)}</td>

                <td class="permission-page-name">
                    ${escapeHTML(permission.page_name)}
                </td>

                ${toggleHTML}
            `;

            tableBody.appendChild(row);

        });

    }

    // =====================================================
    // UPDATE SUMMARY
    // =====================================================

    function updateSummary() {

        const accessibleCount = currentPermissions.filter(function (permission) {

            return Number(permission.can_view) === 1;

        }).length;

        document.getElementById("permissionAccessibleCount").textContent =
            accessibleCount;

        document.getElementById("permissionMatrixCount").textContent =
            `${currentPermissions.length} pages`;

    }

    // =====================================================
    // UPDATE PERMISSION STATE
    // =====================================================

    function updatePermissionState(pageId, field, value) {

        const permission = currentPermissions.find(function (item) {

            return String(item.page_id) === String(pageId);

        });

        if (!permission) return;

        permission[field] = value ? 1 : 0;

        updateSummary();

        saveStatus.textContent = "Unsaved permission changes.";

    }

    // =====================================================
    // TOGGLE CLICK EVENT
    // =====================================================

    tableBody.addEventListener("click", function (event) {

        const toggle = event.target.closest(".permission-toggle");

        if (!toggle || savingPermissions) return;

        const pageId = toggle.dataset.pageId;
        const field = toggle.dataset.field;

        const currentlyEnabled =
            toggle.getAttribute("aria-checked") === "true";

        const newValue = !currentlyEnabled;

        updatePermissionState(pageId, field, newValue);

        toggle.setAttribute("aria-checked", String(newValue));

        toggle.classList.toggle("is-on", newValue);
        toggle.classList.toggle("is-off", !newValue);

    });

    // =====================================================
    // SELECT ALL PERMISSIONS
    // =====================================================

    selectAllButton.addEventListener("click", function () {

        if (!currentPermissions.length || savingPermissions) return;

        currentPermissions.forEach(function (permission) {

            permissionFields.forEach(function (field) {
                permission[field] = 1;
            });

        });

        renderPermissionTable();
        updateSummary();

        saveStatus.textContent =
            "All permissions enabled. Save to apply.";

    });

    // =====================================================
    // CLEAR ALL PERMISSIONS
    // =====================================================

    clearButton.addEventListener("click", function () {

        if (!currentPermissions.length || savingPermissions) return;

        currentPermissions.forEach(function (permission) {

            permissionFields.forEach(function (field) {
                permission[field] = 0;
            });

        });

        renderPermissionTable();
        updateSummary();

        saveStatus.textContent =
            "All permissions disabled. Save to apply.";

    });

    // =====================================================
    // SAVE ROLE PERMISSIONS
    // =====================================================

    async function savePermissions() {

        const roleId = roleSelect.value;

        if (!roleId) {
            showError("Please select a role.");
            return;
        }

        if (!currentPermissions.length) {
            showError("No page permissions available to save.");
            return;
        }

        if (savingPermissions) return;

        savingPermissions = true;

        clearError();

        saveButton.disabled = true;
        refreshButton.disabled = true;
        selectAllButton.disabled = true;
        clearButton.disabled = true;
        resetButton.disabled = true;
        roleSelect.disabled = true;

        saveButton.textContent = "Saving...";

        saveStatus.textContent = "Saving role permissions...";

        let savedCount = 0;

        try {

            for (const permission of currentPermissions) {

                const payload = {
                    role_id: Number(roleId),
                    page_id: Number(permission.page_id)
                };

                permissionFields.forEach(function (field) {
                    payload[field] = Number(permission[field]);
                });

                await apiRequest("/api/permissions/save", {
                    method: "POST",
                    body: JSON.stringify(payload)
                });

                savedCount++;

            }

            saveStatus.textContent =
                `Successfully saved permissions for ${savedCount} pages.`;

            alert("Role page permissions saved successfully.");

        } catch (error) {

            showError(
                `${error.message} Saved ${savedCount} of ${currentPermissions.length} pages. Please reload and verify the saved permissions before retrying.`
            );

            saveStatus.textContent =
                "Permission saving was not fully completed.";

        } finally {

            savingPermissions = false;

            saveButton.textContent = "Save Permissions";

            refreshButton.disabled = false;
            selectAllButton.disabled = false;
            clearButton.disabled = false;
            resetButton.disabled = false;
            roleSelect.disabled = false;

            saveButton.disabled = currentPermissions.length === 0;

            // Refresh the rendered switches after saving
            renderPermissionTable();

        }

    }

    // =====================================================
    // SAVE BUTTON
    // =====================================================

    saveButton.addEventListener("click", savePermissions);

    // =====================================================
    // ROLE CHANGE
    // =====================================================

    roleSelect.addEventListener("change", function () {

        loadRolePermissions(this.value);

    });

    // =====================================================
    // REFRESH BUTTON
    // =====================================================

    refreshButton.addEventListener("click", async function () {

        if (savingPermissions || loadingRolePermissions) return;

        const selectedRoleId = roleSelect.value;

        await initializePermissions();

        if (selectedRoleId) {

            roleSelect.value = selectedRoleId;

            await loadRolePermissions(selectedRoleId);

        }

    });

    // =====================================================
    // RESET BUTTON
    // =====================================================

    resetButton.addEventListener("click", function () {

        if (!roleSelect.value || savingPermissions) return;

        loadRolePermissions(roleSelect.value);

    });

    // =====================================================
    // INITIAL LOAD
    // =====================================================

    initializePermissions();

});
