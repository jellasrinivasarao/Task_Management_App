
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
        DOCUMENT_VIEW: "/api/brd/documents/",
        ASSIGNMENT_HISTORY: "/api/brd/assignments/",
        STATUS_HISTORY: "/api/brd/",

        UPDATE: "/api/brd/update/",
        DEACTIVATE: "/api/brd/deactivate/"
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

    let brdSpocDropdownInitialized = false;


    /* =====================================================
       4. COMMON HTML ELEMENT FUNCTION
    ===================================================== */

    function byId(id) {
        return document.getElementById(id);
    }

    /* =====================================================
   BRD ROLE-BASED PERMISSIONS
===================================================== */

const brdPageElement = byId("brdPage");

const BRD_PERMISSIONS = {
    canView: brdPageElement?.dataset.canView === "true",
    canAdd: brdPageElement?.dataset.canAdd === "true",
    canEdit: brdPageElement?.dataset.canEdit === "true",
    canDelete: brdPageElement?.dataset.canDelete === "true",
    canApprove: brdPageElement?.dataset.canApprove === "true",
    canUpload: brdPageElement?.dataset.canUpload === "true",
    canDownload: brdPageElement?.dataset.canDownload === "true"
};

function hasBrdPermission(action) {
    return BRD_PERMISSIONS[action] === true;
}

