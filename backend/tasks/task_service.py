
from backend.database.db_connection import get_db_connection


# =========================================================
# COMMON DATABASE PROCEDURE HELPERS
# =========================================================

def execute_select_procedure(procedure_name, params=()):
    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.callproc(procedure_name, params)

        result_data = []

        for result in cursor.stored_results():
            columns = [column[0] for column in result.description]

            for row in result.fetchall():
                result_data.append(dict(zip(columns, row)))

        return result_data

    except Exception:
        if connection:
            connection.rollback()
        raise

    finally:
        if cursor:
            cursor.close()

        if connection:
            connection.close()


def execute_action_procedure(procedure_name, params=()):
    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.callproc(procedure_name, params)

        result_data = []

        for result in cursor.stored_results():
            columns = [column[0] for column in result.description]

            for row in result.fetchall():
                result_data.append(dict(zip(columns, row)))

        connection.commit()

        return result_data

    except Exception:
        if connection:
            connection.rollback()
        raise

    finally:
        if cursor:
            cursor.close()

        if connection:
            connection.close()


# =========================================================
# MASTER DATA
# =========================================================

def get_categories():
    return execute_select_procedure("sp_get_categories")


def get_priorities():
    return execute_select_procedure("sp_get_priorities")


def get_states():
    return execute_select_procedure("sp_get_states")


def get_status_master():
    return execute_select_procedure("sp_get_status_master")


def get_all_spocs():
    return execute_select_procedure("sp_get_all_spocs")


def get_spocs_by_state():
    return execute_select_procedure("sp_get_spocs_by_state")


def get_sources():
    return execute_select_procedure("sp_get_sources")


def get_vendors():
    return execute_select_procedure("sp_get_vendors")


# =========================================================
# TASK LIST
# =========================================================

# def get_task_list():
#     return execute_select_procedure("sp_get_task_list")


# def get_filtered_task_list(
#     search=None,
#     category_id=None,
#     priority_id=None,
#     state_id=None,
#     status_id=None,
#     spoc_id=None,
#     start_date_from=None,
#     target_date_to=None
# ):
#     params = (
#         search,
#         category_id,
#         priority_id,
#         state_id,
#         status_id,
#         spoc_id,
#         start_date_from,
#         target_date_to
#     )

#     return execute_select_procedure(
#         "sp_filter_task_list",
#         params
#     )

# =========================================================
# TASK LIST
# =========================================================

def get_task_list(user_id):
    return execute_select_procedure(
        "sp_get_task_list",
        (int(user_id),)
    )


def get_filtered_task_list(
    user_id,
    search=None,
    category_id=None,
    priority_id=None,
    state_id=None,
    status_id=None,
    spoc_id=None,
    start_date_from=None,
    target_date_to=None
):
    params = (
        int(user_id),
        search,
        category_id,
        priority_id,
        state_id,
        status_id,
        spoc_id,
        start_date_from,
        target_date_to
    )

    return execute_select_procedure(
        "sp_filter_task_list",
        params
    )
# =========================================================
# DASHBOARD COUNTS
# =========================================================

def get_dashboard_counts():
    return execute_select_procedure("sp_get_dashboard_counts")


# =========================================================
# CREATE TASK
# =========================================================

def create_task(
    title,
    description,
    category_id,
    priority_id,
    state_id,
    start_date,
    target_date,
    initial_remarks,
    created_by,
    spoc_ids,
    source_id=None,
    source_content=None,
    vendor_id=None
):
    params = (
        title,
        description,
        category_id,
        priority_id,
        state_id,
        source_id,
        source_content,
        vendor_id,
        start_date,
        target_date,
        initial_remarks,
        int(created_by),
        spoc_ids
    )

    return execute_action_procedure(
        "sp_create_task",
        params
    )


def get_task_details(user_id, task_id):
    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.callproc(
            "sp_get_task_details",
            (
                int(user_id),
                int(task_id)
            )
        )

        result_sets = []
        error_message = None

        for result in cursor.stored_results():

            if result.description is None:
                continue

            columns = [
                column[0]
                for column in result.description
            ]

            rows = [
                dict(zip(columns, row))
                for row in result.fetchall()
            ]

            # Handle the procedure's unauthorized-access result.
            if "error_message" in columns:
                if rows:
                    error_message = rows[0].get("error_message")
                break

            result_sets.append(rows)

        response = {
            "task": result_sets[0] if len(result_sets) > 0 else [],
            "assigned_spocs": result_sets[1] if len(result_sets) > 1 else [],
            "status_history": result_sets[2] if len(result_sets) > 2 else [],
            "daily_updates": result_sets[3] if len(result_sets) > 3 else [],
            "assignment_history": result_sets[4] if len(result_sets) > 4 else []
        }

        if error_message:
            response["error_message"] = error_message

        return response

    except Exception:
        if connection:
            connection.rollback()
        raise

    finally:
        if cursor:
            cursor.close()

        if connection:
            connection.close()


# =========================================================
# UPDATE TASK DETAILS
# =========================================================

def update_task_details(
    task_id,
    title,
    description,
    category_id,
    priority_id,
    state_id,
    source_id,
    source_content,
    vendor_id,
    start_date,
    target_date,
    initial_remarks,
    updated_by,
    spoc_ids
):
    params = (
        int(task_id),
        title,
        description,
        category_id,
        priority_id,
        state_id,
        source_id,
        source_content,
        vendor_id,
        start_date,
        target_date,
        initial_remarks,
        int(updated_by),
        spoc_ids
    )

    return execute_action_procedure(
        "sp_update_task_details",
        params
    )
