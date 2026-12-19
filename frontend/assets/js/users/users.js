
document.addEventListener("DOMContentLoaded", function () {

    "use strict";

    // =====================================================
    // API ENDPOINTS
    // =====================================================

    const API = {
        roles: "/api/users/roles",
        users: "/api/users/list",
        details: "/api/users/details/",
        create: "/api/users/create",
        update: "/api/users/update/",
        status: "/api/users/status/"
    };


    // =====================================================
    // DOM ELEMENTS
    // =====================================================

    const elements = {
        addButton: document.getElementById("addUserButton"),
        refreshButton: document.getElementById("refreshUsersButton"),

        search: document.getElementById("userSearch"),
        roleFilter: document.getElementById("roleFilter"),
        statusFilter: document.getElementById("statusFilter"),

        tableWrapper: document.getElementById("usersTableWrapper"),
        tableBody: document.getElementById("usersTableBody"),

        loading: document.getElementById("usersLoading"),
        error: document.getElementById("usersError"),
        empty: document.getElementById("usersEmpty"),

        totalCount: document.getElementById("totalUsersCount"),
        activeCount: document.getElementById("activeUsersCount"),
        inactiveCount: document.getElementById("inactiveUsersCount"),
        assignedRolesCount: document.getElementById("assignedRolesCount"),
        recordCount: document.getElementById("usersRecordCount"),

        modal: document.getElementById("userModal"),
        modalTitle: document.getElementById("userModalTitle"),
        modalSubtitle: document.getElementById("userModalSubtitle"),

        closeModal: document.getElementById("closeUserModal"),
        cancelButton: document.getElementById("cancelUserButton"),

        form: document.getElementById("userForm"),
        editUserId: document.getElementById("editUserId"),

        username: document.getElementById("username"),
        fullName: document.getElementById("fullName"),
        email: document.getElementById("email"),

        password: document.getElementById("userPassword"),
        passwordRequired: document.getElementById("passwordRequired"),
        passwordHelp: document.getElementById("passwordHelp"),

        role: document.getElementById("userRole"),
        spocGroup: document.getElementById("spocFieldGroup"),
        spoc: document.getElementById("userSpoc"),

        formMessage: document.getElementById("userFormMessage"),
        saveButton: document.getElementById("saveUserButton")
    };


    // =====================================================
    // APPLICATION DATA
    // =====================================================

    let users = [];
    let roles = [];

    let isEditMode = false;


    // =====================================================
    // CENTRALIZED PERMISSION INTEGRATION
    // =====================================================

    function hasUserPermission(action) {

        return Boolean(
            window.AppPermissions &&
            window.AppPermissions.has("USER_MGMT", action)
        );

    }


    function applyUserPermission(element, action) {

        if (!element) {
            return;
        }

        element.dataset.permissionPage = "USER_MGMT";
        element.dataset.permissionAction = action;

        if (
            window.AppPermissions &&
            window.AppPermissions.isLoaded()
        ) {

            window.AppPermissions.apply(element);

        }

    }


    // =====================================================
    // COMMON HELPERS
    // =====================================================

    async function apiRequest(url, options = {}) {

        const response = await fetch(url, {
            credentials: "same-origin",
            ...options,
            headers: {
                ...(options.headers || {})
            }
        });

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error("Invalid response received from server.");
        }

        if (response.status === 401) {
            window.location.href = "/login";
            throw new Error("Session expired. Please log in again.");
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || "Unable to complete the request."
            );
        }

        return result;
    }


    function escapeHtml(value) {

        return String(value ?? "").replace(/[&<>"']/g, function (character) {

            const replacements = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            };

            return replacements[character];
        });
    }


    function getRoleName(roleId) {

        const role = roles.find(
            item => Number(item.role_id) === Number(roleId)
        );

        return role ? role.role_name : "";
    }


    function formatDate(value) {

        if (!value) {
            return "-";
        }

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return String(value);
        }

        return date.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }


    function getSpocName(user) {

        return (
            user.spoc_name ||
            user.full_spoc_name ||
            user.spoc_full_name ||
            user.spoc ||
            "-"
        );
    }


    function getActiveStatus(user) {

        return Number(user.is_active) === 1;
    }


    function validateEmail(email) {

        const emailPattern =
            /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

        return emailPattern.test(email);
    }


    // =====================================================
    // LOAD ROLES
    // =====================================================

    async function loadRoles() {

        const result = await apiRequest(API.roles);

        roles = result.roles || [];

        elements.role.innerHTML =
            '<option value="">Select Role</option>';

        elements.roleFilter.innerHTML =
            '<option value="">All Roles</option>';

        roles.forEach(role => {

            const option = document.createElement("option");

            option.value = role.role_id;
            option.textContent = role.role_name;

            elements.role.appendChild(option);

            const filterOption = option.cloneNode(true);

            elements.roleFilter.appendChild(filterOption);

        });
    }


    // =====================================================
    // LOAD USERS
    // =====================================================

    async function loadUsers() {

        elements.loading.hidden = false;
        elements.error.hidden = true;
        elements.empty.hidden = true;
        elements.tableWrapper.hidden = true;

        try {

            const result = await apiRequest(API.users);

            users = result.users || [];

            updateSummary();
            applyFilters();

        } catch (error) {

            elements.loading.hidden = true;
            elements.error.hidden = false;
            elements.error.textContent = error.message;

        }
    }


    // =====================================================
    // SUMMARY CARDS
    // =====================================================

    function updateSummary() {

        const activeUsers = users.filter(getActiveStatus);

        const inactiveUsers = users.filter(
            user => !getActiveStatus(user)
        );

        const assignedRoles = new Set(
            users.map(user => user.role_id).filter(Boolean)
        );

        elements.totalCount.textContent = users.length;
        elements.activeCount.textContent = activeUsers.length;
        elements.inactiveCount.textContent = inactiveUsers.length;
        elements.assignedRolesCount.textContent = assignedRoles.size;

    }


    // =====================================================
    // SEARCH AND FILTER
    // =====================================================

    function applyFilters() {

        const searchText =
            elements.search.value.trim().toLowerCase();

        const selectedRole = elements.roleFilter.value;
        const selectedStatus = elements.statusFilter.value;

        const filteredUsers = users.filter(user => {

            const username =
                String(user.username || "").toLowerCase();

            const fullName =
                String(user.full_name || "").toLowerCase();

            const email =
                String(user.email || "").toLowerCase();

            const matchesSearch =
                username.includes(searchText) ||
                fullName.includes(searchText) ||
                email.includes(searchText);

            const matchesRole =
                !selectedRole ||
                String(user.role_id) === selectedRole;

            const matchesStatus =
                selectedStatus === "" ||
                String(user.is_active) === selectedStatus;

            return matchesSearch && matchesRole && matchesStatus;

        });

        renderUsers(filteredUsers);

    }


    // =====================================================
    // RENDER USER TABLE
    // =====================================================

    function renderUsers(filteredUsers) {

        elements.loading.hidden = true;
        elements.error.hidden = true;

        elements.tableBody.innerHTML = "";

        elements.recordCount.textContent =
            `Showing ${filteredUsers.length} of ${users.length} users`;

        if (filteredUsers.length === 0) {

            elements.tableWrapper.hidden = true;
            elements.empty.hidden = false;

            return;
        }

        elements.empty.hidden = true;
        elements.tableWrapper.hidden = false;

        filteredUsers.forEach((user, index) => {

            const active = getActiveStatus(user);

            const roleName =
                user.role_name || getRoleName(user.role_id) || "-";

            const createdDate =
                formatDate(user.created_at);

            const row = document.createElement("tr");

            row.innerHTML = `
                <td>${index + 1}</td>

                <td>
                    <span class="user-name-cell">
                        ${escapeHtml(user.username)}
                    </span>
                </td>

                <td>${escapeHtml(user.full_name)}</td>

                <td>${escapeHtml(user.email || "-")}</td>

                <td>
                    <span class="user-role-badge">
                        ${escapeHtml(roleName)}
                    </span>
                </td>

                <td>${escapeHtml(getSpocName(user))}</td>

                <td>
                    <span class="user-status-badge ${active ? "active" : "inactive"}">
                        ${active ? "Active" : "Inactive"}
                    </span>
                </td>

                <td>${escapeHtml(createdDate)}</td>

                <td>
                    <div class="user-action-group">

                        <button
                            type="button"
                            class="user-action-button"
                            data-action="edit"
                            data-user-id="${Number(user.user_id)}"
                            data-permission-page="USER_MGMT"
                            data-permission-action="can_edit">
                            Edit
                        </button>

                        <button
                            type="button"
                            class="user-action-button ${active ? "deactivate-button" : "activate-button"}"
                            data-action="toggle-status"
                            data-user-id="${Number(user.user_id)}"
                            data-active="${active ? 1 : 0}"
                            data-permission-page="USER_MGMT"
                            data-permission-action="can_delete">
                            ${active ? "Deactivate" : "Activate"}
                        </button>

                    </div>
                </td>
            `;

            elements.tableBody.appendChild(row);

        });

        // MutationObserver in layout.js also applies permissions
        // to these dynamically generated buttons.

    }


    // =====================================================
    // SPOC FIELD HANDLING
    // =====================================================

    function updateSpocVisibility() {

        elements.spocGroup.hidden = true;
        elements.spoc.required = false;
        elements.spoc.value = "";

    }


    // =====================================================
    // OPEN ADD USER MODAL
    // =====================================================

    function openAddModal() {

        if (!hasUserPermission("can_add")) {
            alert("You do not have permission to create users.");
            return;
        }

        isEditMode = false;

        elements.form.reset();

        elements.editUserId.value = "";

        elements.modalTitle.textContent = "Create New User";

        elements.modalSubtitle.textContent =
            "Enter the new user information below.";

        elements.saveButton.textContent = "Save User";

        elements.password.required = true;
        elements.passwordRequired.hidden = false;

        elements.passwordHelp.textContent =
            "Minimum 8 characters.";

        elements.username.readOnly = false;
        elements.username.required = true;

        elements.email.readOnly = false;
        elements.email.required = true;

        // Save requires add permission in create mode.
        applyUserPermission(elements.saveButton, "can_add");

        updateSpocVisibility();

        clearFormMessage();

        elements.modal.hidden = false;
        document.body.style.overflow = "hidden";

    }


    // =====================================================
    // OPEN EDIT USER MODAL
    // =====================================================

    async function openEditModal(userId) {

        if (!hasUserPermission("can_edit")) {
            alert("You do not have permission to edit users.");
            return;
        }

        try {

            const result = await apiRequest(
                API.details + encodeURIComponent(userId)
            );

            const user = result.user;

            if (!user) {
                throw new Error("User details not found.");
            }

            isEditMode = true;

            elements.form.reset();

            elements.editUserId.value = user.user_id;

            elements.username.value = user.username || "";

            elements.username.readOnly = true;

            elements.fullName.value = user.full_name || "";

            elements.email.value = user.email || "";
            elements.email.readOnly = false;
            elements.email.required = true;

            elements.password.value = "";
            elements.password.required = false;
            elements.passwordRequired.hidden = true;

            elements.passwordHelp.textContent =
                "Leave blank to keep the existing password.";

            elements.role.value = String(user.role_id || "");

            updateSpocVisibility();

            elements.modalTitle.textContent = "Edit User";

            elements.modalSubtitle.textContent =
                "Update the selected user's information.";

            elements.saveButton.textContent = "Update User";

            // Save requires edit permission in edit mode.
            applyUserPermission(elements.saveButton, "can_edit");

            clearFormMessage();

            elements.modal.hidden = false;
            document.body.style.overflow = "hidden";

        } catch (error) {

            alert(error.message);

        }
    }


    // =====================================================
    // CLOSE MODAL
    // =====================================================

    function closeModal() {

        elements.modal.hidden = true;

        document.body.style.overflow = "";

        elements.form.reset();

        elements.editUserId.value = "";

        elements.username.readOnly = false;
        elements.email.readOnly = false;

        elements.spocGroup.hidden = true;
        elements.spoc.required = false;

        clearFormMessage();

    }


    // =====================================================
    // FORM MESSAGE
    // =====================================================

    function showFormMessage(message, type) {

        elements.formMessage.hidden = false;

        elements.formMessage.className =
            `form-message ${type}`;

        elements.formMessage.textContent = message;

    }


    function clearFormMessage() {

        elements.formMessage.hidden = true;
        elements.formMessage.textContent = "";
        elements.formMessage.className = "form-message";

    }


    // =====================================================
    // SAVE USER
    // =====================================================

    async function saveUser(event) {

        event.preventDefault();

        const requiredAction = isEditMode ? "can_edit" : "can_add";

        if (!hasUserPermission(requiredAction)) {

            showFormMessage(
                "You do not have permission to perform this action.",
                "error"
            );

            return;
        }

        clearFormMessage();

        const roleId = elements.role.value;

        const email = elements.email.value.trim().toLowerCase();

        const payload = {
            username: elements.username.value.trim(),
            full_name: elements.fullName.value.trim(),
            email: email,
            password: elements.password.value,
            role_id: roleId,
            spoc_id: null
        };

        if (
            !payload.username ||
            !payload.full_name ||
            !payload.email ||
            !roleId
        ) {

            showFormMessage(
                "Please complete all required fields.",
                "error"
            );

            return;
        }

        if (payload.email.length > 254 || !validateEmail(payload.email)) {

            showFormMessage(
                "Please enter a valid email address.",
                "error"
            );

            elements.email.focus();

            return;
        }

        if (!isEditMode && !payload.password) {

            showFormMessage(
                "Password is required.",
                "error"
            );

            return;
        }

        if (payload.password && payload.password.length < 8) {

            showFormMessage(
                "Password must contain at least 8 characters.",
                "error"
            );

            return;
        }

        const url = isEditMode
            ? API.update + encodeURIComponent(elements.editUserId.value)
            : API.create;

        const method = isEditMode ? "PUT" : "POST";

        elements.saveButton.disabled = true;

        elements.saveButton.textContent =
            isEditMode ? "Updating..." : "Saving...";

        try {

            const result = await apiRequest(url, {
                method: method,
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            });

            showFormMessage(
                result.message ||
                (isEditMode
                    ? "User updated successfully."
                    : "User created successfully."),
                "success"
            );

            await loadUsers();

            setTimeout(() => {
                closeModal();
            }, 700);

        } catch (error) {

            showFormMessage(error.message, "error");

        } finally {

            elements.saveButton.disabled = false;

            elements.saveButton.textContent =
                isEditMode ? "Update User" : "Save User";

        }

    }


    // =====================================================
    // ACTIVATE / DEACTIVATE USER
    // =====================================================

    async function toggleUserStatus(userId, currentStatus) {

if (!hasUserPermission("can_delete")) {
    alert("You do not have permission to activate or deactivate users.");
    return;
}
        const newStatus = currentStatus === 1 ? 0 : 1;

        const actionText =
            newStatus === 1 ? "activate" : "deactivate";

        const confirmed = window.confirm(
            `Are you sure you want to ${actionText} this user?`
        );

        if (!confirmed) {
            return;
        }

        try {

            const result = await apiRequest(
                API.status + encodeURIComponent(userId),
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        is_active: newStatus
                    })
                }
            );

            alert(
                result.message ||
                `User ${actionText}d successfully.`
            );

            await loadUsers();

        } catch (error) {

            alert(error.message);

        }

    }


    // =====================================================
    // EVENT LISTENERS
    // =====================================================

    elements.addButton.addEventListener("click", openAddModal);

    elements.refreshButton.addEventListener("click", function () {

        if (!hasUserPermission("can_view")) {
            return;
        }

        loadUsers();

    });

    elements.search.addEventListener("input", applyFilters);

    elements.roleFilter.addEventListener("change", applyFilters);

    elements.statusFilter.addEventListener("change", applyFilters);

    elements.role.addEventListener("change", updateSpocVisibility);

    elements.closeModal.addEventListener("click", closeModal);

    elements.cancelButton.addEventListener("click", closeModal);

    elements.form.addEventListener("submit", saveUser);


    // =====================================================
    // TABLE ACTION EVENT DELEGATION
    // =====================================================

    elements.tableBody.addEventListener("click", function (event) {

        const button = event.target.closest(
            "button[data-action]"
        );

        if (!button) {
            return;
        }

        const userId = button.dataset.userId;

        const action = button.dataset.action;

        if (action === "edit") {

            openEditModal(userId);

            return;
        }

        if (action === "toggle-status") {

            const currentStatus =
                Number(button.dataset.active);

            toggleUserStatus(userId, currentStatus);

        }

    });


    // =====================================================
    // INITIALIZE USER MANAGEMENT
    // =====================================================

    async function initialize() {

        try {

            // Wait until the common permission controller
            // has finished loading the user's permissions.
            await window.AppPermissions.ready;

            if (!hasUserPermission("can_view")) {

                elements.loading.hidden = true;
                elements.error.hidden = false;

                elements.error.textContent =
                    "You do not have permission to view User Management.";

                return;
            }

            await loadRoles();
            await loadUsers();

        } catch (error) {

            elements.loading.hidden = true;
            elements.error.hidden = false;
            elements.error.textContent = error.message;

        }

    }

    initialize();

});
