
import logging

from flask import (
    Blueprint,
    render_template,
    request,
    jsonify,
    session
)

from backend.tasks import task_service
from backend.common.permission_helpers import require_page_permission


tasks_bp = Blueprint("tasks", __name__)


# =========================================================
# COMMON RESPONSE HELPERS
# =========================================================

def success_response(data=None, message="Success"):
    return jsonify({
        "success": True,
        "message": message,
        "data": data if data is not None else []
    })


def error_response(message, status_code=400):
    return jsonify({
        "success": False,
        "message": message
    }), status_code


def get_request_data():
    return request.get_json(silent=True) or {}


def optional_int(value, field_name):
    """
    Convert an optional ID to integer.
    Empty values are treated as None.
    """
    if value is None or value == "":
        return None

    try:
        return int(value)
    except (TypeError, ValueError):
        raise ValueError("Invalid {} value.".format(field_name))


# =========================================================
# TASK MANAGEMENT PAGE
# =========================================================

@tasks_bp.route("/tasks", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def task_management_page():

    return render_template(
        "tasks/tasks.html",
        page_title="Task Management"
    )


# =========================================================
# MASTER DATA APIs
# =========================================================

@tasks_bp.route("/api/tasks/categories", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def get_categories():

    try:
        data = task_service.get_categories()
        return success_response(data)

    except Exception:
        logging.exception("Unable to load task categories")
        return error_response("Unable to load categories.", 500)


@tasks_bp.route("/api/tasks/priorities", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def get_priorities():

    try:
        data = task_service.get_priorities()
        return success_response(data)

    except Exception:
        logging.exception("Unable to load task priorities")
        return error_response("Unable to load priorities.", 500)


@tasks_bp.route("/api/tasks/states", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def get_states():

    try:
        data = task_service.get_states()
        return success_response(data)

    except Exception:
        logging.exception("Unable to load task states")
        return error_response("Unable to load states.", 500)


@tasks_bp.route("/api/tasks/status-master", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def get_status_master():

    try:
        data = task_service.get_status_master()
        return success_response(data)

    except Exception:
        logging.exception("Unable to load task status master")
        return error_response("Unable to load statuses.", 500)


@tasks_bp.route("/api/tasks/all-spocs", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def get_all_spocs():

    try:
        data = task_service.get_all_spocs()
        return success_response(data)

    except Exception:
        logging.exception("Unable to load SPOCs")
        return error_response("Unable to load SPOCs.", 500)


# ---------------------------------------------------------
# SOURCE MASTER
# ---------------------------------------------------------

@tasks_bp.route("/api/tasks/sources", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def get_sources():

    try:
        data = task_service.get_sources()
        return success_response(data)

    except Exception:
        logging.exception("Unable to load task sources")
        return error_response("Unable to load sources.", 500)


# ---------------------------------------------------------
# VENDOR MASTER
# ---------------------------------------------------------

@tasks_bp.route("/api/tasks/vendors", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def get_vendors():

    try:
        data = task_service.get_vendors()
        return success_response(data)

    except Exception:
        logging.exception("Unable to load task vendors")
        return error_response("Unable to load vendors.", 500)


# =========================================================
# TASK LIST APIs
# =========================================================

# @tasks_bp.route("/api/tasks/list", methods=["GET"])
# @require_page_permission("TASK_MGMT", "can_view")
# def get_task_list():

#     try:
#         data = task_service.get_task_list()
#         return success_response(data)

#     except Exception:
#         logging.exception("Unable to load task list")
#         return error_response("Unable to load tasks.", 500)


# @tasks_bp.route("/api/tasks/filter", methods=["GET"])
# @require_page_permission("TASK_MGMT", "can_view")
# def get_filtered_task_list():

#     try:
#         data = task_service.get_filtered_task_list(
#             search=request.args.get("search") or None,
#             category_id=request.args.get("category_id", type=int),
#             priority_id=request.args.get("priority_id", type=int),
#             state_id=request.args.get("state_id", type=int),
#             status_id=request.args.get("status_id", type=int),
#             spoc_id=request.args.get("spoc_id", type=int),

#             # Date range filters
#             start_date_from=request.args.get("start_date_from") or None,
#             target_date_to=request.args.get("target_date_to") or None
#         )

#         return success_response(data)

#     except Exception:
#         logging.exception("Unable to filter task list")
#         return error_response("Unable to filter tasks.", 500)

# =========================================================
# TASK LIST APIs
# =========================================================

@tasks_bp.route("/api/tasks/list", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def get_task_list():

    try:
        user_id = session.get("user_id")

        if not user_id:
            return error_response(
                "Session expired. Please login again.",
                401
            )

        data = task_service.get_task_list(
            user_id=int(user_id)
        )

        return success_response(data)

    except Exception:
        logging.exception("Unable to load task list")
        return error_response("Unable to load tasks.", 500)


@tasks_bp.route("/api/tasks/filter", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def get_filtered_task_list():

    try:
        user_id = session.get("user_id")

        if not user_id:
            return error_response(
                "Session expired. Please login again.",
                401
            )

        data = task_service.get_filtered_task_list(
            user_id=int(user_id),
            search=request.args.get("search") or None,
            category_id=request.args.get("category_id", type=int),
            priority_id=request.args.get("priority_id", type=int),
            state_id=request.args.get("state_id", type=int),
            status_id=request.args.get("status_id", type=int),
            spoc_id=request.args.get("spoc_id", type=int),
            start_date_from=request.args.get("start_date_from") or None,
            target_date_to=request.args.get("target_date_to") or None
        )

        return success_response(data)

    except Exception:
        logging.exception("Unable to filter task list")
        return error_response("Unable to filter tasks.", 500)

# =========================================================
# DASHBOARD COUNTS
# =========================================================

@tasks_bp.route("/api/tasks/dashboard-counts", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def get_dashboard_counts():

    try:
        data = task_service.get_dashboard_counts()
        return success_response(data)

    except Exception:
        logging.exception("Unable to load task dashboard counts")
        return error_response("Unable to load dashboard counts.", 500)
# =========================================================
# TASK DETAILS
# =========================================================


@tasks_bp.route("/api/tasks/details/<int:task_id>", methods=["GET"])
@require_page_permission("TASK_MGMT", "can_view")
def get_task_details(task_id):

    try:
        if task_id <= 0:
            return error_response("Invalid task ID.")

        user_id = session.get("user_id")

        if not user_id:
            return error_response(
                "Session expired. Please login again.",
                401
            )

        data = task_service.get_task_details(
            user_id=int(user_id),
            task_id=task_id
        )

        if not data or not data.get("task"):
            return error_response(
                "Task not found or you do not have permission to view it.",
                404
            )

        return success_response(
            data,
            "Task details loaded successfully."
        )

    except Exception:
        logging.exception(
            "Unable to load task details for task ID %s",
            task_id
        )
        return error_response(
            "Unable to load task details.",
            500
        )

# =========================================================
# CREATE TASK
# =========================================================

@tasks_bp.route("/api/tasks/create", methods=["POST"])
@require_page_permission("TASK_MGMT", "can_add")
def create_task():

    data = get_request_data()

    # Required fields - Source, Source Content and Vendor
    # are intentionally NOT included here.
    required_fields = [
        "title",
        "category_id",
        "priority_id",
        "state_id",
        "spoc_ids"
    ]

    for field in required_fields:
        if data.get(field) is None or data.get(field) == "":
            return error_response(
                "{} is required.".format(
                    field.replace("_", " ").title()
                )
            )

    spoc_ids = data.get("spoc_ids")

    if not isinstance(spoc_ids, list) or not spoc_ids:
        return error_response("Please select at least one SPOC.")

    try:
        # Convert SPOC IDs into comma-separated string.
        spoc_ids_string = ",".join(
            str(int(spoc_id)) for spoc_id in spoc_ids
        )

        # Optional Source and Vendor IDs.
        source_id = optional_int(
            data.get("source_id"),
            "Source"
        )

        vendor_id = optional_int(
            data.get("vendor_id"),
            "Vendor"
        )

        # Optional text field.
        source_content = (
            data.get("source_content") or None
        )

        created_by = int(session.get("user_id"))

        result = task_service.create_task(
            title=data.get("title"),
            description=data.get("description"),
            category_id=int(data.get("category_id")),
            priority_id=int(data.get("priority_id")),
            state_id=int(data.get("state_id")),

            # Optional fields
            source_id=source_id,
            source_content=source_content,
            vendor_id=vendor_id,

            start_date=data.get("start_date") or None,
            target_date=data.get("target_date") or None,
            initial_remarks=data.get("initial_remarks"),
            created_by=created_by,
            spoc_ids=spoc_ids_string
        )

        return success_response(
            result,
            "Task created successfully."
        ), 201

    except (TypeError, ValueError) as error:
        return error_response(str(error) or "Invalid task or SPOC values.")

    except Exception:
        logging.exception("Unable to create task")
        return error_response("Unable to create task.", 500)

# =========================================================
# UPDATE TASK DETAILS
# =========================================================


# =========================================================
# UPDATE TASK DETAILS
# =========================================================

@tasks_bp.route("/api/tasks/update/<int:task_id>", methods=["PUT"])
@require_page_permission("TASK_MGMT", "can_edit")
def update_task_details(task_id):

    if task_id <= 0:
        return error_response("Invalid task ID.")

    data = get_request_data()

    # Required task fields
    required_fields = [
        "title",
        "category_id",
        "priority_id",
        "state_id",
        "spoc_ids"
    ]

    for field in required_fields:
        if data.get(field) is None or data.get(field) == "":
            return error_response(
                "{} is required.".format(
                    field.replace("_", " ").title()
                )
            )

    try:
        # -------------------------------------------------
        # VALIDATE SPOC IDS
        # -------------------------------------------------

        spoc_ids = data.get("spoc_ids")

        if not isinstance(spoc_ids, list) or not spoc_ids:
            return error_response(
                "Please select at least one SPOC."
            )

        validated_spoc_ids = []

        for spoc_id in spoc_ids:

            spoc_id = int(spoc_id)

            if spoc_id <= 0:
                return error_response("Invalid SPOC ID.")

            if spoc_id not in validated_spoc_ids:
                validated_spoc_ids.append(spoc_id)

        spoc_ids_string = ",".join(
            str(spoc_id) for spoc_id in validated_spoc_ids
        )

        # -------------------------------------------------
        # OPTIONAL MASTER IDS
        # -------------------------------------------------

        source_id = optional_int(
            data.get("source_id"),
            "Source"
        )

        vendor_id = optional_int(
            data.get("vendor_id"),
            "Vendor"
        )

        # -------------------------------------------------
        # LOGGED-IN USER
        # -------------------------------------------------

        updated_by = session.get("user_id")

        if not updated_by:
            return error_response(
                "Session expired. Please login again.",
                401
            )

        # -------------------------------------------------
        # UPDATE TASK DETAILS AND SPOC ASSIGNMENTS
        # -------------------------------------------------

        result = task_service.update_task_details(
            task_id=task_id,
            title=data.get("title"),
            description=data.get("description"),
            category_id=int(data.get("category_id")),
            priority_id=int(data.get("priority_id")),
            state_id=int(data.get("state_id")),
            source_id=source_id,
            source_content=data.get("source_content") or None,
            vendor_id=vendor_id,
            start_date=data.get("start_date") or None,
            target_date=data.get("target_date") or None,
            initial_remarks=data.get("initial_remarks"),
            updated_by=int(updated_by),

            # Newly added
            spoc_ids=spoc_ids_string
        )

        return success_response(
            result,
            "Task details and SPOC assignments updated successfully."
        )

    except (TypeError, ValueError) as error:
        return error_response(
            str(error) or "Invalid task details or SPOC values."
        )

    except Exception:
        logging.exception(
            "Unable to update task ID %s",
            task_id
        )

        return error_response(
            "Unable to update task details.",
            500
        )
