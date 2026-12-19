
from backend.database.procedure_executor import call_procedure


# =========================================================
# TASK UPDATE - COMMON HELPERS
# =========================================================

def _get_first_row(result_sets, index=0):
    """Return the first row from a result set."""
    if len(result_sets) > index and result_sets[index]:
        return result_sets[index][0]
    return {}


def _get_total_records(result_sets):
    """Read total records returned by FOUND_ROWS()."""
    row = _get_first_row(result_sets, 1)

    if not row:
        return 0

    return int(
        row.get("total_records")
        or row.get("FOUND_ROWS()")
        or 0
    )


# =========================================================
# 1. TASK UPDATE GRID
# =========================================================

def get_task_update_list(
    user_id,
    search=None,
    category_id=None,
    priority_id=None,
    state_id=None,
    status_id=None,
    source_id=None,
    vendor_id=None,
    created_by=None,
    created_date_from=None,
    created_date_to=None,
    start_date_from=None,
    start_date_to=None,
    target_date_from=None,
    target_date_to=None,
    spoc_filter=None,
    page_number=1,
    page_size=10
):
    """
    Admin:
        Returns all active tasks, including unassigned tasks.

    SPOC:
        Returns only tasks assigned to the logged-in SPOC.

    Supports filters and server-side pagination.
    """

    params = (
        int(user_id),
        search or None,
        category_id,
        priority_id,
        state_id,
        status_id,
        source_id,
        vendor_id,
        created_by,
        created_date_from,
        created_date_to,
        start_date_from,
        start_date_to,
        target_date_from,
        target_date_to,
        spoc_filter,
        int(page_number),
        int(page_size)
    )

    result_sets = call_procedure(
        "sp_get_task_update_list",
        params
    )

    task_rows = (
        result_sets[0]
        if len(result_sets) > 0
        else []
    )

    total_records = _get_total_records(result_sets)

    return {
        "tasks": task_rows,
        "total_records": total_records,
        "page_number": int(page_number),
        "page_size": int(page_size),
        "total_pages": (
            (total_records + int(page_size) - 1)
            // int(page_size)
            if int(page_size) > 0
            else 0
        )
    }


# =========================================================
# 2. TASK UPDATE DETAILS
# =========================================================

def get_task_update_details(user_id, task_id):
    """
    Returns all task information and history.

    Result sets:
        0 - Task details
        1 - Assigned SPOCs
        2 - Daily task updates
        3 - Task status history
        4 - Assignment status history
        5 - Role-based status options

    Admin:
        Can view any active task, including unassigned tasks.

    SPOC:
        Can view only tasks assigned to their own SPOC ID.
    """

    result_sets = call_procedure(
        "sp_get_task_update_details",
        (
            int(user_id),
            int(task_id)
        )
    )

    return {
        "task": (
            result_sets[0]
            if len(result_sets) > 0
            else []
        ),
        "assigned_spocs": (
            result_sets[1]
            if len(result_sets) > 1
            else []
        ),
        "daily_updates": (
            result_sets[2]
            if len(result_sets) > 2
            else []
        ),
        "task_status_history": (
            result_sets[3]
            if len(result_sets) > 3
            else []
        ),
        "assignment_status_history": (
            result_sets[4]
            if len(result_sets) > 4
            else []
        ),
        "status_options": (
            result_sets[5]
            if len(result_sets) > 5
            else []
        )
    }


# =========================================================
# 3. SAVE TASK UPDATE
# =========================================================

def save_task_update(
    user_id,
    task_id,
    status_id,
    remarks=None
):
    """
    Saves a task update.

    Admin:
        Updates the main task status.
        Can close tasks, including unassigned tasks.

    SPOC:
        Updates only their own assignment status.
        Does not change the main task status.

    Permission validation is performed inside the
    stored procedure.
    """

    result_sets = call_procedure(
        "sp_save_task_update",
        (
            int(user_id),
            int(task_id),
            int(status_id),
            remarks or None
        ),
        commit=True
    )

    return _get_first_row(result_sets, 0)
