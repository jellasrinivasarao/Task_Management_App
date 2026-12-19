
/* =========================================================
   TASK UPDATE MODULE
   File: static/js/tasks/task_update.js

   Features:
   1. Load filter master data
   2. ADMIN / SPOC task listing
   3. Server-side filters and pagination
   4. Task details
   5. Assigned SPOCs
   6. Daily task updates
   7. Task status history
   8. Assignment status history
   9. Role-based status permissions
   10. Save task update

   PAGE ACCESS:
   Controlled by existing page permissions:
   can_view, can_add, can_edit, can_delete

   ADMIN / SPOC role is used only for existing
   role-specific functionality such as the SPOC filter.
========================================================= */

document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    const page = document.querySelector(".task-update-page");

    if (!page) {
        return;
    }

    /* =====================================================
       1. CONFIGURATION
    ===================================================== */

    const API = {
        masters: "/api/task-update/masters",
        list: "/api/task-update/list",
        details: "/api/task-update/details/",
        save: "/api/task-update/save"
    };

    /*
     * Role ID is retained only for existing role-specific
     * functionality, such as displaying the ADMIN SPOC filter.
     *
     * Page access is controlled by permission values below.
     */
    const roleId = Number(page.dataset.roleId || 0);

    const isAdmin = roleId === 1;
    const isSpoc = roleId === 2;

    /*
     * Existing role/page permission values supplied by Flask.
     */
    const canView = isAllowed(page.dataset.canView);
    const canAdd = isAllowed(page.dataset.canAdd);
    const canEdit = isAllowed(page.dataset.canEdit);
    const canDelete = isAllowed(page.dataset.canDelete);

    const state = {
        pageNumber: 1,
        pageSize: 10,
        totalRecords: 0,
        totalPages: 1,
        tasks: [],
        currentTask: null,
        statusOptions: [],
        isSaving: false
    };

    /* =====================================================
       2. DOM HELPERS
    ===================================================== */

    const $ = function (id) {
        return document.getElementById(id);
    };

    function setText(id, value) {
        const element = $(id);

        if (!element) {
            return;
        }

        element.textContent =
            value === null ||
            value === undefined ||
            value === ""
                ? "-"
                : String(value);
    }

    function setHidden(element, hidden) {
        if (!element) {
            return;
        }

        element.hidden = hidden;
        element.style.display = hidden ? "none" : "";
    }

    function clearElement(element) {
        if (element) {
            element.innerHTML = "";
        }
    }

    function createElement(tag, className, text) {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined && text !== null) {
            element.textContent = String(text);
        }

        return element;
    }

    function getValue(row, keys, fallback) {
        fallback = fallback === undefined ? "" : fallback;

        if (!row) {
            return fallback;
        }

        for (let i = 0; i < keys.length; i++) {
            const key = keys[i];

            if (
                Object.prototype.hasOwnProperty.call(row, key) &&
                row[key] !== null &&
                row[key] !== undefined &&
                row[key] !== ""
            ) {
                return row[key];
            }
        }

        return fallback;
    }

    function isAllowed(value) {
        return (
            value === 1 ||
            value === "1" ||
            value === true
        );
    }

    function normalizeRows(value) {
        if (Array.isArray(value)) {
            return value;
        }

        if (value && typeof value === "object") {
            return [value];
        }

        return [];
    }

    /* =====================================================
       3. DATE FORMATTING
       Preserve MySQL DATETIME without timezone conversion
    ===================================================== */

    function formatDate(value) {
        if (!value) {
            return "-";
        }

        const match = String(value).match(
            /^(\d{4})-(\d{2})-(\d{2})/
        );

        if (!match) {
            return String(value);
        }

        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);

        const monthNames = [
            "Jan", "Feb", "Mar", "Apr",
            "May", "Jun", "Jul", "Aug",
            "Sep", "Oct", "Nov", "Dec"
        ];

        if (
            month < 1 ||
            month > 12 ||
            day < 1 ||
            day > 31
        ) {
            return String(value);
        }

        return (
            String(day).padStart(2, "0") + " " +
            monthNames[month - 1] + " " +
            year
        );
    }

    function formatDateTime(value) {
        if (!value) {
            return "-";
        }

        const match = String(value).match(
            /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/
        );

        if (!match) {
            return String(value);
        }

        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);
        const hours = Number(match[4]);
        const minutes = Number(match[5]);

        const monthNames = [
            "Jan", "Feb", "Mar", "Apr",
            "May", "Jun", "Jul", "Aug",
            "Sep", "Oct", "Nov", "Dec"
        ];

        if (
            month < 1 ||
            month > 12 ||
            day < 1 ||
            day > 31 ||
            hours < 0 ||
            hours > 23 ||
            minutes < 0 ||
            minutes > 59
        ) {
            return String(value);
        }

        const period = hours >= 12 ? "pm" : "am";
        const displayHours = hours % 12 || 12;

        return (
            String(day).padStart(2, "0") + " " +
            monthNames[month - 1] + " " +
            year + ", " +
            String(displayHours).padStart(2, "0") + ":" +
            String(minutes).padStart(2, "0") + " " +
            period
        );
    }

    /* =====================================================
       4. API HELPER
    ===================================================== */

    async function apiRequest(url, options) {
        options = options || {};

        const fetchOptions = {
            credentials: "same-origin",
            ...options,
            headers: {
                ...(options.headers || {})
            }
        };

        if (options.body) {
            fetchOptions.headers["Content-Type"] =
                "application/json";
        }

        const response = await fetch(url, fetchOptions);

        let result;

        try {
            result = await response.json();
        } catch (error) {
            throw new Error(
                "Invalid response received from the server."
            );
        }

        if (!response.ok || !result || result.success !== true) {
            throw new Error(
                result && result.message
                    ? result.message
                    : "Unable to process your request."
            );
        }

        return result.data !== undefined
            ? result.data
            : result;
    }

    /* =====================================================
       5. MESSAGE HANDLING
    ===================================================== */

    function showLoading(show) {
        setHidden($("tuLoading"), !show);
    }

    function showError(message) {
        const error = $("tuError");

        if (!error) {
            return;
        }

        error.textContent = message;
        setHidden(error, false);
    }

    function hideError() {
        const error = $("tuError");

        if (!error) {
            return;
        }

        error.textContent = "";
        setHidden(error, true);
    }

    function showEmpty(show) {
        setHidden($("tuEmpty"), !show);
    }

    function showUpdateMessage(message, type) {
        type = type || "error";

        const element = $("tuUpdateMessage");

        if (!element) {
            return;
        }

        element.textContent = message;

        element.className =
            "tu-form-message " +
            (type === "success" ? "success" : "error");

        setHidden(element, false);
    }

    function clearUpdateMessage() {
        const element = $("tuUpdateMessage");

        if (!element) {
            return;
        }

        element.textContent = "";
        element.className = "tu-form-message";
        setHidden(element, true);
    }

    /* =====================================================
       6. SELECT OPTION HELPERS
    ===================================================== */

    function populateSelect(
        elementId,
        rows,
        valueKeys,
        textKeys,
        defaultText
    ) {
        const select = $(elementId);

        if (!select) {
            return;
        }

        const previousValue = select.value;

        clearElement(select);

        const defaultOption = document.createElement("option");

        defaultOption.value = "";
        defaultOption.textContent = defaultText;

        select.appendChild(defaultOption);

        normalizeRows(rows).forEach(function (row) {
            const value = getValue(row, valueKeys);
            const text = getValue(row, textKeys);

            if (value === "" || text === "") {
                return;
            }

            const option = document.createElement("option");

            option.value = String(value);
            option.textContent = String(text);

            select.appendChild(option);
        });

        if (
            previousValue &&
            Array.from(select.options).some(function (option) {
                return option.value === previousValue;
            })
        ) {
            select.value = previousValue;
        }
    }

    /* =====================================================
       7. LOAD MASTER DATA
    ===================================================== */

    async function loadMasters() {
        const masters = await apiRequest(API.masters);

        populateSelect(
            "tuCategory",
            masters.categories,
            ["category_id"],
            ["category_name"],
            "All Categories"
        );

        populateSelect(
            "tuPriority",
            masters.priorities,
            ["priority_id"],
            ["priority_name"],
            "All Priorities"
        );

        populateSelect(
            "tuState",
            masters.states,
            ["state_id"],
            ["state_name"],
            "All States"
        );

        populateSelect(
            "tuStatus",
            masters.statuses,
            ["status_id"],
            ["status_name"],
            "All Statuses"
        );

        populateSelect(
            "tuSource",
            masters.sources,
            ["source_id"],
            ["source_name"],
            "All Sources"
        );

        populateSelect(
            "tuVendor",
            masters.vendors,
            ["vendor_id"],
            ["vendor_name"],
            "All Vendors"
        );

        populateSelect(
            "tuCreatedBy",
            masters.users,
            ["user_id"],
            ["full_name", "username"],
            "All Users"
        );

        /*
         * Retain the existing ADMIN-specific SPOC filter.
         * This does not control page edit permission.
         */
        if (isAdmin) {
            populateSelect(
                "tuSpoc",
                masters.spocs,
                ["spoc_id"],
                ["spoc_name"],
                "All SPOCs"
            );
        }
    }

    /* =====================================================
       8. FILTER COLLECTION
    ===================================================== */

    function getFilters() {
        const filters = {
            search: $("tuSearch")
                ? $("tuSearch").value.trim()
                : "",

            category_id: $("tuCategory")
                ? $("tuCategory").value
                : "",

            priority_id: $("tuPriority")
                ? $("tuPriority").value
                : "",

            state_id: $("tuState")
                ? $("tuState").value
                : "",

            status_id: $("tuStatus")
                ? $("tuStatus").value
                : "",

            source_id: $("tuSource")
                ? $("tuSource").value
                : "",

            vendor_id: $("tuVendor")
                ? $("tuVendor").value
                : "",

            created_by: $("tuCreatedBy")
                ? $("tuCreatedBy").value
                : "",

            created_date_from: $("tuCreatedFrom")
                ? $("tuCreatedFrom").value
                : "",

            created_date_to: $("tuCreatedTo")
                ? $("tuCreatedTo").value
                : "",

            start_date_from: $("tuStartFrom")
                ? $("tuStartFrom").value
                : "",

            start_date_to: $("tuStartTo")
                ? $("tuStartTo").value
                : "",

            target_date_from: $("tuTargetFrom")
                ? $("tuTargetFrom").value
                : "",

            target_date_to: $("tuTargetTo")
                ? $("tuTargetTo").value
                : "",

            page_number: state.pageNumber,
            page_size: state.pageSize
        };

        if (isAdmin && $("tuSpoc")) {
            filters.spoc_filter = $("tuSpoc").value || "";
        }

        return filters;
    }

    function validateDateFilters() {
        const datePairs = [
            ["tuCreatedFrom", "tuCreatedTo", "Created"],
            ["tuStartFrom", "tuStartTo", "Start"],
            ["tuTargetFrom", "tuTargetTo", "Target"]
        ];

        for (let i = 0; i < datePairs.length; i++) {
            const pair = datePairs[i];

            const fromElement = $(pair[0]);
            const toElement = $(pair[1]);

            const from = fromElement ? fromElement.value : "";
            const to = toElement ? toElement.value : "";

            if (from && to && from > to) {
                showError(
                    pair[2] +
                    " Date From cannot be later than Date To."
                );

                return false;
            }
        }

        return true;
    }

    /* =====================================================
       9. LOAD TASK GRID
    ===================================================== */

    async function loadTaskList() {
        if (!canView) {
            showError(
                "You do not have permission to view Task Updates."
            );
            return;
        }

        if (!validateDateFilters()) {
            return;
        }

        hideError();
        showEmpty(false);
        showLoading(true);

        setHidden($("tuTableWrapper"), true);

        try {
            const filters = getFilters();
            const params = new URLSearchParams();

            Object.keys(filters).forEach(function (key) {
                const value = filters[key];

                if (
                    value !== null &&
                    value !== undefined &&
                    value !== ""
                ) {
                    params.append(key, value);
                }
            });

            const result = await apiRequest(
                API.list + "?" + params.toString()
            );

            state.tasks = Array.isArray(result.tasks)
                ? result.tasks
                : [];

            state.totalRecords = Number(
                result.total_records || 0
            );

            state.pageNumber = Number(
                result.page_number || state.pageNumber
            );

            state.pageSize = Number(
                result.page_size || state.pageSize
            );

            state.totalPages = Math.max(
                Number(result.total_pages || 1),
                1
            );

            renderTaskGrid();

        } catch (error) {
            state.tasks = [];
            state.totalRecords = 0;
            state.totalPages = 1;

            renderTaskGrid();
            showError(error.message);

        } finally {
            showLoading(false);
        }
    }

    /* =====================================================
       10. STATUS BADGE
    ===================================================== */

    function createStatusBadge(statusName) {
        const badge = createElement(
            "span",
            "tu-status-badge",
            statusName || "Unknown"
        );

        const normalized = String(statusName || "")
            .toLowerCase()
            .replace(/\s+/g, "-");

        if (normalized) {
            badge.classList.add("status-" + normalized);
        }

        return badge;
    }

    /* =====================================================
       11. TASK GRID RENDERING
    ===================================================== */

    function renderTaskGrid() {
        const tbody = $("tuTableBody");

        if (!tbody) {
            return;
        }

        clearElement(tbody);

        setText(
            "tuTotalRecords",
            state.totalRecords + " Records"
        );

        const startRecord = state.totalRecords === 0
            ? 0
            : ((state.pageNumber - 1) * state.pageSize) + 1;

        const endRecord = Math.min(
            state.pageNumber * state.pageSize,
            state.totalRecords
        );

        setText(
            "tuRecordInfo",
            "Showing " + startRecord +
            " - " + endRecord +
            " of " + state.totalRecords + " records"
        );

        setText(
            "tuPageInfo",
            "Page " + state.pageNumber +
            " of " + state.totalPages
        );

        if ($("tuPreviousPage")) {
            $("tuPreviousPage").disabled =
                state.pageNumber <= 1;
        }

        if ($("tuNextPage")) {
            $("tuNextPage").disabled =
                state.pageNumber >= state.totalPages;
        }

        if ($("tuPageSize")) {
            $("tuPageSize").value = String(state.pageSize);
        }

        if (state.tasks.length === 0) {
            setHidden($("tuTableWrapper"), true);
            showEmpty(true);
            return;
        }

        showEmpty(false);
        setHidden($("tuTableWrapper"), false);

        state.tasks.forEach(function (task, index) {
            const row = document.createElement("tr");

            const cells = [
                startRecord + index,
                getValue(task, ["task_code"]),
                getValue(task, ["title", "task_title"]),
                getValue(task, ["category_name"]),
                getValue(task, ["priority_name"]),
                getValue(task, ["state_name"]),
                getValue(task, ["source_name"]),
                getValue(task, ["vendor_name"]),
                getValue(task, ["assigned_spocs"]),
                getValue(task, ["created_by_name"]),
                formatDateTime(getValue(task, ["created_at"])),
                formatDate(getValue(task, ["start_date"])),
                formatDate(getValue(task, ["target_date"]))
            ];

            cells.forEach(function (value, cellIndex) {
                const cell = document.createElement("td");

                if (cellIndex === 2) {
                    cell.appendChild(
                        createElement(
                            "span",
                            "tu-task-title",
                            value || "-"
                        )
                    );
                } else {
                    cell.textContent =
                        value === null ||
                        value === undefined ||
                        value === ""
                            ? "-"
                            : String(value);
                }

                row.appendChild(cell);
            });

            /* Current status */
            const statusCell = document.createElement("td");

            statusCell.appendChild(
                createStatusBadge(
                    getValue(task, ["status_name"], "Unknown")
                )
            );

            row.appendChild(statusCell);

            /* Last updated */
            const updatedCell = document.createElement("td");

            updatedCell.textContent = formatDateTime(
                getValue(task, [
                    "last_updated_at",
                    "updated_at"
                ])
            );

            row.appendChild(updatedCell);

            /* Actions */
            const actionCell = document.createElement("td");

            actionCell.className = "tu-actions-cell";

            /* View button */
            if (canView) {
                const detailsButton = createElement(
                    "button",
                    "tu-action-button",
                    "View"
                );

                detailsButton.type = "button";
                detailsButton.dataset.action = "details";
                detailsButton.dataset.taskId = task.task_id;

                actionCell.appendChild(detailsButton);
            }

            /*
             * Update button visibility comes from can_edit.
             * No ADMIN/SPOC role check here.
             */
            if (canEdit) {
                const updateButton = createElement(
                    "button",
                    "tu-action-button tu-update-action",
                    "Update"
                );

                updateButton.type = "button";
                updateButton.dataset.action = "update";
                updateButton.dataset.taskId = task.task_id;
                updateButton.title = "Update task status";

                actionCell.appendChild(updateButton);
            }

            row.appendChild(actionCell);

            tbody.appendChild(row);
        });
    }

    /* =====================================================
       12. MODAL HANDLING
    ===================================================== */

    function openModal(elementId) {
        const modal = $(elementId);

        if (!modal) {
            return;
        }

        setHidden(modal, false);
        document.body.classList.add("tu-modal-open");
    }

    function closeModal(elementId) {
        const modal = $(elementId);

        if (!modal) {
            return;
        }

        setHidden(modal, true);

        const anotherOpen = [
            $("tuDetailsModal"),
            $("tuUpdateModal")
        ].some(function (item) {
            return item && !item.hidden;
        });

        if (!anotherOpen) {
            document.body.classList.remove("tu-modal-open");
        }
    }

    /* =====================================================
       13. HISTORY RENDERING
    ===================================================== */

    function renderHistoryCards(
        elementId,
        rows,
        fields,
        emptyMessage
    ) {
        const container = $(elementId);

        if (!container) {
            return;
        }

        clearElement(container);

        if (!Array.isArray(rows) || rows.length === 0) {
            container.textContent = emptyMessage;
            return;
        }

        rows.forEach(function (row) {
            const card = createElement(
                "div",
                "tu-history-card"
            );

            fields.forEach(function (field) {
                const value = getValue(
                    row,
                    field.keys,
                    "-"
                );

                const line = createElement(
                    "div",
                    "tu-history-line"
                );

                const label = createElement(
                    "span",
                    "tu-history-label",
                    field.label
                );

                const displayValue = field.format
                    ? field.format(value)
                    : value;

                const content = createElement(
                    "strong",
                    "tu-history-value",
                    displayValue
                );

                line.appendChild(label);
                line.appendChild(content);

                card.appendChild(line);
            });

            container.appendChild(card);
        });
    }

    /* =====================================================
       14. TASK DETAILS
    ===================================================== */

    async function getTaskDetailsData(taskId) {
        const data = await apiRequest(
            API.details + encodeURIComponent(taskId)
        );

        const taskRows = normalizeRows(data.task);
        const task = taskRows.length ? taskRows[0] : null;

        if (!task || !task.task_id) {
            throw new Error(
                "Task details could not be found."
            );
        }

        return {
            task: task,
            assigned_spocs: normalizeRows(data.assigned_spocs),
            daily_updates: normalizeRows(data.daily_updates),
            task_status_history: normalizeRows(data.task_status_history),
            assignment_status_history: normalizeRows(data.assignment_status_history),
            status_options: normalizeRows(data.status_options)
        };
    }

    async function openTaskDetails(taskId) {
        if (!canView) {
            showError(
                "You do not have permission to view Task Updates."
            );
            return;
        }

        hideError();

        try {
            const data = await getTaskDetailsData(taskId);

            state.currentTask = data.task;
            state.statusOptions = data.status_options;

            renderTaskDetails(data.task, data);

            openModal("tuDetailsModal");

        } catch (error) {
            showError(error.message);
        }
    }

    /* =====================================================
       15. RENDER TASK DETAILS
    ===================================================== */

    function renderTaskDetails(task, data) {
        setText(
            "tuDetailsTitle",
            task.task_code || "Task Details"
        );

        setText("tuDetailsStatus", task.status_name);

        setText("tuDetailCode", task.task_code);
        setText("tuDetailTitle", task.title);
        setText("tuDetailCategory", task.category_name);
        setText("tuDetailPriority", task.priority_name);
        setText("tuDetailState", task.state_name);
        setText("tuDetailSource", task.source_name);
        setText("tuDetailVendor", task.vendor_name);
        setText("tuDetailCreatedBy", task.created_by_name);

        setText(
            "tuDetailCreatedDate",
            formatDateTime(task.created_at)
        );

        setText(
            "tuDetailStartDate",
            formatDate(task.start_date)
        );

        setText(
            "tuDetailTargetDate",
            formatDate(task.target_date)
        );

        setText(
            "tuDetailLastUpdated",
            formatDateTime(
                getValue(task, ["updated_at", "last_updated_at"])
            )
        );

        setText("tuDetailDescription", task.description);
        setText("tuDetailSourceContent", task.source_content);
        setText("tuDetailInitialRemarks", task.initial_remarks);

        renderAssignedSpocs(data.assigned_spocs);

        /* Daily updates */
        renderHistoryCards(
            "tuDailyUpdates",
            data.daily_updates,
            [
                {
                    label: "Updated By",
                    keys: ["updated_by_name"]
                },
                {
                    label: "SPOC",
                    keys: ["spoc_name"]
                },
                {
                    label: "Update Date",
                    keys: ["update_datetime", "created_at"],
                    format: formatDateTime
                },
                {
                    label: "Status",
                    keys: ["status_name"]
                },
                {
                    label: "Progress",
                    keys: ["progress_percent"],
                    format: function (value) {
                        return value === "-" ? "-" : value + "%";
                    }
                },
                {
                    label: "Work Completed",
                    keys: ["work_completed"]
                },
                {
                    label: "Pending Activities",
                    keys: ["pending_activities"]
                },
                {
                    label: "Next Action",
                    keys: ["next_action"]
                },
                {
                    label: "Expected Completion",
                    keys: ["expected_completion_date"],
                    format: formatDate
                },
                {
                    label: "Remarks",
                    keys: ["remarks"]
                }
            ],
            "No daily updates available."
        );

        /* Task status history */
        renderHistoryCards(
            "tuTaskStatusHistory",
            data.task_status_history,
            [
                {
                    label: "Old Status",
                    keys: ["old_status_name"]
                },
                {
                    label: "New Status",
                    keys: ["new_status_name"]
                },
                {
                    label: "Updated By",
                    keys: ["updated_by_name"]
                },
                {
                    label: "Updated Date",
                    keys: ["created_at", "updated_at"],
                    format: formatDateTime
                },
                {
                    label: "Remarks",
                    keys: ["remarks"]
                }
            ],
            "No task status history available."
        );

        /* Assignment status history */
        renderHistoryCards(
            "tuAssignmentHistory",
            data.assignment_status_history,
            [
                {
                    label: "SPOC",
                    keys: ["spoc_name"]
                },
                {
                    label: "Old Status",
                    keys: ["old_status_name"]
                },
                {
                    label: "New Status",
                    keys: ["new_status_name"]
                },
                {
                    label: "Updated By",
                    keys: ["updated_by_name"]
                },
                {
                    label: "Updated Date",
                    keys: ["created_at"],
                    format: formatDateTime
                },
                {
                    label: "Progress",
                    keys: ["progress_percentage"],
                    format: function (value) {
                        return value === "-" ? "-" : value + "%";
                    }
                },
                {
                    label: "Remarks",
                    keys: ["remarks"]
                }
            ],
            "No assignment history available."
        );
    }

    /* =====================================================
       16. ASSIGNED SPOCS
    ===================================================== */

    function renderAssignedSpocs(rows) {
        const container = $("tuDetailSpocs");

        if (!container) {
            return;
        }

        clearElement(container);

        if (!Array.isArray(rows) || rows.length === 0) {
            container.textContent = "No assigned SPOCs found.";
            return;
        }

        rows.forEach(function (spoc) {
            const card = createElement(
                "div",
                "tu-spoc-card"
            );

            const name = createElement(
                "strong",
                "tu-spoc-name",
                spoc.spoc_name || "-"
            );

            const status = createElement(
                "span",
                "tu-spoc-status",
                spoc.status_name || "-"
            );

            const assignedDate = createElement(
                "span",
                "tu-spoc-date",
                "Assigned: " + formatDateTime(spoc.assigned_at)
            );

            const progress = createElement(
                "span",
                "tu-spoc-progress",
                "Progress: " +
                (
                    spoc.progress_percentage !== null &&
                    spoc.progress_percentage !== undefined
                        ? spoc.progress_percentage
                        : 0
                ) + "%"
            );

            card.appendChild(name);
            card.appendChild(status);
            card.appendChild(assignedDate);
            card.appendChild(progress);

            container.appendChild(card);
        });
    }

    /* =====================================================
       17. OPEN UPDATE MODAL
       Controlled by can_edit page permission
    ===================================================== */

    async function openUpdateModal(taskId) {
        hideError();
        clearUpdateMessage();

        if (!canEdit) {
            showError(
                "You do not have permission to update Task Updates."
            );
            return;
        }

        try {
            const data = await getTaskDetailsData(taskId);

            const options = data.status_options;

            const updateOptions = options.filter(function (option) {
                return isAllowed(option.can_update);
            });

            if (updateOptions.length === 0) {
                throw new Error(
                    "You do not have permission to update this task."
                );
            }

            state.currentTask = data.task;
            state.statusOptions = options;

            if ($("tuUpdateTaskId")) {
                $("tuUpdateTaskId").value = data.task.task_id;
            }

            setText("tuUpdateTaskCode", data.task.task_code);
            setText("tuUpdateTaskName", data.task.title);
            setText("tuUpdateCurrentStatus", data.task.status_name);

            populateSelect(
                "tuUpdateStatus",
                updateOptions,
                ["status_id"],
                ["status_name"],
                "Select Status"
            );

            if ($("tuUpdateRemarks")) {
                $("tuUpdateRemarks").value = "";
            }

            if ($("tuSaveUpdate")) {
                $("tuSaveUpdate").disabled = false;
                $("tuSaveUpdate").textContent = "Save Update";
            }

            openModal("tuUpdateModal");

        } catch (error) {
            showError(error.message);
        }
    }

    /* =====================================================
       18. SAVE TASK UPDATE
       Controlled by can_edit page permission
    ===================================================== */

    async function saveTaskUpdate(event) {
        event.preventDefault();

        if (!canEdit) {
            showUpdateMessage(
                "You do not have permission to update Task Updates."
            );
            return;
        }

        if (state.isSaving) {
            return;
        }

        clearUpdateMessage();

        const taskId = Number(
            $("tuUpdateTaskId")
                ? $("tuUpdateTaskId").value
                : 0
        );

        const statusId = Number(
            $("tuUpdateStatus")
                ? $("tuUpdateStatus").value
                : 0
        );

        const remarks = $("tuUpdateRemarks")
            ? $("tuUpdateRemarks").value.trim()
            : "";

        if (!taskId) {
            showUpdateMessage("Invalid task ID.");
            return;
        }

        if (!statusId) {
            showUpdateMessage("Please select a status.");
            return;
        }

        const selectedOption = state.statusOptions.find(
            function (option) {
                return Number(option.status_id) === statusId;
            }
        );

        if (
            !selectedOption ||
            !isAllowed(selectedOption.can_update)
        ) {
            showUpdateMessage(
                "You do not have permission to select this status."
            );
            return;
        }

        const saveButton = $("tuSaveUpdate");

        if (!saveButton) {
            showUpdateMessage("Save button was not found.");
            return;
        }

        state.isSaving = true;

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {
            const result = await apiRequest(API.save, {
                method: "POST",
                body: JSON.stringify({
                    task_id: taskId,
                    status_id: statusId,
                    remarks: remarks
                })
            });

            showUpdateMessage(
                result && result.message
                    ? result.message
                    : "Task update saved successfully.",
                "success"
            );

            await loadTaskList();

            window.setTimeout(function () {
                closeModal("tuUpdateModal");
                clearUpdateMessage();
            }, 700);

        } catch (error) {
            showUpdateMessage(error.message);

        } finally {
            state.isSaving = false;

            saveButton.disabled = false;
            saveButton.textContent = "Save Update";
        }
    }

    /* =====================================================
       19. RESET FILTERS
    ===================================================== */

    function resetFilters() {
        const filterIds = [
            "tuSearch",
            "tuCategory",
            "tuPriority",
            "tuState",
            "tuStatus",
            "tuSource",
            "tuVendor",
            "tuCreatedBy",
            "tuSpoc",
            "tuCreatedFrom",
            "tuCreatedTo",
            "tuStartFrom",
            "tuStartTo",
            "tuTargetFrom",
            "tuTargetTo"
        ];

        filterIds.forEach(function (id) {
            const element = $(id);

            if (element) {
                element.value = "";
            }
        });

        state.pageNumber = 1;

        loadTaskList();
    }

    /* =====================================================
       20. FILTER EVENT LISTENERS
    ===================================================== */

    if ($("tuSearchButton")) {
        $("tuSearchButton").addEventListener(
            "click",
            function () {
                state.pageNumber = 1;
                loadTaskList();
            }
        );
    }

    if ($("tuSearch")) {
        $("tuSearch").addEventListener(
            "keydown",
            function (event) {
                if (event.key === "Enter") {
                    event.preventDefault();
                    state.pageNumber = 1;
                    loadTaskList();
                }
            }
        );
    }

    if ($("tuResetButton")) {
        $("tuResetButton").addEventListener(
            "click",
            resetFilters
        );
    }

    if ($("tuRefreshButton")) {
        $("tuRefreshButton").addEventListener(
            "click",
            function () {
                loadTaskList();
            }
        );
    }

    if ($("tuPageSize")) {
        $("tuPageSize").addEventListener(
            "change",
            function () {
                state.pageSize = Number(this.value) || 10;
                state.pageNumber = 1;

                loadTaskList();
            }
        );
    }

    /*
     * Filter dropdown/date changes:
     * reload the grid from page 1.
     */
    [
        "tuCategory",
        "tuPriority",
        "tuState",
        "tuStatus",
        "tuSource",
        "tuVendor",
        "tuCreatedBy",
        "tuSpoc",
        "tuCreatedFrom",
        "tuCreatedTo",
        "tuStartFrom",
        "tuStartTo",
        "tuTargetFrom",
        "tuTargetTo"
    ].forEach(function (id) {
        const element = $(id);

        if (element) {
            element.addEventListener("change", function () {
                state.pageNumber = 1;
                loadTaskList();
            });
        }
    });

    /* =====================================================
       21. PAGINATION EVENTS
    ===================================================== */

    if ($("tuPreviousPage")) {
        $("tuPreviousPage").addEventListener(
            "click",
            function () {
                if (state.pageNumber > 1) {
                    state.pageNumber--;
                    loadTaskList();
                }
            }
        );
    }

    if ($("tuNextPage")) {
        $("tuNextPage").addEventListener(
            "click",
            function () {
                if (state.pageNumber < state.totalPages) {
                    state.pageNumber++;
                    loadTaskList();
                }
            }
        );
    }

    /* =====================================================
       22. GRID ACTION EVENTS
    ===================================================== */

    if ($("tuTableBody")) {
        $("tuTableBody").addEventListener(
            "click",
            function (event) {
                const target = event.target;

                if (!target || !target.closest) {
                    return;
                }

                const button = target.closest(
                    "button[data-action]"
                );

                if (!button) {
                    return;
                }

                const taskId = Number(button.dataset.taskId);

                if (!taskId) {
                    return;
                }

                const action = button.dataset.action;

                if (action === "details") {
                    if (!canView) {
                        showError(
                            "You do not have permission to view Task Updates."
                        );
                        return;
                    }

                    openTaskDetails(taskId);
                }

                if (action === "update") {
                    if (!canEdit) {
                        showError(
                            "You do not have permission to update Task Updates."
                        );
                        return;
                    }

                    openUpdateModal(taskId);
                }
            }
        );
    }

    /* =====================================================
       23. DETAILS MODAL CLOSE EVENTS
    ===================================================== */

    if ($("tuCloseDetails")) {
        $("tuCloseDetails").addEventListener(
            "click",
            function () {
                closeModal("tuDetailsModal");
            }
        );
    }

    if ($("tuDetailsFooterClose")) {
        $("tuDetailsFooterClose").addEventListener(
            "click",
            function () {
                closeModal("tuDetailsModal");
            }
        );
    }

    /* =====================================================
       24. UPDATE MODAL CLOSE EVENTS
    ===================================================== */

    if ($("tuCloseUpdate")) {
        $("tuCloseUpdate").addEventListener(
            "click",
            function () {
                if (!state.isSaving) {
                    closeModal("tuUpdateModal");
                }
            }
        );
    }

    if ($("tuCancelUpdate")) {
        $("tuCancelUpdate").addEventListener(
            "click",
            function () {
                if (!state.isSaving) {
                    closeModal("tuUpdateModal");
                }
            }
        );
    }

    if ($("tuUpdateForm")) {
        $("tuUpdateForm").addEventListener(
            "submit",
            saveTaskUpdate
        );
    }

    /* =====================================================
       25. INITIALIZATION
    ===================================================== */

    async function initialize() {
        try {
            if (!canView) {
                throw new Error(
                    "You do not have permission to view Task Updates."
                );
            }

            if ($("tuPageSize")) {
                state.pageSize = Number(
                    $("tuPageSize").value
                ) || 10;
            }

            await loadMasters();
            await loadTaskList();

        } catch (error) {
            showLoading(false);
            showError(error.message);
        }
    }

    initialize();

});
