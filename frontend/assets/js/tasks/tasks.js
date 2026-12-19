
/* =========================================================
   TASK MANAGEMENT
   FRONTEND CONTROLLER

   Features:
   1. Load master data
   2. Dashboard summary counts
   3. Task listing and filters
   4. Client-side pagination
   5. Create task
   6. Edit task details AND SPOC assignments
   7. Searchable multi-select SPOC dropdown
   8. View task details and complete history
   9. Centralized permission integration
========================================================= */

(function () {
    "use strict";

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    const API = {
        categories: "/api/tasks/categories",
        priorities: "/api/tasks/priorities",
        states: "/api/tasks/states",
        statuses: "/api/tasks/status-master",
        spocs: "/api/tasks/all-spocs",
        sources: "/api/tasks/sources",
        vendors: "/api/tasks/vendors",
        filter: "/api/tasks/filter",
        dashboard: "/api/tasks/dashboard-counts",
        details: "/api/tasks/details/",
        create: "/api/tasks/create",
        update: "/api/tasks/update/"
    };

    const PAGE_CODE = "TASK_MGMT";
    const PAGE_SIZE = 10;

    const state = {
        tasks: [],
        filteredTasks: [],
        currentPage: 1,
        pageSize: PAGE_SIZE,
        editingTaskId: null,
        taskDetails: null,
        mastersLoaded: false,
        loading: false
    };

    const $ = id => document.getElementById(id);


    /* =====================================================
       COMMON HELPERS
    ===================================================== */

    function escapeHtml(value) {
        return String(value === null || value === undefined ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }


    function getValue(object, names, fallback = "") {
        if (!object) return fallback;

        for (const name of names) {
            if (object[name] !== undefined && object[name] !== null) {
                return object[name];
            }
        }

        return fallback;
    }


    function unwrapResponse(responseData) {
        if (
            responseData &&
            Object.prototype.hasOwnProperty.call(responseData, "data")
        ) {
            return responseData.data;
        }

        return responseData;
    }


    
    async function apiRequest(url, options = {}) {
        const settings = {
            ...options,
            credentials: "same-origin",
            headers: {
                Accept: "application/json",
                ...(options.headers || {})
            }
        };

        const response = await fetch(url, settings);

        let data;

        try {
            data = await response.json();
        } catch (error) {
            throw new Error(
                `Invalid server response. HTTP ${response.status}`
            );
        }

        if (response.status === 401) {
            window.location.replace("/login");
            throw new Error("Session expired. Please login again.");
        }

        const payload = unwrapResponse(data);

        const successValue = data?.success ?? payload?.success;

        const failed =
            successValue === false ||
            successValue === 0 ||
            successValue === "0" ||
            String(successValue).toLowerCase() === "false";

        if (!response.ok || failed) {
            const message =
                data?.message ||
                payload?.message ||
                data?.error ||
                payload?.error ||
                `Unable to complete the request. HTTP ${response.status}`;

            throw new Error(message);
        }

        return data;
    }



    async function getApiData(url) {
        const response = await apiRequest(url, {
            method: "GET",
            cache: "no-store"
        });

        return unwrapResponse(response);
    }


    function hasPermission(action) {
        if (
            !window.AppPermissions ||
            !window.AppPermissions.isLoaded()
        ) {
            return false;
        }

        return window.AppPermissions.has(PAGE_CODE, action);
    }


    function applyPermissions(root) {
        if (
            window.AppPermissions &&
            window.AppPermissions.isLoaded()
        ) {
            window.AppPermissions.apply(root || document);
        }
    }


    
function formatDate(value) {
    if (!value) return "—";

    const text = String(value).trim();

    // MySQL DATE or DATETIME: preserve the database calendar date.
    const mysqlMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);

    if (mysqlMatch) {
        const year = mysqlMatch[1];
        const month = mysqlMatch[2];
        const day = mysqlMatch[3];

        return `${day}-${month}-${year}`;
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? text
        : date.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric"
        });
}


function formatDateTime(value) {
    if (!value) return "—";

    const text = String(value).trim();

    // Detect an explicit timezone: Z, +05:30, -04:00, etc.
    const hasTimezone =
        /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text);

    // ISO datetime with timezone: convert to browser local time.
    if (hasTimezone) {
        const date = new Date(text);

        if (Number.isNaN(date.getTime())) {
            return text;
        }

        return date.toLocaleString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
        });
    }

    // MySQL DATETIME without timezone:
    // Preserve the database time without browser timezone conversion.
    const mysqlMatch = text.match(
        /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/
    );

    if (mysqlMatch) {
        const day = mysqlMatch[3];
        const month = mysqlMatch[2];
        const year = mysqlMatch[1];

        let hours = Number(mysqlMatch[4]);
        const minutes = mysqlMatch[5];

        const period = hours >= 12 ? "pm" : "am";

        hours = hours % 12 || 12;

        return `${day}-${month}-${year} ${String(hours).padStart(2, "0")}:${minutes} ${period}`;
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? text
        : date.toLocaleString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
        });
}
    function normalizeClass(value) {
        return String(value || "")
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
    }


    function showElement(element, visible) {
        if (element) {
            element.hidden = !visible;
        }
    }


    function setText(id, value) {
        const element = $(id);

        if (element) {
            element.textContent =
                value === null || value === undefined || value === ""
                    ? "—"
                    : String(value);
        }
    }


    function setFormMessage(message, type) {
        const element = $("taskFormMessage");

        if (!element) return;

        element.textContent = message || "";
        element.className = "form-message";

        if (!message) {
            element.hidden = true;
            return;
        }

        element.hidden = false;
        element.classList.add(
            type === "success" ? "success" : "error"
        );
    }



/* =====================================================
   TASK CREATION SUCCESS / TASK CODE HELPERS
===================================================== */

function setTaskCreatedCode(taskCode) {
    const container = $("taskCreatedCode");
    const valueElement = $("taskCreatedCodeValue");

    if (!container || !valueElement) return;

    if (!taskCode) {
        container.hidden = true;
        valueElement.textContent = "";
        return;
    }

    valueElement.textContent = String(taskCode);
    container.hidden = false;
}


