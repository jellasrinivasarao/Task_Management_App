
from backend.database.procedure_executor import call_procedure


# =========================================================
# COMMON HELPERS
# =========================================================

def _get_first_row(result_sets, index=0):

    if (
        result_sets
        and len(result_sets) > index
        and result_sets[index]
    ):
        return result_sets[index][0]

    return {}


def _get_rows(result_sets, index=0):

    if (
        result_sets
        and len(result_sets) > index
        and result_sets[index]
    ):
        return result_sets[index]

    return []


def _to_int(value):

    if value in (None, ""):
        return None

    return int(value)


def _to_decimal(value):

    if value in (None, ""):
        return None

    return float(value)


def _execute_read(procedure_name, params):

    return call_procedure(
        procedure_name,
        params,
        commit=False
    )


def _execute_write(procedure_name, params):

    return call_procedure(
        procedure_name,
        params,
        commit=True
    )


# =========================================================
# LIST AND DETAILS
# =========================================================

def get_brd_list(user_id):

    result_sets = _execute_read(
        "sp_get_brd_list",
        (int(user_id),)
    )

    return _get_rows(result_sets, 0)


def filter_brd_list(
    user_id,
    search=None,
    priority_id=None,
    status_id=None,
    spoc_id=None,
    state_id=None
):

    result_sets = _execute_read(
        "sp_filter_brd_list",
        (
            search or None,
            _to_int(priority_id),
            _to_int(status_id),
            _to_int(spoc_id),
            _to_int(state_id),
            int(user_id)
        )
    )

    return _get_rows(result_sets, 0)


