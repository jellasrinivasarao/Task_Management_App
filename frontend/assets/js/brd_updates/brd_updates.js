
/* ============================================================
   BRD UPDATES MODULE
   File: static/js/brd_updates/brd_updates.js
   ============================================================ */

(function () {
    "use strict";

    var page = document.getElementById("brduPage");

    if (!page) {
        return;
    }

    var API = {
        MASTERS: "/api/brd-updates/masters",
        LIST: "/api/brd-updates/list",
        HISTORY: "/api/brd-updates/history/",
        DETAILS: "/api/brd-updates/details/",
        FORM_DATA: "/api/brd-updates/brd/",
        SAVE: "/api/brd-updates/save",

        BRD_DETAILS: "/api/brd/details/",
        BRD_ASSIGNMENTS: "/api/brd/",
        BRD_DAILY_UPDATES: "/api/brd/",
        BRD_STATUS_HISTORY: "/api/brd/",
        ASSIGNMENT_HISTORY: "/api/brd/assignments/",

        UPDATE_DOCUMENTS: "/api/brd-updates/documents/"
    };

    var state = {
        page: 1,
        pageSize: 10,
        totalRecords: 0,
        records: [],
        recordMap: {},

        masters: {
            brdStatuses: [],
            componentStatuses: [],
            deliveryComponents: [],
            applicationTypes: [],
            timelinePhases: [],
            timelineStatuses: [],
            spocs: []
        },

        permissions: {
            canView: true,
            canAdd: false,
            canEdit: false,
            canDelete: false
        },

        currentBrd: null,
        currentDocuments: [],

        currentPopupBrdId: null,
        currentViewBrdId: null,
        currentUpdateBrdId: null,
        currentHistoryUpdateId: null,

        viewRequestId: 0,
        documentsRequestId: 0,
        updateRequestId: 0,
        historyRequestId: 0
    };

    /*
     * Stores newly selected files independently of the
     * browser file input. This allows cumulative browsing.
     */
    var selectedUpdateFiles = [];

    /* ========================================================
       1. COMMON HELPERS
       ======================================================== */

    function byId(id) {
        return document.getElementById(id);
    }

    function escapeHtml(value) {
        return String(value === null || value === undefined ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function getValue(object, keys, fallback) {
        var i;

        for (i = 0; i < keys.length; i++) {
            if (
                object &&
                object[keys[i]] !== undefined &&
                object[keys[i]] !== null &&
                object[keys[i]] !== ""
            ) {
                return object[keys[i]];
            }
        }

        return fallback === undefined ? "" : fallback;
    }

    function getArray(data, keys) {
        var i;

        if (Array.isArray(data)) {
            return data;
        }

        if (!data || typeof data !== "object") {
            return [];
        }

        for (i = 0; i < keys.length; i++) {
            if (Array.isArray(data[keys[i]])) {
                return data[keys[i]];
            }
        }

        return [];
    }

    function unwrapResponse(result) {
        var data = result;

        while (
            data &&
            !Array.isArray(data) &&
            typeof data === "object" &&
            data.data !== undefined &&
            data.data !== data
        ) {
            data = data.data;
        }

        if (
            data &&
            typeof data === "object" &&
            !Array.isArray(data) &&
            result &&
            result.message &&
            !data.message
        ) {
            data.message = result.message;
        }

        return data || {};
    }

    function apiRequest(url, options) {
        options = options || {};

        var config = {
            method: options.method || "GET",
            credentials: "same-origin",
            headers: {
                "Accept": "application/json"
            }
        };

        if (options.body !== undefined) {
            if (
                typeof FormData !== "undefined" &&
                options.body instanceof FormData
            ) {
                config.body = options.body;
            } else {
                config.headers["Content-Type"] = "application/json";
                config.body = JSON.stringify(options.body);
            }
        }

        return fetch(url, config).then(function (response) {
            return response.text().then(function (responseText) {
                var result = {};

                if (responseText) {
                    try {
                        result = JSON.parse(responseText);
                    } catch (error) {
                        throw new Error(
                            "The server returned an invalid response."
                        );
                    }
                }

                if (!response.ok || result.success === false) {
                    throw new Error(
                        result.message ||
                        result.error ||
                        "Request failed. HTTP " + response.status
                    );
                }

                return unwrapResponse(result);
            });
        });
    }

    /* ========================================================
       2. DATE FORMATTING
       ======================================================== */

    function padDatePart(value) {
        value = String(value);

        return value.length < 2
            ? "0" + value
            : value;
    }

    function formatDate(value) {
        if (!value) {
            return "-";
        }

        var date = String(value).trim();

        var mysqlMatch = date.match(
            /^(\d{4})-(\d{2})-(\d{2})/
        );

        if (mysqlMatch) {
            return mysqlMatch[1] + "-" +
                mysqlMatch[2] + "-" +
                mysqlMatch[3];
        }

        var parsedDate = new Date(date);

        if (isNaN(parsedDate.getTime())) {
            return "-";
        }

        return parsedDate.getUTCFullYear() + "-" +
            padDatePart(parsedDate.getUTCMonth() + 1) + "-" +
            padDatePart(parsedDate.getUTCDate());
    }

    function formatDateTime(value) {
        if (!value) {
            return "-";
        }

        var date = String(value).trim();

        if (/^\d{4}-\d{2}-\d{2}[ T]/.test(date)) {
            return date.replace("T", " ").substring(0, 19);
        }

        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return date + " 00:00:00";
        }

        var parsedDate = new Date(date);

        if (isNaN(parsedDate.getTime())) {
            return "-";
        }

        return parsedDate.getUTCFullYear() + "-" +
            padDatePart(parsedDate.getUTCMonth() + 1) + "-" +
            padDatePart(parsedDate.getUTCDate()) + " " +
            padDatePart(parsedDate.getUTCHours()) + ":" +
            padDatePart(parsedDate.getUTCMinutes()) + ":" +
            padDatePart(parsedDate.getUTCSeconds());
    }

    /* ========================================================
       3. MESSAGES AND MODALS
       ======================================================== */

    function showMessage(message, type) {
        var element = byId("brduSaveMessage");

        if (!element) {
            alert(message);
            return;
        }

        element.textContent = message;
        element.className = "brdu-save-message " + (type || "");
        element.hidden = false;
    }

    function clearMessage() {
        var element = byId("brduSaveMessage");

        if (element) {
            element.textContent = "";
            element.className = "brdu-save-message";
            element.hidden = true;
        }
    }

    function openModal(id) {
        var modal = byId(id);

        if (modal) {
            modal.hidden = false;
            document.body.classList.add("brdu-modal-open");
        }
    }

    function closeModal(id) {
        var modal = byId(id);

        if (modal) {
            modal.hidden = true;
        }

        if (!document.querySelector(
            ".brdu-modal-overlay:not([hidden])"
        )) {
            document.body.classList.remove("brdu-modal-open");
        }
    }

    function bindClick(id, callback) {
        var element = byId(id);

        if (element) {
            element.addEventListener("click", callback);
        }
    }

    function bindChange(id, callback) {
        var element = byId(id);

        if (element) {
            element.addEventListener("change", callback);
        }
    }

    function optionHtml(items, selectedValue, placeholder, valueKey, textKey) {
        var html = '<option value="">' +
            escapeHtml(placeholder) +
            '</option>';

        items.forEach(function (item) {
            var value = getValue(item, [valueKey, "id"]);

            var text = getValue(
                item,
                [textKey, "name", "status_name"]
            );

            var selected = String(value) === String(selectedValue)
                ? " selected"
                : "";

            html += '<option value="' +
                escapeHtml(value) + '"' +
                selected + '>' +
                escapeHtml(text) +
                '</option>';
        });

        return html;
    }

    function setTableMessage(body, colspan, message, className) {
        if (!body) {
            return;
        }

        body.innerHTML =
            '<tr><td colspan="' + colspan +
            '" class="' + (className || "brdu-table-message") +
            '">' + escapeHtml(message) +
            '</td></tr>';
    }

    function setContainerMessage(container, message) {
        if (container) {
            container.textContent = message;
            container.className = "brdu-view-empty";
        }
    }

    function statusClass(status) {
        var value = String(status || "").toLowerCase();

        if (
            value.indexOf("complete") !== -1 ||
            value.indexOf("closed") !== -1 ||
            value.indexOf("deployed") !== -1
        ) {
            return "brdu-status-completed";
        }

        if (value.indexOf("hold") !== -1) {
            return "brdu-status-hold";
        }

        if (
            value.indexOf("block") !== -1 ||
            value.indexOf("cancel") !== -1
        ) {
            return "brdu-status-blocked";
        }

        if (
            value.indexOf("progress") !== -1 ||
            value.indexOf("analysis") !== -1 ||
            value.indexOf("testing") !== -1 ||
            value.indexOf("uat") !== -1
        ) {
            return "brdu-status-progress";
        }

        return "";
    }

    function viewStatusClass(status) {
        var value = String(status || "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");

        return "brdu-view-status " + value;
    }

    function viewStatusBadge(status) {
        return '<span class="' +
            viewStatusClass(status) + '">' +
            escapeHtml(status || "-") +
            "</span>";
    }

    function hasPermission(permissionName) {
        var value = state.permissions[permissionName];

        return value === true ||
            value === 1 ||
            value === "1";
    }

    function getRecordBrdName(record) {
        return getValue(
            record,
            ["brd_title", "title", "brd_name", "name"],
            "-"
        );
    }

    function getDocumentName(doc) {
        return getValue(
            doc,
            ["document_name", "file_name", "original_file_name"],
            "Document"
        );
    }

    function getDocumentId(doc) {
        return getValue(
            doc,
            ["document_id", "brd_document_id", "id"]
        );
    }

    function getDocumentArray(data) {
        return getArray(
            data,
            ["documents", "brd_documents", "records", "items", "files"]
        );
    }

    /* ========================================================
       4. MASTER DATA
       ======================================================== */

    function loadMasters() {
        return apiRequest(API.MASTERS).then(function (data) {
            state.masters.brdStatuses = getArray(
                data,
                ["brd_statuses", "statuses"]
            );

            state.masters.componentStatuses = getArray(
                data,
                ["component_statuses"]
            );

            state.masters.deliveryComponents = getArray(
                data,
                ["delivery_components"]
            );

            state.masters.applicationTypes = getArray(
                data,
                ["application_types"]
            );

            state.masters.timelinePhases = getArray(
                data,
                ["timeline_phases"]
            );

            state.masters.timelineStatuses = getArray(
                data,
                ["timeline_statuses"]
            );

            state.masters.spocs = getArray(
                data,
                ["spocs"]
            );

            if (data.permissions) {
                state.permissions = data.permissions;
            }

            loadFilterOptions();
        });
    }

    function loadFilterOptions() {
        var statusFilter = byId("filterStatus");
        var spocFilter = byId("filterSpoc");

        if (statusFilter) {
            statusFilter.innerHTML = optionHtml(
                state.masters.brdStatuses,
                "",
                "All Statuses",
                "status_id",
                "status_name"
            );
        }

        if (spocFilter) {
            spocFilter.innerHTML = optionHtml(
                state.masters.spocs,
                "",
                "All SPOCs",
                "spoc_id",
                "spoc_name"
            );
        }
    }

    /* ========================================================
       5. BRD LIST
       ======================================================== */

    function getFilters() {
        return {
            search: byId("filterSearch")
                ? byId("filterSearch").value.trim()
                : "",

            status_id: byId("filterStatus")
                ? byId("filterStatus").value
                : "",

            spoc_id: byId("filterSpoc")
                ? byId("filterSpoc").value
                : "",

            from_date: byId("filterFromDate")
                ? byId("filterFromDate").value
                : "",

            to_date: byId("filterToDate")
                ? byId("filterToDate").value
                : "",

            page: state.page,
            page_size: state.pageSize
        };
    }

    function loadBrdList() {
        var body = byId("brduListBody");

        setTableMessage(body, 9, "Loading BRD records...");

        return apiRequest(API.LIST, {
            method: "POST",
            body: getFilters()
        }).then(function (data) {
            state.records = getArray(
                data,
                ["records", "items", "brds", "brd_records"]
            );

            state.totalRecords = Number(
                getValue(
                    data,
                    ["total_records", "total", "total_count"],
                    state.records.length
                )
            );

            if (data.permissions) {
                state.permissions = data.permissions;
            }

            state.recordMap = {};

            state.records.forEach(function (record) {
                var id = getValue(record, ["brd_id", "id"]);

                if (id !== "") {
                    state.recordMap[String(id)] = record;
                }
            });

            renderBrdList();
            renderPagination();

        }).catch(function (error) {
            setTableMessage(body, 9, error.message);
            state.records = [];
            state.totalRecords = 0;
            renderPagination();
        });
    }

    function renderBrdList() {
        var body = byId("brduListBody");

        if (!body) {
            return;
        }

        if (!state.records.length) {
            setTableMessage(body, 9, "No BRD records found.");
            return;
        }

        var html = "";
        var start = (state.page - 1) * state.pageSize;

        state.records.forEach(function (record, index) {
            var brdId = getValue(record, ["brd_id", "id"]);
            var brdCode = getValue(record, ["brd_code"], "-");
            var brdName = getRecordBrdName(record);

            var spocName = getValue(
                record,
                ["assigned_spoc", "spoc_name", "assigned_spoc_name"],
                "-"
            );

            var stateName = getValue(record, ["state_name"], "-");
            var projectName = getValue(record, ["project_name"], "-");

            var statusName = getValue(
                record,
                ["status_name", "brd_status_name"],
                "-"
            );

            var lastUpdate = getValue(
                record,
                ["last_update", "update_datetime", "last_update_datetime"],
                ""
            );

            html += "<tr>";
            html += "<td>" + (start + index + 1) + "</td>";
            html += '<td><strong>' + escapeHtml(brdCode) + "</strong></td>";
            html += "<td>" + escapeHtml(brdName) + "</td>";
            html += "<td>" + escapeHtml(spocName) + "</td>";
            html += "<td>" + escapeHtml(stateName) + "</td>";
            html += "<td>" + escapeHtml(projectName) + "</td>";

            html += '<td><span class="brdu-status ' +
                statusClass(statusName) + '">' +
                escapeHtml(statusName) +
                "</span></td>";

            html += "<td>" + escapeHtml(formatDate(lastUpdate)) + "</td>";
            html += '<td><div class="brdu-action-buttons">';

            if (hasPermission("canView")) {
                html +=
                    '<button type="button" class="brdu-icon-btn brdu-icon-view" ' +
                    'data-action="view" data-brd-id="' +
                    escapeHtml(brdId) +
                    '" title="View BRD details" aria-label="View BRD details">' +
                    "&#128065;</button>";
            }

            if (
                hasPermission("canAdd") ||
                hasPermission("canEdit")
            ) {
                html +=
                    '<button type="button" class="brdu-icon-btn brdu-icon-update" ' +
                    'data-action="update" data-brd-id="' +
                    escapeHtml(brdId) +
                    '" data-assignment-id="' +
                    escapeHtml(getValue(record, ["assignment_id"], "")) +
                    '" title="Add daily update" aria-label="Add daily update">' +
                    "&#9998;</button>";
            }

            if (hasPermission("canView")) {
                html +=
                    '<button type="button" class="brdu-icon-btn brdu-icon-documents" ' +
                    'data-action="documents" data-brd-id="' +
                    escapeHtml(brdId) +
                    '" title="View documents" aria-label="View documents">' +
                    "&#128196;</button>";
            }

            html += "</div></td></tr>";
        });

        body.innerHTML = html;
    }

    function renderPagination() {
        var totalPages = Math.max(
            1,
            Math.ceil(state.totalRecords / state.pageSize)
        );

        if (byId("brduPageInfo")) {
            byId("brduPageInfo").textContent =
                "Page " + state.page + " of " + totalPages;
        }

        if (byId("brduRecordInfo")) {
            byId("brduRecordInfo").textContent =
                "Total Records: " + state.totalRecords;
        }

        if (byId("brduPreviousPage")) {
            byId("brduPreviousPage").disabled = state.page <= 1;
        }

        if (byId("brduNextPage")) {
            byId("brduNextPage").disabled = state.page >= totalPages;
        }
    }

    function applyFilters() {
        state.page = 1;
        loadBrdList();
    }

    function resetFilters() {
        [
            "filterSearch",
            "filterStatus",
            "filterSpoc",
            "filterFromDate",
            "filterToDate"
        ].forEach(function (id) {
            if (byId(id)) {
                byId(id).value = "";
            }
        });

        state.page = 1;
        loadBrdList();
    }

    /* ========================================================
       6. BRD VIEW - INFORMATION
       ======================================================== */

    function detailItem(label, value) {
        return '<div class="brdu-detail-item">' +
            "<label>" + escapeHtml(label) + "</label>" +
            "<strong>" +
            escapeHtml(value === "" ? "-" : value) +
            "</strong></div>";
    }

    function viewEmptyRow(colspan, message) {
        return '<tr><td colspan="' + colspan +
            '" class="brdu-view-empty">' +
            escapeHtml(message) +
            "</td></tr>";
    }

    function renderBrdInformation(brd, updates) {
        var container = byId("brduBrdInformation");

        if (!container) {
            return;
        }

        brd = brd || {};
        updates = updates || [];

        var latestUpdate = updates.length
            ? updates[0]
            : {};

        var developmentTargetDate = getValue(
            brd,
            [
                "development_target_date",
                "development_target_datetime",
                "dev_target_date"
            ],
            getValue(
                latestUpdate,
                [
                    "development_target_date",
                    "development_target_datetime",
                    "dev_target_date"
                ],
                ""
            )
        );

        var uatTargetDate = getValue(
            brd,
            [
                "uat_target_date",
                "uat_target_datetime"
            ],
            getValue(
                latestUpdate,
                [
                    "uat_target_date",
                    "uat_target_datetime"
                ],
                ""
            )
        );

        var html = "";

        html += detailItem(
            "BRD Code",
            getValue(brd, ["brd_code"], "-")
        );

        html += detailItem(
            "BRD Name",
            getValue(brd, ["brd_title", "title", "brd_name"], "-")
        );

        html += detailItem(
            "State",
            getValue(brd, ["state_name", "state_id"], "-")
        );

        html += detailItem(
            "Project",
            getValue(brd, ["project_name", "project_id"], "-")
        );

        html += detailItem(
            "Priority",
            getValue(brd, ["priority_name"], "-")
        );

        html += '<div class="brdu-detail-item">' +
            "<label>Status</label><strong>" +
            viewStatusBadge(getValue(
                brd,
                ["status_name", "brd_status_name"],
                "-"
            )) +
            "</strong></div>";

        html += detailItem(
            "Progress",
            getValue(brd, ["progress_percent"], "0") + "%"
        );

        html += detailItem(
            "Created By",
            getValue(brd, ["created_by_name", "created_by"], "-")
        );

        html += detailItem(
            "Created Date",
            formatDateTime(
                getValue(brd, ["created_at", "created_date"], "")
            )
        );

        html += detailItem(
            "Last Updated",
            formatDateTime(
                getValue(brd, ["updated_at", "last_update"], "")
            )
        );

        html += detailItem(
            "Development Target Date",
            formatDate(developmentTargetDate)
        );

        html += detailItem(
            "UAT Target Date",
            formatDate(uatTargetDate)
        );

        container.innerHTML = html;
    }

    /* ========================================================
       6A. BRD DESCRIPTION AND REQUIREMENTS
       ======================================================== */

    function renderBrdDescription(brd) {
        var description = byId("brduViewDescription");
        var requirements = byId("brduViewRequirements");

        if (description) {
            description.textContent = getValue(
                brd,
                [
                    "brd_description",
                    "description",
                    "desc"
                ],
                "No description available."
            );
        }

        if (requirements) {
            requirements.textContent = getValue(
                brd,
                [
                    "requirement_details",
                    "requirements",
                    "requirement_description"
                ],
                "No requirement details available."
            );
        }
    }

    /* ========================================================
       7. BRD SPOC ASSIGNMENTS
       ======================================================== */

    function renderAssignments(assignments) {
        var body = byId("brduAssignmentsBody");

        if (!body) {
            return;
        }

        if (!assignments.length) {
            body.innerHTML = viewEmptyRow(8, "No SPOC assignments found.");
            return;
        }

        var html = "";

        assignments.forEach(function (item, index) {
            var status = getValue(
                item,
                ["status_name", "brd_status_name"],
                "-"
            );

            html += "<tr>";
            html += "<td>" + (index + 1) + "</td>";
            html += "<td>" + escapeHtml(getValue(item, ["spoc_name"], "-")) + "</td>";
            html += "<td>" + escapeHtml(getValue(item, ["email"], "-")) + "</td>";
            html += "<td>" + escapeHtml(formatDateTime(getValue(item, ["assigned_at"], ""))) + "</td>";
            html += "<td>" + viewStatusBadge(status) + "</td>";

            html += '<td><span class="brdu-view-progress">' +
                escapeHtml(getValue(
                    item,
                    ["progress_percentage", "progress_percent"],
                    "0"
                )) + "%</span></td>";

            html += "<td>" + escapeHtml(formatDateTime(
                getValue(item, ["completed_at"], "")
            )) + "</td>";

            html += "<td>" +
                escapeHtml(getValue(item, ["is_active"], "1") == 1
                    ? "Active"
                    : "Inactive") +
                "</td></tr>";
        });

        body.innerHTML = html;
    }

    /* ========================================================
       8. BRD DAILY UPDATES
       ======================================================== */

    function renderDailyUpdates(updates) {
        var body = byId("brduDailyUpdatesBody");

        if (!body) {
            return;
        }

        if (!updates.length) {
            body.innerHTML = viewEmptyRow(9, "No daily updates found.");
            return;
        }

        var html = "";

        updates.forEach(function (item, index) {
            var updateDate = getValue(
                item,
                ["update_datetime", "update_date", "saved_at"],
                ""
            );

            var status = getValue(
                item,
                ["status_name", "brd_status_name"],
                "-"
            );

            html += "<tr>";
            html += "<td>" + (index + 1) + "</td>";
            html += "<td>" + escapeHtml(formatDateTime(updateDate)) + "</td>";
            html += "<td>" + escapeHtml(getValue(item, ["spoc_name"], "-")) + "</td>";
            html += "<td>" + viewStatusBadge(status) + "</td>";
            html += "<td>" + escapeHtml(getValue(item, ["remarks"], "-")) + "</td>";

            html += '<td><span class="brdu-view-progress">' +
                escapeHtml(getValue(
                    item,
                    ["progress_percent", "progress_percentage"],
                    "0"
                )) + "%</span></td>";

            html += "<td>" + escapeHtml(getValue(item, ["work_completed"], "-")) + "</td>";
            html += "<td>" + escapeHtml(getValue(item, ["pending_activities"], "-")) + "</td>";
            html += "<td>" + escapeHtml(getValue(item, ["next_action"], "-")) + "</td>";
            html += "<td>" + escapeHtml(getValue(
                item,
                ["updated_by_name", "updated_by"],
                "-"
            )) + "</td></tr>";
        });

        body.innerHTML = html;
    }

    /* ========================================================
       9. SHARED DOCUMENT RENDERING
       ======================================================== */

    function renderBrdDocuments(documents, brdId) {
        var body = byId("brduDocumentsBody");

        if (!body) {
            return;
        }

        if (!documents.length) {
            body.innerHTML = viewEmptyRow(
                8,
                "No documents found for this BRD."
            );
            return;
        }

        var html = "";

        documents.forEach(function (doc, index) {
            var documentId = getDocumentId(doc);

            html += "<tr>";
            html += "<td>" + (index + 1) + "</td>";

            html += '<td><span class="brdu-view-document-name">' +
                escapeHtml(getDocumentName(doc)) +
                "</span></td>";

            html += "<td>" + escapeHtml(getValue(
                doc,
                ["document_type", "file_extension"],
                "-"
            )) + "</td>";

            html += "<td>" + escapeHtml(getValue(doc, ["version_number"], "-")) + "</td>";
            html += "<td>" + escapeHtml(getValue(doc, ["uploaded_by_name", "uploaded_by"], "-")) + "</td>";
            html += "<td>" + escapeHtml(formatDateTime(getValue(doc, ["uploaded_at"], ""))) + "</td>";
            html += "<td>" + escapeHtml(getValue(doc, ["review_status_name", "review_status"], "-")) + "</td>";
            html += "<td>";

            if (documentId) {
                html +=
                    '<button type="button" class="brdu-view-document-action" ' +
                    'data-action="open-document" data-brd-id="' +
                    escapeHtml(brdId) +
                    '" data-document-id="' + escapeHtml(documentId) + '">' +
                    "View Document</button>";
            } else {
                html += "-";
            }

            html += "</td></tr>";
        });

        body.innerHTML = html;
    }

    /* ========================================================
       9A. DOCUMENTS POPUP
       ======================================================== */

    function renderBrdDocumentsPopup(documents, brdId) {
        var body = byId("brduDocumentsPopupBody");

        if (!body) {
            return;
        }

        if (!documents.length) {
            setTableMessage(body, 8, "No documents found for this BRD.");
            return;
        }

        var html = "";

        documents.forEach(function (doc, index) {
            var documentId = getDocumentId(doc);

            html += "<tr>";
            html += "<td>" + (index + 1) + "</td>";

            html += '<td><span class="brdu-view-document-name">' +
                escapeHtml(getDocumentName(doc)) +
                "</span></td>";

            html += "<td>" + escapeHtml(getValue(
                doc,
                ["document_type", "file_extension"],
                "-"
            )) + "</td>";

            html += "<td>" + escapeHtml(getValue(doc, ["version_number"], "-")) + "</td>";
            html += "<td>" + escapeHtml(getValue(doc, ["uploaded_by_name", "uploaded_by"], "-")) + "</td>";
            html += "<td>" + escapeHtml(formatDateTime(getValue(doc, ["uploaded_at"], ""))) + "</td>";
            html += "<td>" + escapeHtml(getValue(doc, ["review_status_name", "review_status"], "-")) + "</td>";
            html += "<td>";

            if (documentId) {
                html +=
                    '<button type="button" class="brdu-btn brdu-document-open" ' +
                    'data-action="open-document" data-brd-id="' +
                    escapeHtml(brdId) +
                    '" data-document-id="' + escapeHtml(documentId) + '">' +
                    "Open</button>";
            } else {
                html += "-";
            }

            html += "</td></tr>";
        });

        body.innerHTML = html;
    }

    /* ========================================================
       9B. LOAD SHARED DOCUMENTS
       ======================================================== */

    function loadSharedBrdDocuments(brdId) {
        if (!brdId) {
            return Promise.reject(
                new Error("BRD reference is missing.")
            );
        }

        return apiRequest(
            API.UPDATE_DOCUMENTS + encodeURIComponent(brdId)
        ).then(function (data) {
            return getDocumentArray(data);
        });
    }

    function openBrdDocuments(brdId) {
        if (!hasPermission("canView")) {
            alert("You do not have permission to view BRD documents.");
            return;
        }

        var requestId = ++state.documentsRequestId;

        state.currentPopupBrdId = brdId;

        var body = byId("brduDocumentsPopupBody");
        var subtitle = byId("brduDocumentsSubtitle");

        setTableMessage(body, 8, "Loading documents...");

        if (subtitle) {
            subtitle.textContent = "Loading BRD documents...";
        }

        openModal("brduDocumentsModal");

        return loadSharedBrdDocuments(brdId).then(function (documents) {
            if (
                requestId !== state.documentsRequestId ||
                String(state.currentPopupBrdId) !== String(brdId)
            ) {
                return;
            }

            state.currentDocuments = documents;

            var brd = state.recordMap[String(brdId)] || {};
            var brdCode = getValue(brd, ["brd_code"], "BRD");
            var brdName = getRecordBrdName(brd);

            if (subtitle) {
                subtitle.textContent = brdCode +
                    (brdName && brdName !== "-" ? " | " + brdName : "");
            }

            renderBrdDocumentsPopup(documents, brdId);

        }).catch(function (error) {
            if (requestId !== state.documentsRequestId) {
                return;
            }

            setTableMessage(
                body,
                8,
                "Unable to load documents: " + error.message
            );

            console.error("BRD documents error:", error);
        });
    }

    /* ========================================================
       9C. OPEN SHARED DOCUMENT
       ======================================================== */

    function openDocument(brdId, documentId) {
        console.log("Document opening requested:", {
            brdId: brdId,
            documentId: documentId
        });

        if (!brdId || !documentId) {
            alert("Document reference is missing.");
            return;
        }

        var url = API.UPDATE_DOCUMENTS +
            encodeURIComponent(brdId) + "/" +
            encodeURIComponent(documentId) +
            "/view";

        console.log("Document URL:", url);

        var newWindow = window.open(url, "_blank");

        if (!newWindow) {
            alert("Popup blocked. Opening document in this tab.");
            window.location.href = url;
        }
    }

    /* ========================================================
       9D. REFRESH DOCUMENT VIEWS
       ======================================================== */

    function refreshDocumentViews(brdId) {
        var requests = [];

        if (
            byId("brduDocumentsModal") &&
            !byId("brduDocumentsModal").hidden &&
            String(state.currentPopupBrdId) === String(brdId)
        ) {
            requests.push(
                loadSharedBrdDocuments(brdId).then(function (documents) {
                    state.currentDocuments = documents;
                    renderBrdDocumentsPopup(documents, brdId);
                })
            );
        }

        if (
            byId("brduViewModal") &&
            !byId("brduViewModal").hidden &&
            String(state.currentViewBrdId) === String(brdId)
        ) {
            requests.push(
                loadSharedBrdDocuments(brdId).then(function (documents) {
                    state.currentDocuments = documents;
                    renderBrdDocuments(documents, brdId);
                })
            );
        }

        if (
            byId("brduUpdateModal") &&
            !byId("brduUpdateModal").hidden &&
            byId("updateBrdId") &&
            String(byId("updateBrdId").value) === String(brdId)
        ) {
            requests.push(loadExistingUpdateDocuments(brdId));
        }

        if (
            state.currentHistoryUpdateId &&
            byId("brduHistoryDetails") &&
            !byId("brduHistoryDetails").hidden
        ) {
            requests.push(
                refreshHistoryDetailsForBrd(brdId)
            );
        }

        return Promise.all(requests);
    }

    function refreshHistoryDetailsForBrd(brdId) {
        return apiRequest(
            API.DETAILS +
            encodeURIComponent(state.currentHistoryUpdateId)
        ).then(function (data) {
            var update = data.update ||
                data.update_details ||
                data;

            var updateBrdId = getValue(
                update,
                ["brd_id"],
                getValue(data, ["brd_id"], "")
            );

            if (String(updateBrdId) === String(brdId)) {
                return viewUpdateDetails(state.currentHistoryUpdateId);
            }
        }).catch(function (error) {
            console.error("Unable to refresh update history:", error);
        });
    }

    /* ========================================================
       9E. REMOVE SHARED DOCUMENT
       ======================================================== */

    function removeSharedDocument(brdId, documentId) {
        if (!hasPermission("canDelete")) {
            alert("You do not have permission to remove documents.");
            return Promise.resolve(false);
        }

        if (!brdId || !documentId) {
            alert("Document reference is missing.");
            return Promise.resolve(false);
        }

        if (!window.confirm(
            "Are you sure you want to remove this document?\n\n" +
            "It will no longer be visible in Main BRD Management " +
            "or BRD Work Update."
        )) {
            return Promise.resolve(false);
        }

        var url = API.UPDATE_DOCUMENTS +
            encodeURIComponent(documentId) +
            "/remove";

        return apiRequest(url, {
            method: "POST",
            body: {
                remarks: "Document removed from BRD Work Update."
            }
        }).then(function (data) {
            alert(data.message || "Document removed successfully.");

            return refreshDocumentViews(brdId).then(function () {
                return true;
            });

        }).catch(function (error) {
            alert("Unable to remove document: " + error.message);
            console.error("Document removal error:", error);
            return false;
        });
    }

    /* ========================================================
       10. BRD STATUS HISTORY
       ======================================================== */

    function renderStatusHistory(history) {
        var body = byId("brduStatusHistoryBody");

        if (!body) {
            return;
        }

        if (!history.length) {
            body.innerHTML = viewEmptyRow(
                6,
                "No BRD status history found."
            );
            return;
        }

        var html = "";

        history.forEach(function (item, index) {
            html += "<tr>";
            html += "<td>" + (index + 1) + "</td>";

            html += "<td>" + viewStatusBadge(
                getValue(item, ["old_status_name"], "Initial")
            ) + "</td>";

            html += "<td>" + viewStatusBadge(
                getValue(item, ["new_status_name"], "-")
            ) + "</td>";

            html += "<td>" + escapeHtml(
                getValue(item, ["remarks"], "-")
            ) + "</td>";

            html += "<td>" + escapeHtml(
                getValue(item, ["created_by_name", "created_by"], "-")
            ) + "</td>";

            html += "<td>" + escapeHtml(
                formatDateTime(getValue(item, ["created_at"], ""))
            ) + "</td>";

            html += "</tr>";
        });

        body.innerHTML = html;
    }

    /* ========================================================
       11. ASSIGNMENT STATUS HISTORY
       ======================================================== */

    function renderAssignmentHistory(assignments, historyResults) {
        var container = byId("brduAssignmentHistoryContainer");

        if (!container) {
            return;
        }

        var allHistory = [];

        if (!assignments || !assignments.length) {
            setContainerMessage(
                container,
                "No assignment status history available."
            );
            return;
        }

        assignments.forEach(function (assignment) {
            var assignmentId = getValue(
                assignment,
                ["assignment_id"]
            );

            var spocName = getValue(
                assignment,
                ["spoc_name"],
                "-"
            );

            var histories = historyResults[String(assignmentId)] || [];

            histories.forEach(function (item) {
                allHistory.push({
                    spoc_name: spocName,
                    old_status_name: getValue(
                        item,
                        ["old_status_name"],
                        "-"
                    ),
                    new_status_name: getValue(
                        item,
                        ["new_status_name"],
                        "-"
                    ),
                    updated_by: getValue(
                        item,
                        ["updated_by_name", "created_by_name", "created_by"],
                        "-"
                    ),
                    updated_date: getValue(
                        item,
                        ["updated_at", "created_at"],
                        ""
                    ),
                    progress: getValue(
                        item,
                        ["progress_percentage", "progress_percent"],
                        "0"
                    ),
                    remarks: getValue(
                        item,
                        ["remarks"],
                        "-"
                    )
                });
            });
        });

        if (!allHistory.length) {
            setContainerMessage(
                container,
                "No assignment status history available."
            );
            return;
        }

        var html = "";

        allHistory.forEach(function (item) {
            html += '<div class="brdu-assignment-history-item">';

            html += '<div class="brdu-assignment-history-field">';
            html += '<label>SPOC</label>';
            html += '<strong>' + escapeHtml(item.spoc_name) + '</strong>';
            html += '</div>';

            html += '<div class="brdu-assignment-history-field">';
            html += '<label>Old Status</label>';
            html += '<strong>' + escapeHtml(item.old_status_name) + '</strong>';
            html += '</div>';

            html += '<div class="brdu-assignment-history-field">';
            html += '<label>New Status</label>';
            html += '<strong>' + escapeHtml(item.new_status_name) + '</strong>';
            html += '</div>';

            html += '<div class="brdu-assignment-history-field">';
            html += '<label>Updated By</label>';
            html += '<strong>' + escapeHtml(item.updated_by) + '</strong>';
            html += '</div>';

            html += '<div class="brdu-assignment-history-field">';
            html += '<label>Updated Date</label>';
            html += '<strong>' +
                escapeHtml(formatDateTime(item.updated_date)) +
                '</strong>';
            html += '</div>';

            html += '<div class="brdu-assignment-history-field">';
            html += '<label>Progress</label>';
            html += '<strong>' + escapeHtml(item.progress) + '%</strong>';
            html += '</div>';

            html += '<div class="brdu-assignment-history-field brdu-assignment-history-remarks">';
            html += '<label>Remarks</label>';
            html += '<strong>' + escapeHtml(item.remarks) + '</strong>';
            html += '</div>';

            html += '</div>';
        });

        container.innerHTML = html;
    }

    /* ========================================================
       12. LOAD ASSIGNMENT HISTORIES
       ======================================================== */

    function loadAssignmentHistories(assignments) {
        var historyResults = {};
        var requests = [];

        assignments.forEach(function (assignment) {
            var assignmentId = getValue(
                assignment,
                ["assignment_id"]
            );

            if (!assignmentId) {
                return;
            }

            var request = apiRequest(
                API.ASSIGNMENT_HISTORY +
                encodeURIComponent(assignmentId) +
                "/history"
            ).then(function (data) {
                historyResults[String(assignmentId)] = getArray(
                    data,
                    ["history", "records", "items"]
                );

            }).catch(function () {
                historyResults[String(assignmentId)] = [];
            });

            requests.push(request);
        });

        return Promise.all(requests).then(function () {
            return historyResults;
        });
    }

    /* ========================================================
       13. LOAD COMPLETE BRD DETAILS
       ======================================================== */

    function openBrdHistory(brdId) {
        if (!hasPermission("canView")) {
            alert("You do not have permission to view BRD details.");
            return Promise.resolve();
        }

        var requestId = ++state.viewRequestId;

        state.currentViewBrdId = brdId;

        openModal("brduViewModal");

        if (byId("brduViewSubtitle")) {
            byId("brduViewSubtitle").textContent =
                "Loading BRD details...";
        }

        setContainerMessage(
            byId("brduBrdInformation"),
            "Loading BRD information..."
        );

        setContainerMessage(
            byId("brduViewDescription"),
            "Loading description..."
        );

        setContainerMessage(
            byId("brduViewRequirements"),
            "Loading requirement details..."
        );

        setTableMessage(
            byId("brduAssignmentsBody"),
            8,
            "Loading SPOC assignments..."
        );

        setTableMessage(
            byId("brduDailyUpdatesBody"),
            9,
            "Loading daily updates..."
        );

        setTableMessage(
            byId("brduDocumentsBody"),
            8,
            "Loading documents..."
        );

        setTableMessage(
            byId("brduStatusHistoryBody"),
            6,
            "Loading BRD status history..."
        );

        setContainerMessage(
            byId("brduAssignmentHistoryContainer"),
            "Loading assignment history..."
        );

        var requests = [
            apiRequest(API.BRD_DETAILS + encodeURIComponent(brdId)),

            apiRequest(
                API.BRD_ASSIGNMENTS +
                encodeURIComponent(brdId) +
                "/assignments"
            ),

            apiRequest(
                API.BRD_DAILY_UPDATES +
                encodeURIComponent(brdId) +
                "/daily-updates"
            ),

            loadSharedBrdDocuments(brdId),

            apiRequest(
                API.BRD_STATUS_HISTORY +
                encodeURIComponent(brdId) +
                "/status-history"
            )
        ];

        return Promise.all(requests).then(function (results) {
            if (
                requestId !== state.viewRequestId ||
                String(state.currentViewBrdId) !== String(brdId)
            ) {
                return;
            }

            var brdData = results[0];
            var assignmentData = results[1];
            var updateData = results[2];
            var documents = results[3];
            var statusHistoryData = results[4];

            var brd = brdData.brd ||
                brdData.brd_details ||
                brdData.record ||
                brdData;

            if (
                !brd ||
                !Object.keys(brd).length ||
                !brd.brd_id
            ) {
                brd = state.recordMap[String(brdId)] || brd || {};
            }

            var assignments = getArray(
                assignmentData,
                ["assignments", "records", "items"]
            );

            var updates = getArray(
                updateData,
                ["updates", "daily_updates", "records", "items"]
            );

            var statusHistory = getArray(
                statusHistoryData,
                ["history", "status_history", "records", "items"]
            );

            if (byId("brduViewSubtitle")) {
                byId("brduViewSubtitle").textContent =
                    getValue(brd, ["brd_code"], "BRD Details") +
                    " | " +
                    getValue(
                        brd,
                        ["brd_title", "title", "brd_name"],
                        ""
                    );
            }

            state.currentDocuments = documents;

            renderBrdInformation(brd, updates);
            renderBrdDescription(brd);
            renderAssignments(assignments);
            renderDailyUpdates(updates);
            renderBrdDocuments(documents, brdId);
            renderStatusHistory(statusHistory);

            return loadAssignmentHistories(assignments).then(
                function (historyResults) {
                    if (
                        requestId !== state.viewRequestId ||
                        String(state.currentViewBrdId) !== String(brdId)
                    ) {
                        return;
                    }

                    renderAssignmentHistory(assignments, historyResults);
                }
            );

        }).catch(function (error) {
            if (requestId !== state.viewRequestId) {
                return;
            }

            setContainerMessage(
                byId("brduBrdInformation"),
                "Unable to load BRD information: " + error.message
            );

            setTableMessage(
                byId("brduAssignmentsBody"),
                8,
                "Unable to load SPOC assignments."
            );

            setTableMessage(
                byId("brduDailyUpdatesBody"),
                9,
                "Unable to load daily updates."
            );

            setTableMessage(
                byId("brduDocumentsBody"),
                8,
                "Unable to load documents."
            );

            setTableMessage(
                byId("brduStatusHistoryBody"),
                6,
                "Unable to load BRD status history."
            );

            setContainerMessage(
                byId("brduAssignmentHistoryContainer"),
                "Unable to load assignment history."
            );

            console.error("BRD view error:", error);
        });
    }

    /* ========================================================
       14. BRD UPDATE HISTORY DETAILS
       ======================================================== */

    function renderUpdateAttachments(documents, brdId) {
        if (!documents.length) {
            return "<p>No documents available.</p>";
        }

        var html = '<ul class="brdu-update-attachment-list">';

        documents.forEach(function (item) {
            var name = getDocumentName(item);
            var documentId = getDocumentId(item);

            html += "<li>";

            if (documentId) {
                html +=
                    '<button type="button" class="brdu-view-document-action" ' +
                    'data-action="open-document" data-brd-id="' +
                    escapeHtml(brdId) +
                    '" data-document-id="' + escapeHtml(documentId) + '">' +
                    escapeHtml(name) +
                    "</button>";
            } else {
                html += escapeHtml(name);
            }

            html += "</li>";
        });

        html += "</ul>";

        return html;
    }

    function viewUpdateDetails(updateId) {
        var container = byId("brduHistoryDetails");

        if (!container) {
            return Promise.resolve();
        }

        var requestId = ++state.historyRequestId;

        state.currentHistoryUpdateId = updateId;

        container.hidden = false;
        container.textContent = "Loading update details...";

        return apiRequest(
            API.DETAILS + encodeURIComponent(updateId)
        ).then(function (data) {
            if (
                requestId !== state.historyRequestId ||
                String(state.currentHistoryUpdateId) !== String(updateId)
            ) {
                return;
            }

            var update = data.update ||
                data.update_details ||
                data;

            var brdId = getValue(
                update,
                ["brd_id"],
                getValue(data, ["brd_id"], "")
            );

            return loadSharedBrdDocuments(brdId).then(function (documents) {
                if (
                    requestId !== state.historyRequestId ||
                    String(state.currentHistoryUpdateId) !== String(updateId)
                ) {
                    return;
                }

                var html = "";

                html += "<h3>BRD Work Update Details</h3>";

                html += "<h4>Development Target Date</h4><p>" +
                    escapeHtml(formatDate(getValue(
                        update,
                        ["development_target_date"],
                        ""
                    ))) +
                    "</p>";

                html += "<h4>UAT Target Date</h4><p>" +
                    escapeHtml(formatDate(getValue(
                        update,
                        ["uat_target_date"],
                        ""
                    ))) +
                    "</p>";

                html += "<h4>Status</h4><p>" +
                    escapeHtml(getValue(
                        update,
                        ["status_name", "brd_status_name"],
                        "-"
                    )) +
                    "</p>";

                html += "<h4>Remarks</h4><p>" +
                    escapeHtml(getValue(update, ["remarks"], "-")) +
                    "</p>";

                html += "<h4>BRD Documents</h4>";
                html += renderUpdateAttachments(documents, brdId);

                container.innerHTML = html;
            });

        }).catch(function (error) {
            if (requestId === state.historyRequestId) {
                container.textContent =
                    "Unable to load update details: " + error.message;
            }
        });
    }

    /* ========================================================
       15. UPDATE FORM HELPERS
       ======================================================== */

    function setFieldValue(id, value) {
        var element = byId(id);

        if (element) {
            element.value = value === null || value === undefined
                ? ""
                : value;
        }
    }

    function setUpdateTargetDates(brd) {
        brd = brd || {};

        var developmentDate = getValue(
            brd,
            [
                "development_target_date",
                "development_target_datetime",
                "dev_target_date"
            ],
            ""
        );

        var uatDate = getValue(
            brd,
            [
                "uat_target_date",
                "uat_target_datetime"
            ],
            ""
        );

        setFieldValue(
            "developmentTargetDate",
            developmentDate ? formatDate(developmentDate) : ""
        );

        setFieldValue(
            "uatTargetDate",
            uatDate ? formatDate(uatDate) : ""
        );
    }

    function setUpdateFormReadOnlyDetails(brd) {
        brd = brd || {};

        setFieldValue(
            "updateBrdCode",
            getValue(brd, ["brd_code"], "")
        );

        setFieldValue(
            "updateBrdName",
            getValue(
                brd,
                ["brd_title", "title", "brd_name"],
                ""
            )
        );

        setFieldValue(
            "updateCreatedBy",
            getValue(
                brd,
                ["created_by_name", "created_by"],
                ""
            )
        );

        setFieldValue(
            "updatePreviousStatus",
            getValue(
                brd,
                ["status_name", "brd_status_name"],
                ""
            )
        );
    }

    /*
     * API response:
     * data.brd
     * data.allowed_statuses
     *
     * Status dropdown HTML ID: updateNewStatus
     */

    function loadUpdateStatusOptions(data) {
        data = data || {};

        var select = byId("updateNewStatus");

        if (!select) {
            console.error(
                "Status dropdown not found: updateNewStatus"
            );
            return;
        }

        var brd = data.brd ||
            data.brd_details ||
            {};

        var allowedStatuses = getArray(
            data,
            [
                "allowed_statuses",
                "statuses",
                "brd_statuses"
            ]
        );

        var currentStatusId = getValue(
            brd,
            [
                "status_id",
                "brd_status_id"
            ],
            ""
        );

        var currentStatusName = getValue(
            brd,
            [
                "status_name",
                "brd_status_name"
            ],
            ""
        );

        console.log(
            "Current BRD status ID:",
            currentStatusId
        );

        console.log(
            "Current BRD status Name:",
            currentStatusName
        );

        console.log(
            "Allowed BRD statuses:",
            allowedStatuses
        );

        if (!allowedStatuses.length) {
            select.innerHTML =
                '<option value="">No statuses available</option>';

            console.error(
                "No allowed BRD statuses returned by API."
            );

            return;
        }

        var html = '<option value="">Select Status</option>';

        allowedStatuses.forEach(function (status) {
            var statusId = getValue(
                status,
                [
                    "status_id",
                    "brd_status_id"
                ],
                ""
            );

            var statusName = getValue(
                status,
                [
                    "status_name",
                    "brd_status_name"
                ],
                ""
            );

            if (statusId === "" || statusName === "") {
                return;
            }

            html += '<option value="' +
                escapeHtml(statusId) +
                '">' +
                escapeHtml(statusName) +
                '</option>';
        });

        select.innerHTML = html;

        if (currentStatusId !== "") {
            select.value = String(currentStatusId);
        }

        if (
            !select.value &&
            currentStatusName !== ""
        ) {
            allowedStatuses.forEach(function (status) {
                var statusId = getValue(
                    status,
                    [
                        "status_id",
                        "brd_status_id"
                    ],
                    ""
                );

                var statusName = getValue(
                    status,
                    [
                        "status_name",
                        "brd_status_name"
                    ],
                    ""
                );

                if (
                    String(statusName).toLowerCase() ===
                    String(currentStatusName).toLowerCase()
                ) {
                    select.value = String(statusId);
                }
            });
        }

        console.log(
            "Selected BRD status:",
            select.value
        );
    }

    /* ========================================================
       15B. SELECTED FILES - MULTIPLE BROWSE SUPPORT
       ======================================================== */

    function clearSelectedFiles() {
        selectedUpdateFiles = [];

        var fileInput = byId("brduUpdateFiles");
        var container = byId("brduSelectedFiles");

        if (fileInput) {
            fileInput.value = "";
        }

        if (container) {
            container.innerHTML = "";
        }
    }

    /*
     * Append newly selected files to the pending file array.
     * Clearing the input after each selection allows another
     * Browse action without losing earlier selections.
     */
    function handleUpdateFileSelection() {
        var fileInput = byId("brduUpdateFiles");

        if (!fileInput || !fileInput.files) {
            return;
        }

        var newlySelectedFiles = Array.prototype.slice.call(
            fileInput.files
        );

        newlySelectedFiles.forEach(function (file) {
            var alreadySelected = selectedUpdateFiles.some(
                function (existingFile) {
                    return (
                        existingFile.name === file.name &&
                        existingFile.size === file.size &&
                        existingFile.lastModified === file.lastModified
                    );
                }
            );

            if (!alreadySelected) {
                selectedUpdateFiles.push(file);
            }
        });

        /*
         * Reset input so the user can browse again.
         * Previously selected File objects remain in the array.
         */
        fileInput.value = "";

        renderSelectedFiles();
    }

    /*
     * Display all pending files with individual Remove buttons.
     */
    function renderSelectedFiles() {
        var container = byId("brduSelectedFiles");

        if (!container) {
            return;
        }

        if (!selectedUpdateFiles.length) {
            container.innerHTML = "";
            return;
        }

        var html = "";

        selectedUpdateFiles.forEach(function (file, index) {
            var sizeMb = file.size / (1024 * 1024);

            html +=
                '<div class="brdu-selected-file">' +

                    '<span class="brdu-selected-file-name">' +
                        escapeHtml(file.name) +
                    '</span>' +

                    '<span class="brdu-selected-file-size">' +
                        escapeHtml(sizeMb.toFixed(2)) +
                        ' MB' +
                    '</span>' +

                    '<button type="button" ' +
                        'class="brdu-remove-selected-file" ' +
                        'data-file-index="' + index + '">' +
                        'Remove' +
                    '</button>' +

                '</div>';
        });

        container.innerHTML = html;
    }

    /*
     * Remove only the selected pending file.
     * This does not delete an already uploaded BRD document.
     */
    function removeSelectedFile(index) {
        if (
            isNaN(index) ||
            index < 0 ||
            index >= selectedUpdateFiles.length
        ) {
            return;
        }

        selectedUpdateFiles.splice(index, 1);

        renderSelectedFiles();
    }

    /* ========================================================
       15A. EXISTING SHARED DOCUMENTS IN UPDATE FORM
       ======================================================== */

    function getExistingDocumentsContainer() {
        var container = byId("brduExistingDocuments");

        if (container) {
            return container;
        }

        container = document.createElement("div");
        container.id = "brduExistingDocuments";
        container.className = "brdu-existing-documents";

        var selectedFiles = byId("brduSelectedFiles");

        if (selectedFiles && selectedFiles.parentNode) {
            selectedFiles.parentNode.insertBefore(
                container,
                selectedFiles
            );
        } else {
            var fileInput = byId("brduUpdateFiles");

            if (fileInput && fileInput.parentNode) {
                fileInput.parentNode.appendChild(container);
            } else {
                var form = byId("brduUpdateForm");

                if (form) {
                    form.appendChild(container);
                }
            }
        }

        return container;
    }

    function renderExistingUpdateDocuments(documents, brdId) {
        var container = getExistingDocumentsContainer();

        if (!container) {
            return;
        }

        var html = "";

        html += '<div class="brdu-existing-documents-heading">';
        html += "<strong>Existing BRD Documents</strong>";
        html += "</div>";

        if (!documents || !documents.length) {
            html +=
                '<div class="brdu-view-empty">' +
                "No existing documents available." +
                "</div>";

            container.innerHTML = html;
            return;
        }

        html += '<div class="brdu-existing-documents-list">';

        documents.forEach(function (doc) {
            var documentId = getDocumentId(doc);

            html += '<div class="brdu-existing-document-item">';
            html += '<div class="brdu-existing-document-info">';

            html +=
                '<span class="brdu-existing-document-name">' +
                escapeHtml(getDocumentName(doc)) +
                "</span>";

            html +=
                '<small>Uploaded by: ' +
                escapeHtml(getValue(
                    doc,
                    ["uploaded_by_name", "uploaded_by"],
                    "-"
                )) +
                " | " +
                escapeHtml(formatDateTime(getValue(doc, ["uploaded_at"], ""))) +
                "</small>";

            html += "</div>";
            html += '<div class="brdu-existing-document-actions">';

            if (documentId) {
                html +=
                    '<button type="button" class="brdu-view-document-action" ' +
                    'data-action="open-document" data-brd-id="' +
                    escapeHtml(brdId) +
                    '" data-document-id="' + escapeHtml(documentId) + '">' +
                    "View</button>";

                if (hasPermission("canDelete")) {
                    html +=
                        ' <button type="button" class="brdu-view-document-action" ' +
                        'data-action="remove-document" data-brd-id="' +
                        escapeHtml(brdId) +
                        '" data-document-id="' + escapeHtml(documentId) + '">' +
                        "Remove</button>";
                }
            }

            html += "</div></div>";
        });

        html += "</div>";

        container.innerHTML = html;
    }

    function loadExistingUpdateDocuments(brdId) {
        var container = getExistingDocumentsContainer();

        if (container) {
            container.textContent = "Loading existing documents...";
        }

        return loadSharedBrdDocuments(brdId).then(function (documents) {
            if (
                String(state.currentUpdateBrdId) !== String(brdId) &&
                byId("brduUpdateModal") &&
                !byId("brduUpdateModal").hidden
            ) {
                return documents;
            }

            state.currentDocuments = documents;
            renderExistingUpdateDocuments(documents, brdId);

            return documents;

        }).catch(function (error) {
            if (container) {
                container.textContent =
                    "Unable to load existing documents: " + error.message;
            }

            throw error;
        });
    }

    function clearUpdateForm() {
        setFieldValue("developmentTargetDate", "");
        setFieldValue("uatTargetDate", "");
        setFieldValue("updateNewStatus", "");
        setFieldValue("brduRemarks", "");

        clearSelectedFiles();
        clearMessage();
    }

    /* ========================================================
       16. OPEN UPDATE FORM
       ======================================================== */

    function openUpdateForm(brdId, assignmentId) {
        if (
            !hasPermission("canAdd") &&
            !hasPermission("canEdit")
        ) {
            alert("You do not have permission to submit BRD updates.");
            return;
        }

        if (!assignmentId) {
            alert(
                "Assignment reference is missing. Please refresh the BRD list."
            );
            return;
        }

        var requestId = ++state.updateRequestId;

        state.currentUpdateBrdId = brdId;
        state.currentBrd = null;

        clearMessage();

        var form = byId("brduUpdateForm");

        if (form) {
            form.reset();
        }

        setFieldValue("updateBrdId", brdId);
        setFieldValue("updateAssignmentId", assignmentId);

        setFieldValue("updateBrdCode", "");
        setFieldValue("updateBrdName", "");
        setFieldValue("updateCreatedBy", "");
        setFieldValue("updatePreviousStatus", "");

        setFieldValue("developmentTargetDate", "");
        setFieldValue("uatTargetDate", "");
        setFieldValue("brduRemarks", "");

        var statusElement = byId("updateNewStatus");

        if (statusElement) {
            statusElement.innerHTML =
                '<option value="">Loading statuses...</option>';
        }

        clearSelectedFiles();

        var existingDocuments = getExistingDocumentsContainer();

        if (existingDocuments) {
            existingDocuments.textContent =
                "Loading existing documents...";
        }

        var saveButton = byId("saveBrduUpdate");

        if (saveButton) {
            saveButton.disabled = true;
            saveButton.textContent = "Submit";
        }

        openModal("brduUpdateModal");

        return apiRequest(
            API.FORM_DATA +
            encodeURIComponent(brdId) +
            "/form-data?assignment_id=" +
            encodeURIComponent(assignmentId)
        ).then(function (data) {
            if (
                requestId !== state.updateRequestId ||
                String(state.currentUpdateBrdId) !== String(brdId)
            ) {
                return;
            }

            console.log("BRD update form API response:", data);

            state.currentBrd = data.brd ||
                data.brd_details ||
                {};

            setUpdateFormReadOnlyDetails(state.currentBrd);

            loadUpdateStatusOptions(data);

            setUpdateTargetDates(state.currentBrd);

            return loadExistingUpdateDocuments(brdId).then(function () {
                if (
                    requestId === state.updateRequestId &&
                    String(state.currentUpdateBrdId) === String(brdId) &&
                    saveButton
                ) {
                    saveButton.disabled = false;
                    saveButton.textContent = "Submit";
                }
            });

        }).catch(function (error) {
            if (requestId !== state.updateRequestId) {
                return;
            }

            showMessage(error.message, "error");

            if (saveButton) {
                saveButton.disabled = false;
                saveButton.textContent = "Submit";
            }

            console.error("BRD update form loading error:", error);
        });
    }

    /* ========================================================
       17. UPDATE FORM VALIDATION
       ======================================================== */

    function validateUpdateForm() {
        var brdId = byId("updateBrdId")
            ? byId("updateBrdId").value
            : "";

        var assignmentId = byId("updateAssignmentId")
            ? byId("updateAssignmentId").value
            : "";

        var developmentDate = byId("developmentTargetDate")
            ? byId("developmentTargetDate").value
            : "";

        var uatDate = byId("uatTargetDate")
            ? byId("uatTargetDate").value
            : "";

        if (!brdId) {
            return "BRD reference is missing.";
        }

        if (!assignmentId) {
            return "Assignment reference is missing. Please refresh the BRD list.";
        }

        if (!developmentDate) {
            return "Please select the Development Target Date.";
        }

        if (!uatDate) {
            return "Please select the UAT Target Date.";
        }

        if (uatDate < developmentDate) {
            return "UAT Target Date cannot be earlier than Development Target Date.";
        }

        return "";
    }

    /* ========================================================
       18. SAVE BRD UPDATE
       ======================================================== */

    function saveBrdUpdate(event) {
        event.preventDefault();

        if (
            !hasPermission("canAdd") &&
            !hasPermission("canEdit")
        ) {
            showMessage(
                "You do not have permission to submit BRD updates.",
                "error"
            );
            return;
        }

        var validationMessage = validateUpdateForm();

        if (validationMessage) {
            showMessage(validationMessage, "error");
            return;
        }

        var formData = new FormData();
        var brdId = byId("updateBrdId").value;

        formData.append("brd_id", brdId);

        formData.append(
            "assignment_id",
            byId("updateAssignmentId").value
        );

        formData.append(
            "development_target_date",
            byId("developmentTargetDate").value
        );

        formData.append(
            "uat_target_date",
            byId("uatTargetDate").value
        );

        var statusId = byId("updateNewStatus")
            ? byId("updateNewStatus").value
            : "";

        if (statusId) {
            formData.append("status_id", statusId);
        }

        formData.append(
            "remarks",
            byId("brduRemarks")
                ? byId("brduRemarks").value.trim()
                : ""
        );

        /*
         * IMPORTANT:
         * Append all files from selectedUpdateFiles.
         * Do not read fileInput.files here because the input
         * is cleared after each Browse selection.
         */
        selectedUpdateFiles.forEach(function (file) {
            formData.append("files", file);
        });

        var saveButton = byId("saveBrduUpdate");

        if (saveButton) {
            saveButton.disabled = true;
            saveButton.textContent = "Submitting...";
        }

        clearMessage();

        apiRequest(API.SAVE, {
            method: "POST",
            body: formData
        }).then(function (data) {
            showMessage(
                data.message || "BRD update submitted successfully.",
                "success"
            );

            /*
             * Clear pending files only after successful save.
             * If saving fails, the selected files remain available.
             */
            clearSelectedFiles();

            loadBrdList();

            return loadExistingUpdateDocuments(brdId).catch(function (error) {
                console.error(
                    "Document refresh after update failed:",
                    error
                );
            });

        }).then(function () {
            window.setTimeout(function () {
                closeModal("brduUpdateModal");
            }, 1200);

        }).catch(function (error) {
            showMessage(error.message, "error");

        }).then(function () {
            if (saveButton) {
                saveButton.disabled = false;
                saveButton.textContent = "Submit";
            }
        });
    }

    /* ========================================================
       19. DOCUMENT ACTION EVENT HANDLER
       ======================================================== */

    function handleDocumentAction(event) {
        var target = event.target;

        if (!target || !target.closest) {
            return;
        }

        var button = target.closest(
            'button[data-action="open-document"], ' +
            'button[data-action="remove-document"]'
        );

        if (!button) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();

        var action = button.getAttribute("data-action");
        var brdId = button.getAttribute("data-brd-id");
        var documentId = button.getAttribute("data-document-id");

        console.log("Document action:", action);
        console.log("BRD ID:", brdId);
        console.log("Document ID:", documentId);

        if (action === "open-document") {
            openDocument(brdId, documentId);
            return;
        }

        if (action === "remove-document") {
            removeSharedDocument(brdId, documentId);
        }
    }

    /* ========================================================
       20. EVENTS
       ======================================================== */

    function bindEvents() {
        bindClick("searchBrduButton", applyFilters);
        bindClick("resetBrduFiltersButton", resetFilters);
        bindClick("refreshBrduList", loadBrdList);

        bindClick("brduPreviousPage", function () {
            if (state.page > 1) {
                state.page--;
                loadBrdList();
            }
        });

        bindClick("brduNextPage", function () {
            var totalPages = Math.max(
                1,
                Math.ceil(state.totalRecords / state.pageSize)
            );

            if (state.page < totalPages) {
                state.page++;
                loadBrdList();
            }
        });

        bindChange("brduPageSize", function () {
            state.pageSize = Number(this.value) || 10;
            state.page = 1;
            loadBrdList();
        });

        /* BRD GRID ACTIONS */

        if (byId("brduListBody")) {
            byId("brduListBody").addEventListener(
                "click",
                function (event) {
                    var target = event.target;

                    if (!target || !target.closest) {
                        return;
                    }

                    var button = target.closest(
                        "button[data-action]"
                    );

                    if (!button) {
                        return;
                    }

                    var action = button.getAttribute("data-action");
                    var brdId = button.getAttribute("data-brd-id");

                    if (action === "view") {
                        openBrdHistory(brdId);

                    } else if (action === "update") {
                        openUpdateForm(
                            brdId,
                            button.getAttribute("data-assignment-id")
                        );

                    } else if (action === "documents") {
                        openBrdDocuments(brdId);
                    }
                }
            );
        }

        /* DOCUMENT ACTIONS */

        document.addEventListener(
            "click",
            handleDocumentAction,
            true
        );

        /* UPDATE HISTORY DETAIL BUTTON */

        if (byId("brduHistoryBody")) {
            byId("brduHistoryBody").addEventListener(
                "click",
                function (event) {
                    var target = event.target;

                    if (!target || !target.closest) {
                        return;
                    }

                    var button = target.closest(
                        'button[data-action="history-detail"]'
                    );

                    if (button) {
                        viewUpdateDetails(
                            button.getAttribute("data-update-id")
                        );
                    }
                }
            );
        }

        /*
         * CUMULATIVE FILE SELECTION:
         * Each Browse action adds files to the pending array.
         */
        bindChange(
            "brduUpdateFiles",
            handleUpdateFileSelection
        );

        /*
         * Remove button for pending files only.
         * Existing uploaded documents use the separate
         * remove-document action handler.
         */
        if (byId("brduSelectedFiles")) {
            byId("brduSelectedFiles").addEventListener(
                "click",
                function (event) {
                    var target = event.target;

                    if (!target || !target.closest) {
                        return;
                    }

                    var button = target.closest(
                        ".brdu-remove-selected-file"
                    );

                    if (!button) {
                        return;
                    }

                    event.preventDefault();

                    var index = parseInt(
                        button.getAttribute("data-file-index"),
                        10
                    );

                    removeSelectedFile(index);
                }
            );
        }

        if (byId("brduUpdateForm")) {
            byId("brduUpdateForm").addEventListener(
                "submit",
                saveBrdUpdate
            );
        }

        bindClick("clearBrduUpdate", function () {
            clearUpdateForm();
        });

        /* BRD VIEW MODAL CLOSE */

        bindClick("closeBrduViewModal", function () {
            state.viewRequestId++;
            state.currentViewBrdId = null;
            closeModal("brduViewModal");
        });

        bindClick("closeBrduViewFooter", function () {
            state.viewRequestId++;
            state.currentViewBrdId = null;
            closeModal("brduViewModal");
        });

        /* DOCUMENTS POPUP CLOSE */

        bindClick("closeBrduDocumentsModal", function () {
            state.documentsRequestId++;
            state.currentPopupBrdId = null;
            closeModal("brduDocumentsModal");
        });

        bindClick("closeBrduDocumentsFooter", function () {
            state.documentsRequestId++;
            state.currentPopupBrdId = null;
            closeModal("brduDocumentsModal");
        });

        /* UPDATE MODAL CLOSE */

        bindClick("closeBrduUpdateModal", function () {
            state.updateRequestId++;
            state.currentUpdateBrdId = null;
            closeModal("brduUpdateModal");
        });

        bindClick("cancelBrduUpdate", function () {
            state.updateRequestId++;
            state.currentUpdateBrdId = null;
            closeModal("brduUpdateModal");
        });

        /* ESCAPE KEY */

        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape") {
                state.viewRequestId++;
                state.documentsRequestId++;
                state.updateRequestId++;
                state.historyRequestId++;

                state.currentViewBrdId = null;
                state.currentPopupBrdId = null;
                state.currentUpdateBrdId = null;

                closeModal("brduViewModal");
                closeModal("brduDocumentsModal");
                closeModal("brduUpdateModal");
            }
        });
    }

    /* ========================================================
       21. INITIALIZE
       ======================================================== */

    function initialize() {
        bindEvents();

        loadMasters().then(function () {
            return loadBrdList();

        }).catch(function (error) {
            setTableMessage(
                byId("brduListBody"),
                9,
                error.message
            );

            console.error(
                "BRD Updates initialization error:",
                error
            );
        });
    }

    initialize();

})();