function getTaskCode(response) {
    const possibleKeys = [
        "task_code",
        "generated_task_code",
        "taskCode",
        "generatedTaskCode"
    ];

    function searchObject(obj, depth = 0) {
        if (!obj || depth > 5) return "";

        if (Array.isArray(obj)) {
            for (const item of obj) {
                const result = searchObject(item, depth + 1);
                if (result) return result;
            }

            return "";
        }

        if (typeof obj !== "object") return "";

        for (const key of possibleKeys) {
            if (
                obj[key] !== undefined &&
                obj[key] !== null &&
                String(obj[key]).trim() !== ""
            ) {
                return String(obj[key]);
            }
        }

        for (const key of ["data", "result", "results", "task"]) {
            if (obj[key] !== undefined) {
                const result = searchObject(
                    obj[key],
                    depth + 1
                );

                if (result) return result;
            }
        }

        return "";
    }

    return searchObject(response);
}


    function setLoading(loading) {
        state.loading = loading;

        const button = $("saveTaskButton");

        if (button) {
            button.disabled = loading;

            button.textContent = loading
                ? "Saving..."
                : state.editingTaskId
                    ? "Update Task"
                    : "Save Task";
        }
    }


    /* =====================================================
       DROPDOWN HELPERS
    ===================================================== */

    function populateSelect(
        elementId,
        rows,
        idNames,
        labelNames,
        placeholder
    ) {
        const select = $(elementId);

        if (!select) return;

        const currentValue = select.value;

        select.innerHTML = "";

        const defaultOption = document.createElement("option");
        defaultOption.value = "";
        defaultOption.textContent = placeholder || "Select";

        select.appendChild(defaultOption);

        (Array.isArray(rows) ? rows : []).forEach(row => {
            const id = getValue(row, idNames);
            const label = getValue(row, labelNames);

            if (id === "" || label === "") return;

            const option = document.createElement("option");
            option.value = String(id);
            option.textContent = String(label);

            select.appendChild(option);
        });

        if (
            currentValue &&
            Array.from(select.options).some(
                option => option.value === currentValue
            )
        ) {
            select.value = currentValue;
        }
    }


    function populateMultiSelect(elementId, rows) {
        const select = $(elementId);

        if (!select) return;

        select.innerHTML = "";

        (Array.isArray(rows) ? rows : []).forEach(row => {
            const id = getValue(row, ["spoc_id", "id"]);

            const name = getValue(row, [
                "spoc_name",
                "full_name",
                "name",
                "username"
            ]);

            if (id === "" || !name) return;

            const option = document.createElement("option");

            option.value = String(id);
            option.textContent = String(name);

            select.appendChild(option);
        });

        // Refresh the custom searchable SPOC dropdown.
        refreshTaskSpocPicker();
    }


    /* =====================================================
       SEARCHABLE SPOC MULTI-SELECT
    ===================================================== */

    function getSpocPickerElements() {
        return {
            select: $("taskSpocs"),
            wrapper: $("taskSpocSelect"),
            toggle: $("taskSpocDropdownToggle"),
            placeholder: $("taskSpocPlaceholder"),
            menu: $("taskSpocDropdownMenu"),
            search: $("taskSpocSearch"),
            options: $("taskSpocOptions"),
            noResults: $("taskSpocNoResults"),
            selected: $("taskSpocSelected")
        };
    }


    function getSelectedSpocIds() {
        const select = $("taskSpocs");

        if (!select) return [];

        return Array.from(select.selectedOptions)
            .map(option => Number(option.value))
            .filter(id => Number.isInteger(id) && id > 0);
    }


    function getSelectedSpocOptions() {
        const select = $("taskSpocs");

        if (!select) return [];

        return Array.from(select.options).filter(
            option => option.selected
        );
    }


    function renderTaskSpocOptions() {
        const elements = getSpocPickerElements();

        if (!elements.select || !elements.options) return;

        const searchText = (
            elements.search?.value || ""
        ).trim().toLowerCase();

        const options = Array.from(elements.select.options);

        const filteredOptions = options.filter(option => {
            return option.textContent
                .toLowerCase()
                .includes(searchText);
        });

        elements.options.innerHTML = filteredOptions.map(option => {
            const id = escapeHtml(option.value);
            const name = escapeHtml(option.textContent);
            const checked = option.selected ? "checked" : "";

            return `
                <label class="task-spoc-option">
                    <input
                        type="checkbox"
                        data-spoc-id="${id}"
                        ${checked}>
                    <span>${name}</span>
                </label>
            `;
        }).join("");

        showElement(
            elements.noResults,
            filteredOptions.length === 0
        );
    }


    function renderSelectedTaskSpocs() {
        const elements = getSpocPickerElements();

        if (!elements.select) return;

        const selectedOptions = getSelectedSpocOptions();

        if (elements.placeholder) {
            elements.placeholder.textContent =
                selectedOptions.length === 0
                    ? "Select SPOCs"
                    : `${selectedOptions.length} SPOC(s) selected`;
        }

        if (!elements.selected) return;

        if (!selectedOptions.length) {
            elements.selected.innerHTML = "";
            return;
        }

        elements.selected.innerHTML = selectedOptions.map(option => {
            const id = escapeHtml(option.value);
            const name = escapeHtml(option.textContent);

            return `
                <span class="task-spoc-selected-chip">
                    <span>${name}</span>

                    <button
                        type="button"
                        data-remove-spoc="${id}"
                        aria-label="Remove ${name}"
                        title="Remove ${name}">
                        &times;
                    </button>
                </span>
            `;
        }).join("");
    }


    function refreshTaskSpocPicker() {
        renderTaskSpocOptions();
        renderSelectedTaskSpocs();
    }


    function setSelectedSpocs(rows) {
        const select = $("taskSpocs");

        if (!select) return;

        const ids = new Set(
            (Array.isArray(rows) ? rows : [])
                .map(row => Number(
                    getValue(row, ["spoc_id", "id"], 0)
                ))
                .filter(id => Number.isInteger(id) && id > 0)
        );

        Array.from(select.options).forEach(option => {
            option.selected = ids.has(Number(option.value));
        });

        refreshTaskSpocPicker();
    }


    function setSpocDropdownOpen(open) {
        const elements = getSpocPickerElements();

        if (!elements.menu || !elements.toggle) return;

        showElement(elements.menu, open);

        elements.toggle.setAttribute(
            "aria-expanded",
            open ? "true" : "false"
        );

        if (elements.wrapper) {
            elements.wrapper.classList.toggle("is-open", open);
        }

        if (open) {
            renderTaskSpocOptions();

            if (elements.search) {
                elements.search.focus();
            }
        }
    }


    function toggleSpocSelection(spocId, selected) {
        const elements = getSpocPickerElements();

        if (!elements.select) return;

        const option = Array.from(elements.select.options).find(
            item => Number(item.value) === Number(spocId)
        );

        if (!option) return;

        option.selected = selected;

        // Keep existing native multi-select logic synchronized.
        elements.select.dispatchEvent(
            new Event("change", { bubbles: true })
        );

        refreshTaskSpocPicker();
    }


    function bindTaskSpocPickerEvents() {
        const elements = getSpocPickerElements();

        if (!elements.select) return;

        // Do not use native browser validation on the hidden select.
        // validateTaskForm() handles SPOC selection validation.
        elements.select.required = false;

        // Keep the custom picker synchronized with native select changes.
        elements.select.addEventListener("change", function () {
            refreshTaskSpocPicker();
        });

        // Open / close dropdown.
        if (elements.toggle) {
            elements.toggle.addEventListener("click", function (event) {
                event.preventDefault();

                const isOpen =
                    elements.menu &&
                    !elements.menu.hidden;

                setSpocDropdownOpen(!isOpen);
            });
        }

        // Search SPOCs.
        if (elements.search) {
            elements.search.addEventListener("input", function () {
                renderTaskSpocOptions();
            });

            elements.search.addEventListener("keydown", function (event) {
                if (event.key === "Enter") {
                    event.preventDefault();
                }

                if (event.key === "Escape") {
                    event.preventDefault();
                    setSpocDropdownOpen(false);
                }
            });
        }

        // Select / deselect SPOCs.
        if (elements.options) {
            elements.options.addEventListener("change", function (event) {
                const checkbox = event.target.closest(
                    'input[type="checkbox"][data-spoc-id]'
                );

                if (!checkbox) return;

                toggleSpocSelection(
                    checkbox.dataset.spocId,
                    checkbox.checked
                );
            });
        }

        // Remove selected SPOC chips.
        if (elements.selected) {
            elements.selected.addEventListener("click", function (event) {
                const removeButton = event.target.closest(
                    "[data-remove-spoc]"
                );

                if (!removeButton) return;

                event.preventDefault();

                toggleSpocSelection(
                    removeButton.dataset.removeSpoc,
                    false
                );
            });
        }

        // Close dropdown when clicking outside the picker.
        document.addEventListener("click", function (event) {
            if (
                elements.wrapper &&
                !elements.wrapper.contains(event.target)
            ) {
                setSpocDropdownOpen(false);
            }
        });

        refreshTaskSpocPicker();
    }


    async function loadMasterData() {
        const results = await Promise.all([
            getApiData(API.categories),
            getApiData(API.priorities),
            getApiData(API.states),
            getApiData(API.statuses),
            getApiData(API.spocs),
            getApiData(API.sources),
            getApiData(API.vendors)
        ]);

        const categories = results[0] || [];
        const priorities = results[1] || [];
        const states = results[2] || [];
        const statuses = results[3] || [];
        const spocs = results[4] || [];
        const sources = results[5] || [];
        const vendors = results[6] || [];

        populateSelect(
            "taskCategoryFilter",
            categories,
            ["category_id", "id"],
            ["category_name", "name"],
            "All Categories"
        );

        populateSelect(
            "taskPriorityFilter",
            priorities,
            ["priority_id", "id"],
            ["priority_name", "name"],
            "All Priorities"
        );

        populateSelect(
            "taskStateFilter",
            states,
            ["state_id", "id"],
            ["state_name", "state", "name"],
            "All States"
        );

        populateSelect(
            "taskStatusFilter",
            statuses,
            ["status_id", "id"],
            ["status_name", "name"],
            "All Statuses"
        );

        populateSelect(
            "taskSpocFilter",
            spocs,
            ["spoc_id", "id"],
            ["spoc_name", "full_name", "name"],
            "All SPOCs"
        );

        populateSelect(
            "taskCategory",
            categories,
            ["category_id", "id"],
            ["category_name", "name"],
            "Select Category"
        );

        populateSelect(
            "taskPriority",
            priorities,
            ["priority_id", "id"],
            ["priority_name", "name"],
            "Select Priority"
        );

        populateSelect(
            "taskState",
            states,
            ["state_id", "id"],
            ["state_name", "state", "name"],
            "Select State"
        );

        populateSelect(
            "taskSource",
            sources,
            ["source_id", "id"],
            ["source_name", "name"],
            "Select Source"
        );

        populateSelect(
            "taskVendor",
            vendors,
            ["vendor_id", "id"],
            ["vendor_name", "name"],
            "Select Vendor"
        );

        populateMultiSelect("taskSpocs", spocs);

        state.mastersLoaded = true;
    }


    /* =====================================================
       DASHBOARD COUNTS
    ===================================================== */

    async function loadDashboardCounts() {
        try {
            const response = await getApiData(API.dashboard);

            let counts = response;

            if (Array.isArray(response)) {
                counts = response[0] || {};
            }

            if (!counts || typeof counts !== "object") return;

            setText("totalTasksCount", getValue(counts, [
                "total_tasks",
                "total_count",
                "total",
                "total_tasks_count"
            ], 0));

            setText("pendingTasksCount", getValue(counts, [
                "pending_tasks",
                "pending_count",
                "pending"
            ], 0));

            setText("inProgressTasksCount", getValue(counts, [
                "in_progress_tasks",
                "inprogress_tasks",
                "in_progress_count",
                "inprogress_count"
            ], 0));

            setText("completedTasksCount", getValue(counts, [
                "completed_tasks",
                "completed_count",
                "completed"
            ], 0));

            setText("overdueTasksCount", getValue(counts, [
                "overdue_tasks",
                "overdue_count",
                "overdue"
            ], 0));

        } catch (error) {
            console.error("Dashboard count loading error:", error);
        }
    }


    /* =====================================================
       TASK LIST HELPERS
    ===================================================== */

    function getTaskId(task) {
        return Number(getValue(task, ["task_id", "id"], 0));
    }


    function getTaskStatus(task) {
        return getValue(task, [
            "status_name",
            "status",
            "task_status"
        ], "Unknown");
    }


    function getTaskSpocs(task) {
        const value = getValue(task, [
            "assigned_spocs",
            "spoc_names",
            "spoc_name",
            "assigned_to",
            "spocs"
        ]);

        if (Array.isArray(value)) {
            return value.map(item => {
                if (typeof item === "object") {
                    return getValue(item, [
                        "spoc_name",
                        "name"
                    ]);
                }

                return item;
            }).filter(Boolean).join(", ");
        }

        return value || "—";
    }


    function getPriorityClass(task) {
        const priority = normalizeClass(
            getValue(task, ["priority_name", "priority"])
        );

        if (priority.includes("high")) return "high";
        if (priority.includes("medium")) return "medium";
        if (priority.includes("low")) return "low";

        return "default";
    }


    function getStatusClass(task) {
        const status = normalizeClass(getTaskStatus(task));

        if (status.includes("pending")) return "pending";

        if (
            status.includes("progress") ||
            status.includes("working")
        ) {
            return "in-progress";
        }

        if (status.includes("completed")) return "completed";
        if (status.includes("cancel")) return "cancelled";

        return "default";
    }


    function showTaskMessage(id, message, isError) {
        const element = $(id);

        if (!element) return;

        element.textContent = message;
        element.hidden = false;
        element.classList.toggle("error-message", Boolean(isError));
    }


    function hideTaskMessages() {
        [
            "tasksLoading",
            "tasksError",
            "tasksEmpty"
        ].forEach(id => {
            showElement($(id), false);
        });
    }


    /* =====================================================
       RENDER TASK TABLE
    ===================================================== */

    function renderTaskRows() {
        const tbody = $("tasksTableBody");

        if (!tbody) return;

        hideTaskMessages();

        const total = state.filteredTasks.length;

        const totalPages = Math.max(
            1,
            Math.ceil(total / state.pageSize)
        );

        state.currentPage = Math.min(
            Math.max(1, state.currentPage),
            totalPages
        );

        if (!total) {
            tbody.innerHTML = "";

            showElement($("tasksEmpty"), true);
            showElement($("tasksTableWrapper"), false);
            showElement($("taskPagination"), false);

            setText("taskTotalRecords", 0);
            setText("taskRecordInfo", "No records found");
            setText("taskPageInfo", "Page 0 of 0");

            return;
        }

        showElement($("tasksTableWrapper"), true);
        showElement($("taskPagination"), true);

        const startIndex = (state.currentPage - 1) * state.pageSize;

        const pageRows = state.filteredTasks.slice(
            startIndex,
            startIndex + state.pageSize
        );

        tbody.innerHTML = pageRows.map((task, index) => {
            const taskId = getTaskId(task);

            const title = getValue(task, [
                "title",
                "task_title"
            ], "Untitled Task");

            const category = getValue(task, [
                "category_name",
                "category"
            ], "—");

            const priority = getValue(task, [
                "priority_name",
                "priority"
            ], "—");

            const taskState = getValue(task, [
                "state_name",
                "state"
            ], "—");

            const status = getTaskStatus(task);
            const spocs = getTaskSpocs(task);

            const startDate = getValue(task, ["start_date"]);
            const targetDate = getValue(task, ["target_date"]);

            let actions = `
                <button
                    type="button"
                    class="task-action-button"
                    data-task-action="view"
                    data-task-id="${taskId}"
                    title="View task"
                    data-permission-page="TASK_MGMT"
                    data-permission-action="can_view">
                    View
                </button>
            `;

            if (hasPermission("can_edit")) {
                actions += `
                    <button
                        type="button"
                        class="task-action-button"
                        data-task-action="edit"
                        data-task-id="${taskId}"
                        title="Edit task"
                        data-permission-page="TASK_MGMT"
                        data-permission-action="can_edit">
                        Edit
                    </button>
                `;
            }

            return `
                <tr>
                    <td>${startIndex + index + 1}</td>

                    <td>
                        <div class="task-title-cell">
                            ${escapeHtml(title)}
                        </div>
                        <small>${escapeHtml(
                            getValue(task, ["task_code"])
                        )}</small>
                    </td>

                    <td>${escapeHtml(category)}</td>

                    <td>
                        <span class="task-priority-badge ${getPriorityClass(task)}">
                            ${escapeHtml(priority)}
                        </span>
                    </td>

                    <td>${escapeHtml(taskState)}</td>

                    <td>
                        <span class="task-status-badge ${getStatusClass(task)}">
                            ${escapeHtml(status)}
                        </span>
                    </td>

                    <td>
                        <div class="task-spoc-list">
                            ${escapeHtml(spocs)}
                        </div>
                    </td>

                    <td>${escapeHtml(formatDate(startDate))}</td>
                    <td>${escapeHtml(formatDate(targetDate))}</td>

                    <td>
                        <div class="task-action-group">
                            ${actions}
                        </div>
                    </td>
                </tr>
            `;
        }).join("");

        applyPermissions(tbody);

        setText("taskTotalRecords", total);

        setText(
            "taskRecordInfo",
            `Showing ${startIndex + 1} to ${
                Math.min(startIndex + state.pageSize, total)
            } of ${total} records`
        );

        setText(
            "taskPageInfo",
            `Page ${state.currentPage} of ${totalPages}`
        );

        const previous = $("taskPreviousPage");
        const next = $("taskNextPage");

        if (previous) {
            previous.disabled = state.currentPage <= 1;
        }

        if (next) {
            next.disabled = state.currentPage >= totalPages;
        }
    }


    /* =====================================================
       FILTERS
    ===================================================== */

    function buildFilterUrl() {
        const params = new URLSearchParams();

        const values = {
            search: $("taskSearch")?.value.trim(),
            category_id: $("taskCategoryFilter")?.value,
            priority_id: $("taskPriorityFilter")?.value,
            state_id: $("taskStateFilter")?.value,
            status_id: $("taskStatusFilter")?.value,
            spoc_id: $("taskSpocFilter")?.value,
            start_date_from: $("taskFromDate")?.value,
            target_date_to: $("taskToDate")?.value
        };

        Object.keys(values).forEach(key => {
            if (values[key] !== undefined && values[key] !== "") {
                params.set(key, values[key]);
            }
        });

        return API.filter +
            (params.toString() ? "?" + params.toString() : "");
    }


    async function loadTasks() {
        const tbody = $("tasksTableBody");

        hideTaskMessages();

        showElement($("tasksLoading"), true);
        showElement($("tasksTableWrapper"), false);

        if (tbody) tbody.innerHTML = "";

        try {
            const data = await getApiData(buildFilterUrl());

            state.tasks = Array.isArray(data) ? data : [];
            state.filteredTasks = state.tasks.slice();
            state.currentPage = 1;

            hideTaskMessages();

            if (!state.filteredTasks.length) {
                showElement($("tasksEmpty"), true);
            }

            renderTaskRows();

        } catch (error) {
            console.error("Task list loading error:", error);

            hideTaskMessages();

            showTaskMessage(
                "tasksError",
                error.message || "Unable to load tasks.",
                true
            );

            showElement($("tasksTableWrapper"), false);
        }
    }


    function resetFilters() {
        [
            "taskSearch",
            "taskCategoryFilter",
            "taskPriorityFilter",
            "taskStateFilter",
            "taskStatusFilter",
            "taskSpocFilter",
            "taskFromDate",
            "taskToDate"
        ].forEach(id => {
            const element = $(id);

            if (element) element.value = "";
        });

        state.currentPage = 1;
        loadTasks();
    }


    /* =====================================================
       CREATE / EDIT MODAL
    ===================================================== */

    function setEditMode(editing) {
        const title = $("taskModalTitle");
        const subtitle = $("taskModalSubtitle");
        const saveButton = $("saveTaskButton");
        const hiddenId = $("editTaskId");
        const spocSelect = $("taskSpocs");

        if (title) {
            title.textContent = editing
                ? "Edit Task"
                : "Create New Task";
        }

        if (subtitle) {
            subtitle.textContent = editing
                ? "Update task information and SPOC assignments."
                : "Enter task details and assign SPOCs.";
        }

        if (saveButton) {
            saveButton.dataset.permissionPage = PAGE_CODE;

            saveButton.dataset.permissionAction = editing
                ? "can_edit"
                : "can_add";

            saveButton.textContent = editing
                ? "Update Task"
                : "Save Task";

            saveButton.disabled = false;
        }

        if (hiddenId) {
            hiddenId.value = editing
                ? String(state.editingTaskId)
                : "";
        }

        if (spocSelect) {
            // SPOC selection is editable in BOTH create and edit modes.
            spocSelect.disabled = false;

            // The hidden native select is validated manually.
            spocSelect.required = false;

            spocSelect.title = "";
        }

        applyPermissions(saveButton || document);
    }


   