function showBrdPermissionDenied() {
    showBrdToast(
        "You do not have permission to perform this action.",
        "error"
    );
}
      

    /* =====================================================
       5. COMMON API REQUEST FUNCTION
    ===================================================== */


    async function apiRequest(url, options) {

        options = options || {};

        const method = options.method || "GET";

        const headers = Object.assign(
            {
                "Accept": "application/json"
            },
            options.headers || {}
        );

        const requestOptions = {
            method: method,
            credentials: "same-origin",
            headers: headers
        };

        if (options.body) {
            requestOptions.body = options.body;
        }

        const response = await fetch(url, requestOptions);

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
                result.message || "Unable to process request."
            );
        }

        return result;
    }


    /* =====================================================
       6. EXTRACT API DATA
    ===================================================== */

    function getApiData(result) {

        if (!result || !Array.isArray(result.data)) {
            return [];
        }

        return result.data;
    }


    function getApiObject(result) {

        if (
            !result ||
            !result.data ||
            Array.isArray(result.data) ||
            typeof result.data !== "object"
        ) {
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

            if (
                value !== undefined &&
                value !== null &&
                value !== ""
            ) {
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

            // Assign to the global master variable.
            spocs = getApiData(result);

            const activeSpocs = spocs.filter(function (spoc) {
                return Number(spoc.is_active) === 1;
            });

            const filter = byId("brdSpocFilter");

            if (filter) {

                filter.innerHTML = "";

                const defaultOption =
                    document.createElement("option");

                defaultOption.value = "";
                defaultOption.textContent = "All SPOCs";

                filter.appendChild(defaultOption);

                activeSpocs.forEach(function (spoc) {

                    const option =
                        document.createElement("option");

                    option.value = spoc.spoc_id;
                    option.textContent = spoc.spoc_name;

                    filter.appendChild(option);
                });
            }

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

        [
            "brdPriorityFilter",
            "brdStatusFilter",
            "brdSpocFilter",
            "brdStateFilter"
        ].forEach(function (id) {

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

        [
            "brdPriorityFilter",
            "brdStatusFilter",
            "brdSpocFilter",
            "brdStateFilter"
        ].forEach(function (id) {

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



/* =====================================================
   21. OPEN EDIT MODAL
===================================================== */

// async function openEditBrd(brdId) {

//     try {

//         // STEP 1: Ensure master dropdown data is loaded.
//         await loadMasterData();

//         // STEP 2: Get BRD details.
//         const response = await apiRequest(
//             API.DETAILS + encodeURIComponent(brdId)
//         );

//         const brd = getApiObject(response);

//         if (!brd) {
//             showBrdToast("BRD details not found.", "error");
//             return;
//         }

//         // STEP 3: Populate text fields.
//         byId("editBrdId").value = brd.brd_id || "";
//         byId("brdTitle").value = brd.brd_title || "";

//         byId("brdDescription").value =
//             brd.brd_description || "";

//         byId("brdRequirementDetails").value =
//             brd.requirement_details || "";

//         // STEP 4: Populate dropdown values.
//         const dropdownValues = {
//             brdState: brd.state_id,
//             brdProject: brd.project_id,
//             brdPriority: brd.priority_id
//         };

//         Object.keys(dropdownValues).forEach(function (id) {

//             const element = byId(id);

//             if (!element) {
//                 return;
//             }

//             const selectedValue =
//                 dropdownValues[id] == null
//                     ? ""
//                     : String(dropdownValues[id]);

//             element.value = selectedValue;

//             element.dispatchEvent(
//                 new Event("change", { bubbles: true })
//             );
//         });

//         // STEP 5: Load existing SPOC assignments.
//         await loadExistingBrdSpocs(brdId);

//         await loadExistingBrdDocuments(brdId);

//         // STEP 6: Update modal headings and button.
//         byId("brdModalTitle").textContent = "Edit BRD";

//         byId("brdModalSubtitle").textContent =
//             "Update BRD details and SPOC assignments.";

//         byId("saveBrdButton").textContent = "Update BRD";

//         // STEP 7: Display modal.
//         const modal = byId("brdModal");

//         modal.hidden = false;
//         modal.classList.add("active");

//     } catch (error) {

//         console.error("Edit BRD error:", error);

//         showBrdToast(
//             error.message || "Unable to load BRD details.",
//             "error"
//         );
//     }
// }

async function openEditBrd(brdId) {

    // Check BRD edit permission
    if (!hasBrdPermission("canEdit")) {
        showBrdPermissionDenied();
        return;
    }

    try {

        // STEP 1: Ensure master dropdown data is loaded.
        await loadMasterData();

        // STEP 2: Get BRD details.
        const response = await apiRequest(
            API.DETAILS + encodeURIComponent(brdId)
        );

        const brd = getApiObject(response);

        if (!brd) {
            showBrdToast("BRD details not found.", "error");
            return;
        }

        // STEP 3: Populate text fields.
        byId("editBrdId").value = brd.brd_id || "";
        byId("brdTitle").value = brd.brd_title || "";

        byId("brdDescription").value =
            brd.brd_description || "";

        byId("brdRequirementDetails").value =
            brd.requirement_details || "";

        // STEP 4: Populate dropdown values.
        const dropdownValues = {
            brdState: brd.state_id,
            brdProject: brd.project_id,
            brdPriority: brd.priority_id
        };

        Object.keys(dropdownValues).forEach(function (id) {

            const element = byId(id);

            if (!element) {
                return;
            }

            const selectedValue =
                dropdownValues[id] == null
                    ? ""
                    : String(dropdownValues[id]);

            element.value = selectedValue;

            element.dispatchEvent(
                new Event("change", { bubbles: true })
            );
        });

        // STEP 5: Load existing SPOC assignments.
        await loadExistingBrdSpocs(brdId);

        await loadExistingBrdDocuments(brdId);

        // STEP 6: Update modal headings and button.
        byId("brdModalTitle").textContent = "Edit BRD";

        byId("brdModalSubtitle").textContent =
            "Update BRD details and SPOC assignments.";

        byId("saveBrdButton").textContent = "Update BRD";

        // STEP 7: Display modal.
        const modal = byId("brdModal");

        modal.hidden = false;
        modal.classList.add("active");

    } catch (error) {

        console.error("Edit BRD error:", error);

        showBrdToast(
            error.message || "Unable to load BRD details.",
            "error"
        );
    }
}



    /* =====================================================
       22. LOAD EXISTING SPOC ASSIGNMENTS
    ===================================================== */

    async function loadExistingBrdSpocs(brdId) {

        const response = await apiRequest(
            API.ASSIGNMENTS +
            encodeURIComponent(brdId) +
            "/assignments"
        );

        const assignments = getApiData(response);

        const activeSpocIds = assignments
            .filter(function (item) {
                return Number(item.is_active) === 1;
            })
            .map(function (item) {
                return String(item.spoc_id);
            });

        setSelectedSpocIds(activeSpocIds);
    }

     
/* =====================================================
   LOAD EXISTING BRD DOCUMENTS
===================================================== */

async function loadExistingBrdDocuments(brdId) {

    const wrapper = byId("brdEditExistingDocuments");
    const list = byId("brdEditExistingDocumentsList");

    if (!wrapper || !list) {
        return;
    }

    list.innerHTML = "";

    const response = await apiRequest(
        "/api/brd/documents/" + encodeURIComponent(brdId)
    );

    const documents = getApiData(response) || [];

    if (!documents.length) {
        wrapper.hidden = true;
        return;
    }

    wrapper.hidden = false;

    documents.forEach(function (doc) {

        const item = document.createElement("div");
        item.className = "brd-selected-file-item";

        const name = document.createElement("span");
        name.textContent = doc.document_name || doc.file_name || "Document";

        const actions = document.createElement("div");

        const viewButton = document.createElement("button");
        viewButton.type = "button";
        viewButton.textContent = "View";
        viewButton.className = "brd-btn brd-btn-light";

        viewButton.addEventListener("click", function () {
            window.open(
                "/api/brd/documents/" +
                encodeURIComponent(brdId) + "/" +
                encodeURIComponent(doc.document_id) +
                "/view",
                "_blank"
            );
        });

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.textContent = "Remove";
        removeButton.className = "brd-remove-file-btn";

        removeButton.addEventListener("click", async function () {

            if (!confirm("Are you sure you want to remove this document?")) {
                return;
            }

            try {

                await apiRequest(
                    "/api/brd/documents/" +
                    encodeURIComponent(doc.document_id) +
                    "/deactivate",
                    {
                        method: "POST"
                    }
                );

                showBrdToast("Document removed successfully.", "success");

                await loadExistingBrdDocuments(brdId);

            } catch (error) {

                console.error("Remove document error:", error);

                showBrdToast(
                    error.message || "Unable to remove document.",
                    "error"
                );
            }
        });

        actions.appendChild(viewButton);
        actions.appendChild(removeButton);

        item.appendChild(name);
        item.appendChild(actions);

        list.appendChild(item);
    });
}

    /* =====================================================
       23. DEACTIVATE BRD
    ===================================================== */

    // async function deactivateBrd(brdId) {

    //     if (!confirm(
    //         "Are you sure you want to deactivate this BRD?"
    //     )) {
    //         return;
    //     }

    //     try {

    //         const response = await fetch(
    //             API.DEACTIVATE + encodeURIComponent(brdId),
    //             {
    //                 method: "POST",
    //                 credentials: "same-origin",
    //                 headers: {
    //                     "Content-Type": "application/json"
    //                 },
    //                 body: JSON.stringify({
    //                     remarks: "BRD deactivated from BRD Management"
    //                 })
    //             }
    //         );

    //         const result = await response.json();

    //         if (!response.ok || result.success === false) {
    //             throw new Error(
    //                 result.message || "Unable to deactivate BRD."
    //             );
    //         }

    //         showBrdToast(
    //             result.message || "BRD deactivated successfully.",
    //             "success"
    //         );

    //         await loadBrdRecords(getBrdFilterValues());

    //     } catch (error) {

    //         console.error("Deactivate BRD error:", error);

    //         showBrdToast(
    //             error.message || "BRD deactivation failed.",
    //             "error"
    //         );
    //     }
    // }

    async function deactivateBrd(brdId) {

        // Check BRD delete permission
        if (!hasBrdPermission("canDelete")) {
            showBrdPermissionDenied();
            return;
        }

        if (!confirm(
            "Are you sure you want to deactivate this BRD?"
        )) {
            return;
        }

        try {

            const response = await fetch(
                API.DEACTIVATE + encodeURIComponent(brdId),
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
       24. FORMAT CREATED DATE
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
       25. FORMAT DETAILS DATE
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
       26. GET PROGRESS HTML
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
       27. RENDER BRD GRID
    ===================================================== */

    // function renderBrdGrid() {

    //     const tableBody = byId("brdsTableBody");

    //     if (!tableBody) {
    //         return;
    //     }

    //     if (
    //         !Array.isArray(filteredBrdRecords) ||
    //         filteredBrdRecords.length === 0
    //     ) {

    //         tableBody.innerHTML =
    //             '<tr><td colspan="10" class="text-center">' +
    //             'No BRD records found.</td></tr>';

    //         updatePagination(0);
    //         return;
    //     }

    //     const startIndex = (currentPage - 1) * PAGE_SIZE;

    //     const pageRecords = filteredBrdRecords.slice(
    //         startIndex,
    //         startIndex + PAGE_SIZE
    //     );

    //     let html = "";

    //     pageRecords.forEach(function (row, index) {

    //         const serialNumber = startIndex + index + 1;

    //         const status = row.status_name || "-";

    //         const statusClass = String(status)
    //             .toLowerCase()
    //             .replace(/[^a-z0-9]+/g, "-");

    //         const brdId = escapeHtml(row.brd_id);

    //         html += `
    //             <tr>
    //                 <td>${serialNumber}</td>
    //                 <td>${escapeHtml(row.brd_code || "-")}</td>
    //                 <td>${escapeHtml(row.brd_title || "-")}</td>
    //                 <td>${escapeHtml(row.state_name || "-")}</td>
    //                 <td>${escapeHtml(row.priority_name || "-")}</td>

    //                 <td>
    //                     <span class="brd-status ${escapeHtml(statusClass)}">
    //                         ${escapeHtml(status)}
    //                     </span>
    //                 </td>

    //                 <td>${getProgressHtml(row.progress_percent)}</td>
    //                 <td>${escapeHtml(row.assigned_spocs || "-")}</td>
    //                 <td>${formatBrdDate(row.created_at)}</td>

    //                 <td>
    //                     <div class="brd-grid-actions">

    //                         <button type="button"
    //                                 class="brd-action-btn brd-view-btn"
    //                                 data-action="view"
    //                                 data-brd-id="${brdId}"
    //                                 title="View">
    //                             <i class="fas fa-eye"></i>
    //                         </button>

    //                         <button type="button"
    //                                 class="brd-action-btn brd-edit-btn"
    //                                 data-action="edit"
    //                                 data-brd-id="${brdId}"
    //                                 title="Edit">
    //                             <i class="fas fa-pencil-alt"></i>
    //                         </button>

    //                         <button type="button"
    //                                 class="brd-action-btn brd-toggle-btn"
    //                                 data-action="toggle"
    //                                 data-brd-id="${brdId}"
    //                                 title="${Number(row.is_active) === 1 ? "Deactivate" : "Activate"}">
    //                             <i class="fas fa-power-off"></i>
    //                         </button>

    //                         <button type="button"
    //                                 class="brd-action-btn brd-document-btn"
    //                                 data-action="document"
    //                                 data-brd-id="${brdId}"
    //                                 title="Document View">
    //                             <i class="fas fa-file-alt"></i>
    //                         </button>

    //                     </div>
    //                 </td>
    //             </tr>
    //         `;
    //     });

    //     tableBody.innerHTML = html;

    //     updatePagination(filteredBrdRecords.length);
    // }
function renderBrdGrid() {

        const tableBody = byId("brdsTableBody");

        if (!tableBody) {
            return;
        }

        if (
            !Array.isArray(filteredBrdRecords) ||
            filteredBrdRecords.length === 0
        ) {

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

            const brdId = escapeHtml(row.brd_id);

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

                            ${hasBrdPermission("canView") ? `
                                <button type="button"
                                        class="brd-action-btn brd-view-btn"
                                        data-action="view"
                                        data-brd-id="${brdId}"
                                        title="View">
                                    <i class="fas fa-eye"></i>
                                </button>
                            ` : ""}

                            ${hasBrdPermission("canEdit") ? `
                                <button type="button"
                                        class="brd-action-btn brd-edit-btn"
                                        data-action="edit"
                                        data-brd-id="${brdId}"
                                        title="Edit">
                                    <i class="fas fa-pencil-alt"></i>
                                </button>
                            ` : ""}

                            ${hasBrdPermission("canDelete") ? `
                                <button type="button"
                                        class="brd-action-btn brd-toggle-btn"
                                        data-action="toggle"
                                        data-brd-id="${brdId}"
                                        title="${Number(row.is_active) === 1 ? "Deactivate" : "Activate"}">
                                    <i class="fas fa-power-off"></i>
                                </button>
                            ` : ""}

                            ${hasBrdPermission("canView") ? `
                                <button type="button"
                                        class="brd-action-btn brd-document-btn"
                                        data-action="document"
                                        data-brd-id="${brdId}"
                                        title="Document View">
                                    <i class="fas fa-file-alt"></i>
                                </button>
                            ` : ""}

                        </div>
                    </td>
                </tr>
            `;
        });

        tableBody.innerHTML = html;

        updatePagination(filteredBrdRecords.length);
    }

    /* =====================================================
       28. UPDATE PAGINATION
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
       29. SUMMARY CARDS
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

            if (
                row.is_overdue !== undefined &&
                row.is_overdue !== null
            ) {

                hasOverdueData = true;

                if (
                    Number(row.is_overdue) === 1 ||
                    row.is_overdue === true
                ) {
                    overdue++;
                }
            }
        });

        [
            ["totalBrdsCount", total],
            ["pendingBrdsCount", pending],
            ["inProgressBrdsCount", inProgress],
            ["completedBrdsCount", completed]
        ].forEach(function (item) {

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
       30. DETAILS COMMON HELPERS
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
       31. RENDER BRD OVERVIEW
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
       32. RENDER ASSIGNED SPOCS

       HTML order:
       #, SPOC, Assigned By, Assigned Date,
       Status, Progress, Remarks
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
                Number(row.is_active) === 1 ? "Active" : "Inactive"
            );

            const progress = getValue(
                row,
                ["progress_percentage", "progress_percent"],
                "-"
            );

            const remarks = getValue(
                row,
                ["remarks"],
                "-"
            );

            html += `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHtml(spocName)}</td>
                    <td>${escapeHtml(assignedBy)}</td>
                    <td>${escapeHtml(assignedDate)}</td>
                    <td>${escapeHtml(status)}</td>
                    <td>${escapeHtml(progress === "-" ? "-" : progress + "%")}</td>
                    <td>${escapeHtml(remarks)}</td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    }


    /* =====================================================
       33. RENDER DAILY UPDATES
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

            const attachments = getValue(
                row,
                ["attachments", "attachment_url", "file_path"],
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
                    <td>${escapeHtml(attachments)}</td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    }


    /* =====================================================
       34. RENDER DOCUMENTS IN DETAILS POPUP
       
       Uploaded documents are not static assets.
       Use the secure backend view endpoint.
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

            const documentName = getValue(
                doc,
                ["document_name", "file_name"],
                "Document"
            );

            const uploadedDate = getValue(
                doc,
                ["uploaded_at", "created_at"],
                "-"
            );

            const documentId = getValue(
                doc,
                ["document_id"],
                ""
            );

            let documentUrl = "";

            if (documentId && currentBrdId) {

                documentUrl =
                    API.DOCUMENT_VIEW +
                    encodeURIComponent(currentBrdId) +
                    "/" +
                    encodeURIComponent(documentId) +
                    "/view";
            }

            html += `
                <div class="brd-document-item">

                    <div class="brd-document-info">

                        <strong>${escapeHtml(documentName)}</strong>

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
                                    <a href="${documentUrl}"
                                       target="_blank"
                                       rel="noopener noreferrer">
                                        View
                                    </a>
                                  `
                                : `
                                    <span class="brd-document-unavailable">
                                        Document unavailable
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
       35. OPEN SEPARATE BRD DOCUMENT VIEW

       Opens a separate browser tab containing the
       document list. Each View link calls the secure
       backend file-serving route.
    ===================================================== */

    async function openBrdDocumentView(brdId) {

        // Open immediately to avoid popup blocking.
        const viewWindow = window.open("about:blank", "_blank");

        if (!viewWindow) {

            alert(
                "Please allow popups for this application " +
                "to view BRD documents."
            );

            return;
        }

        viewWindow.document.open();

        viewWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="UTF-8">
                <title>BRD Documents</title>
                <style>
                    body {
                        font-family: Arial, sans-serif;
                        background: #edf2f7;
                        color: #263445;
                        padding: 25px;
                    }

                    h2 {
                        color: #123b68;
                    }

                    .document-container {
                        background: #ffffff;
                        padding: 20px;
                        border-radius: 8px;
                        box-shadow: 0 2px 10px rgba(0,0,0,.08);
                    }

                    table {
                        width: 100%;
                        border-collapse: collapse;
                        margin-top: 15px;
                    }

                    th, td {
                        border: 1px solid #dce4ed;
                        padding: 11px;
                        text-align: left;
                    }

                    th {
                        background: #eaf0f6;
                        color: #123b68;
                    }

                    a {
                        color: #1675b9;
                        font-weight: bold;
                        text-decoration: none;
                    }

                    a:hover {
                        text-decoration: underline;
                    }

                    .empty {
                        padding: 15px;
                        color: #667788;
                    }
                </style>
            </head>
            <body>
                <div class="document-container">
                    <h2>BRD Documents</h2>
                    <p>Loading documents...</p>
                </div>
            </body>
            </html>
        `);

        viewWindow.document.close();

        try {

            const result = await apiRequest(
                API.DOCUMENTS + encodeURIComponent(brdId)
            );

            const documents = getApiData(result);

            if (!documents.length) {

                viewWindow.document.querySelector(
                    ".document-container"
                ).innerHTML =
                    "<h2>BRD Documents</h2>" +
                    '<div class="empty">No documents available.</div>';

                return;
            }

            let rows = "";

            documents.forEach(function (doc) {

                const documentId = getValue(
                    doc,
                    ["document_id"],
                    ""
                );

                const name = getValue(
                    doc,
                    ["document_name", "file_name"],
                    "Document"
                );

                const type = getValue(
                    doc,
                    ["document_type"],
                    "-"
                );

                const version = getValue(
                    doc,
                    ["version_number"],
                    "-"
                );

                const uploaded = formatDetailsDate(
                    getValue(
                        doc,
                        ["uploaded_at", "created_at"],
                        null
                    )
                );

                const uploadedBy = getValue(
                    doc,
                    ["uploaded_by_name", "uploaded_by"],
                    "-"
                );

                const reviewStatus = getValue(
                    doc,
                    ["review_status"],
                    "-"
                );

                const viewUrl = documentId
                    ? API.DOCUMENT_VIEW +
                      encodeURIComponent(brdId) +
                      "/" +
                      encodeURIComponent(documentId) +
                      "/view"
                    : "";

                rows += `
                    <tr>
                        <td>${escapeHtml(name)}</td>
                        <td>${escapeHtml(type)}</td>
                        <td>${escapeHtml(version)}</td>
                        <td>${escapeHtml(uploaded)}</td>
                        <td>${escapeHtml(uploadedBy)}</td>
                        <td>${escapeHtml(reviewStatus)}</td>
                        <td>
                            ${
                                viewUrl
                                    ? `
                                        <a href="${viewUrl}"
                                           target="_blank"
                                           rel="noopener noreferrer">
                                            View Document
                                        </a>
                                      `
                                    : "-"
                            }
                        </td>
                    </tr>
                `;
            });

            viewWindow.document.open();

            viewWindow.document.write(`
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <title>BRD Documents</title>
                    <style>
                        body {
                            font-family: Arial, sans-serif;
                            background: #edf2f7;
                            color: #263445;
                            padding: 25px;
                        }

                        h2 {
                            color: #123b68;
                        }

                        .document-container {
                            background: #fff;
                            padding: 20px;
                            border-radius: 8px;
                            box-shadow: 0 2px 10px rgba(0,0,0,.08);
                            overflow-x: auto;
                        }

                        table {
                            width: 100%;
                            border-collapse: collapse;
                            margin-top: 15px;
                            background: #fff;
                        }

                        th, td {
                            border: 1px solid #dce4ed;
                            padding: 11px;
                            text-align: left;
                            vertical-align: top;
                        }

                        th {
                            background: #eaf0f6;
                            color: #123b68;
                            white-space: nowrap;
                        }

                        a {
                            color: #1675b9;
                            font-weight: bold;
                            text-decoration: none;
                            white-space: nowrap;
                        }

                        a:hover {
                            text-decoration: underline;
                        }
                    </style>
                </head>
                <body>
                    <div class="document-container">
                        <h2>BRD Documents</h2>
                        <table>
                            <thead>
                                <tr>
                                    <th>Document Name</th>
                                    <th>Type</th>
                                    <th>Version</th>
                                    <th>Uploaded Date</th>
                                    <th>Uploaded By</th>
                                    <th>Review Status</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rows}
                            </tbody>
                        </table>
                    </div>
                </body>
                </html>
            `);

            viewWindow.document.close();

        } catch (error) {

            console.error("Document view error:", error);

            if (!viewWindow.closed) {

                viewWindow.document.body.textContent =
                    error.message || "Unable to load BRD documents.";
            }
        }
    }


    /* =====================================================
       36. RENDER STATUS HISTORY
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

                    <td>${escapeHtml(
                        getValue(row, ["old_status_name"], "-")
                    )}</td>

                    <td>${escapeHtml(
                        getValue(row, ["new_status_name"], "-")
                    )}</td>

                    <td>${escapeHtml(
                        getValue(
                            row,
                            ["created_by_name", "updated_by_name", "created_by"],
                            "-"
                        )
                    )}</td>

                    <td>${escapeHtml(
                        formatDetailsDate(row.created_at)
                    )}</td>

                    <td>${escapeHtml(
                        getValue(row, ["remarks"], "-")
                    )}</td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    }


    /* =====================================================
       37. RENDER ASSIGNMENT HISTORY

       Six columns:
       #, SPOC, Action, Changed By, Changed Date, Remarks

       Uses common field alternatives because the exact
       history procedure response fields must be verified.
    ===================================================== */

    function renderBrdAssignmentHistory(records) {

        const tbody = byId("detailBrdAssignmentHistory");

        if (!tbody) {
            return;
        }

        if (!Array.isArray(records) || records.length === 0) {

            setTableMessage(
                "detailBrdAssignmentHistory",
                "No assignment history available.",
                6
            );

            return;
        }

        let html = "";

        records.forEach(function (row, index) {

            const spocName = getValue(
                row,
                ["spoc_name", "assigned_spoc_name"],
                "-"
            );

            const action = getValue(
                row,
                [
                    "action_name",
                    "action",
                    "history_action",
                    "status_name",
                    "assignment_status"
                ],
                "-"
            );

            const changedBy = getValue(
                row,
                [
                    "changed_by_name",
                    "updated_by_name",
                    "created_by_name",
                    "assigned_by_name",
                    "changed_by",
                    "updated_by",
                    "created_by"
                ],
                "-"
            );

            const changedDate = formatDetailsDate(
                getValue(
                    row,
                    [
                        "changed_at",
                        "updated_at",
                        "created_at",
                        "assigned_at",
                        "history_date"
                    ],
                    null
                )
            );

            const remarks = getValue(
                row,
                [
                    "remarks",
                    "change_remarks",
                    "history_remarks",
                    "description"
                ],
                "-"
            );

            html += `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHtml(spocName)}</td>
                    <td>${escapeHtml(action)}</td>
                    <td>${escapeHtml(changedBy)}</td>
                    <td>${escapeHtml(changedDate)}</td>
                    <td>${escapeHtml(remarks)}</td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    }


    /* =====================================================
       38. LOAD ASSIGNMENT HISTORY API

       Existing backend route:
       GET /api/brd/assignments/<assignment_id>/history

       History is loaded separately for each assignment.
    ===================================================== */

    async function loadBrdAssignmentHistory(assignments) {

        const tbody = byId("detailBrdAssignmentHistory");

        if (!tbody) {
            return;
        }

        if (!Array.isArray(assignments) || assignments.length === 0) {

            renderBrdAssignmentHistory([]);
            return;
        }

        const historyRequests = assignments.map(
            async function (assignment) {

                const assignmentId = getValue(
                    assignment,
                    ["assignment_id", "brd_assignment_id"],
                    null
                );

                if (!assignmentId) {
                    return [];
                }

                const result = await apiRequest(
                    API.ASSIGNMENT_HISTORY +
                    encodeURIComponent(assignmentId) +
                    "/history"
                );

                const historyRecords = getApiData(result);

                return historyRecords.map(function (history) {

                    const historyRow = Object.assign({}, history);

                    if (!historyRow.spoc_name) {
                        historyRow.spoc_name = getValue(
                            assignment,
                            ["spoc_name"],
                            "-"
                        );
                    }

                    return historyRow;
                });
            }
        );

        const results = await Promise.allSettled(historyRequests);

        const allHistory = [];

        let failedRequests = 0;

        results.forEach(function (result) {

            if (result.status === "fulfilled") {

                allHistory.push.apply(allHistory, result.value);

            } else {

                failedRequests++;

                console.error(
                    "Assignment history API request failed:",
                    result.reason
                );
            }
        });

        renderBrdAssignmentHistory(allHistory);

        if (failedRequests > 0) {

            console.warn(
                failedRequests +
                " assignment history request(s) failed."
            );
        }
    }


    /* =====================================================
       39. LOAD BRD DETAILS

       Loads:
       1. BRD overview
       2. Assigned SPOCs
       3. Daily updates
       4. Documents
       5. Status history
       6. Assignment history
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


        /* BRD OVERVIEW */

        try {

            const details = getApiObject(responseData.details);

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


        /* ASSIGNED SPOCS */

        let assignmentRecords = [];

        if (responseData.assignments) {

            assignmentRecords = getApiData(
                responseData.assignments
            );

            renderBrdAssignments(assignmentRecords);

        } else {

            setTableMessage(
                "detailBrdAssignments",
                "Unable to load assigned SPOCs.",
                7
            );
        }


        /* DAILY UPDATES */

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


        /* DOCUMENTS */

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


        /* STATUS HISTORY */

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


        /* ASSIGNMENT HISTORY */

        if (responseData.assignments) {

            await loadBrdAssignmentHistory(assignmentRecords);

        } else {

            setTableMessage(
                "detailBrdAssignmentHistory",
                "Unable to load assignment history.",
                6
            );
        }
    }


    /* =====================================================
       40. EXPORT BRD DETAILS TO PDF
    ===================================================== */

    // function exportBrdDetailsPdf() {

    //     const modal = byId("brdDetailsModal");

    //     if (!modal || modal.hidden) {

    //         alert("Please open a BRD before exporting.");
    //         return;
    //     }

    //     const modalBody = modal.querySelector(".brd-modal-body");

    //     if (!modalBody) {

    //         alert("BRD details are not available for export.");
    //         return;
    //     }

    //     const title = currentBrdDetails
    //         ? getValue(
    //             currentBrdDetails,
    //             ["brd_title"],
    //             "BRD Details"
    //         )
    //         : "BRD Details";

    //     const code = currentBrdDetails
    //         ? getValue(
    //             currentBrdDetails,
    //             ["brd_code"],
    //             ""
    //         )
    //         : "";

    //     const printWindow = window.open(
    //         "",
    //         "_blank",
    //         "width=1100,height=800"
    //     );

    //     if (!printWindow) {

    //         alert(
    //             "The PDF export window was blocked. " +
    //             "Please allow popups for this application."
    //         );

    //         return;
    //     }

    //     const printableContent = modalBody.cloneNode(true);

    //     printableContent.querySelectorAll(
    //         "button, input, select, textarea"
    //     ).forEach(function (element) {
    //         element.remove();
    //     });

    //     printableContent.querySelectorAll(
    //         ".brd-no-print"
    //     ).forEach(function (element) {
    //         element.remove();
    //     });

    //     const reportHtml = `
    //         <!DOCTYPE html>
    //         <html>
    //         <head>
    //             <meta charset="UTF-8">
    //             <title>${escapeHtml(code)} - ${escapeHtml(title)}</title>

    //             <style>
    //                 * {
    //                     box-sizing: border-box;
    //                 }

    //                 body {
    //                     font-family: Arial, sans-serif;
    //                     color: #263445;
    //                     margin: 20px;
    //                     font-size: 11px;
    //                 }

    //                 .pdf-header {
    //                     border-bottom: 2px solid #123b68;
    //                     padding-bottom: 12px;
    //                     margin-bottom: 18px;
    //                 }

    //                 .pdf-header h1 {
    //                     margin: 0 0 6px;
    //                     color: #123b68;
    //                     font-size: 22px;
    //                 }

    //                 .pdf-header p {
    //                     margin: 3px 0;
    //                     color: #526477;
    //                 }

    //                 .brd-detail-section {
    //                     margin-bottom: 20px;
    //                     page-break-inside: avoid;
    //                 }

    //                 .brd-detail-section h3 {
    //                     font-size: 14px;
    //                     color: #123b68;
    //                     border-bottom: 1px solid #d6e0ea;
    //                     padding-bottom: 7px;
    //                     margin-bottom: 10px;
    //                 }

    //                 .brd-details-grid {
    //                     display: grid;
    //                     grid-template-columns: repeat(2, 1fr);
    //                     gap: 8px;
    //                 }

    //                 .brd-detail-item {
    //                     border: 1px solid #dce4ec;
    //                     padding: 8px;
    //                     display: flex;
    //                     gap: 6px;
    //                 }

    //                 .brd-detail-item span {
    //                     font-weight: bold;
    //                 }

    //                 .brd-detail-description {
    //                     margin-top: 12px;
    //                 }

    //                 .brd-detail-description span {
    //                     font-weight: bold;
    //                 }

    //                 .brd-detail-description p {
    //                     white-space: pre-wrap;
    //                     line-height: 1.5;
    //                 }

    //                 .brd-detail-table {
    //                     width: 100%;
    //                     border-collapse: collapse;
    //                     margin-top: 8px;
    //                     font-size: 10px;
    //                 }

    //                 .brd-detail-table th,
    //                 .brd-detail-table td {
    //                     border: 1px solid #d5dee8;
    //                     padding: 7px;
    //                     text-align: left;
    //                     vertical-align: top;
    //                     overflow-wrap: anywhere;
    //                 }

    //                 .brd-detail-table th {
    //                     background: #eaf0f6;
    //                     color: #123b68;
    //                 }

    //                 .brd-detail-table-wrap {
    //                     overflow: visible;
    //                 }

    //                 .brd-status-badge {
    //                     display: inline-block;
    //                     padding: 4px 8px;
    //                     border: 1px solid #ccd7e2;
    //                     border-radius: 4px;
    //                 }

    //                 .brd-document-item {
    //                     border: 1px solid #dce4ec;
    //                     padding: 8px;
    //                     margin-bottom: 6px;
    //                 }

    //                 @page {
    //                     size: A4 landscape;
    //                     margin: 12mm;
    //                 }

    //                 @media print {
    //                     body {
    //                         margin: 0;
    //                     }

    //                     table {
    //                         page-break-inside: auto;
    //                     }

    //                     tr {
    //                         page-break-inside: avoid;
    //                     }
    //                 }
    //             </style>
    //         </head>

    //         <body>

    //             <div class="pdf-header">
    //                 <h1>Business Requirement Document</h1>
    //                 <p><strong>BRD Code:</strong> ${escapeHtml(code)}</p>
    //                 <p><strong>BRD Title:</strong> ${escapeHtml(title)}</p>
    //                 <p><strong>Exported On:</strong> ${escapeHtml(new Date().toLocaleString())}</p>
    //             </div>

    //             ${printableContent.innerHTML}

    //         </body>
    //         </html>
    //     `;

    //     printWindow.document.open();
    //     printWindow.document.write(reportHtml);
    //     printWindow.document.close();

    //     printWindow.onload = function () {

    //         printWindow.focus();
    //         printWindow.print();
    //     };
    // }
    function exportBrdDetailsPdf() {

        // Check BRD download permission
        if (!hasBrdPermission("canDownload")) {
            showBrdPermissionDenied();
            return;
        }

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

        printableContent.querySelectorAll(
            "button, input, select, textarea"
        ).forEach(function (element) {
            element.remove();
        });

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

                    @page {
                        size: A4 landscape;
                        margin: 12mm;
                    }

                    @media print {
                        body {
                            margin: 0;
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
       41. CLOSE BRD DETAILS MODAL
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
       42. GRID ACTION EVENT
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
            openBrdDocumentView(brdId);
            return;
        }
    }


    /* =====================================================
       43. INITIALIZE GRID EVENTS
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
       44. INITIALIZE DETAILS MODAL EVENTS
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

        // Correct HTML button ID.
        const exportButton = byId(
            "exportBrdDetailsPdfButton"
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


    /* =====================================================
       45. SEARCHABLE MULTI-SPOC DROPDOWN
    ===================================================== */

    function getSelectedSpocIds() {

        const select = byId("brdSpocIds");

        if (!select) {
            return [];
        }

        return Array.from(select.options)
            .filter(function (option) {
                return option.selected;
            })
            .map(function (option) {
                return String(option.value);
            });
    }


    function setSelectedSpocIds(ids) {

        const select = byId("brdSpocIds");

        if (!select) {
            return;
        }

        const selectedIds = (Array.isArray(ids) ? ids : [ids])
            .map(function (id) {
                return String(id);
            });

        Array.from(select.options).forEach(function (option) {

            option.selected = selectedIds.includes(
                String(option.value)
            );
        });

        renderSelectedBrdSpocs();
        renderBrdSpocOptions();
    }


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

        const options = Array.from(select.options).filter(
            function (option) {

                return option.value &&
                    option.text.toLowerCase().includes(search);
            }
        );

        container.innerHTML = "";

        options.forEach(function (option) {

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

            checkbox.addEventListener(
                "change",
                function () {

                    option.selected = checkbox.checked;

                    renderSelectedBrdSpocs();

                    renderBrdSpocOptions(
                        byId("brdSpocSearch")
                            ? byId("brdSpocSearch").value
                            : ""
                    );
                }
            );

            label.appendChild(checkbox);
            label.appendChild(text);

            container.appendChild(label);
        });

        if (noResults) {
            noResults.hidden = options.length > 0;
        }
    }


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
            .filter(function (option) {
                return option.selected;
            });

        container.innerHTML = "";

        selectedOptions.forEach(function (option) {

            const chip = document.createElement("span");
            chip.className = "brd-spoc-chip";

            const name = document.createElement("span");
            name.textContent = option.text;

            const removeButton =
                document.createElement("button");

            removeButton.type = "button";
            removeButton.className = "brd-spoc-chip-remove";
            removeButton.textContent = "\u00d7";

            removeButton.setAttribute(
                "aria-label",
                "Remove " + option.text
            );

            removeButton.addEventListener(
                "click",
                function () {

                    option.selected = false;

                    renderSelectedBrdSpocs();

                    const search = byId("brdSpocSearch");

                    renderBrdSpocOptions(
                        search ? search.value : ""
                    );
                }
            );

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
                byId("brdSpocSearch")
                    ? byId("brdSpocSearch").value
                    : ""
            );

            const search = byId("brdSpocSearch");

            if (search) {
                search.focus();
            }
        }
    }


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

        toggle.addEventListener(
            "click",
            function () {
                toggleBrdSpocDropdown();
            }
        );

        search.addEventListener(
            "input",
            function () {
                renderBrdSpocOptions(search.value);
            }
        );

        document.addEventListener(
            "click",
            function (event) {

                if (!wrapper.contains(event.target)) {
                    toggleBrdSpocDropdown(false);
                }
            }
        );

        document.addEventListener(
            "keydown",
            function (event) {

                if (event.key === "Escape") {
                    toggleBrdSpocDropdown(false);
                }
            }
        );

        brdSpocDropdownInitialized = true;

        renderSelectedBrdSpocs();
        renderBrdSpocOptions();
    }


    function populateBrdSpocMultiSelect(spocRecords) {

        const select = byId("brdSpocIds");

        if (!select) {
            return;
        }

        const previouslySelected = getSelectedSpocIds();

        select.innerHTML = "";

        (Array.isArray(spocRecords) ? spocRecords : [])
            .forEach(function (spoc) {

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


    /* =====================================================
       46. BRD MODAL - CLOSE EVENTS
    ===================================================== */

    function closeBrdModal() {

        const modal = byId("brdModal");

        if (!modal) {
            return;
        }

        modal.classList.remove("active");
        modal.hidden = true;
    }


    function initializeBrdModalEvents() {

        const closeButton = byId("closeBrdModal");
        const cancelButton = byId("cancelBrdButton");
        const modal = byId("brdModal");

        if (closeButton) {

            closeButton.addEventListener(
                "click",
                function (event) {

                    event.preventDefault();
                    closeBrdModal();
                }
            );
        }

        if (cancelButton) {

            cancelButton.addEventListener(
                "click",
                function (event) {

                    event.preventDefault();
                    closeBrdModal();
                }
            );
        }

        // Clicking outside the form does not close this modal.
        document.addEventListener(
            "keydown",
            function (event) {

                if (
                    event.key === "Escape" &&
                    modal &&
                    !modal.hidden
                ) {
                    closeBrdModal();
                }
            }
        );
    }


    /* =====================================================
       47. CREATE NEW BRD MODAL
    ===================================================== */

    // function openCreateBrdModal() {

    //     const modal = byId("brdModal");
    //     const form = byId("brdForm");

    //     if (!modal || !form) {
    //         console.error("BRD modal or form element not found.");
    //         return;
    //     }

    //     form.reset();

    //     const editBrdId = byId("editBrdId");

    //     if (editBrdId) {
    //         editBrdId.value = "";
    //     }

    //     const modalTitle = byId("brdModalTitle");
    //     const modalSubtitle = byId("brdModalSubtitle");

    //     if (modalTitle) {
    //         modalTitle.textContent = "Create New BRD";
    //     }

    //     if (modalSubtitle) {
    //         modalSubtitle.textContent =
    //             "Enter the business requirement details.";
    //     }

    //     const saveButton = byId("saveBrdButton");

    //     if (saveButton) {
    //         saveButton.textContent = "Save BRD";
    //         saveButton.disabled = false;
    //     }

    //     setSelectedSpocIds([]);

    //     const spocDropdown = byId("brdSpocDropdownMenu");

    //     if (spocDropdown) {
    //         spocDropdown.hidden = true;
    //     }

    //     const spocToggle = byId("brdSpocDropdownToggle");

    //     if (spocToggle) {
    //         spocToggle.setAttribute("aria-expanded", "false");
    //     }

    //     const documentInput = byId("brdCreateDocumentFiles");

    //     if (documentInput) {
    //         documentInput.value = "";
    //     }

    //     const selectedDocuments =
    //         byId("brdCreateSelectedDocuments");

    //     if (selectedDocuments) {
    //         selectedDocuments.hidden = true;
    //     }

    //     const selectedDocumentsList =
    //         byId("brdCreateSelectedDocumentsList");

    //     if (selectedDocumentsList) {
    //         selectedDocumentsList.innerHTML = "";
    //     }

    //     const existingDocuments =
    //         byId("brdEditExistingDocuments");

    //     if (existingDocuments) {
    //         existingDocuments.hidden = true;
    //     }

    //     const existingDocumentsList =
    //         byId("brdEditExistingDocumentsList");

    //     if (existingDocumentsList) {
    //         existingDocumentsList.innerHTML = "";
    //     }

    //     const formMessage = byId("brdFormMessage");

    //     if (formMessage) {
    //         formMessage.textContent = "";
    //         formMessage.hidden = true;
    //     }

    //     const documentMessage =
    //         byId("brdCreateDocumentMessage");

    //     if (documentMessage) {
    //         documentMessage.textContent = "";
    //     }

    //     const createdCode = byId("brdCreatedCode");

    //     if (createdCode) {
    //         createdCode.hidden = true;
    //     }

    //     modal.hidden = false;
    //     modal.classList.add("active");
    // }
    function openCreateBrdModal() {

    // Check BRD create permission
    if (!hasBrdPermission("canAdd")) {
        showBrdPermissionDenied();
        return;
    }

    const modal = byId("brdModal");
    const form = byId("brdForm");

    if (!modal || !form) {
        console.error("BRD modal or form element not found.");
        return;
    }

    form.reset();

    const editBrdId = byId("editBrdId");

    if (editBrdId) {
        editBrdId.value = "";
    }

    const modalTitle = byId("brdModalTitle");
    const modalSubtitle = byId("brdModalSubtitle");

    if (modalTitle) {
        modalTitle.textContent = "Create New BRD";
    }

    if (modalSubtitle) {
        modalSubtitle.textContent =
            "Enter the business requirement details.";
    }

    const saveButton = byId("saveBrdButton");

    if (saveButton) {
        saveButton.textContent = "Save BRD";
        saveButton.disabled = false;
    }

    setSelectedSpocIds([]);

    const spocDropdown = byId("brdSpocDropdownMenu");

    if (spocDropdown) {
        spocDropdown.hidden = true;
    }

    const spocToggle = byId("brdSpocDropdownToggle");

    if (spocToggle) {
        spocToggle.setAttribute("aria-expanded", "false");
    }

    const documentInput = byId("brdCreateDocumentFiles");

    if (documentInput) {
        documentInput.value = "";
    }

    const selectedDocuments =
        byId("brdCreateSelectedDocuments");

    if (selectedDocuments) {
        selectedDocuments.hidden = true;
    }

    const selectedDocumentsList =
        byId("brdCreateSelectedDocumentsList");

    if (selectedDocumentsList) {
        selectedDocumentsList.innerHTML = "";
    }

    const existingDocuments =
        byId("brdEditExistingDocuments");

    if (existingDocuments) {
        existingDocuments.hidden = true;
    }

    const existingDocumentsList =
        byId("brdEditExistingDocumentsList");

    if (existingDocumentsList) {
        existingDocumentsList.innerHTML = "";
    }

    const formMessage = byId("brdFormMessage");

    if (formMessage) {
        formMessage.textContent = "";
        formMessage.hidden = true;
    }

    const documentMessage =
        byId("brdCreateDocumentMessage");

    if (documentMessage) {
        documentMessage.textContent = "";
    }

    const createdCode = byId("brdCreatedCode");

    if (createdCode) {
        createdCode.hidden = true;
    }

    modal.hidden = false;
    modal.classList.add("active");
}


    function initializeCreateBrdButton() {

        const addButton = byId("addBrdButton");

        if (!addButton) {
            console.error("Create New BRD button not found.");
            return;
        }

        addButton.addEventListener(
            "click",
            function (event) {

                event.preventDefault();
                openCreateBrdModal();
            }
        );
    }


    /* =====================================================
       48. CREATE BRD MESSAGE
    ===================================================== */

    function showCreateBrdMessage(message, isError) {

        const messageElement = byId("brdFormMessage");

        if (!messageElement) {
            return;
        }

        messageElement.textContent = message;
        messageElement.hidden = false;

        messageElement.classList.toggle("error", !!isError);
        messageElement.classList.toggle("success", !isError);
    }


 
/* =====================================================
   49. CREATE BRD - FORM SUBMISSION
===================================================== */

// async function submitCreateBrd(event) {

//     event.preventDefault();

//     const form = byId("brdForm");
//     const saveButton = byId("saveBrdButton");

//     if (!form || !saveButton) {
//         return;
//     }

//     const editBrdId = byId("editBrdId");

//     // Edit submission is not handled by this create function.
//     if (editBrdId && editBrdId.value) {
//         showCreateBrdMessage(
//             "The BRD update operation must use the update API.",
//             true
//         );
//         return;
//     }

//     if (!form.checkValidity()) {
//         form.reportValidity();
//         return;
//     }

//     const title = (byId("brdTitle").value || "").trim();
//     const stateId = byId("brdState").value;
//     const projectId = byId("brdProject").value;
//     const priorityId = byId("brdPriority").value;

//     const spocIds = getSelectedSpocIds();

//     if (!title) {
//         showCreateBrdMessage("BRD title is required.", true);
//         return;
//     }

//     const filesInput = byId("brdCreateDocumentFiles");

//     // Get all accumulated files from Section 50.
//     const selectedFiles = Array.isArray(selectedBrdFiles)
//         ? selectedBrdFiles.slice()
//         : [];

//     if (selectedFiles.length === 0) {

//         showCreateBrdMessage(
//             "Please upload at least one BRD document.",
//             true
//         );

//         if (filesInput) {
//             filesInput.focus();
//         }

//         return;
//     }

//     saveButton.disabled = true;
//     saveButton.textContent = "Saving...";

//     try {

//         showCreateBrdMessage("Creating BRD...", false);

//         /* STEP 1: CREATE BRD */

//         const payload = {
//             brd_title: title,

//             brd_description:
//                 (byId("brdDescription").value || "").trim(),

//             requirement_details:
//                 (byId("brdRequirementDetails").value || "").trim(),

//             priority_id: priorityId || null,

//             spoc_ids: spocIds,

//             remarks:
//                 (byId("brdRemarks").value || "").trim(),

//             state_id: stateId,
//             project_id: projectId
//         };

//         const createResponse = await fetch(
//             "/api/brd/create",
//             {
//                 method: "POST",
//                 headers: {
//                     "Content-Type": "application/json",
//                     "Accept": "application/json"
//                 },
//                 credentials: "same-origin",
//                 body: JSON.stringify(payload)
//             }
//         );

//         const createResult = await createResponse.json();

//         if (!createResponse.ok || !createResult.success) {
//             throw new Error(
//                 createResult.message || "Unable to create BRD."
//             );
//         }

//         /* STEP 2: GET CREATED BRD ID */

//         const resultData = createResult.data || {};

//         const brdId =
//             resultData.brd_id ||
//             resultData.BRD_ID ||
//             resultData.id;

//         if (!brdId) {
//             throw new Error(
//                 "BRD was created, but the response did not contain brd_id."
//             );
//         }

//         const brdCode =
//             resultData.brd_code ||
//             resultData.BRD_CODE ||
//             "";

//         const createdCode = byId("brdCreatedCode");
//         const createdCodeValue = byId("brdCreatedCodeValue");

//         if (brdCode && createdCode && createdCodeValue) {
//             createdCodeValue.textContent = brdCode;
//             createdCode.hidden = false;
//         }

//         /* STEP 3: UPLOAD ALL SELECTED DOCUMENTS */

//         showCreateBrdMessage(
//             "BRD created. Uploading documents...",
//             false
//         );

//         const formData = new FormData();

//         formData.append("brd_id", brdId);
//         formData.append(
//             "document_type",
//             "Requirement Document"
//         );
//         formData.append("version_number", "1");

//         selectedFiles.forEach(function (file) {
//             formData.append("documents", file);
//         });

//         const uploadResponse = await fetch(
//             "/api/brd/documents/upload",
//             {
//                 method: "POST",
//                 credentials: "same-origin",
//                 body: formData
//             }
//         );

//         const uploadResult = await uploadResponse.json();

//         if (!uploadResponse.ok || !uploadResult.success) {

//             showCreateBrdMessage(
//                 "BRD created successfully, but document upload failed: " +
//                 (uploadResult.message || "Unknown upload error.") +
//                 " Please contact the administrator.",
//                 true
//             );

//             saveButton.disabled = true;
//             saveButton.textContent = "BRD Created";

//             await loadBrdRecords({});

//             return;
//         }

//         /* STEP 4: CLEAR SELECTED FILES AFTER SUCCESSFUL UPLOAD */

//         selectedBrdFiles = [];

//         if (filesInput) {
//             filesInput.value = "";
//         }

//         const selectedFileList =
//             byId("brdCreateSelectedDocumentsList");

//         const selectedFileWrapper =
//             byId("brdCreateSelectedDocuments");

//         if (selectedFileList) {
//             selectedFileList.innerHTML = "";
//         }

//         if (selectedFileWrapper) {
//             selectedFileWrapper.style.display = "none";
//         }

//         /* STEP 5: SUCCESS */

//         showCreateBrdMessage(
//             "BRD created successfully.",
//             false
//         );

//         showBrdToast(
//             "BRD created and all documents uploaded successfully.",
//             "success"
//         );

//         await loadBrdRecords({});

//         closeBrdModal();

//     } catch (error) {

//         console.error("Create BRD error:", error);

//         showCreateBrdMessage(
//             error.message || "Unable to create BRD.",
//             true
//         );

//     } finally {

//         if (
//             saveButton &&
//             saveButton.textContent !== "BRD Created"
//         ) {
//             saveButton.disabled = false;
//             saveButton.textContent = "Save BRD";
//         }
//     }
// }
async function submitCreateBrd(event) {

    event.preventDefault();

    // Check BRD create permission
    if (!hasBrdPermission("canAdd")) {
        showBrdPermissionDenied();
        return;
    }

    const form = byId("brdForm");
    const saveButton = byId("saveBrdButton");

    if (!form || !saveButton) {
        return;
    }

    const editBrdId = byId("editBrdId");

    // Edit submission is not handled by this create function.
    if (editBrdId && editBrdId.value) {
        showCreateBrdMessage(
            "The BRD update operation must use the update API.",
            true
        );
        return;
    }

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

    const filesInput = byId("brdCreateDocumentFiles");

    // Get all accumulated files from Section 50.
    const selectedFiles = Array.isArray(selectedBrdFiles)
        ? selectedBrdFiles.slice()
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

    // Check BRD document upload permission
    if (!hasBrdPermission("canUpload")) {
        showBrdPermissionDenied();
        return;
    }

    saveButton.disabled = true;
    saveButton.textContent = "Saving...";

    try {

        showCreateBrdMessage("Creating BRD...", false);

        /* STEP 1: CREATE BRD */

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

        const createResponse = await fetch(
            "/api/brd/create",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                credentials: "same-origin",
                body: JSON.stringify(payload)
            }
        );

        const createResult = await createResponse.json();

        if (!createResponse.ok || !createResult.success) {
            throw new Error(
                createResult.message || "Unable to create BRD."
            );
        }

        /* STEP 2: GET CREATED BRD ID */

        const resultData = createResult.data || {};

        const brdId =
            resultData.brd_id ||
            resultData.BRD_ID ||
            resultData.id;

        if (!brdId) {
            throw new Error(
                "BRD was created, but the response did not contain brd_id."
            );
        }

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

        /* STEP 3: UPLOAD ALL SELECTED DOCUMENTS */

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
                " Please contact the administrator.",
                true
            );

            saveButton.disabled = true;
            saveButton.textContent = "BRD Created";

            await loadBrdRecords({});

            return;
        }

        /* STEP 4: CLEAR SELECTED FILES AFTER SUCCESSFUL UPLOAD */

        selectedBrdFiles = [];

        if (filesInput) {
            filesInput.value = "";
        }

        const selectedFileList =
            byId("brdCreateSelectedDocumentsList");

        const selectedFileWrapper =
            byId("brdCreateSelectedDocuments");

        if (selectedFileList) {
            selectedFileList.innerHTML = "";
        }

        if (selectedFileWrapper) {
            selectedFileWrapper.style.display = "none";
        }

        /* STEP 5: SUCCESS */

        showCreateBrdMessage(
            "BRD created successfully.",
            false
        );

        showBrdToast(
            "BRD created and all documents uploaded successfully.",
            "success"
        );

        await loadBrdRecords({});

        closeBrdModal();

    } catch (error) {

        console.error("Create BRD error:", error);

        showCreateBrdMessage(
            error.message || "Unable to create BRD.",
            true
        );

    } finally {

        if (
            saveButton &&
            saveButton.textContent !== "BRD Created"
        ) {
            saveButton.disabled = false;
            saveButton.textContent = "Save BRD";
        }
    }
}



/* =====================================================
   SUBMIT UPDATE BRD
===================================================== */

// async function submitUpdateBrd(event) {

//     event.preventDefault();

//     const form = byId("brdForm");
//     const saveButton = byId("saveBrdButton");
//     const brdId = byId("editBrdId").value;

//     if (!brdId) {
//         showCreateBrdMessage("Invalid BRD ID.", true);
//         return;
//     }

//     if (!form.checkValidity()) {
//         form.reportValidity();
//         return;
//     }

//     const selectedFiles = Array.isArray(selectedBrdFiles)
//         ? selectedBrdFiles.slice()
//         : [];

//     const payload = {
//         brd_title: (byId("brdTitle").value || "").trim(),

//         brd_description:
//             (byId("brdDescription").value || "").trim(),

//         requirement_details:
//             (byId("brdRequirementDetails").value || "").trim(),

//         priority_id: byId("brdPriority").value || null,

//         state_id: byId("brdState").value,

//         project_id: byId("brdProject").value
//     };

//     saveButton.disabled = true;
//     saveButton.textContent = "Updating...";

//     try {

//         showCreateBrdMessage("Updating BRD...", false);

//         // STEP 1: UPDATE BRD DETAILS

//         const updateResponse = await apiRequest(
//             "/api/brd/update/" + encodeURIComponent(brdId),
//             {
//                 method: "PUT",
//                 headers: {
//                     "Content-Type": "application/json"
//                 },
//                 body: JSON.stringify(payload)
//             }
//         );

//         // STEP 2: UPLOAD NEW DOCUMENTS, IF SELECTED

//         if (selectedFiles.length > 0) {

//             showCreateBrdMessage(
//                 "BRD updated. Uploading new documents...",
//                 false
//             );

//             const formData = new FormData();

//             formData.append("brd_id", brdId);
//             formData.append(
//                 "document_type",
//                 "Requirement Document"
//             );
//             formData.append("version_number", "1");

//             selectedFiles.forEach(function (file) {
//                 formData.append("documents", file);
//             });

//             const uploadResponse = await fetch(
//                 "/api/brd/documents/upload",
//                 {
//                     method: "POST",
//                     credentials: "same-origin",
//                     body: formData
//                 }
//             );

//             const uploadResult = await uploadResponse.json();

//             if (!uploadResponse.ok || !uploadResult.success) {
//                 throw new Error(
//                     "BRD updated, but document upload failed: " +
//                     (uploadResult.message || "Unknown upload error.")
//                 );
//             }

//             // Clear newly selected files only after successful upload.
//             selectedBrdFiles = [];

//             const fileInput = byId("brdCreateDocumentFiles");
//             const fileList = byId("brdCreateSelectedDocumentsList");
//             const fileWrapper = byId("brdCreateSelectedDocuments");

//             if (fileInput) {
//                 fileInput.value = "";
//             }

//             if (fileList) {
//                 fileList.innerHTML = "";
//             }

//             if (fileWrapper) {
//                 fileWrapper.style.display = "none";
//             }
//         }

//         // STEP 3: REFRESH DOCUMENTS AND BRD RECORDS

//         await loadExistingBrdDocuments(brdId);
//         await loadBrdRecords({});

//         showBrdToast(
//             "BRD updated successfully.",
//             "success"
//         );

//         closeBrdModal();

//     } catch (error) {

//         console.error("Update BRD error:", error);

//         showCreateBrdMessage(
//             error.message || "Unable to update BRD.",
//             true
//         );

//     } finally {

//         saveButton.disabled = false;
//         saveButton.textContent = "Update BRD";
//     }
// }
async function submitUpdateBrd(event) {

    event.preventDefault();

    // Check BRD edit permission
    if (!hasBrdPermission("canEdit")) {
        showBrdPermissionDenied();
        return;
    }

    const form = byId("brdForm");
    const saveButton = byId("saveBrdButton");
    const brdId = byId("editBrdId").value;

    if (!brdId) {
        showCreateBrdMessage("Invalid BRD ID.", true);
        return;
    }

    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }

    const selectedFiles = Array.isArray(selectedBrdFiles)
        ? selectedBrdFiles.slice()
        : [];

    // Check document upload permission only when files are selected.
    if (
        selectedFiles.length > 0 &&
        !hasBrdPermission("canUpload")
    ) {
        showBrdPermissionDenied();
        return;
    }
    const payload = {
    brd_title: (byId("brdTitle").value || "").trim(),

    brd_description:
        (byId("brdDescription").value || "").trim(),

    requirement_details:
        (byId("brdRequirementDetails").value || "").trim(),

    priority_id: byId("brdPriority").value || null,

    state_id: byId("brdState").value,

    project_id: byId("brdProject").value,

    // Include selected SPOC IDs during BRD update.
    spoc_ids: getSelectedSpocIds(),

    remarks:
        (byId("brdRemarks").value || "").trim()
};


    saveButton.disabled = true;
    saveButton.textContent = "Updating...";

    try {

        showCreateBrdMessage("Updating BRD...", false);

        // STEP 1: UPDATE BRD DETAILS

        const updateResponse = await apiRequest(
            "/api/brd/update/" + encodeURIComponent(brdId),
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            }
        );

        // STEP 2: UPLOAD NEW DOCUMENTS, IF SELECTED

        if (selectedFiles.length > 0) {

            showCreateBrdMessage(
                "BRD updated. Uploading new documents...",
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
                throw new Error(
                    "BRD updated, but document upload failed: " +
                    (uploadResult.message || "Unknown upload error.")
                );
            }

            // Clear newly selected files only after successful upload.
            selectedBrdFiles = [];

            const fileInput = byId("brdCreateDocumentFiles");
            const fileList = byId("brdCreateSelectedDocumentsList");
            const fileWrapper = byId("brdCreateSelectedDocuments");

            if (fileInput) {
                fileInput.value = "";
            }

            if (fileList) {
                fileList.innerHTML = "";
            }

            if (fileWrapper) {
                fileWrapper.style.display = "none";
            }
        }

        // STEP 3: REFRESH DOCUMENTS AND BRD RECORDS

        await loadExistingBrdDocuments(brdId);
        await loadBrdRecords({});

        showBrdToast(
            "BRD updated successfully.",
            "success"
        );

        closeBrdModal();

    } catch (error) {

        console.error("Update BRD error:", error);

        showCreateBrdMessage(
            error.message || "Unable to update BRD.",
            true
        );

    } finally {

        saveButton.disabled = false;
        saveButton.textContent = "Update BRD";
    }
}




/* =====================================================
   BRD FORM SUBMISSION DISPATCHER
===================================================== */

function submitBrdForm(event) {

    const editBrdId = byId("editBrdId");

    if (editBrdId && editBrdId.value) {
        submitUpdateBrd(event);
    } else {
        submitCreateBrd(event);
    }
}

 
/* =====================================================
   50. INITIALIZE CREATE BRD FORM
===================================================== */

// Stores all selected files until Save BRD is clicked.
let selectedBrdFiles = [];

function initializeCreateBrdForm() {

    const form = byId("brdForm");

    if (!form) {
        console.error("BRD form not found.");
        return;
    }

    const fileInput = byId("brdCreateDocumentFiles");
    const fileList = byId("brdCreateSelectedDocumentsList");
    const fileWrapper = byId("brdCreateSelectedDocuments");

    // Handle file selection
    if (fileInput) {

        fileInput.addEventListener("change", function () {

            const newFiles = Array.from(fileInput.files || []);

            newFiles.forEach(function (file) {

                const exists = selectedBrdFiles.some(function (existing) {
                    return existing.name === file.name &&
                           existing.size === file.size &&
                           existing.lastModified === file.lastModified;
                });

                if (!exists) {
                    selectedBrdFiles.push(file);
                }
            });

            // Clear input without clearing previously selected files.
            fileInput.value = "";

            renderSelectedBrdFiles();
        });
    }

    // Display all selected files with individual Remove buttons.
    function renderSelectedBrdFiles() {

        if (!fileList) {
            return;
        }

        fileList.innerHTML = "";
        if (fileWrapper) {
            fileWrapper.hidden = selectedBrdFiles.length === 0;
            fileWrapper.style.display =
                selectedBrdFiles.length > 0 ? "block" : "none";
        }

        selectedBrdFiles.forEach(function (file, index) {

            const item = document.createElement("div");
            item.className = "brd-selected-file-item";

            const name = document.createElement("span");
            name.textContent = file.name;

            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.textContent = "Remove";
            removeButton.className = "brd-remove-file-btn";

            removeButton.addEventListener("click", function () {

                selectedBrdFiles.splice(index, 1);

                renderSelectedBrdFiles();
            });

            item.appendChild(name);
            item.appendChild(removeButton);

            fileList.appendChild(item);
        });
    }

    // Form submission
    form.addEventListener("submit", submitBrdForm);
}


    /* =====================================================
       51. BRD TOAST MESSAGE
    ===================================================== */

    function showBrdToast(message, type) {

        const container = byId("brdToastContainer");

        if (!container) {
            console.log(message);
            return;
        }

        const toast = document.createElement("div");

        toast.className =
            "brd-toast " + (type || "info");

        toast.textContent = message;

        container.appendChild(toast);

        window.setTimeout(function () {

            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }

        }, 4000);
    }


    /* =====================================================
       52. INITIALIZE BRD PAGE
    ===================================================== */

    async function initializeBrdPage() {

        console.log("BRD Management page initialized.");

        initializeFilterEvents();

        initializeGridEvents();

        initializeBrdDetailsEvents();

        initializeBrdSpocDropdown();

        initializeBrdModalEvents();

        initializeCreateBrdButton();

        initializeCreateBrdForm();

        await loadMasterData();

        await loadBrdRecords({});
    }


    /* =====================================================
       53. PAGE LOAD EVENT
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
       54. EXPOSE MASTER DATA FOR DEBUGGING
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