def get_brd_details(brd_id, user_id):

    result_sets = _execute_read(
        "sp_get_brd_details",
        (int(brd_id), int(user_id))
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# CREATE BRD
# Stored Procedure: sp_create_brd
# Parameters: 9
# =========================================================

def create_brd(
    brd_title,
    brd_description=None,
    requirement_details=None,
    priority_id=None,
    spoc_ids=None,
    remarks=None,
    state_id=None,
    project_id=None,
    user_id=None
):

    result_sets = _execute_write(
        "sp_create_brd",
        (
            brd_title,
            brd_description or None,
            requirement_details or None,
            _to_int(priority_id),
            spoc_ids,
            remarks or None,
            _to_int(state_id),
            _to_int(project_id),
            int(user_id)
        )
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# UPDATE BRD
# Stored Procedure: sp_update_brd_details
# Parameters: 8
# =========================================================

def update_brd_details(
    brd_id,
    brd_title,
    brd_description=None,
    requirement_details=None,
    priority_id=None,
    state_id=None,
    project_id=None,
    user_id=None
):

    result_sets = _execute_write(
        "sp_update_brd_details",
        (
            int(brd_id),
            brd_title,
            brd_description or None,
            requirement_details or None,
            _to_int(priority_id),
            _to_int(state_id),
            _to_int(project_id),
            int(user_id)
        )
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# UPDATE BRD DETAILS AND SPOC ASSIGNMENTS
# =========================================================

def update_brd_with_spocs(
    brd_id,
    brd_title,
    brd_description=None,
    requirement_details=None,
    priority_id=None,
    state_id=None,
    project_id=None,
    spoc_ids=None,
    remarks=None,
    user_id=None
):

    # -----------------------------------------------------
    # 1. UPDATE BRD MASTER DETAILS
    # -----------------------------------------------------

    result = update_brd_details(
        brd_id=brd_id,
        brd_title=brd_title,
        brd_description=brd_description,
        requirement_details=requirement_details,
        priority_id=priority_id,
        state_id=state_id,
        project_id=project_id,
        user_id=user_id
    )

    # -----------------------------------------------------
    # 2. PRESERVE ASSIGNMENTS IF SPOC IDS NOT PROVIDED
    # -----------------------------------------------------

    if spoc_ids is None:
        return result

    selected_spoc_ids = set(
        int(spoc_id)
        for spoc_id in spoc_ids
    )

    # -----------------------------------------------------
    # 3. GET EXISTING BRD ASSIGNMENTS
    # -----------------------------------------------------

    existing_assignments = get_brd_assignments(
        brd_id=brd_id,
        user_id=user_id
    )

    active_spoc_map = {}

    for assignment in existing_assignments:

        spoc_id = assignment.get("spoc_id")
        assignment_id = assignment.get("assignment_id")
        is_active = assignment.get("is_active")

        if spoc_id is None or assignment_id is None:
            continue

        # Only consider active assignments.
        if int(is_active or 0) == 1:

            active_spoc_map[int(spoc_id)] = int(
                assignment_id
            )

    active_spoc_ids = set(
        active_spoc_map.keys()
    )

    # -----------------------------------------------------
    # 4. ADD NEWLY SELECTED SPOCS
    # -----------------------------------------------------

    new_spoc_ids = (
        selected_spoc_ids - active_spoc_ids
    )

    for spoc_id in sorted(new_spoc_ids):

        add_result = add_brd_assignment(
            brd_id=brd_id,
            spoc_id=spoc_id,
            remarks=(
                remarks
                or "SPOC assigned during BRD edit."
            ),
            user_id=user_id
        )

        if not add_result:
            raise ValueError(
                "Unable to assign SPOC ID: {}".format(
                    spoc_id
                )
            )

    # -----------------------------------------------------
    # 5. DEACTIVATE REMOVED SPOCS
    # -----------------------------------------------------

    removed_spoc_ids = (
        active_spoc_ids - selected_spoc_ids
    )

    for spoc_id in sorted(removed_spoc_ids):

        assignment_id = active_spoc_map[spoc_id]

        deactivate_result = deactivate_brd_assignment(
            assignment_id=assignment_id,
            remarks=(
                remarks
                or "SPOC removed during BRD edit."
            ),
            user_id=user_id
        )

        if not deactivate_result:
            raise ValueError(
                "Unable to remove SPOC ID: {}".format(
                    spoc_id
                )
            )

    return result


# =========================================================
# DEACTIVATE BRD
# =========================================================

def deactivate_brd(brd_id, remarks, user_id):

    result_sets = _execute_write(
        "sp_deactivate_brd",
        (
            int(brd_id),
            remarks or None,
            int(user_id)
        )
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# UPDATE MAIN BRD STATUS
# =========================================================

def update_brd_main_status(
    brd_id,
    status_id,
    remarks,
    user_id
):

    result_sets = _execute_write(
        "sp_update_brd_main_status",
        (
            int(brd_id),
            int(status_id),
            remarks or None,
            int(user_id)
        )
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# SPOC ASSIGNMENTS - LIST
# =========================================================

def get_brd_assignments(brd_id, user_id):

    result_sets = _execute_read(
        "sp_get_brd_assignments",
        (
            int(brd_id),
            int(user_id)
        )
    )

    return _get_rows(result_sets, 0)


# =========================================================
# SPOC ASSIGNMENTS - ADD
# =========================================================

def add_brd_assignment(
    brd_id,
    spoc_id,
    remarks,
    user_id
):

    result_sets = _execute_write(
        "sp_add_brd_assignment",
        (
            int(brd_id),
            int(spoc_id),
            remarks or None,
            int(user_id)
        )
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# SPOC ASSIGNMENTS - UPDATE
# =========================================================

def update_brd_assignment(
    assignment_id,
    status_id,
    progress_percentage,
    remarks,
    user_id
):

    result_sets = _execute_write(
        "sp_update_brd_assignment",
        (
            int(assignment_id),
            int(status_id),
            _to_decimal(progress_percentage),
            remarks or None,
            int(user_id)
        )
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# SPOC ASSIGNMENTS - DEACTIVATE
# =========================================================

def deactivate_brd_assignment(
    assignment_id,
    remarks,
    user_id
):

    result_sets = _execute_write(
        "sp_deactivate_brd_assignment",
        (
            int(assignment_id),
            remarks or None,
            int(user_id)
        )
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# SPOC ASSIGNMENT HISTORY
# =========================================================

def get_brd_assignment_history(assignment_id, user_id):

    result_sets = _execute_read(
        "sp_get_brd_assignment_history",
        (
            int(assignment_id),
            int(user_id)
        )
    )

    return _get_rows(result_sets, 0)


# =========================================================
# DAILY UPDATES - LIST
# =========================================================

def get_brd_daily_updates(brd_id, user_id):

    result_sets = _execute_read(
        "sp_get_brd_daily_updates",
        (
            int(brd_id),
            int(user_id)
        )
    )

    return _get_rows(result_sets, 0)


# =========================================================
# DAILY UPDATES - SUBMIT
# =========================================================

def submit_brd_daily_update(
    assignment_id,
    status_id,
    progress_percent,
    work_completed=None,
    pending_activities=None,
    next_action=None,
    expected_completion_date=None,
    remarks=None,
    user_id=None
):

    result_sets = _execute_write(
        "sp_submit_brd_daily_update",
        (
            int(assignment_id),
            int(status_id),
            int(progress_percent),
            work_completed or None,
            pending_activities or None,
            next_action or None,
            expected_completion_date or None,
            remarks or None,
            int(user_id)
        )
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# DOCUMENTS - LIST
# =========================================================

def get_brd_documents(brd_id, user_id):

    result_sets = _execute_read(
        "sp_get_brd_documents",
        (
            int(brd_id),
            int(user_id)
        )
    )

    return _get_rows(result_sets, 0)

    # =========================================================
# DOCUMENTS - ACTIVE LIST (EDIT POPUP)
# Stored Procedure: sp_get_active_brd_documents
# =========================================================

def get_active_brd_documents(brd_id, user_id):

    result_sets = _execute_read(
        "sp_get_active_brd_documents",
        (
            int(brd_id),
            int(user_id)
        )
    )

    return _get_rows(result_sets, 0)


# =========================================================
# DOCUMENTS - ADD
# Stored Procedure: sp_add_brd_document
# =========================================================

def add_brd_document(
    brd_id,
    document_name,
    document_type,
    version_number,
    file_name,
    file_path,
    file_extension,
    file_size,
    user_id
):

    result_sets = _execute_write(
        "sp_add_brd_document",
        (
            int(brd_id),
            document_name,
            document_type,
            int(version_number),
            file_name,
            file_path,
            file_extension,
            int(file_size),
            int(user_id)
        )
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# DOCUMENTS - REVIEW
# =========================================================

def review_brd_document(
    document_id,
    review_status,
    review_remarks,
    user_id
):

    result_sets = _execute_write(
        "sp_review_brd_document",
        (
            int(document_id),
            review_status,
            review_remarks or None,
            int(user_id)
        )
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# DOCUMENTS - DEACTIVATE
# =========================================================

def deactivate_brd_document(document_id, remarks, user_id):

    result_sets = _execute_write(
        "sp_deactivate_brd_document",
        (
            int(document_id),
            remarks or None,
            int(user_id)
        )
    )

    return _get_first_row(result_sets, 0)


# =========================================================
# BRD STATUS HISTORY
# =========================================================

def get_brd_status_history(brd_id, user_id):

    result_sets = _execute_read(
        "sp_get_brd_status_history",
        (
            int(brd_id),
            int(user_id)
        )
    )

    return _get_rows(result_sets, 0)


# =========================================================
# REPORTS - SUMMARY
# =========================================================

def get_brd_report(user_id):

    result_sets = _execute_read(
        "sp_get_brd_report",
        (int(user_id),)
    )

    return _get_rows(result_sets, 0)


# =========================================================
# REPORTS - SPOC
# =========================================================

def get_brd_spoc_report(user_id):

    result_sets = _execute_read(
        "sp_get_brd_spoc_report",
        (int(user_id),)
    )

    return _get_rows(result_sets, 0)


# =========================================================
# REPORTS - OVERDUE
# =========================================================

def get_brd_overdue_report(user_id):

    result_sets = _execute_read(
        "sp_get_brd_overdue_report",
        (int(user_id),)
    )

    return _get_rows(result_sets, 0)


# =========================================================
# MASTER DATA - PROJECTS
# =========================================================

def get_brd_projects():

    result_sets = _execute_read(
        "sp_get_brd_projects",
        ()
    )

    return _get_rows(result_sets, 0)


# =========================================================
# MASTER DATA - STATES
# =========================================================

def get_brd_states():

    result_sets = _execute_read(
        "sp_get_states",
        ()
    )

    return _get_rows(result_sets, 0)


# =========================================================
# MASTER DATA - STATUSES
# =========================================================

def get_brd_statuses():

    result_sets = _execute_read(
        "sp_get_status_master",
        ()
    )

    return _get_rows(result_sets, 0)