function clearTaskForm() {
    const form = $("taskForm");

    if (form) form.reset();

    const hiddenId = $("editTaskId");

    if (hiddenId) hiddenId.value = "";

    const spocSelect = $("taskSpocs");

    if (spocSelect) {
        spocSelect.disabled = false;
        spocSelect.required = false;

        Array.from(spocSelect.options).forEach(option => {
            option.selected = false;
        });
    }

    const elements = getSpocPickerElements();

    if (elements.search) {
        elements.search.value = "";
    }

    setSpocDropdownOpen(false);
    refreshTaskSpocPicker();

    setFormMessage("", "");
    setTaskCreatedCode("");
}



    function openTaskModal() {
        const modal = $("taskModal");

        if (!modal) return;

        clearTaskForm();

        state.editingTaskId = null;

        setEditMode(false);

        showElement(modal, true);
        document.body.style.overflow = "hidden";
    }


    function closeTaskModal() {
        const modal = $("taskModal");

        if (!modal) return;

        showElement(modal, false);
        document.body.style.overflow = "";

        clearTaskForm();

        state.editingTaskId = null;

        setEditMode(false);
    }


    function setFormValue(id, value) {
        const element = $(id);

        if (element) {
            element.value =
                value === null || value === undefined
                    ? ""
                    : String(value);
        }
    }


    function setFormDate(id, value) {
        const element = $(id);

        if (!element || !value) {
            setFormValue(id, "");
            return;
        }

        const text = String(value);

        if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
            setFormValue(id, text.substring(0, 10));
        } else {
            setFormValue(id, "");
        }
    }


    async function openEditTask(taskId) {
        if (!hasPermission("can_edit")) {
            alert("You do not have permission to edit tasks.");
            return;
        }

        try {
            const response = await getApiData(
                API.details + encodeURIComponent(taskId)
            );

            const details = response || {};

            const task = Array.isArray(details.task)
                ? details.task[0]
                : details.task;

            if (!task) {
                throw new Error("Task details not found.");
            }

            // Open modal in edit mode.
            state.editingTaskId = Number(taskId);

            openTaskModal();

            state.editingTaskId = Number(taskId);

            setEditMode(true);

            setFormValue("taskTitle", getValue(task, [
                "title",
                "task_title"
            ]));

            setFormValue("taskCategory", getValue(task, [
                "category_id"
            ]));

            setFormValue("taskPriority", getValue(task, [
                "priority_id"
            ]));

            setFormValue("taskState", getValue(task, [
                "state_id"
            ]));

            setFormValue("taskSource", getValue(task, [
                "source_id"
            ]));

            setFormValue("taskVendor", getValue(task, [
                "vendor_id"
            ]));

            setFormValue("taskSourceContent", getValue(task, [
                "source_content"
            ]));

            setFormDate("taskStartDate", task.start_date);
            setFormDate("taskTargetDate", task.target_date);

            setFormValue("taskDescription", getValue(task, [
                "description"
            ]));

            setFormValue("taskInitialRemarks", getValue(task, [
                "initial_remarks"
            ]));

            // Load existing SPOC assignments into the custom picker.
            setSelectedSpocs(details.assigned_spocs || []);

            setFormMessage(
                "You can change the assigned SPOCs while editing this task.",
                "success"
            );

        } catch (error) {
            console.error("Task edit loading error:", error);

            alert(error.message || "Unable to load task for editing.");
        }
    }


    /* =====================================================
       FORM DATA AND VALIDATION
    ===================================================== */

    function collectTaskFormData() {
        return {
            title: $("taskTitle")?.value.trim() || "",
            category_id: $("taskCategory")?.value || "",
            priority_id: $("taskPriority")?.value || "",
            state_id: $("taskState")?.value || "",
            source_id: $("taskSource")?.value || null,
            source_content: $("taskSourceContent")?.value.trim() || null,
            vendor_id: $("taskVendor")?.value || null,
            start_date: $("taskStartDate")?.value || null,
            target_date: $("taskTargetDate")?.value || null,
            description: $("taskDescription")?.value.trim() || null,
            initial_remarks: $("taskInitialRemarks")?.value.trim() || null,

            // Send selected SPOC IDs for both CREATE and EDIT.
            spoc_ids: getSelectedSpocIds()
        };
    }


    function validateTaskForm(data) {
        if (!data.title) {
            return "Task title is required.";
        }

        if (!data.category_id) {
            return "Please select a category.";
        }

        if (!data.priority_id) {
            return "Please select a priority.";
        }

        if (!data.state_id) {
            return "Please select a state.";
        }

        if (!data.spoc_ids.length) {
            return "Please select at least one SPOC.";
        }

        if (
            data.start_date &&
            data.target_date &&
            data.target_date < data.start_date
        ) {
            return "Target date cannot be earlier than start date.";
        }

        return "";
    }


    
