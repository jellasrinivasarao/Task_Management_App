
/* =========================================================
   BRD MANAGEMENT - FRONTEND CONTROLLER
   Project : Task_Management_App
   Module  : BRD Management

   HTML -> brd.js -> Flask API -> Service
        -> Stored Procedure -> MySQL
        -> JSON Response -> brd.js -> HTML
========================================================= */

(function () {
    "use strict";

    /* =====================================================
       1. API CONFIGURATION
    ===================================================== */

    const API = {
        PRIORITIES: "/api/brd/priorities",
        SPOCS: "/api/brd/spocs",
        STATES: "/api/brd/states",
        PROJECTS: "/api/brd/projects",
        STATUSES: "/api/brd/statuses",

        LIST: "/api/brd/list",
        FILTER: "/api/brd/filter",

        DETAILS: "/api/brd/details/",
        ASSIGNMENTS: "/api/brd/",
        DAILY_UPDATES: "/api/brd/",
        DOCUMENTS: "/api/brd/documents/",
        STATUS_HISTORY: "/api/brd/",
        UPDATE: "/api/brd/update/",
        DEACTIVATE: "/api/brd/deactivate/",
    };


    /* =====================================================
       2. MASTER DATA VARIABLES
    ===================================================== */

    let priorities = [];
    let spocs = [];
    let states = [];
    let projects = [];
    let statuses = [];


    /* =====================================================
       3. GRID VARIABLES
    ===================================================== */

    let brdRecords = [];
    let filteredBrdRecords = [];

    let currentPage = 1;
    const PAGE_SIZE = 10;

    let currentBrdDetails = null;
    let currentBrdId = null;


    /* =====================================================
       4. COMMON HTML ELEMENT FUNCTION
    ===================================================== */

    function byId(id) {
        return document.getElementById(id);
    }


    /* =====================================================
       5. COMMON API REQUEST FUNCTION
    ===================================================== */

    async function apiRequest(url) {

        const response = await fetch(url, {
            method: "GET",
            credentials: "same-origin",
            headers: {
                "Accept": "application/json"
            }
        });

        if (!response.ok) {
            throw new Error(
                "API request failed: " +
                response.status +
                " - " +
                url
            );
        }

        const result = await response.json();

        if (result.success === false) {
            throw new Error(
                result.message || "Unable to load data."
            );
        }

        return result;
    }


    /* =====================================================
       6. EXTRACT API DATA

       Array response:
       result.data = []

       Object response:
       result.data = {}
    ===================================================== */

    function getApiData(result) {

        if (!result || !Array.isArray(result.data)) {
            return [];
        }

        return result.data;
    }


    function getApiObject(result) {

        if (!result || !result.data ||
            Array.isArray(result.data) ||
            typeof result.data !== "object") {

            return null;
        }

        return result.data;
    }


    /* =====================================================
       7. COMMON HTML ESCAPING
    ===================================================== */

    function escapeHtml(value) {

        if (value === null || value === undefined) {
            return "";
        }

        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }


    /* =====================================================
       8. COMMON VALUE HELPER
    ===================================================== */

    function getValue(object, fields, fallback) {

        if (!object) {
            return fallback;
        }

        for (let i = 0; i < fields.length; i++) {

            const value = object[fields[i]];

            if (value !== undefined &&
                value !== null &&
                value !== "") {

                return value;
            }
        }

        return fallback;
    }


    /* =====================================================
       9. COMMON DROPDOWN POPULATION FUNCTION
    ===================================================== */

    function populateDropdown(
        elementId,
        records,
        idField,
        nameField,
        placeholder
    ) {

        const dropdown = byId(elementId);

        if (!dropdown) {
            console.warn("Dropdown not found:", elementId);
            return;
        }

        dropdown.innerHTML = "";

        const defaultOption = document.createElement("option");

        defaultOption.value = "";
        defaultOption.textContent = placeholder;

        dropdown.appendChild(defaultOption);

        records.forEach(function (record) {

            const option = document.createElement("option");

            option.value = record[idField];
            option.textContent = record[nameField];

            dropdown.appendChild(option);
        });

        dropdown.value = "";
    }


    /* =====================================================
       10. LOAD PRIORITY MASTER
    ===================================================== */

    async function loadPriorities() {

        const result = await apiRequest(API.PRIORITIES);

        priorities = getApiData(result);

        populateDropdown(
            "brdPriorityFilter",
            priorities,
            "priority_id",
            "priority_name",
            "All Priorities"
        );

        populateDropdown(
            "brdPriority",
            priorities,
            "priority_id",
            "priority_name",
            "Select Priority"
        );

        console.log("Priority master loaded:", priorities.length);
    }


    /* =====================================================
       11. LOAD SPOC MASTER
    ===================================================== */

  async function loadSpocs() {

    try {

        const result = await apiRequest(API.SPOCS);

        const spocs = getApiData(result);

        // Only active SPOCs
        const activeSpocs = spocs.filter(function (spoc) {
            return Number(spoc.is_active) === 1;
        });

        // Populate existing BRD filter dropdown
        const filter = byId("brdSpocFilter");

        if (filter) {

            filter.innerHTML = "";

            const defaultOption = document.createElement("option");
            defaultOption.value = "";
            defaultOption.textContent = "All SPOCs";

            filter.appendChild(defaultOption);

            activeSpocs.forEach(function (spoc) {

                const option = document.createElement("option");

                option.value = spoc.spoc_id;
                option.textContent = spoc.spoc_name;

                filter.appendChild(option);

            });

        }

        // Populate new searchable multi-select
        populateBrdSpocMultiSelect(activeSpocs);

        console.log(
            "SPOC master loaded successfully:",
            activeSpocs.length
        );

    } catch (error) {

        console.error("Error loading SPOC master:", error);

    }

}


    /* =====================================================
       12. LOAD STATE MASTER
    ===================================================== */

    async function loadStates() {

        const result = await apiRequest(API.STATES);

        states = getApiData(result);

        populateDropdown(
            "brdStateFilter",
            states,
            "state_id",
            "state_name",
            "All States"
        );

        populateDropdown(
            "brdState",
            states,
            "state_id",
            "state_name",
            "Select State"
        );

        console.log("State master loaded:", states.length);
    }


    /* =====================================================
       13. LOAD PROJECT MASTER
    ===================================================== */

    async function loadProjects() {

        const result = await apiRequest(API.PROJECTS);

        projects = getApiData(result);

        populateDropdown(
            "brdProject",
            projects,
            "project_id",
            "project_name",
            "Select Project"
        );

        console.log("Project master loaded:", projects.length);
    }


    /* =====================================================
       14. LOAD STATUS MASTER
    ===================================================== */

    async function loadStatuses() {

        const result = await apiRequest(API.STATUSES);

        statuses = getApiData(result);

        populateDropdown(
            "brdStatusFilter",
            statuses,
            "status_id",
            "status_name",
            "All Statuses"
        );

        console.log("Status master loaded:", statuses.length);
    }


    /* =====================================================
       15. LOAD ALL MASTER DATA
    ===================================================== */

    async function loadMasterData() {

        const masterRequests = [
            { name: "Priorities", request: loadPriorities },
            { name: "SPOCs", request: loadSpocs },
            { name: "States", request: loadStates },
            { name: "Projects", request: loadProjects },
            { name: "Statuses", request: loadStatuses }
        ];

        const results = await Promise.allSettled(
            masterRequests.map(function (item) {
                return item.request();
            })
        );

        results.forEach(function (result, index) {

            if (result.status === "rejected") {

                console.error(
                    masterRequests[index].name +
                    " master loading failed:",
                    result.reason
                );
            }
        });

        console.log("Master loading completed.");
    }


    /* =====================================================
       16. GET FILTER VALUES
    ===================================================== */

    function getBrdFilterValues() {

        return {
            search: byId("brdSearch")
                ? byId("brdSearch").value.trim()
                : "",

            priority_id: byId("brdPriorityFilter")
                ? byId("brdPriorityFilter").value
                : "",

            status_id: byId("brdStatusFilter")
                ? byId("brdStatusFilter").value
                : "",

            spoc_id: byId("brdSpocFilter")
                ? byId("brdSpocFilter").value
                : "",

            state_id: byId("brdStateFilter")
                ? byId("brdStateFilter").value
                : ""
        };
    }


    /* =====================================================
       17. FILTER CHANGE EVENT
    ===================================================== */

    function notifyFiltersChanged() {

        const filterValues = getBrdFilterValues();

        console.log("Selected BRD filters:", filterValues);

        window.dispatchEvent(
            new CustomEvent("brd:filtersChanged", {
                detail: filterValues
            })
        );
    }


    /* =====================================================
       18. RESET FILTERS
    ===================================================== */

    function resetBrdFilters() {

        const search = byId("brdSearch");

        if (search) {
            search.value = "";
        }

        const filterIds = [
            "brdPriorityFilter",
            "brdStatusFilter",
            "brdSpocFilter",
            "brdStateFilter"
        ];

        filterIds.forEach(function (id) {

            const dropdown = byId(id);

            if (dropdown) {
                dropdown.value = "";
            }
        });

        notifyFiltersChanged();
    }


    /* =====================================================
       19. INITIALIZE FILTER EVENTS
    ===================================================== */

    function initializeFilterEvents() {

        const searchButton = byId("searchBrdsButton");

        if (searchButton) {
            searchButton.addEventListener(
                "click",
                notifyFiltersChanged
            );
        }

        const resetButton = byId("resetBrdFiltersButton");

        if (resetButton) {
            resetButton.addEventListener(
                "click",
                resetBrdFilters
            );
        }

        const refreshButton = byId("refreshBrdsButton");

        if (refreshButton) {
            refreshButton.addEventListener(
                "click",
                notifyFiltersChanged
            );
        }

        const filterIds = [
            "brdPriorityFilter",
            "brdStatusFilter",
            "brdSpocFilter",
            "brdStateFilter"
        ];

        filterIds.forEach(function (id) {

            const dropdown = byId(id);

            if (dropdown) {
                dropdown.addEventListener(
                    "change",
                    notifyFiltersChanged
                );
            }
        });

        const searchInput = byId("brdSearch");

        if (searchInput) {

            searchInput.addEventListener(
                "keydown",
                function (event) {

                    if (event.key === "Enter") {
                        event.preventDefault();
                        notifyFiltersChanged();
                    }
                }
            );
        }
    }


    /* =====================================================
       20. LOAD BRD RECORDS
    ===================================================== */

    async function loadBrdRecords(filters) {

        const tableBody = byId("brdsTableBody");

        if (!tableBody) {
            console.error("brdsTableBody not found.");
            return;
        }

        tableBody.innerHTML =
            '<tr><td colspan="10" class="text-center">' +
            'Loading BRD records...</td></tr>';

        try {

            let url = API.LIST;

            const hasFilters = filters &&
                Object.keys(filters).some(function (key) {
                    return filters[key] !== "";
                });

            if (hasFilters) {

                const params = new URLSearchParams();

                Object.keys(filters).forEach(function (key) {

                    if (filters[key] !== "") {
                        params.append(key, filters[key]);
                    }
                });

                url = API.FILTER + "?" + params.toString();
            }

            const result = await apiRequest(url);

            brdRecords = getApiData(result);

            filteredBrdRecords = brdRecords.slice();

            currentPage = 1;

            renderBrdGrid();
            updateBrdSummary();

            console.log("BRD records loaded:", brdRecords.length);

        } catch (error) {

            console.error("BRD grid loading failed:", error);

            tableBody.innerHTML =
                '<tr><td colspan="10" class="text-center">' +
                'Unable to load BRD records.</td></tr>';

            updatePagination(0);
        }
    }


/* =========================================================
   BRD EDIT AND DEACTIVATE FUNCTIONALITY
========================================================= */

/* ---------------------------------------------------------
   1. OPEN EDIT MODAL
--------------------------------------------------------- */

async function openEditBrd(brdId) {

    try {

        const response = await apiRequest(
            API.DETAILS + brdId
        );

        const brd = response.data;

        if (!brd) {
            showBrdToast("BRD details not found.", "error");
            return;
        }

        // Load existing BRD values.
        byId("editBrdId").value = brd.brd_id || "";

        byId("brdTitle").value = brd.brd_title || "";

        byId("brdDescription").value =
            brd.brd_description || "";

        byId("brdRequirementDetails").value =
            brd.requirement_details || "";

        // Populate State.
        byId("brdState").value =
            String(brd.state_id || "");

        // Populate Project.
        byId("brdProject").value =
            String(brd.project_id || "");

        // Populate Priority.
        byId("brdPriority").value =
            String(brd.priority_id || "");

        // Trigger change events if required by existing controls.
        ["brdState", "brdProject", "brdPriority"].forEach(id => {
            const element = byId(id);

            if (element) {
                element.dispatchEvent(
                    new Event("change", { bubbles: true })
                );
            }
        });

        // Load existing SPOC assignments.
        await loadExistingBrdSpocs(brdId);

        // Change modal heading.
        byId("brdModalTitle").textContent = "Edit BRD";

        byId("brdModalSubtitle").textContent =
            "Update BRD details and SPOC assignments.";

        byId("saveBrdButton").textContent = "Update BRD";

        // Show modal.
        byId("brdModal").hidden = false;
        byId("brdModal").classList.add("active");

    } catch (error) {

        console.error("Edit BRD error:", error);

        showBrdToast(
            error.message || "Unable to load BRD details.",
            "error"
        );
    }
}


/* ---------------------------------------------------------
   2. LOAD EXISTING SPOC ASSIGNMENTS
--------------------------------------------------------- */

async function loadExistingBrdSpocs(brdId) {

    const response = await apiRequest(
        API.ASSIGNMENTS + brdId + "/assignments"
    );

    const assignments = response.data || [];

    const activeSpocIds = assignments
        .filter(item => Number(item.is_active) === 1)
        .map(item => String(item.spoc_id));

    const hiddenSelect = byId("brdSpocIds");

    if (!hiddenSelect) return;

    Array.from(hiddenSelect.options).forEach(option => {
        option.selected = activeSpocIds.includes(option.value);
    });

    hiddenSelect.dispatchEvent(
        new Event("change", { bubbles: true })
    );

    // Refresh custom multi-select display.
    if (typeof renderSelectedBrdSpocs === "function") {
        renderSelectedBrdSpocs();
    }

    if (typeof updateBrdSpocSelection === "function") {
        updateBrdSpocSelection();
    }
}


/* ---------------------------------------------------------
   3. DEACTIVATE BRD
--------------------------------------------------------- */

async function deactivateBrd(brdId) {

    if (!confirm(
        "Are you sure you want to deactivate this BRD?"
    )) {
        return;
    }

    try {

        const response = await fetch(
            API.DEACTIVATE + brdId,
            {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    remarks: "BRD deactivated from BRD Management"
                })
            }
        );

        const result = await response.json();

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || "Unable to deactivate BRD."
            );
        }

        showBrdToast(
            result.message || "BRD deactivated successfully.",
            "success"
        );

        // Refresh grid.
        await loadBrdRecords(getBrdFilterValues());

    } catch (error) {

        console.error("Deactivate BRD error:", error);

        showBrdToast(
            error.message || "BRD deactivation failed.",
            "error"
        );
    }
}


  
    /* =====================================================
       21. FORMAT CREATED DATE
       Avoid browser timezone conversion.
    ===================================================== */

    function formatBrdDate(value) {

        if (!value) {
            return "-";
        }

        const datePart = String(value).split(" ")[0];
        const parts = datePart.split("-");

        if (parts.length !== 3) {
            return escapeHtml(value);
        }

        return parts[2] + "-" + parts[1] + "-" + parts[0];
    }


    /* =====================================================
       22. FORMAT DETAILS DATE

       Supports:
       2026-12-15 10:12:12
       Tue, 15 Dec 2026 10:12:12 GMT
    ===================================================== */

    function formatDetailsDate(value) {

        if (!value) {
            return "-";
        }

        const text = String(value);

        let match = text.match(
            /(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})(?:\s+(\d{2}:\d{2}:\d{2}))?/
        );

        if (match) {

            return match[1].padStart(2, "0") +
                "-" + match[2] +
                "-" + match[3] +
                (match[4] ? " " + match[4] : "");
        }

        match = text.match(
            /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}:\d{2}))?/
        );

        if (match) {

            return match[3] +
                "-" + match[2] +
                "-" + match[1] +
                (match[4] ? " " + match[4] : "");
        }

        return text;
    }


    /* =====================================================
       23. GET PROGRESS HTML
    ===================================================== */

    function getProgressHtml(value) {

        let progress = Number(value);

        if (isNaN(progress)) {
            progress = 0;
        }

        progress = Math.max(0, Math.min(100, progress));

        return `
            <div class="brd-progress-wrapper">
                <div class="brd-progress-bar">
                    <div class="brd-progress-fill"
                         style="width:${progress}%;">
                    </div>
                </div>
                <span>${progress}%</span>
            </div>
        `;
    }


    /* =====================================================
       24. RENDER BRD GRID
    ===================================================== */

    function renderBrdGrid() {

        const tableBody = byId("brdsTableBody");

        if (!tableBody) {
            return;
        }

        if (!Array.isArray(filteredBrdRecords) ||
            filteredBrdRecords.length === 0) {

            tableBody.innerHTML =
                '<tr><td colspan="10" class="text-center">' +
                'No BRD records found.</td></tr>';

            updatePagination(0);
            return;
        }

        const startIndex = (currentPage - 1) * PAGE_SIZE;

        const pageRecords = filteredBrdRecords.slice(
            startIndex,
            startIndex + PAGE_SIZE
        );

        let html = "";

        pageRecords.forEach(function (row, index) {

            const serialNumber = startIndex + index + 1;

            const status = row.status_name || "-";

            const statusClass = String(status)
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-");

            html += `
                <tr>
                    <td>${serialNumber}</td>

                    <td>${escapeHtml(row.brd_code || "-")}</td>

                    <td>${escapeHtml(row.brd_title || "-")}</td>

                    <td>${escapeHtml(row.state_name || "-")}</td>

                    <td>${escapeHtml(row.priority_name || "-")}</td>

                    <td>
                        <span class="brd-status ${escapeHtml(statusClass)}">
                            ${escapeHtml(status)}
                        </span>
                    </td>

                    <td>${getProgressHtml(row.progress_percent)}</td>

                    <td>${escapeHtml(row.assigned_spocs || "-")}</td>

                    <td>${formatBrdDate(row.created_at)}</td>

                    <td>
                        <div class="brd-grid-actions">

                            <button type="button"
                                    class="brd-action-btn brd-view-btn"
                                    data-action="view"
                                    data-brd-id="${escapeHtml(row.brd_id)}"
                                    title="View">
                                <i class="fas fa-eye"></i>
                            </button>

                            <button type="button"
                                    class="brd-action-btn brd-edit-btn"
                                    data-action="edit"
                                    data-brd-id="${escapeHtml(row.brd_id)}"
                                    title="Edit">
                                <i class="fas fa-pencil-alt"></i>
                            </button>

                            <button type="button"
                                    class="brd-action-btn brd-toggle-btn"
                                    data-action="toggle"
                                    data-brd-id="${escapeHtml(row.brd_id)}"
                                    title="${Number(row.is_active) === 1 ? "Deactivate" : "Activate"}">
                                <i class="fas fa-power-off"></i>
                            </button>

                            <button type="button"
                                    class="brd-action-btn brd-document-btn"
                                    data-action="document"
                                    data-brd-id="${escapeHtml(row.brd_id)}"
                                    title="Document View">
                                <i class="fas fa-file-alt"></i>
                            </button>

                        </div>
                    </td>
                </tr>
            `;
        });

        tableBody.innerHTML = html;

        updatePagination(filteredBrdRecords.length);
    }


    /* =====================================================
       25. UPDATE PAGINATION
    ===================================================== */

    function updatePagination(totalRecords) {

        const previousButton = byId("brdPreviousPage");
        const nextButton = byId("brdNextPage");

        const pageInfo = byId("brdPageInfo");
        const recordInfo = byId("brdRecordInfo");

        const totalPages = Math.max(
            1,
            Math.ceil(totalRecords / PAGE_SIZE)
        );

        if (currentPage > totalPages) {
            currentPage = totalPages;
        }

        if (previousButton) {
            previousButton.disabled = currentPage <= 1;
        }

        if (nextButton) {
            nextButton.disabled = currentPage >= totalPages;
        }

        if (pageInfo) {
            pageInfo.textContent =
                "Page " + currentPage + " of " + totalPages;
        }

        if (recordInfo) {

            if (totalRecords === 0) {

                recordInfo.textContent = "Showing 0 records";

            } else {

                const start =
                    ((currentPage - 1) * PAGE_SIZE) + 1;

                const end = Math.min(
                    currentPage * PAGE_SIZE,
                    totalRecords
                );

                recordInfo.textContent =
                    "Showing " + start + " - " + end +
                    " of " + totalRecords + " records";
            }
        }

        const totalRecordsElement = byId("brdTotalRecords");

        if (totalRecordsElement) {
            totalRecordsElement.textContent =
                totalRecords + " Records";
        }
    }


    /* =====================================================
       26. SUMMARY CARDS
    ===================================================== */

    function updateBrdSummary() {

        const records = filteredBrdRecords;

        const total = records.length;

        let pending = 0;
        let inProgress = 0;
        let completed = 0;

        let overdue = 0;
        let hasOverdueData = false;

        records.forEach(function (row) {

            const status = String(row.status_name || "")
                .trim()
                .toLowerCase();

            if (status === "pending") {
                pending++;
            }

            if (status === "in progress") {
                inProgress++;
            }

            if (status === "completed") {
                completed++;
            }

            if (row.is_overdue !== undefined &&
                row.is_overdue !== null) {

                hasOverdueData = true;

                if (Number(row.is_overdue) === 1 ||
                    row.is_overdue === true) {

                    overdue++;
                }
            }
        });

        const summaryElements = [
            ["totalBrdsCount", total],
            ["pendingBrdsCount", pending],
            ["inProgressBrdsCount", inProgress],
            ["completedBrdsCount", completed]
        ];

        summaryElements.forEach(function (item) {

            const element = byId(item[0]);

            if (element) {
                element.textContent = item[1];
            }
        });

        const overdueElement = byId("overdueBrdsCount");

        if (overdueElement) {
            overdueElement.textContent =
                hasOverdueData ? overdue : "-";
        }
    }


    /* =====================================================
       27. DETAILS COMMON HELPERS
    ===================================================== */

    function setDetailsText(elementId, value) {

        const element = byId(elementId);

        if (element) {

            element.textContent =
                value === null ||
                value === undefined ||
                value === ""
                    ? "-"
                    : String(value);
        }
    }


    function getStateName(stateId) {

        const state = states.find(function (item) {
            return String(item.state_id) === String(stateId);
        });

        return state ? state.state_name : "-";
    }


    function getProjectName(projectId) {

        const project = projects.find(function (item) {
            return String(item.project_id) === String(projectId);
        });

        return project ? project.project_name : "-";
    }


    function getStatusClass(status) {

        const value = String(status || "")
            .toLowerCase()
            .replace(/\s+/g, "-");

        if (value.indexOf("progress") !== -1) {
            return "in-progress";
        }

        if (value.indexOf("complete") !== -1) {
            return "completed";
        }

        if (value.indexOf("pending") !== -1) {
            return "pending";
        }

        if (value.indexOf("cancel") !== -1) {
            return "cancelled";
        }

        if (value.indexOf("closed") !== -1) {
            return "closed";
        }

        return "default";
    }


    function setTableMessage(elementId, message, colspan) {

        const tbody = byId(elementId);

        if (!tbody) {
            return;
        }

        tbody.innerHTML =
            '<tr><td colspan="' + colspan +
            '" class="text-center">' +
            escapeHtml(message) +
            '</td></tr>';
    }


    /* =====================================================
       28. RENDER BRD OVERVIEW
    ===================================================== */

    function renderBrdOverview(data) {

        if (!data) {
            throw new Error("BRD details were not returned.");
        }

        const title = getValue(
            data,
            ["brd_title", "title"],
            "BRD Details"
        );

        const code = getValue(
            data,
            ["brd_code"],
            "-"
        );

        const status = getValue(
            data,
            ["status_name"],
            "-"
        );

        const progress = Number(
            getValue(
                data,
                ["progress_percent", "progress_percentage"],
                0
            )
        );

        setDetailsText("detailBrdTitle", title);
        setDetailsText("detailBrdCode", "BRD Code: " + code);

        setDetailsText(
            "detailBrdState",
            getStateName(data.state_id)
        );

        setDetailsText(
            "detailBrdProject",
            getProjectName(data.project_id)
        );

        setDetailsText(
            "detailBrdPriority",
            getValue(data, ["priority_name"], "-")
        );

        setDetailsText("detailBrdStatusText", status);

        setDetailsText(
            "detailBrdProgress",
            (isNaN(progress) ? 0 : progress) + "%"
        );

        setDetailsText(
            "detailBrdCreatedBy",
            getValue(
                data,
                ["created_by_name", "created_by"],
                "-"
            )
        );

        setDetailsText(
            "detailBrdCreatedDate",
            formatDetailsDate(data.created_at)
        );

        setDetailsText(
            "detailBrdDescription",
            getValue(
                data,
                ["brd_description", "description"],
                "-"
            )
        );

        setDetailsText(
            "detailBrdRequirements",
            getValue(
                data,
                ["requirement_details"],
                "-"
            )
        );

        const statusBadge = byId("detailBrdStatus");

        if (statusBadge) {

            statusBadge.textContent = status;

            statusBadge.className =
                "brd-status-badge " + getStatusClass(status);
        }
    }


    /* =====================================================
       29. RENDER ASSIGNED SPOCS

       Confirmed assignment API fields include:
       spoc_name, assigned_by, assigned_at,
       status_name, is_active.

       Remarks and action are displayed only when
       supplied by the API.
    ===================================================== */

    function renderBrdAssignments(records) {

        const tbody = byId("detailBrdAssignments");

        if (!tbody) {
            return;
        }

        if (!Array.isArray(records) || records.length === 0) {

            setTableMessage(
                "detailBrdAssignments",
                "No assigned SPOCs available.",
                7
            );

            return;
        }

        let html = "";

        records.forEach(function (row, index) {

            const spocName = getValue(
                row,
                ["spoc_name"],
                "-"
            );

            const assignedBy = getValue(
                row,
                ["assigned_by_name", "assigned_by"],
                "-"
            );

            const assignedDate = formatDetailsDate(
                row.assigned_at
            );

            const status = getValue(
                row,
                ["status_name"],
                "-"
            );

            const remarks = getValue(
                row,
                ["remarks"],
                "-"
            );

            const action = getValue(
                row,
                ["action_name", "action"],
                Number(row.is_active) === 1
                    ? "Active"
                    : "Inactive"
            );

            html += `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHtml(spocName)}</td>
                    <td>${escapeHtml(assignedBy)}</td>
                    <td>${escapeHtml(assignedDate)}</td>
                    <td>${escapeHtml(status)}</td>
                    <td>${escapeHtml(remarks)}</td>
                    <td>${escapeHtml(action)}</td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    }


    /* =====================================================
       30. RENDER DAILY UPDATES

       Uses common field-name alternatives because
       the exact daily-update API response fields
       have not yet been confirmed.
    ===================================================== */

    function renderBrdDailyUpdates(records) {

        const tbody = byId("detailBrdDailyUpdates");

        if (!tbody) {
            return;
        }

        if (!Array.isArray(records) || records.length === 0) {

            setTableMessage(
                "detailBrdDailyUpdates",
                "No daily updates available.",
                8
            );

            return;
        }

        let html = "";

        records.forEach(function (row, index) {

            const spoc = getValue(
                row,
                ["spoc_name"],
                "-"
            );

            const updateDate = formatDetailsDate(
                getValue(
                    row,
                    ["update_date", "created_at", "updated_at"],
                    null
                )
            );

            const description = getValue(
                row,
                ["work_description", "description", "update_description"],
                "-"
            );

            const progress = getValue(
                row,
                ["progress_percentage", "progress_percent"],
                "-"
            );

            const status = getValue(
                row,
                ["status_name"],
                "-"
            );

            const remarks = getValue(
                row,
                ["remarks"],
                "-"
            );

            const updatedBy = getValue(
                row,
                ["updated_by_name", "created_by_name", "updated_by"],
                "-"
            );

            html += `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHtml(spoc)}</td>
                    <td>${escapeHtml(updateDate)}</td>
                    <td>${escapeHtml(description)}</td>
                    <td>${escapeHtml(progress === "-" ? "-" : progress + "%")}</td>
                    <td>${escapeHtml(status)}</td>
                    <td>${escapeHtml(remarks)}</td>
                    <td>${escapeHtml(updatedBy)}</td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    }


    /* =====================================================
       31. RENDER DOCUMENTS

       This section displays document names and dates.
       A download link is added only if the API supplies
       a usable document URL.
    ===================================================== */

 

function renderBrdDocuments(records) {
    const container = byId("detailBrdDocuments");

    if (!container) {
        return;
    }

    if (!Array.isArray(records) || records.length === 0) {
        container.innerHTML =
            '<div class="brd-details-empty-message">' +
            'No documents available.' +
            '</div>';
        return;
    }

    let html = "";

    records.forEach(function (doc) {

        const documentName =
            doc.document_name ||
            doc.file_name ||
            "Document";

        const uploadedDate =
            doc.uploaded_at ||
            doc.created_at ||
            "-";

        let documentUrl = "";

        if (doc.file_path) {

            let filePath = String(doc.file_path)
                .replace(/\\/g, "/")
                .replace(/^\/+/, "");

            // Convert stored static path into Flask static URL.
            if (filePath.indexOf("static/") === 0) {
                filePath = filePath.substring(7);
                documentUrl = "/assets/" + filePath;
            }
        }

        html += `
            <div class="brd-document-item">

                <div class="brd-document-info">

                    <strong>
                        ${escapeHtml(documentName)}
                    </strong>

                    <small>
                        Type: ${escapeHtml(doc.document_type || "-")}
                    </small>

                    <small>
                        Version: ${escapeHtml(doc.version_number || "-")}
                    </small>

                    <small>
                        Uploaded: ${escapeHtml(formatBrdDate(uploadedDate))}
                    </small>

                </div>

                <div class="brd-document-actions">

                    ${
                        documentUrl
                            ? `
                               <a href="${documentUrl}" target="_blank" rel="noopener noreferrer">
                                    View
                                </a>
                              `
                            : `
                                <span class="brd-document-unavailable">
                                    Document path unavailable
                                </span>
                              `
                    }

                </div>

            </div>
        `;
    });

    container.innerHTML = html;
}


    /* =====================================================
       32. RENDER STATUS HISTORY

       HTML order:
       #, Previous Status, New Status,
       Changed By, Changed Date, Remarks
    ===================================================== */

    function renderBrdStatusHistory(records) {

        const tbody = byId("detailBrdStatusHistory");

        if (!tbody) {
            return;
        }

        if (!Array.isArray(records) || records.length === 0) {

            setTableMessage(
                "detailBrdStatusHistory",
                "No status history available.",
                6
            );

            return;
        }

        let html = "";

        records.forEach(function (row, index) {

            html += `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHtml(getValue(row, ["old_status_name"], "-"))}</td>
                    <td>${escapeHtml(getValue(row, ["new_status_name"], "-"))}</td>
                    <td>${escapeHtml(getValue(row, ["created_by_name", "updated_by_name", "created_by"], "-"))}</td>
                    <td>${escapeHtml(formatDetailsDate(row.created_at))}</td>
                    <td>${escapeHtml(getValue(row, ["remarks"], "-"))}</td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    }


    /* =====================================================
       33. ASSIGNMENT HISTORY

       No assignment-history API route is currently
       configured in the supplied backend routes.

       Do not make an unverified API request.
    ===================================================== */

    function renderBrdAssignmentHistory() {

        setTableMessage(
            "detailBrdAssignmentHistory",
            "Assignment history API is not configured.",
            6
        );
    }


    /* =====================================================
       34. LOAD BRD DETAILS

       Loads:
       1. BRD overview
       2. Assigned SPOCs
       3. Daily updates
       4. Documents
       5. Status history
    ===================================================== */

    async function openBrdDetails(brdId) {

        const modal = byId("brdDetailsModal");

        if (!modal) {
            console.error("brdDetailsModal not found.");
            return;
        }

        currentBrdId = brdId;

        modal.hidden = false;

        setDetailsText("detailBrdTitle", "Loading BRD details...");
        setDetailsText("detailBrdCode", "BRD Code: -");

        setTableMessage(
            "detailBrdAssignments",
            "Loading assigned SPOCs...",
            7
        );

        setTableMessage(
            "detailBrdDailyUpdates",
            "Loading daily updates...",
            8
        );

        setTableMessage(
            "detailBrdStatusHistory",
            "Loading status history...",
            6
        );

        setTableMessage(
            "detailBrdAssignmentHistory",
            "Loading assignment history...",
            6
        );

        const documentsContainer = byId("detailBrdDocuments");

        if (documentsContainer) {
            documentsContainer.textContent = "Loading documents...";
        }

        const encodedId = encodeURIComponent(brdId);

        const requests = [
            {
                name: "details",
                url: API.DETAILS + encodedId
            },
            {
                name: "assignments",
                url: API.ASSIGNMENTS + encodedId + "/assignments"
            },
            {
                name: "dailyUpdates",
                url: API.DAILY_UPDATES + encodedId + "/daily-updates"
            },
            {
                name: "documents",
                url: API.DOCUMENTS + encodedId
            },
            {
                name: "statusHistory",
                url: API.STATUS_HISTORY + encodedId + "/status-history"
            }
        ];

        const results = await Promise.allSettled(
            requests.map(function (request) {
                return apiRequest(request.url);
            })
        );

        const responseData = {};

        results.forEach(function (result, index) {

            const name = requests[index].name;

            if (result.status === "fulfilled") {

                responseData[name] = result.value;

            } else {

                responseData[name] = null;

                console.error(
                    "Unable to load BRD " + name + ":",
                    result.reason
                );
            }
        });

        /* ---------------------------------------------
           BRD OVERVIEW
        --------------------------------------------- */

        try {

            const details = getApiObject(
                responseData.details
            );

            if (!details) {
                throw new Error("BRD details not found.");
            }

            currentBrdDetails = details;

            renderBrdOverview(details);

        } catch (error) {

            setDetailsText(
                "detailBrdTitle",
                "Unable to load BRD details"
            );

            console.error(error);
        }


        /* ---------------------------------------------
           ASSIGNED SPOCS
        --------------------------------------------- */

        if (responseData.assignments) {

            renderBrdAssignments(
                getApiData(responseData.assignments)
            );

        } else {

            setTableMessage(
                "detailBrdAssignments",
                "Unable to load assigned SPOCs.",
                7
            );
        }


        /* ---------------------------------------------
           DAILY UPDATES
        --------------------------------------------- */

        if (responseData.dailyUpdates) {

            renderBrdDailyUpdates(
                getApiData(responseData.dailyUpdates)
            );

        } else {

            setTableMessage(
                "detailBrdDailyUpdates",
                "Unable to load daily updates.",
                8
            );
        }


        /* ---------------------------------------------
           DOCUMENTS
        --------------------------------------------- */

        if (responseData.documents) {

            renderBrdDocuments(
                getApiData(responseData.documents)
            );

        } else {

            const container = byId("detailBrdDocuments");

            if (container) {
                container.textContent = "Unable to load documents.";
            }
        }


        /* ---------------------------------------------
           STATUS HISTORY
        --------------------------------------------- */

        if (responseData.statusHistory) {

            renderBrdStatusHistory(
                getApiData(responseData.statusHistory)
            );

        } else {

            setTableMessage(
                "detailBrdStatusHistory",
                "Unable to load status history.",
                6
            );
        }


        /* ---------------------------------------------
           ASSIGNMENT HISTORY
        --------------------------------------------- */

        renderBrdAssignmentHistory();
    }


    /* =====================================================
       35. EXPORT BRD DETAILS TO PDF

       Uses the browser's print functionality.

       User can select:
       Destination -> Save as PDF

       No external PDF library is required.
    ===================================================== */

    function exportBrdDetailsPdf() {

        const modal = byId("brdDetailsModal");

        if (!modal || modal.hidden) {

            alert("Please open a BRD before exporting.");

            return;
        }

        const modalBody = modal.querySelector(".brd-modal-body");

        if (!modalBody) {

            alert("BRD details are not available for export.");

            return;
        }

        const title = currentBrdDetails
            ? getValue(
                currentBrdDetails,
                ["brd_title"],
                "BRD Details"
            )
            : "BRD Details";

        const code = currentBrdDetails
            ? getValue(
                currentBrdDetails,
                ["brd_code"],
                ""
            )
            : "";

        const printWindow = window.open(
            "",
            "_blank",
            "width=1100,height=800"
        );

        if (!printWindow) {

            alert(
                "The PDF export window was blocked. " +
                "Please allow popups for this application."
            );

            return;
        }

        const printableContent = modalBody.cloneNode(true);

        // Remove interactive buttons from the printed report.
        printableContent.querySelectorAll(
            "button, input, select, textarea"
        ).forEach(function (element) {
            element.remove();
        });

        // Remove any empty action-only elements if present.
        printableContent.querySelectorAll(
            ".brd-no-print"
        ).forEach(function (element) {
            element.remove();
        });

        const reportHtml = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="UTF-8">

                <title>${escapeHtml(code)} - ${escapeHtml(title)}</title>

                <style>
                    * {
                        box-sizing: border-box;
                    }

                    body {
                        font-family: Arial, sans-serif;
                        color: #263445;
                        margin: 20px;
                        font-size: 11px;
                    }

                    .pdf-header {
                        border-bottom: 2px solid #123b68;
                        padding-bottom: 12px;
                        margin-bottom: 18px;
                    }

                    .pdf-header h1 {
                        margin: 0 0 6px;
                        color: #123b68;
                        font-size: 22px;
                    }

                    .pdf-header p {
                        margin: 3px 0;
                        color: #526477;
                    }

                    .brd-detail-section {
                        margin-bottom: 20px;
                        page-break-inside: avoid;
                    }

                    .brd-detail-section h3 {
                        font-size: 14px;
                        color: #123b68;
                        border-bottom: 1px solid #d6e0ea;
                        padding-bottom: 7px;
                        margin-bottom: 10px;
                    }

                    .brd-details-grid {
                        display: grid;
                        grid-template-columns: repeat(2, 1fr);
                        gap: 8px;
                    }

                    .brd-detail-item {
                        border: 1px solid #dce4ec;
                        padding: 8px;
                        display: flex;
                        gap: 6px;
                    }

                    .brd-detail-item span {
                        font-weight: bold;
                    }

                    .brd-detail-description {
                        margin-top: 12px;
                    }

                    .brd-detail-description span {
                        font-weight: bold;
                    }

                    .brd-detail-description p {
                        white-space: pre-wrap;
                        line-height: 1.5;
                    }

                    .brd-detail-table {
                        width: 100%;
                        border-collapse: collapse;
                        margin-top: 8px;
                        font-size: 10px;
                    }

                    .brd-detail-table th,
                    .brd-detail-table td {
                        border: 1px solid #d5dee8;
                        padding: 7px;
                        text-align: left;
                        vertical-align: top;
                        overflow-wrap: anywhere;
                    }

                    .brd-detail-table th {
                        background: #eaf0f6;
                        color: #123b68;
                        font-weight: bold;
                    }

                    .brd-detail-table-wrap {
                        overflow: visible;
                    }

                    .brd-status-badge {
                        display: inline-block;
                        padding: 4px 8px;
                        border: 1px solid #ccd7e2;
                        border-radius: 4px;
                    }

                    .brd-document-item {
                        border: 1px solid #dce4ec;
                        padding: 8px;
                        margin-bottom: 6px;
                    }

                    .brd-document-item strong,
                    .brd-document-item span {
                        display: block;
                        margin-bottom: 4px;
                    }

                    a {
                        color: #123b68;
                        text-decoration: none;
                    }

                    @page {
                        size: A4 landscape;
                        margin: 12mm;
                    }

                    @media print {
                        body {
                            margin: 0;
                        }

                        .brd-detail-section {
                            page-break-inside: avoid;
                        }

                        table {
                            page-break-inside: auto;
                        }

                        tr {
                            page-break-inside: avoid;
                        }
                    }
                </style>
            </head>

            <body>

                <div class="pdf-header">
                    <h1>Business Requirement Document</h1>
                    <p><strong>BRD Code:</strong> ${escapeHtml(code)}</p>
                    <p><strong>BRD Title:</strong> ${escapeHtml(title)}</p>
                    <p><strong>Exported On:</strong> ${escapeHtml(new Date().toLocaleString())}</p>
                </div>

                ${printableContent.innerHTML}

            </body>
            </html>
        `;

        printWindow.document.open();
        printWindow.document.write(reportHtml);
        printWindow.document.close();

        printWindow.onload = function () {

            printWindow.focus();

            printWindow.print();
        };
    }


    /* =====================================================
       36. CLOSE BRD DETAILS MODAL
    ===================================================== */

    function closeBrdDetailsModal() {

        const modal = byId("brdDetailsModal");

        if (modal) {
            modal.hidden = true;
        }

        currentBrdDetails = null;
        currentBrdId = null;
    }


    /* =====================================================
       37. GRID ACTION EVENT
       
       View action is implemented here.
       Edit, toggle and document actions are reserved
       for their respective implementation steps.
    ===================================================== */


function handleBrdGridAction(event) {

    const button = event.target.closest(
        ".brd-action-btn"
    );

    if (!button) {
        return;
    }

    const tableBody = byId("brdsTableBody");

    if (!tableBody || !tableBody.contains(button)) {
        return;
    }

    const action = button.getAttribute("data-action");

    const brdId = button.getAttribute("data-brd-id");

    if (!brdId) {
        return;
    }

    if (action === "view") {

        openBrdDetails(brdId);

        return;
    }

    if (action === "edit") {

        openEditBrd(brdId);

        return;
    }

    if (action === "toggle") {

        deactivateBrd(brdId);

        return;
    }

    if (action === "document") {

        console.log("Document View action is pending:", brdId);

        return;
    }
}


  


    /* =====================================================
       38. INITIALIZE GRID EVENTS
    ===================================================== */

    function initializeGridEvents() {

        const previousButton = byId("brdPreviousPage");

        if (previousButton) {

            previousButton.addEventListener(
                "click",
                function () {

                    if (currentPage > 1) {

                        currentPage--;

                        renderBrdGrid();
                    }
                }
            );
        }

        const nextButton = byId("brdNextPage");

        if (nextButton) {

            nextButton.addEventListener(
                "click",
                function () {

                    const totalPages = Math.ceil(
                        filteredBrdRecords.length / PAGE_SIZE
                    );

                    if (currentPage < totalPages) {

                        currentPage++;

                        renderBrdGrid();
                    }
                }
            );
        }

        const tableBody = byId("brdsTableBody");

        if (tableBody) {

            tableBody.addEventListener(
                "click",
                handleBrdGridAction
            );
        }

        window.addEventListener(
            "brd:filtersChanged",
            function (event) {

                currentPage = 1;

                loadBrdRecords(event.detail);
            }
        );
    }


    /* =====================================================
       39. INITIALIZE DETAILS MODAL EVENTS
    ===================================================== */

    function initializeBrdDetailsEvents() {

        const closeButton = byId("closeBrdDetailsModal");

        if (closeButton) {

            closeButton.addEventListener(
                "click",
                closeBrdDetailsModal
            );
        }

        const footerCloseButton = byId(
            "closeBrdDetailsButton"
        );

        if (footerCloseButton) {

            footerCloseButton.addEventListener(
                "click",
                closeBrdDetailsModal
            );
        }

        const exportButton = byId(
            "exportBrdPdfButton"
        );

        if (exportButton) {

            exportButton.addEventListener(
                "click",
                exportBrdDetailsPdf
            );
        }

        const modal = byId("brdDetailsModal");

        if (modal) {

            modal.addEventListener(
                "click",
                function (event) {

                    if (event.target === modal) {
                        closeBrdDetailsModal();
                    }
                }
            );
        }

        document.addEventListener(
            "keydown",
            function (event) {

                if (
                    event.key === "Escape" &&
                    modal &&
                    !modal.hidden
                ) {
                    closeBrdDetailsModal();
                }
            }
        );
    }



/* =========================================================
   EXPORT BRD DETAILS AS PDF
========================================================= */

function exportBrdDetailsPdf() {

    const detailsModal = document.getElementById("brdDetailsModal");

    if (!detailsModal) {
        alert("BRD Details modal was not found.");
        return;
    }

    const originalContent = detailsModal.querySelector(".brd-modal");

    if (!originalContent) {
        alert("BRD details content was not found.");
        return;
    }

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
        alert("Please allow pop-ups for this application and try again.");
        return;
    }

    // Clone the currently displayed BRD details.
    const clonedContent = originalContent.cloneNode(true);

    // Remove close buttons and modal footer from the PDF.
    const elementsToRemove = clonedContent.querySelectorAll(
        ".brd-modal-close, .brd-modal-footer"
    );

    elementsToRemove.forEach(function (element) {
        element.remove();
    });

    const brdTitle = document.getElementById("detailBrdTitle");
    const brdCode = document.getElementById("detailBrdCode");

    const title = brdTitle
        ? brdTitle.textContent.trim()
        : "BRD Details";

    const code = brdCode
        ? brdCode.textContent.trim()
        : "";

    printWindow.document.open();

    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>${escapeHtml(title)} - ${escapeHtml(code)}</title>

            <meta charset="UTF-8">

            <style>
                * {
                    box-sizing: border-box;
                }

                body {
                    font-family: Arial, sans-serif;
                    color: #263445;
                    margin: 20px;
                    font-size: 12px;
                }

                h2 {
                    color: #123b68;
                    margin-bottom: 5px;
                }

                h3 {
                    color: #123b68;
                    margin: 15px 0 10px;
                    border-bottom: 1px solid #dce4ed;
                    padding-bottom: 6px;
                }

                p {
                    line-height: 1.5;
                    white-space: pre-wrap;
                }

                .brd-modal {
                    width: 100%;
                    max-width: 100%;
                    border: none;
                    box-shadow: none;
                    background: #fff;
                }

                .brd-modal-header {
                    border-bottom: 2px solid #123b68;
                    padding-bottom: 12px;
                    margin-bottom: 15px;
                }

                .brd-modal-body {
                    padding: 0;
                }

                .brd-detail-section {
                    margin-bottom: 20px;
                    page-break-inside: avoid;
                }

                .brd-details-grid {
                    display: grid;
                    grid-template-columns: repeat(2, 1fr);
                    gap: 10px;
                }

                .brd-detail-item {
                    padding: 7px;
                    border: 1px solid #e1e7ef;
                    display: flex;
                    gap: 6px;
                }

                .brd-detail-item span {
                    font-weight: bold;
                }

                .brd-detail-description {
                    margin-top: 12px;
                }

                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-top: 8px;
                    font-size: 10px;
                }

                th, td {
                    border: 1px solid #dce4ed;
                    padding: 7px;
                    text-align: left;
                    vertical-align: top;
                    word-break: break-word;
                }

                th {
                    background: #edf2f7;
                    color: #123b68;
                }

                .brd-document-list {
                    margin-top: 8px;
                }

                .brd-status-badge {
                    display: inline-block;
                    padding: 4px 8px;
                    border: 1px solid #ccc;
                }

                @page {
                    size: A4 landscape;
                    margin: 12mm;
                }

                @media print {
                    body {
                        margin: 0;
                    }

                    thead {
                        display: table-header-group;
                    }

                    tr {
                        page-break-inside: avoid;
                    }
                }
            </style>
        </head>

        <body>
            ${clonedContent.outerHTML}
        </body>
        </html>
    `);

    printWindow.document.close();

    printWindow.onload = function () {
        printWindow.focus();
        printWindow.print();
    };
}



   
/* =====================================================
   SEARCHABLE MULTI-SPOC DROPDOWN
===================================================== */

let brdSpocDropdownInitialized = false;


/* GET SELECTED SPOC IDS */
function getSelectedSpocIds() {

    const select = byId("brdSpocIds");

    if (!select) {
        return [];
    }

    return Array.from(select.options)
        .filter(option => option.selected)
        .map(option => String(option.value));

}


/* SET SELECTED SPOC IDS */
function setSelectedSpocIds(ids) {

    const select = byId("brdSpocIds");

    if (!select) {
        return;
    }

    const selectedIds = (Array.isArray(ids) ? ids : [ids])
        .map(id => String(id));

    Array.from(select.options).forEach(option => {

        option.selected = selectedIds.includes(
            String(option.value)
        );

    });

    renderSelectedBrdSpocs();
    renderBrdSpocOptions();

}


/* RENDER SPOC CHECKBOX OPTIONS */
function renderBrdSpocOptions(searchText) {

    const container = byId("brdSpocOptions");
    const noResults = byId("brdSpocNoResults");
    const select = byId("brdSpocIds");

    if (!container || !select) {
        return;
    }

    const search = String(searchText || "")
        .trim()
        .toLowerCase();

    const selectedIds = getSelectedSpocIds();

    const options = Array.from(select.options).filter(option => {

        return option.value &&
            option.text.toLowerCase().includes(search);

    });

    container.innerHTML = "";

    options.forEach(option => {

        const id = String(option.value);
        const isSelected = selectedIds.includes(id);

        const label = document.createElement("label");
        label.className = "brd-spoc-option";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = id;
        checkbox.checked = isSelected;

        const text = document.createElement("span");
        text.textContent = option.text;

        checkbox.addEventListener("change", function () {

            option.selected = checkbox.checked;

            renderSelectedBrdSpocs();
            renderBrdSpocOptions(
                byId("brdSpocSearch") ?
                    byId("brdSpocSearch").value : ""
            );

        });

        label.appendChild(checkbox);
        label.appendChild(text);

        container.appendChild(label);

    });

    if (noResults) {
        noResults.hidden = options.length > 0;
    }

}


/* RENDER SELECTED SPOC CHIPS */
function renderSelectedBrdSpocs() {

    const container = byId("brdSpocSelected");
    const placeholder = byId("brdSpocPlaceholder");

    if (!container) {
        return;
    }

    const select = byId("brdSpocIds");

    if (!select) {
        return;
    }

    const selectedOptions = Array.from(select.options)
        .filter(option => option.selected);

    container.innerHTML = "";

    selectedOptions.forEach(option => {

        const chip = document.createElement("span");
        chip.className = "brd-spoc-chip";

        const name = document.createElement("span");
        name.textContent = option.text;

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "brd-spoc-chip-remove";
        removeButton.textContent = "\u00d7";
        removeButton.setAttribute(
            "aria-label",
            "Remove " + option.text
        );

        removeButton.addEventListener("click", function () {

            option.selected = false;

            renderSelectedBrdSpocs();

            const search = byId("brdSpocSearch");

            renderBrdSpocOptions(
                search ? search.value : ""
            );

        });

        chip.appendChild(name);
        chip.appendChild(removeButton);

        container.appendChild(chip);

    });

    if (placeholder) {

        placeholder.textContent = selectedOptions.length
            ? selectedOptions.length + " SPOC(s) selected"
            : "Select SPOCs";

    }

}


/* OPEN / CLOSE DROPDOWN */
function toggleBrdSpocDropdown(forceState) {

    const dropdown = byId("brdSpocDropdownMenu");
    const toggle = byId("brdSpocDropdownToggle");

    if (!dropdown || !toggle) {
        return;
    }

    const shouldOpen = typeof forceState === "boolean"
        ? forceState
        : dropdown.hidden;

    dropdown.hidden = !shouldOpen;

    toggle.setAttribute(
        "aria-expanded",
        shouldOpen ? "true" : "false"
    );

    if (shouldOpen) {

        renderBrdSpocOptions(
            byId("brdSpocSearch") ?
                byId("brdSpocSearch").value : ""
        );

        const search = byId("brdSpocSearch");

        if (search) {
            search.focus();
        }

    }

}


/* INITIALIZE CUSTOM DROPDOWN */
function initializeBrdSpocDropdown() {

    if (brdSpocDropdownInitialized) {
        return;
    }

    const wrapper = byId("brdSpocSelect");
    const toggle = byId("brdSpocDropdownToggle");
    const search = byId("brdSpocSearch");

    if (!wrapper || !toggle || !search) {
        return;
    }

    toggle.addEventListener("click", function () {

        toggleBrdSpocDropdown();

    });

    search.addEventListener("input", function () {

        renderBrdSpocOptions(search.value);

    });

    document.addEventListener("click", function (event) {

        if (!wrapper.contains(event.target)) {
            toggleBrdSpocDropdown(false);
        }

    });

    document.addEventListener("keydown", function (event) {

        if (event.key === "Escape") {
            toggleBrdSpocDropdown(false);
        }

    });

    brdSpocDropdownInitialized = true;

    renderSelectedBrdSpocs();
    renderBrdSpocOptions();

}


/* POPULATE HIDDEN SPOC SELECT */
function populateBrdSpocMultiSelect(spocs) {

    const select = byId("brdSpocIds");

    if (!select) {
        return;
    }

    const previouslySelected = getSelectedSpocIds();

    select.innerHTML = "";

    (Array.isArray(spocs) ? spocs : []).forEach(spoc => {

        const id = spoc.spoc_id !== undefined
            ? spoc.spoc_id
            : spoc.user_id;

        const name = spoc.spoc_name ||
            spoc.full_name ||
            spoc.name ||
            "";

        if (id === undefined || id === null || !name) {
            return;
        }

        const option = document.createElement("option");

        option.value = String(id);
        option.textContent = name;

        option.selected = previouslySelected.includes(
            String(id)
        );

        select.appendChild(option);

    });

    renderSelectedBrdSpocs();
    renderBrdSpocOptions();

}



/* =========================================================
   BRD MODAL - CLOSE EVENTS
========================================================= */

function closeBrdModal() {

    const modal = byId("brdModal");

    if (!modal) {
        return;
    }

    modal.classList.remove("active");
    modal.hidden = true;

}

/* =========================================================
   INITIALIZE BRD MODAL EVENTS
========================================================= */

function initializeBrdModalEvents() {

    const closeButton = byId("closeBrdModal");
    const cancelButton = byId("cancelBrdButton");
    const modal = byId("brdModal");

    if (closeButton) {
        closeButton.addEventListener("click", function (event) {
            event.preventDefault();
            closeBrdModal();
        });
    }

    if (cancelButton) {
        cancelButton.addEventListener("click", function (event) {
            event.preventDefault();
            closeBrdModal();
        });
    }

    // Close when clicking outside the modal content
    // if (modal) {
    //     modal.addEventListener("click", function (event) {
    //         if (event.target === modal) {
    //             closeBrdModal();
    //         }
    //     });
    // }

    // Close when pressing Escape
    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && modal && !modal.hidden) {
            closeBrdModal();
        }
    });

}


/* =========================================================
   CREATE NEW BRD MODAL
========================================================= */

function openCreateBrdModal() {

    const modal = byId("brdModal");
    const form = byId("brdForm");

    if (!modal || !form) {
        console.error("BRD modal or form element not found.");
        return;
    }

    // Reset form fields
    form.reset();

    // Clear edit ID - ensures Create mode
    const editBrdId = byId("editBrdId");
    if (editBrdId) {
        editBrdId.value = "";
    }

    // Reset modal heading
    const modalTitle = byId("brdModalTitle");
    const modalSubtitle = byId("brdModalSubtitle");

    if (modalTitle) {
        modalTitle.textContent = "Create New BRD";
    }

    if (modalSubtitle) {
        modalSubtitle.textContent =
            "Enter the business requirement details.";
    }

    // Reset save button
    const saveButton = byId("saveBrdButton");

    if (saveButton) {
        saveButton.textContent = "Save BRD";
        saveButton.disabled = false;
    }

    // Clear selected SPOCs
    const spocIds = byId("brdSpocIds");

    if (spocIds) {
        Array.from(spocIds.options).forEach(function (option) {
            option.selected = false;
        });
    }

    if (typeof renderSelectedBrdSpocs === "function") {
        renderSelectedBrdSpocs();
    }

    if (typeof renderBrdSpocOptions === "function") {
        renderBrdSpocOptions("");
    }

    // Close SPOC dropdown
    const spocDropdown = byId("brdSpocDropdownMenu");

    if (spocDropdown) {
        spocDropdown.hidden = true;
    }

    const spocToggle = byId("brdSpocDropdownToggle");

    if (spocToggle) {
        spocToggle.setAttribute("aria-expanded", "false");
    }

    // Clear document selection
    const documentInput = byId("brdCreateDocumentFiles");

    if (documentInput) {
        documentInput.value = "";
    }

    const selectedDocuments = byId("brdCreateSelectedDocuments");

    if (selectedDocuments) {
        selectedDocuments.hidden = true;
    }

    const selectedDocumentsList =
        byId("brdCreateSelectedDocumentsList");

    if (selectedDocumentsList) {
        selectedDocumentsList.innerHTML = "";
    }

    // Hide edit-only documents
    const existingDocuments = byId("brdEditExistingDocuments");

    if (existingDocuments) {
        existingDocuments.hidden = true;
    }

    const existingDocumentsList =
        byId("brdEditExistingDocumentsList");

    if (existingDocumentsList) {
        existingDocumentsList.innerHTML = "";
    }

    // Clear messages
    const formMessage = byId("brdFormMessage");

    if (formMessage) {
        formMessage.textContent = "";
        formMessage.hidden = true;
    }

    const documentMessage = byId("brdCreateDocumentMessage");

    if (documentMessage) {
        documentMessage.textContent = "";
    }

    // Hide generated BRD code
    const createdCode = byId("brdCreatedCode");

    if (createdCode) {
        createdCode.hidden = true;
    }

    // Open modal
    modal.hidden = false;
    modal.classList.add("active");
}


/* =========================================================
   INITIALIZE CREATE BRD BUTTON
========================================================= */

function initializeCreateBrdButton() {

    const addButton = byId("addBrdButton");

    if (!addButton) {
        console.error("Create New BRD button not found.");
        return;
    }

    addButton.addEventListener("click", function (event) {
        event.preventDefault();
        openCreateBrdModal();
    });

}


/* =========================================================
   CREATE BRD - FORM SUBMISSION
========================================================= */

function showCreateBrdMessage(message, isError) {

    const messageElement = byId("brdFormMessage");

    if (!messageElement) return;

    messageElement.textContent = message;
    messageElement.hidden = false;

    messageElement.classList.toggle("error", !!isError);
    messageElement.classList.toggle("success", !isError);
}


/* =========================================================
   CREATE BRD - SAVE
========================================================= */

async function submitCreateBrd(event) {

    event.preventDefault();

    const form = byId("brdForm");
    const saveButton = byId("saveBrdButton");

    if (!form || !saveButton) return;

    // Create mode only
    const editBrdId = byId("editBrdId");

    if (editBrdId && editBrdId.value) {
        return;
    }

    // HTML required-field validation
    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }

    const title = (byId("brdTitle").value || "").trim();
    const stateId = byId("brdState").value;
    const projectId = byId("brdProject").value;
    const priorityId = byId("brdPriority").value;

    const spocIds = getSelectedSpocIds();

    if (!title) {
        showCreateBrdMessage("BRD title is required.", true);
        return;
    }

    // if (!spocIds || spocIds.length === 0) {
    //     showCreateBrdMessage("Please select at least one SPOC.", true);
    //     return;
    // }

    const filesInput = byId("brdCreateDocumentFiles");
    const selectedFiles = filesInput
        ? Array.from(filesInput.files)
        : [];

        if (selectedFiles.length === 0) {
            showCreateBrdMessage(
                "Please upload at least one BRD document.",
                true
            );

            if (filesInput) {
                filesInput.focus();
            }

            return;
        }



    saveButton.disabled = true;
    saveButton.textContent = "Saving...";

    try {

        showCreateBrdMessage("Creating BRD...", false);

        // -------------------------------------------------
        // STEP 1: CREATE BRD
        // -------------------------------------------------

        const payload = {
            brd_title: title,
            brd_description:
                (byId("brdDescription").value || "").trim(),

            requirement_details:
                (byId("brdRequirementDetails").value || "").trim(),

            priority_id: priorityId || null,

            spoc_ids: spocIds,

            remarks:
                (byId("brdRemarks").value || "").trim(),

            state_id: stateId,
            project_id: projectId
        };

        const createResponse = await fetch("/api/brd/create", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json"
            },
            credentials: "same-origin",
            body: JSON.stringify(payload)
        });

        const createResult = await createResponse.json();

        if (!createResponse.ok || !createResult.success) {
            throw new Error(
                createResult.message || "Unable to create BRD."
            );
        }

        // -------------------------------------------------
        // STEP 2: GET CREATED BRD ID
        // -------------------------------------------------

        const resultData = createResult.data || {};

        const brdId =
            resultData.brd_id ||
            resultData.BRD_ID ||
            resultData.id;

        if (!brdId) {
            throw new Error(
                "BRD was created, but the response did not contain brd_id. " +
                "Please check the sp_create_brd output."
            );
        }

        // Display generated BRD code if returned
        const brdCode =
            resultData.brd_code ||
            resultData.BRD_CODE ||
            "";

        const createdCode = byId("brdCreatedCode");
        const createdCodeValue = byId("brdCreatedCodeValue");

        if (brdCode && createdCode && createdCodeValue) {
            createdCodeValue.textContent = brdCode;
            createdCode.hidden = false;
        }

        // -------------------------------------------------
        // STEP 3: UPLOAD DOCUMENTS
        // -------------------------------------------------

        if (selectedFiles.length > 0) {

            showCreateBrdMessage(
                "BRD created. Uploading documents...",
                false
            );

            const formData = new FormData();

            formData.append("brd_id", brdId);
            formData.append(
                "document_type",
                "Requirement Document"
            );
            formData.append("version_number", "1");

            selectedFiles.forEach(function (file) {
                formData.append("documents", file);
            });

            const uploadResponse = await fetch(
                "/api/brd/documents/upload",
                {
                    method: "POST",
                    credentials: "same-origin",
                    body: formData
                }
            );

            const uploadResult = await uploadResponse.json();

            if (!uploadResponse.ok || !uploadResult.success) {

                showCreateBrdMessage(
                    "BRD created successfully, but document upload failed: " +
                    (uploadResult.message || "Unknown upload error.") +
                    " Do not submit the form again.",
                    true
                );

                saveButton.disabled = true;
                saveButton.textContent = "BRD Created";

                await loadBrdRecords({});

                return;
            }
        }

        // -------------------------------------------------
        // STEP 4: SUCCESS
        // -------------------------------------------------

        showCreateBrdMessage(
            "BRD created successfully.",
            false
        );

        if (typeof showBrdToast === "function") {
            showBrdToast(
                selectedFiles.length > 0
                    ? "BRD created and documents uploaded successfully."
                    : "BRD created successfully.",
                "success"
            );
        }

        await loadBrdRecords({});

        // Close modal after successful save
        closeBrdModal();

    } catch (error) {

        console.error("Create BRD error:", error);

        showCreateBrdMessage(
            error.message || "Unable to create BRD.",
            true
        );

    } finally {

        if (saveButton && saveButton.textContent !== "BRD Created") {
            saveButton.disabled = false;
            saveButton.textContent = "Save BRD";
        }
    }
}


/* =========================================================
   INITIALIZE CREATE BRD FORM
========================================================= */

function initializeCreateBrdForm() {

    const form = byId("brdForm");

    if (!form) {
        console.error("BRD form not found.");
        return;
    }

    form.addEventListener("submit", submitCreateBrd);
}




    /* =====================================================
       40. INITIALIZE BRD PAGE
    ===================================================== */

    async function initializeBrdPage() {

        console.log("BRD Management page initialized.");

        initializeFilterEvents();

        initializeGridEvents();

        initializeBrdDetailsEvents();
           // Initialize searchable multi-SPOC dropdown
         initializeBrdSpocDropdown();
         initializeBrdModalEvents();
         initializeCreateBrdButton();
         initializeCreateBrdForm();


        await loadMasterData();

        await loadBrdRecords({});


    // Export BRD Details PDF
    const exportPdfButton = byId("exportBrdDetailsPdfButton");

    if (exportPdfButton) {
        exportPdfButton.addEventListener("click", function () {
            exportBrdDetailsPdf();
        });
    }

    }


    /* =====================================================
       41. PAGE LOAD EVENT
    ===================================================== */

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initializeBrdPage
        );

    } else {

        initializeBrdPage();
    }


    /* =====================================================
       42. EXPOSE MASTER DATA FOR DEBUGGING
    ===================================================== */

    window.BRD_MASTER = {

        get priorities() {
            return priorities;
        },

        get spocs() {
            return spocs;
        },

        get states() {
            return states;
        },

        get projects() {
            return projects;
        },

        get statuses() {
            return statuses;
        },

        getFilters: getBrdFilterValues,

        reload: loadMasterData,

        reloadRecords: function () {
            return loadBrdRecords(getBrdFilterValues());
        }
    };


})();