async function saveTask(event) {
    event.preventDefault();

    if (state.loading) return;

    const editing = Boolean(state.editingTaskId);

    const permission = editing ? "can_edit" : "can_add";

    if (!hasPermission(permission)) {
        setFormMessage(
            "You do not have permission to perform this action.",
            "error"
        );

        return;
    }

    const data = collectTaskFormData();

    const validationMessage = validateTaskForm(data);

    if (validationMessage) {
        setFormMessage(validationMessage, "error");
        return;
    }

    const url = editing
        ? API.update + encodeURIComponent(state.editingTaskId)
        : API.create;

    setTaskCreatedCode("");
    setFormMessage("", "");

    setLoading(true);

    try {
        const response = await apiRequest(url, {
            method: editing ? "PUT" : "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(data)
        });

        // Read the actual response message.
        const payload = unwrapResponse(response);

        const message =
            response.message ||
            payload?.message ||
            (editing
                ? "Task updated successfully."
                : "Task created successfully.");

        if (editing) {
            setFormMessage(message, "success");
        } else {
            // Extract the generated Task Code from the API response.
            const taskCode = getTaskCode(response);

            setFormMessage(message, "success");

            if (taskCode) {
                setTaskCreatedCode(taskCode);
            } else {
                console.warn(
                    "Task was created, but the API response did not contain a Task Code.",
                    response
                );
            }
        }

        // Refresh task grid and dashboard counts.
        await Promise.all([
            loadTasks(),
            loadDashboardCounts()
        ]);

        // IMPORTANT:
        // Do not close the modal automatically.
        // User can read the message and Task Code.

    } catch (error) {
        console.error("Task save error:", error);

        setTaskCreatedCode("");

        setFormMessage(
            error.message || "Unable to save task.",
            "error"
        );

    } finally {
        setLoading(false);
    }
}


    /* =====================================================
       TASK DETAILS - CURRENT SPOC ASSIGNMENTS
    ===================================================== */

    function renderAssignedSpocs(rows) {
        const element = $("detailAssignedSpocs");

        if (!element) return;

        if (!Array.isArray(rows) || !rows.length) {
            element.innerHTML = `
                <span class="task-detail-empty">
                    No SPOCs assigned.
                </span>
            `;
            return;
        }

        element.innerHTML = rows.map(row => {
            const name = getValue(row, [
                "spoc_name",
                "full_name",
                "name"
            ], "SPOC");

            const status = getValue(row, [
                "status_name",
                "status"
            ]);

            return `
                <span class="task-spoc-chip">
                    ${escapeHtml(name)}
                    ${status ? " - " + escapeHtml(status) : ""}
                </span>
            `;
        }).join("");
    }


    /* =====================================================
       TASK DETAILS - ASSIGNMENT HISTORY
    ===================================================== */

    function renderAssignmentHistory(rows) {
        const element = $("detailAssignmentHistory");

        if (!element) return;

        if (!Array.isArray(rows) || !rows.length) {
            element.innerHTML = `
                <span class="task-detail-empty">
                    No assignment history available.
                </span>
            `;
            return;
        }

        element.innerHTML = rows.map(row => {
            const spoc = getValue(row, [
                "spoc_name",
                "full_name",
                "name"
            ], "SPOC");

            const assignedBy = getValue(row, [
                "assigned_by_name",
                "assigned_by_username",
                "assigned_by"
            ], "");

            const assignedAt = getValue(row, [
                "assigned_at",
                "created_at"
            ], "");

            const removedAt = getValue(row, [
                "removed_at",
                "unassigned_at"
            ], "");

            const action = getValue(row, [
                "action",
                "assignment_action",
                "history_action"
            ], "");

            const isActive = getValue(row, [
                "is_active"
            ], null);

            let assignmentStatus = action || "";

            if (!assignmentStatus && isActive !== null) {
                assignmentStatus = Number(isActive) === 1
                    ? "Assigned"
                    : "Removed";
            }

            return `
                <div class="assignment-history-item">

                    <h4>${escapeHtml(spoc)}</h4>

                    ${assignmentStatus
                        ? `<p><strong>Action:</strong> ${escapeHtml(assignmentStatus)}</p>`
                        : ""}

                    ${assignedBy
                        ? `<p><strong>Changed By:</strong> ${escapeHtml(assignedBy)}</p>`
                        : ""}

                    ${assignedAt
                        ? `<p><strong>Assigned At:</strong> ${escapeHtml(formatDateTime(assignedAt))}</p>`
                        : ""}

                    ${removedAt
                        ? `<p><strong>Removed At:</strong> ${escapeHtml(formatDateTime(removedAt))}</p>`
                        : ""}

                </div>
            `;
        }).join("");
    }


    /* =====================================================
       TASK DETAILS - STATUS HISTORY
    ===================================================== */

    function renderTaskHistory(rows) {
        const element = $("detailTaskHistory");

        if (!element) return;

        if (!Array.isArray(rows) || !rows.length) {
            element.innerHTML = `
                <span class="task-detail-empty">
                    No status history available.
                </span>
            `;
            return;
        }

        element.innerHTML = rows.map(row => {
            const oldStatus = getValue(row, [
                "old_status_name"
            ], "—");

            const newStatus = getValue(row, [
                "new_status_name"
            ], "—");

            const remarks = getValue(row, [
                "remarks"
            ]);

            const date = getValue(row, [
                "created_at"
            ]);

            const user = getValue(row, [
                "created_by_name",
                "username",
                "created_by"
            ]);

            return `
                <div class="task-history-item">

                    <h4>
                        ${escapeHtml(oldStatus)}
                        →
                        ${escapeHtml(newStatus)}
                    </h4>

                    <p>${escapeHtml(remarks || "No remarks")}</p>

                    <div class="task-history-meta">
                        <span>${escapeHtml(formatDateTime(date))}</span>
                        ${user
                            ? `<span>Updated by: ${escapeHtml(user)}</span>`
                            : ""}
                    </div>

                </div>
            `;
        }).join("");
    }


    /* =====================================================
       TASK DETAILS - DAILY UPDATES
    ===================================================== */

    function renderDailyUpdates(rows) {
        const element = $("detailDailyUpdates");

        if (!element) return;

        if (!Array.isArray(rows) || !rows.length) {
            element.innerHTML = `
                <span class="task-detail-empty">
                    No daily updates available.
                </span>
            `;
            return;
        }

        element.innerHTML = rows.map(row => {
            const spoc = getValue(row, [
                "spoc_name"
            ], "SPOC");

            const date = getValue(row, [
                "update_datetime",
                "saved_at",
                "created_at"
            ]);

            const status = getValue(row, [
                "status_name",
                "status"
            ]);

            const progress = getValue(row, [
                "progress_percent"
            ], "");

            const completed = getValue(row, [
                "work_completed"
            ]);

            const pending = getValue(row, [
                "pending_activities"
            ]);

            const next = getValue(row, [
                "next_action"
            ]);

            const remarks = getValue(row, [
                "remarks"
            ]);

            return `
                <div class="daily-update-item">

                    <h4>${escapeHtml(spoc)}</h4>

                    <div class="daily-update-meta">
                        <span>${escapeHtml(formatDateTime(date))}</span>
                        ${status
                            ? `<span>Status: ${escapeHtml(status)}</span>`
                            : ""}
                        ${progress !== ""
                            ? `<span>Progress: ${escapeHtml(progress)}%</span>`
                            : ""}
                    </div>

                    ${completed
                        ? `<p><strong>Completed:</strong> ${escapeHtml(completed)}</p>`
                        : ""}

                    ${pending
                        ? `<p><strong>Pending:</strong> ${escapeHtml(pending)}</p>`
                        : ""}

                    ${next
                        ? `<p><strong>Next Action:</strong> ${escapeHtml(next)}</p>`
                        : ""}

                    ${remarks
                        ? `<p><strong>Remarks:</strong> ${escapeHtml(remarks)}</p>`
                        : ""}

                </div>
            `;
        }).join("");
    }


    /* =====================================================
       TASK DETAILS MODAL
    ===================================================== */

    function setDetailsText(id, value) {
        const element = $(id);

        if (!element) return;

        element.textContent =
            value === null || value === undefined || value === ""
                ? "—"
                : String(value);
    }


    function openDetailsModal() {
        showElement($("taskDetailsModal"), true);
        document.body.style.overflow = "hidden";
    }


    function closeDetailsModal() {
        showElement($("taskDetailsModal"), false);
        document.body.style.overflow = "";
    }


    // async function viewTaskDetails(taskId) {
    //     try {
    //         const response = await getApiData(
    //             API.details + encodeURIComponent(taskId)
    //         );

    //         const details = response || {};

    //         const task = Array.isArray(details.task)
    //             ? details.task[0]
    //             : details.task;

    //         if (!task) {
    //             throw new Error("Task details not found.");
    //         }

    //         state.taskDetails = details;

    //         setDetailsText("detailTaskTitle", getValue(task, [
    //             "title",
    //             "task_title"
    //         ], "Task Details"));

    //         setDetailsText("detailTaskStatus", getValue(task, [
    //             "status_name",
    //             "status"
    //         ]));

    //         setDetailsText("detailCategory", getValue(task, [
    //             "category_name"
    //         ]));

    //         setDetailsText("detailPriority", getValue(task, [
    //             "priority_name"
    //         ]));

    //         setDetailsText("detailState", getValue(task, [
    //             "state_name"
    //         ]));

    //         setDetailsText("detailSource", getValue(task, [
    //             "source_name"
    //         ]));

    //         setDetailsText("detailVendor", getValue(task, [
    //             "vendor_name"
    //         ]));

    //         setDetailsText(
    //             "detailStartDate",
    //             formatDate(task.start_date)
    //         );

    //         setDetailsText(
    //             "detailTargetDate",
    //             formatDate(task.target_date)
    //         );

    //         setDetailsText("detailCreatedBy", getValue(task, [
    //             "created_by_name",
    //             "created_by"
    //         ]));

    //         setDetailsText("detailSourceContent", getValue(task, [
    //             "source_content"
    //         ]));

    //         setDetailsText("detailDescription", getValue(task, [
    //             "description"
    //         ]));

    //         setDetailsText("detailInitialRemarks", getValue(task, [
    //             "initial_remarks"
    //         ]));

    //         renderAssignedSpocs(details.assigned_spocs || []);

    //         renderAssignmentHistory(
    //             details.assignment_history || []
    //         );

    //         renderTaskHistory(details.status_history || []);

    //         renderDailyUpdates(details.daily_updates || []);

    //         openDetailsModal();

    //     } catch (error) {
    //         console.error("Task details error:", error);

    //         alert(error.message || "Unable to load task details.");
    //     }
    // }


async function viewTaskDetails(taskId) {

    if (!hasPermission("can_view")) {
        alert("You do not have permission to view task details.");
        return;
    }

    try {

        const response = await getApiData(
            API.details + encodeURIComponent(taskId)
        );

        const details = response || {};

        if (details.error_message) {
            throw new Error(details.error_message);
        }

        const task = Array.isArray(details.task)
            ? details.task[0]
            : details.task;

        if (!task) {
            throw new Error(
                "Task not found or you do not have permission to view it."
            );
        }

        state.taskDetails = details;

        setDetailsText("detailTaskTitle", getValue(task, [
            "title",
            "task_title"
        ], "Task Details"));

        setDetailsText("detailTaskStatus", getValue(task, [
            "status_name",
            "status"
        ]));

        setDetailsText("detailCategory", getValue(task, [
            "category_name"
        ]));

        setDetailsText("detailPriority", getValue(task, [
            "priority_name"
        ]));

        setDetailsText("detailState", getValue(task, [
            "state_name"
        ]));

        setDetailsText("detailSource", getValue(task, [
            "source_name"
        ]));

        setDetailsText("detailVendor", getValue(task, [
            "vendor_name"
        ]));

        setDetailsText(
            "detailStartDate",
            formatDate(task.start_date)
        );

        setDetailsText(
            "detailTargetDate",
            formatDate(task.target_date)
        );

        setDetailsText("detailCreatedBy", getValue(task, [
            "created_by_name",
            "created_by"
        ]));

        setDetailsText("detailSourceContent", getValue(task, [
            "source_content"
        ]));

        setDetailsText("detailDescription", getValue(task, [
            "description"
        ]));

        setDetailsText("detailInitialRemarks", getValue(task, [
            "initial_remarks"
        ]));

        renderAssignedSpocs(details.assigned_spocs || []);

        renderAssignmentHistory(
            details.assignment_history || []
        );

        renderTaskHistory(details.status_history || []);

        renderDailyUpdates(details.daily_updates || []);

        openDetailsModal();

    } catch (error) {

        console.error("Task details error:", error);

        alert(
            error.message ||
            "Unable to load task details."
        );
    }
}



    /* =====================================================
       EVENT HANDLERS
    ===================================================== */

    function bindEvents() {

        // CREATE TASK
        const addButton = $("addTaskButton");

        if (addButton) {
            addButton.addEventListener("click", function () {
                if (hasPermission("can_add")) {
                    openTaskModal();
                }
            });
        }


        /* COPY GENERATED TASK CODE */
        const copyTaskCodeButton = $("copyTaskCodeButton");

        if (copyTaskCodeButton) {
            copyTaskCodeButton.addEventListener("click", async function () {
                const taskCode = $("taskCreatedCodeValue")?.textContent.trim();

                if (!taskCode) return;

                try {
                    await navigator.clipboard.writeText(taskCode);

                    copyTaskCodeButton.textContent = "Copied!";

                    window.setTimeout(() => {
                        copyTaskCodeButton.textContent = "Copy Code";
                    }, 1500);

                } catch (error) {
                    console.error("Copy Task Code error:", error);
                    alert("Unable to copy Task Code.");
                }
            });
        }



        // CLOSE / CANCEL TASK MODAL
        const closeButton = $("closeTaskModal");

        if (closeButton) {
            closeButton.addEventListener("click", closeTaskModal);
        }

        const cancelButton = $("cancelTaskButton");

        if (cancelButton) {
            cancelButton.addEventListener("click", closeTaskModal);
        }


        // SAVE TASK
        const form = $("taskForm");

        if (form) {
            form.addEventListener("submit", saveTask);
        }


        // SEARCH
        const searchButton = $("searchTasksButton");

        if (searchButton) {
            searchButton.addEventListener("click", function () {
                state.currentPage = 1;
                loadTasks();
            });
        }


        // RESET FILTERS
        const resetButton = $("resetTaskFiltersButton");

        if (resetButton) {
            resetButton.addEventListener("click", resetFilters);
        }


        // REFRESH
        const refreshButton = $("refreshTasksButton");

        if (refreshButton) {
            refreshButton.addEventListener("click", function () {
                loadTasks();
                loadDashboardCounts();
            });
        }


        // SEARCH ON ENTER
        const searchInput = $("taskSearch");

        if (searchInput) {
            searchInput.addEventListener("keydown", function (event) {
                if (event.key === "Enter") {
                    event.preventDefault();
                    state.currentPage = 1;
                    loadTasks();
                }
            });
        }


        // PAGINATION - PREVIOUS
        const previousButton = $("taskPreviousPage");

        if (previousButton) {
            previousButton.addEventListener("click", function () {
                if (state.currentPage > 1) {
                    state.currentPage--;
                    renderTaskRows();
                }
            });
        }


        // PAGINATION - NEXT
        const nextButton = $("taskNextPage");

        if (nextButton) {
            nextButton.addEventListener("click", function () {
                const totalPages = Math.ceil(
                    state.filteredTasks.length / state.pageSize
                );

                if (state.currentPage < totalPages) {
                    state.currentPage++;
                    renderTaskRows();
                }
            });
        }


        // TABLE ACTIONS
        const tbody = $("tasksTableBody");

        if (tbody) {
            tbody.addEventListener("click", function (event) {
                const button = event.target.closest(
                    "[data-task-action]"
                );

                if (!button) return;

                const taskId = Number(button.dataset.taskId);
                const action = button.dataset.taskAction;

                if (!taskId || taskId <= 0) return;

                if (action === "view") {
                    if (hasPermission("can_view")) {
                        viewTaskDetails(taskId);
                    }
                }

                if (action === "edit") {
                    if (hasPermission("can_edit")) {
                        openEditTask(taskId);
                    }
                }
            });
        }


        // CLOSE DETAILS MODAL
        const closeDetails = $("closeTaskDetailsModal");

        if (closeDetails) {
            closeDetails.addEventListener(
                "click",
                closeDetailsModal
            );
        }

        const closeDetailsButton = $("closeTaskDetailsButton");

        if (closeDetailsButton) {
            closeDetailsButton.addEventListener(
                "click",
                closeDetailsModal
            );
        }

        // SEARCHABLE SPOC DROPDOWN
        bindTaskSpocPickerEvents();

        // Intentionally do not close modals on backdrop click or Escape.
    }


    /* =====================================================
       INITIALIZATION
    ===================================================== */

    async function initializeTaskManagement() {
        try {
            if (
                window.AppPermissions &&
                window.AppPermissions.ready
            ) {
                await window.AppPermissions.ready;
            }

            bindEvents();

            applyPermissions(document);

            await loadMasterData();

            await Promise.all([
                loadTasks(),
                loadDashboardCounts()
            ]);

        } catch (error) {
            console.error(
                "Task Management initialization error:",
                error
            );

            showTaskMessage(
                "tasksError",
                error.message ||
                    "Unable to initialize Task Management.",
                true
            );
        }
    }


    document.addEventListener(
        "DOMContentLoaded",
        initializeTaskManagement
    );

})();
